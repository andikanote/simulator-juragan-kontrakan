import * as THREE from 'three';
import { DESIGNS, PHASES, PLOT_INFO, activeBuild, phaseAt, progress } from '../sim/build';
import type { Build, GameState } from '../sim/types';
import { Builder, guard, sign, swap, type Collider } from './build';
import { construction, finished, solids, toWorld, type Part } from './buildings';
import { CREW, makeCharacter, plantFeet, type Character, type ClipName } from './character';
import { hull, wheels } from './crowd';
import { lampLit } from './doors';
import { BACK_Z, IN_X, OUT_X, PLOTS, at, doorSpots, height, spotsOn, terraces, type Plot } from './layout';
import { enhance, type Layer } from './materials';
import { pushOut, type Step } from './player';
import { via } from './nav';

type P = { x: number; z: number };
type Mats = Record<Layer, THREE.Material>;
interface Task { side: number; out: number; y?: number; clip: ClipName; time: number; carry?: boolean; turn?: number }
interface Man { ch: Character; pos: THREE.Vector3; facing: number; speed: number; task: number; wait: number; load: THREE.Object3D; hammer: THREE.Object3D; hoe: THREE.Object3D; stride: number; here: boolean }
/** Bangunan digambar ulang kalau desain atau keadaannya berubah. */
const stateOf = (b: Build) => `${b.design}:${b.from ?? ''}:${b.done}`;
interface Site { build: Build; key: string; root: THREE.Group; parts: Part[]; piles: THREE.Group[]; colliders: Collider[]; terrace?: (typeof terraces)[number]; phase: number }

const START_WORK = 7, END_WORK = 17;
const FAR = { x0: 900, x1: 901, z0: 900, z1: 901, h: 0 };
const turnTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);

/** Pekerjaan tiap tukang di tiap tahap. Titiknya memakai koordinat muka bangunan. */
function tasks(phase: number, who: number, L: number, floors: number): Task[] {
  const e = L / 2, pile = { side: -e + 0.9, out: 2.9 }, mix: Task = { side: -e + 2.9, out: 2.9, clip: 'aduk', time: 9, turn: Math.PI };
  const carry = (side: number, out = 0.75): Task[] => [{ ...pile, clip: 'kerja', time: 1.6 }, { side, out, clip: 'diam', time: 1, carry: true }];
  if (phase === 0) return [[{ side: -e + 1, out: 0.6, clip: 'aduk', time: 6 }, { side: 0, out: 0.6, clip: 'aduk', time: 6 }, { side: e - 1, out: 0.6, clip: 'aduk', time: 6 }], [mix], carry(e - 1.6)][who] as Task[];
  if (phase === 1) return [[{ side: -e + 0.9, out: 0.55, clip: 'kerja', time: 7 }, { side: 0.9, out: 0.55, clip: 'kerja', time: 7 }], [mix, { side: e - 0.7, out: 0.55, clip: 'kerja', time: 7 }], [...carry(0.2), ...carry(e - 1.7)]][who] as Task[];
  const top = floors === 2 ? 6.35 : 3.1;
  if (phase === 2) return [[{ side: -e + 1.2, out: -0.6, y: top, clip: 'kerja', time: 8 }, { side: e - 1.2, out: -0.6, y: top, clip: 'kerja', time: 8 }], [{ side: 0.4, out: -0.6, y: top, clip: 'kerja', time: 9 }, { side: -0.8, out: -0.6, y: top, clip: 'kerja', time: 7 }], carry(e - 1)][who] as Task[];
  return [[{ side: -e + 0.8, out: 0.6, clip: 'kerja', time: 6 }, { side: -e + 2.8, out: 0.6, clip: 'kerja', time: 6 }], [{ side: e - 0.8, out: 0.6, clip: 'kerja', time: 6 }, { side: e - 2.8, out: 0.6, clip: 'kerja', time: 6 }], [...carry(0), mix]][who] as Task[];
}

/** Lahan ekspansi: papan, bangunan yang sedang tumbuh, tukang, dan truk material. */
export class Sites {
  /** Kabar untuk pemain, misalnya material datang. */
  onNews?: (text: string) => void;
  onStep?: Step;
  /** Pintu bertambah atau berkurang. */
  onDoors?: () => void;
  /** Kendaraan penyewa sedang jalan, jadi truk menunggu giliran masuk. `queued` berarti truknya sudah siap berangkat. */
  hold = false; queued = false;
  readonly truck: { group: THREE.Group; cargo: THREE.Object3D[]; pos: P; dir: number; speed: number; mode: 'jauh' | 'datang' | 'bongkar' | 'pulang'; way: P[]; phase: number; time: number };
  private marks: { root: THREE.Group; empty: THREE.Group; glow: THREE.Mesh; board: THREE.Group | null; boardFor: string; solid: Collider[]; solidFor: string }[] = [];
  private sites: Site[] = [];
  private crew: Man[] = [];
  private delivered = new Set<string>();
  private truckBox: Collider = { ...FAR };
  private plain = enhance(new THREE.MeshLambertMaterial({ vertexColors: true }));

  constructor(private scene: THREE.Scene, private mats: Mats, private colliders: Collider[]) {
    colliders.push(this.truckBox);
    for (const p of PLOTS) {
      const root = new THREE.Group(), empty = new THREE.Group(), b = new Builder();
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(p.x + (sx * p.w) / 2, 0, p.z + (sz * p.d) / 2, 0.35, 0.75, 0.35, '#c9c3b7');
      for (let i = -p.w / 2 + 0.6; i < p.w / 2; i += 1.2) for (const s of [-1, 1]) b.box(p.x + i, 0.05, p.z + (s * p.d) / 2, 0.7, 0.02, 0.1, '#f3eee1');
      for (let i = -p.d / 2 + 0.6; i < p.d / 2; i += 1.2) for (const s of [-1, 1]) b.box(p.x + (s * p.w) / 2, 0.05, p.z + i, 0.1, 0.02, 0.7, '#f3eee1');
      for (const m of b.meshes(mats).values()) empty.add(m);
      empty.add(this.board(p, ['Area Ekspansi', 'Klik untuk membangun'], '#234d36', 2));
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffc469', transparent: true, opacity: 0.38, depthWrite: false }));
      glow.position.set(p.x, 0.09, p.z); glow.visible = false;
      root.add(empty, glow); scene.add(root);
      this.marks.push({ root, empty, glow, board: null, boardFor: '', solid: [], solidFor: '-' });
    }
    this.truck = this.makeTruck();
  }

  private board(p: Plot, lines: string[], bg: string, out: number, side = 0): THREE.Group {
    const g = new THREE.Group(), b = new Builder();
    b.box(-1, 0, 0, 0.1, 1.2, 0.1, '#6b4a30').box(1, 0, 0, 0.1, 1.2, 0.1, '#6b4a30').box(0, 0.85, 0, 2.7, 1.05, 0.08, bg);
    const face = sign(lines, { w: 2.6, h: 1 }), back = sign(lines, { w: 2.6, h: 1 });
    face.position.set(0, 1.375, 0.05); back.position.set(0, 1.375, -0.05); back.rotation.y = Math.PI;
    g.add(b.mesh(this.plain), face, back);
    const q = at(p, side, out);
    g.position.set(q.x, 0, q.z); g.rotation.y = p.ry;
    return g;
  }

  // ---------- Bangunan ----------
  private open(build: Build): Site {
    const p = PLOTS[build.plot], rooms = PLOT_INFO[build.plot].rooms, root = new THREE.Group();
    root.position.set(p.fx, 0, p.fz); root.rotation.y = p.ry;
    const site: Site = { build, key: stateOf(build), root, parts: [], piles: [], colliders: solids(build.from ?? build.design, rooms, build.done || !!build.from).map((s) => toWorld(p, s)), phase: -1 };
    if (build.done) root.add(finished(this.mats, build.design, rooms));
    else {
      site.parts = construction(this.mats, build.design, rooms, build.from);
      for (const x of site.parts) root.add(x.object);
      site.piles = this.piles(rooms * 4);
      for (const x of site.piles) root.add(x);
      const b = new Builder(), L = rooms * 4;
      // Bak adukan semen dan tangga
      b.box(-L / 2 + 2.9, 0, 2.35, 1.3, 0.08, 0.9, '#8a6a48').box(-L / 2 + 2.9, 0.08, 2.35, 1, 0.12, 0.6, '#8d8b86');
      root.add(b.mesh(this.plain));
    }
    root.traverse((o) => { o.updateMatrix(); });
    this.scene.add(root);
    this.colliders.push(...site.colliders);
    const t = toWorld(p, [0, 0.95, rooms * 4, 1.9, 0]);
    if (build.done || build.from) { site.terrace = t; terraces.push(t); }
    return site;
  }
  /** Bangunan di lahan ekspansi untuk peta teduh, dan tandanya kalau ada bagian yang berubah. */
  get roofs() { return this.sites.map((s) => s.root); }
  get roofKey() { return this.sites.map((s) => `${s.build.plot}:${s.key}:${s.parts.filter((x) => x.object.visible).length}`).join(); }
  private shut(site: Site) {
    this.scene.remove(site.root);
    site.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    for (const c of site.colliders) this.colliders.splice(this.colliders.indexOf(c), 1);
    if (site.terrace && terraces.includes(site.terrace)) terraces.splice(terraces.indexOf(site.terrace), 1);
    this.sites.splice(this.sites.indexOf(site), 1);
  }
  private piles(L: number) {
    const x = -L / 2 + 0.9, z = 2.1;
    const make = (fill: (b: Builder) => void) => { const b = new Builder(); fill(b); const g = new THREE.Group(); g.add(b.mesh(this.plain)); return g; };
    const sacks = (b: Builder, n: number, dx = 0) => { for (let i = 0; i < n; i++) b.box(x + dx + (i % 2) * 0.5, Math.floor(i / 2) * 0.16, z, 0.46, 0.15, 0.72, i % 3 ? '#cfc9ba' : '#bdb6a5'); };
    return [
      make((b) => { b.add(new THREE.ConeGeometry(0.75, 0.6, 12).translate(x, 0.3, z), '#c9a86c'); sacks(b, 6, 0.85); for (let i = 0; i < 8; i++) b.add(new THREE.IcosahedronGeometry(0.17, 0).rotateY(i).translate(x - 0.3 + (i % 4) * 0.27, 0.12, z + 0.75 + Math.floor(i / 4) * 0.25), '#8b8780'); }),
      make((b) => { for (let r = 0; r < 5; r++) for (let i = 0; i < 5; i++) b.box(x - 0.45 + i * 0.24, r * 0.13, z, 0.22, 0.12, 0.8, ['#b5573a', '#a84f35', '#c26545'][(i + r) % 3]); sacks(b, 6, 0.95); }),
      make((b) => { for (let i = 0; i < 8; i++) b.box(x + 0.4, Math.floor(i / 4) * 0.12, z - 0.25 + (i % 4) * 0.16, 2.4, 0.1, 0.12, '#c69a63'); for (let i = 0; i < 6; i++) b.box(x - 0.2, 0.25 + i * 0.06, z + 0.1, 0.8, 0.05, 0.6, '#b1492d'); }),
      make((b) => { for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(0.15, 0.13, 0.32, 10).translate(x + (i % 3) * 0.36, 0.16 + Math.floor(i / 3) * 0.33, z), ['#f2efe6', '#4d8fb8', '#e9b13a'][i % 3]); b.box(x + 1.35, 0, z, 0.95, 1.9, 0.08, '#8a5a35', { rx: -0.16 }); for (let i = 0; i < 3; i++) b.box(x + 0.2, i * 0.13, z + 0.6, 0.6, 0.12, 0.6, '#ece6da'); }),
    ];
  }

  /** Papan proyek dengan nama desain. */
  private mark(i: number, build: Build | undefined, hover: number) {
    const m = this.marks[i], want = build && !build.done ? build.design : '', renov = !!build?.from;
    m.empty.visible = !build;
    m.glow.visible = hover === i && (!build || !build.done);
    // Patok dan papan lahan kosong, lalu papan proyek, adukan, dan tumpukan material selama dibangun.
    const p = PLOTS[i], L = PLOT_INFO[i].rooms * 4, pile = !!build && !build.done && !!this.sites.find((x) => x.build === build)?.piles.some((x) => x.visible), key = !build ? 'kosong' : build.done ? 'jadi' : `bangun${pile}`;
    if (m.solidFor !== key) {
      m.solidFor = key;
      const body = (s: [number, number, number, number, number]) => ({ ...toWorld(p, s), body: true });
      m.solid = swap(this.colliders, m.solid, !build ? [body([0, 2, 2.7, 0.14, 1.9]), ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => guard(p.x + (sx * p.w) / 2, p.z + (sz * p.d) / 2, 0.35, 0.35, 0.75)))]
        : build.done ? [] : [body([L / 2 - 1.5, 2.9, 2.7, 0.14, 1.9]), body([-L / 2 + 2.9, 2.35, 1.3, 0.9, 0.3]), ...(pile ? [body([-L / 2 + 1.25, 2.2, 2.2, 1.2, 0.7])] : [])]);
    }
    if (m.boardFor === want) return;
    if (m.board) m.root.remove(m.board);
    m.boardFor = want;
    m.board = want ? this.board(PLOTS[i], [renov ? 'Sedang direnovasi' : 'Sedang dibangun', DESIGNS[want].name], '#b8581c', 2.9, PLOT_INFO[i].rooms * 2 - 1.5) : null;
    if (m.board) m.root.add(m.board);
  }

  /** `now` hari ditambah jam, `hour` jam yang terlihat, `lively` false saat waktu dipercepat atau di layar judul. */
  update(dt: number, s: GameState, now: number, hour: number, player: P, lively: boolean, hover: number, gap: (x: number, z: number, d: number) => number) {
    let changed = false;
    for (const site of [...this.sites]) {
      const b = s.builds.find((x) => x === site.build);
      if (!b || site.key !== stateOf(b)) { this.shut(site); changed = true; }
    }
    for (const b of s.builds) if (!this.sites.some((x) => x.build === b)) { this.sites.push(this.open(b)); changed = true; }
    if (changed) {
      doorSpots.length = 0;
      for (const b of s.builds) if (b.done || b.from) doorSpots.push(...spotsOn(b.plot, b.from ?? b.design, PLOT_INFO[b.plot].rooms, b.doors.map((id) => s.doors.find((d) => d.id === id)!)));
      this.onDoors?.();
    }
    PLOTS.forEach((_, i) => this.mark(i, s.builds.find((b) => b.plot === i), hover));

    const b = activeBuild(s), site = b && this.sites.find((x) => x.build === b);
    if (!b || !site) { this.queued = false; this.send(false, dt, null, player, now, hour); this.parkTruck(); return changed; }
    const p = progress(b, now), phase = phaseAt(p);
    for (const x of site.parts) { const on = p >= x.from && p < x.to; if (x.object.visible !== on) { x.object.visible = on; changed = true; } }
    // Di hari pertama mereka lembur sebentar, supaya proyek yang dimulai sore langsung kelihatan jalan.
    const work = hour >= START_WORK && hour < (Math.floor(b.start) === s.day ? END_WORK + 2 : END_WORK), key = `${b.plot}:${b.start}:${phase}`;
    if (!lively || !work) { if (!lively) this.parkTruck(); if (this.truck.mode === 'jauh') this.delivered.add(key); }
    this.queued = lively && work && !this.delivered.has(key) && this.truck.mode === 'jauh';
    if (this.queued && !this.hold) { this.queued = false; this.delivered.add(key); this.dispatch(b, phase); }
    site.piles.forEach((x, i) => { x.visible = i === phase && !(this.truck.phase === i && this.truck.mode === 'datang'); });
    this.send(work, dt, b, player, now, hour, lively);
    if (this.truck.mode !== 'jauh') this.drive(dt, b, player, gap);
    return changed;
  }

  // ---------- Tukang ----------
  private make(i: number, start: P): Man {
    const ch = makeCharacter(CREW[i]);
    lampLit(ch, 2);
    const bone = (n: string) => ch.skeleton.bones.find((x) => x.name === n)!, part = (fill: (b: Builder) => void) => { const b = new Builder(); fill(b); const m = b.mesh(this.plain); m.matrixAutoUpdate = true; return m; };
    const load = part((b) => b.box(0, -0.12, 0, 0.3, 0.24, 0.66, '#d6cfbd')), hammer = part((b) => b.box(0, -0.02, 0.1, 0.035, 0.035, 0.34, '#8a5a34').box(0, -0.06, 0.27, 0.06, 0.13, 0.06, '#5b6168')), hoe = part((b) => b.box(0, -0.02, 0.35, 0.04, 0.04, 1.25, '#8a5a34').box(0, -0.12, 0.98, 0.24, 0.2, 0.03, '#5b6168'));
    load.position.set(-0.2, 0.42, 0); bone('chest').add(load);
    hammer.position.set(0, -0.09, 0); bone('tangan_R').add(hammer);
    hoe.position.set(0, -0.09, 0); hoe.rotation.x = 0.75; bone('tangan_R').add(hoe);
    this.scene.add(ch.root);
    return { ch, pos: new THREE.Vector3(start.x, 0, start.z), facing: Math.PI, speed: 0, task: 0, wait: 0, load, hammer, hoe, stride: 0, here: true };
  }
  /** Berjalan ke satu titik. Di dalam lahan mereka bebas lewat bangunan yang belum jadi. */
  private walk(m: Man, to: P & { y?: number }, dt: number, pace: number, free: boolean): boolean {
    const left = Math.hypot(to.x - m.pos.x, to.z - m.pos.z), rise = (to.y ?? height(to.z, to.x)) - m.pos.y;
    if (left < 0.12 && Math.abs(rise) < 0.05) { m.speed = 0; return true; }
    const next = free ? to : via(m.pos, to), dir = Math.atan2(next.x - m.pos.x, next.z - m.pos.z), climb = Math.abs(rise) > 0.6;
    // Naik dan turun tangga bambu dulu, baru melangkah.
    if (climb && (left < 0.9 || rise < 0)) { m.pos.y += Math.sign(rise) * Math.min(Math.abs(rise), dt * 1.3); m.speed = 0.6; return false; }
    m.speed = Math.min(pace, left / Math.max(dt, 1e-3));
    m.pos.x += Math.sin(dir) * m.speed * dt; m.pos.z += Math.cos(dir) * m.speed * dt;
    if (!climb) m.pos.y += rise * Math.min(1, dt * 12);
    if (!free) pushOut(m.pos, this.colliders, 0.3);
    m.facing = turnTo(m.facing, dir, dt * 9);
    return false;
  }
  private send(work: boolean, dt: number, b: Build | null, player: P, now: number, hour: number, lively = false) {
    const plot = b && PLOTS[b.plot], fresh = b && now - b.start < 0.25;
    // Satu tukang per frame, supaya tidak tersendat.
    if (work && b && plot && this.crew.length < 3) {
      const i = this.crew.length, first = tasks(phaseAt(progress(b, now)), i, PLOT_INFO[b.plot].rooms * 4, DESIGNS[b.design].floors)[0];
      const gate = { x: IN_X - 0.8 + i * 0.8, z: 22.8 + i * 0.4 };
      this.crew.push(this.make(i, lively && (fresh || hour < START_WORK + 0.4) ? gate : at(plot, first.side, first.out)));
    }
    this.crew.forEach((m, i) => {
      if (!b || !plot || !work) {
        // Pulang lewat gerbang di akhir hari.
        if (m.here && (!lively && b ? true : this.walk(m, { x: IN_X, z: 22.8 }, dt, 1.9, false))) m.here = false;
        if (Math.hypot(m.pos.x - IN_X, m.pos.z - 22.8) < 1) m.here = false;
        m.load.visible = m.hammer.visible = m.hoe.visible = false;
        this.pose(m, m.speed > 0.3 ? 'jalan' : 'diam', dt);
        return;
      }
      if (!m.here) { m.here = true; m.task = 0; m.wait = 0; const q = lively ? { x: IN_X - 0.8 + i * 0.8, z: 22.8 } : at(plot, 0, 1); m.pos.set(q.x, 0, q.z); }
      const list = tasks(phaseAt(progress(b, now)), i, PLOT_INFO[b.plot].rooms * 4, DESIGNS[b.design].floors), t = list[m.task % list.length];
      const goal = { ...at(plot, t.side, t.out), y: t.y }, near = Math.abs(m.pos.x - plot.x) < plot.w / 2 + 1.2 && Math.abs(m.pos.z - plot.z) < plot.d / 2 + 1.2;
      m.load.visible = !!t.carry; m.hammer.visible = false; m.hoe.visible = false;
      if (m.wait > 0) {
        m.wait -= dt;
        // Menoleh sebentar kalau Pak Juned mendekat, lalu kerja lagi.
        m.facing = turnTo(m.facing, plot.ry + (t.turn ?? 0) + Math.PI, dt * 7);
        m.hammer.visible = t.clip === 'kerja' && !t.carry && i < 2; m.hoe.visible = t.clip === 'aduk';
        this.pose(m, t.clip, dt);
        if (m.wait <= 0) m.task = (m.task + 1) % list.length;
      } else {
        const crowded = !t.y && Math.hypot(player.x - m.pos.x - Math.sin(m.facing) * 0.8, player.z - m.pos.z - Math.cos(m.facing) * 0.8) < 0.7;
        if (crowded && near) { m.speed = 0; this.pose(m, 'diam', dt); }
        else if (this.walk(m, goal, dt, t.carry ? 1.25 : 1.7, near)) m.wait = t.time;
        else this.pose(m, m.speed > 0.3 ? (t.carry ? 'angkut' : 'jalan') : 'diam', dt);
      }
    });
  }
  private pose(m: Man, clip: ClipName, dt: number) {
    m.ch.root.visible = m.here;
    if (!m.here) return;
    m.ch.play(clip, 0.25);
    if (clip === 'jalan' || clip === 'angkut') {
      m.ch.speed(m.speed / 1.8);
      const was = Math.floor(m.stride); m.stride += dt * m.speed;
      if (Math.floor(m.stride) !== was && m.pos.y < 0.5) this.onStep?.(m.pos.x, m.pos.y, m.pos.z, Math.sin(m.facing), Math.cos(m.facing), 1);
    }
    m.ch.update(dt);
    m.ch.root.position.copy(m.pos); m.ch.root.rotation.y = m.facing;
    plantFeet(m.ch, () => m.pos.y, 0, dt);
  }
  /** Untuk pengujian dan label. */
  get men() { return this.crew.filter((m) => m.here).map((m) => m.pos); }

  // ---------- Truk material ----------
  private driver: Man | null = null;
  private seat = new THREE.Vector3(0.95, 0.35, 0.36);
  private trips = 0;
  private makeTruck(): Sites['truck'] {
    const paintwork = enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 }));
    const group = new THREE.Group(), b = new Builder();
    b.box(-0.75, 0.55, 0, 2.5, 0.08, 1.6, '#3a4148').box(-0.75, 0.62, 0.78, 2.5, 0.36, 0.05, '#f0eee8').box(-0.75, 0.62, -0.78, 2.5, 0.36, 0.05, '#f0eee8').box(-1.98, 0.62, 0, 0.05, 0.36, 1.6, '#f0eee8').box(0, 0.4, 0, 3.8, 0.16, 0.9, '#2a2e33')
      .box(1.98, 0.42, 0, 0.08, 0.18, 1.5, '#2a2e33').box(1.96, 0.72, 0.55, 0.06, 0.16, 0.26, '#fff6df').box(1.96, 0.72, -0.55, 0.06, 0.16, 0.26, '#fff6df').box(-2, 0.5, 0.6, 0.04, 0.12, 0.2, '#c8281f').box(-2, 0.5, -0.6, 0.04, 0.12, 0.2, '#c8281f')
      .box(1.22, 1.22, 0.79, 0.62, 0.42, 0.02, '#26323b').box(1.22, 1.22, -0.79, 0.62, 0.42, 0.02, '#26323b').box(1.78, 1.18, 0, 0.05, 0.46, 1.36, '#26323b', { rz: 0.32 });
    const body = b.mesh(paintwork);
    const add = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, paintwork); m.castShadow = true; group.add(m); };
    group.add(body); add(hull([[0.58, 0.5], [1.92, 0.5], [1.94, 1.02], [1.64, 1.72], [0.6, 1.76]], 1.58, 0.06, '#2f6eae'));
    for (const g of [...wheels(1.25, 0.72, 0.33)]) add(g);
    for (const s of [1, -1]) { const t = sign(['TB Maju Jaya'], { w: 1.7, h: 0.3, fg: '#1f4f8a' }); t.position.set(-0.75, 0.8, s * 0.812); if (s < 0) t.rotation.y = Math.PI; group.add(t); }
    const cargo = [
      (x: Builder) => { x.box(-1.2, 0.64, 0, 1.4, 0.34, 1.4, '#c9a86c'); for (let i = 0; i < 6; i++) x.box(0.05, 0.64 + Math.floor(i / 2) * 0.16, -0.36 + (i % 2) * 0.72, 0.46, 0.15, 0.68, '#cfc9ba'); },
      (x: Builder) => { for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) x.box(-1.7 + i * 0.25, 0.64 + r * 0.13, 0, 0.23, 0.12, 1.35, ['#b5573a', '#a84f35', '#c26545'][(i + r) % 3]); for (let i = 0; i < 4; i++) x.box(0.1, 0.64 + Math.floor(i / 2) * 0.16, -0.36 + (i % 2) * 0.72, 0.5, 0.15, 0.68, '#cfc9ba'); },
      (x: Builder) => { for (let i = 0; i < 10; i++) x.box(-0.8, 0.64 + Math.floor(i / 5) * 0.12, -0.5 + (i % 5) * 0.16, 2.9, 0.1, 0.12, '#c69a63'); for (let i = 0; i < 6; i++) x.box(-1.2, 0.64 + i * 0.06, 0.5, 0.8, 0.05, 0.5, '#b1492d'); },
      (x: Builder) => { for (let i = 0; i < 8; i++) x.add(new THREE.CylinderGeometry(0.15, 0.13, 0.32, 10).translate(-1.7 + (i % 4) * 0.36, 0.8, -0.4 + Math.floor(i / 4) * 0.4), ['#f2efe6', '#4d8fb8', '#e9b13a'][i % 3]); x.box(-0.05, 0.64, 0.1, 0.95, 0.12, 1.4, '#8a5a35').box(-0.9, 0.64, 0.5, 0.7, 0.3, 0.5, '#ece6da'); },
    ].map((fill) => { const x = new Builder(); fill(x); const m = x.mesh(this.plain); group.add(m); return m; });
    group.visible = false;
    this.scene.add(group);
    return { group, cargo, pos: { x: 0, z: 0 }, dir: 0, speed: 0, mode: 'jauh', way: [], phase: 0, time: 0 };
  }
  private parkTruck() {
    const t = this.truck;
    if (t.mode === 'jauh') return;
    t.mode = 'jauh'; t.group.visible = false;
    if (this.driver) this.driver.ch.root.visible = false;
    Object.assign(this.truckBox, FAR);
  }
  private dispatch(b: Build, phase: number) {
    const t = this.truck;
    this.driver ??= this.make(3, { x: 0, z: 0 });
    const road = PLOTS[b.plot].road.map(([x, z]) => ({ x, z }));
    Object.assign(t, { mode: 'datang', phase, time: 0, speed: 6, dir: 0, pos: { x: -62, z: 25.15 }, way: [{ x: IN_X - 1.7, z: 25.15 }, { x: IN_X, z: 22.4 }, { x: IN_X, z: 17 }, ...road] });
    this.trips = 0;
    this.onNews?.(`Truk toko bangunan di jalan, membawa ${PHASES[phase].load.toLowerCase()}.`);
  }
  private drive(dt: number, b: Build, player: P, gap: (x: number, z: number, d: number) => number) {
    const t = this.truck, d = this.driver!, plot = PLOTS[b.plot];
    t.time += dt;
    const carrying = t.mode === 'bongkar';
    if (!carrying) {
      const to = t.way[0], left = Math.hypot(to.x - t.pos.x, to.z - t.pos.z), want = Math.atan2(-(to.z - t.pos.z), to.x - t.pos.x);
      const ahead = (player.x - t.pos.x) * Math.cos(want) - (player.z - t.pos.z) * Math.sin(want), beside = Math.abs((player.x - t.pos.x) * Math.sin(want) + (player.z - t.pos.z) * Math.cos(want));
      const street = t.pos.z > 24.3, room = Math.min(ahead > 0 && beside < 1.3 ? ahead - 3.2 : 99, street ? gap(t.pos.x, t.pos.z, 1) - 3.2 : 99), bend = Math.abs(Math.atan2(Math.sin(want - t.dir), Math.cos(want - t.dir)));
      const last = t.way.length === 1 && t.mode === 'datang';
      const target = Math.min(street ? 7 : 3, Math.max(0, room), last ? Math.max(0.7, left) : 9) * (bend > 0.5 ? 0.45 : 1);
      t.speed += THREE.MathUtils.clamp(target - t.speed, -12 * dt, 3 * dt);
      t.dir = turnTo(t.dir, want, dt * 2.2 * Math.max(0.35, Math.min(1, t.speed / 1.5)));
      t.pos.x += Math.cos(want) * t.speed * dt; t.pos.z -= Math.sin(want) * t.speed * dt;
      if (left < 0.35 + t.speed * dt) t.way.shift();
      if (!t.way.length) {
        if (t.mode === 'datang') { t.mode = 'bongkar'; t.speed = 0; d.pos.set(t.pos.x + 0.9, 0, t.pos.z); d.task = 0; d.wait = 0.6; this.onNews?.(`Material tiba: ${PHASES[t.phase].load.toLowerCase()}.`); }
        else return this.parkTruck();
      }
    } else {
      // Tiga kali bolak-balik memanggul barang dari bak truk ke tumpukan.
      const pile = at(plot, -PLOT_INFO[b.plot].rooms * 2 + 0.9, 3.35), back = { x: t.pos.x - Math.cos(t.dir) * 2.5, z: t.pos.z + Math.sin(t.dir) * 2.5 }, full = d.task % 2 === 1;
      d.here = true; d.load.visible = full;
      if (d.wait > 0) { d.wait -= dt; this.pose(d, 'kerja', dt); if (d.wait <= 0) d.task++; }
      else if (this.walk(d, full ? pile : back, dt, full ? 1.3 : 1.8, false)) { d.wait = 1.3; if (full && ++this.trips >= 3) this.goHome(); }
      else this.pose(d, full ? 'angkut' : 'jalan', dt);
    }
    t.group.visible = true;
    t.group.position.set(t.pos.x, t.pos.z > 24 && t.pos.z < 33 ? -0.06 : 0.02, t.pos.z); t.group.rotation.y = t.dir;
    t.cargo.forEach((c, i) => { c.visible = i === t.phase && t.mode !== 'pulang'; });
    d.hammer.visible = d.hoe.visible = false;
    if (t.mode !== 'bongkar') {
      const q = this.seat.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), t.dir);
      d.here = true; d.load.visible = false; d.pos.set(t.pos.x + q.x, q.y - 0.2, t.pos.z + q.z); d.facing = t.dir + Math.PI / 2; d.speed = 0;
      this.pose(d, 'duduk', dt);
    }
    const c = Math.abs(Math.cos(t.dir)), s = Math.abs(Math.sin(t.dir)), hx = c * 2 + s * 0.8, hz = s * 2 + c * 0.8;
    Object.assign(this.truckBox, { x0: t.pos.x - hx, x1: t.pos.x + hx, z0: t.pos.z - hz, z1: t.pos.z + hz, h: 1.7 });
  }
  private goHome() {
    const t = this.truck;
    t.mode = 'pulang'; t.time = 0;
    // Maju terus mengikuti jalur satu arah: memutar di belakang lalu keluar di kanan.
    t.way = [{ x: IN_X, z: BACK_Z + 4.2 }, { x: IN_X + 4.2, z: BACK_Z }, { x: OUT_X - 2.2, z: BACK_Z }, { x: OUT_X, z: BACK_Z + 2.4 }, { x: OUT_X, z: 17 }, { x: OUT_X, z: 22.4 }, { x: OUT_X + 3, z: 25.15 }, { x: 62, z: 25.15 }];
  }
}
