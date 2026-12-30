import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder, bike, boxGeo, paint } from './build';
import { GATE_X, STREET, at, doorSpots } from './layout';
import { Cats, People, type Act, type Body, type Person, type Prop } from './people';
import type { Splash } from './splash';
import { LAMP_2700K, U, enhance } from './materials';

// Dokumen meminta 40 orang bergerak di dekat pemain; sekarang 64, 100 sosok sederhana di kejauhan, 20 kendaraan.
export const NEAR = 72, FAR = 80, VEHICLES = 20;
const SPAN = 92;

type Loop = 'wrap' | 'pingpong' | 'ring' | 'stand' | 'sit' | 'once';
interface Walker { path: [number, number][]; loop: Loop; seg: number; t: number; dir: 1 | -1; speed: number; x: number; z: number; rot: number; /** Bergeser untuk menghindar. */ ox: number; oz: number; act: Act; me: Person; hours?: [number, number][]; dry?: boolean; shown: boolean; stride: number; cart?: number; seat?: number; wait: number; pause: boolean }
interface Far { x: number; z: number; v: number; me: Person }
interface Vehicle { kind: number; slot: number; x: number; z: number; dir: 1 | -1; v: number; max: number; len: number; active: boolean }

const SHIRTS = ['#a2473a', '#41658c', '#c09542', '#557a57', '#d8d2c4', '#6f5480', '#39434d', '#b5774a', '#5f8f92', '#a45c72', '#7c8288', '#8a6a4a', '#c8bfae', '#2f4f46'];
const TROUSERS = ['#2b333f', '#54473a', '#6d7075', '#23272e', '#3f4a5c', '#7a6a55'], SCARVES = ['#cfc3ae', '#5d6f7c', '#a58a94', '#3f4a45', '#8c7a5c', '#d9d5cc', '#4d3f55'];
const PAINTS = ['#9c342b', '#dcdad3', '#39424e', '#2f5a88', '#8d9599', '#b98a34'];

export const wheel = (x: number, z: number, r: number) => paint(new THREE.CylinderGeometry(r, r, 0.22, 10).rotateX(Math.PI / 2).translate(x, r, z), '#18181b');
/** Bodi kendaraan dari siluet samping, dengan tepi membulat. */
export const hull = (pts: [number, number][], width: number, bevel: number, color: string, z = 0) => {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1 });
  return paint(g.translate(0, 0, z - width / 2 + bevel), color);
};
export const wheels = (x: number, z: number, r: number) => [x, -x].flatMap((a) => [z, -z].flatMap((c) => [wheel(a, c, r), paint(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.24, 8).rotateX(Math.PI / 2).translate(a, r, c), '#a3a9ae')]));
const carGeo = () => mergeGeometries([
  hull([[-1.9, 0.42], [1.88, 0.42], [1.9, 0.78], [1.72, 0.92], [0.85, 1.02], [-1.72, 1.06], [-1.92, 0.92]], 1.68, 0.09, '#fff'),
  hull([[-1.5, 1.05], [0.78, 1.03], [0.16, 1.56], [-1.16, 1.58]], 1.46, 0.07, '#26323b'), hull([[-1.12, 1.56], [0.14, 1.54], [0.08, 1.64], [-1.05, 1.66]], 1.36, 0.05, '#fff'),
  boxGeo(-0.38, 1.3, 0.76, 0.08, 0.55, 0.04, '#fff'), boxGeo(-0.38, 1.3, -0.76, 0.08, 0.55, 0.04, '#fff'), boxGeo(1.93, 0.52, 0, 0.1, 0.16, 1.5, '#2a2c30'), boxGeo(-1.95, 0.52, 0, 0.1, 0.16, 1.5, '#2a2c30'),
  boxGeo(1.97, 0.5, 0, 0.02, 0.12, 0.5, '#e8e6d8'), boxGeo(0.72, 1.08, 0.88, 0.12, 0.12, 0.14, '#26323b'), boxGeo(0.72, 1.08, -0.88, 0.12, 0.12, 0.14, '#26323b'), ...wheels(1.2, 0.76, 0.33),
])!;
const angkotGeo = () => mergeGeometries([
  hull([[-1.85, 0.4], [1.8, 0.4], [1.86, 0.95], [1.5, 1.72], [1.3, 1.82], [-1.78, 1.86], [-1.88, 1.7]], 1.62, 0.09, '#fff'),
  boxGeo(-0.45, 1.38, 0, 2.3, 0.48, 1.66, '#26323b'), boxGeo(1.7, 1.33, 0, 0.1, 0.52, 1.38, '#26323b', { rz: 0.45 }), boxGeo(0, 0.82, 0, 3.6, 0.13, 1.65, '#e9c34a'), boxGeo(-0.5, 1.02, 0.83, 0.95, 1.2, 0.03, '#15191c'),
  boxGeo(1.3, 1.95, 0, 0.3, 0.2, 0.9, '#f4efe2'), boxGeo(1.88, 0.5, 0, 0.1, 0.18, 1.5, '#2a2c30'), ...wheels(1.15, 0.74, 0.32),
])!;
/** Motor yang sama dengan yang diparkir, diputar supaya menghadap +x. Pengendaranya orang sungguhan dari people.ts. */
const motorGeo = () => { const b = new Builder(); bike(b, 0, 0, '#ffffff'); return b.mesh(new THREE.Material()).geometry.rotateY(Math.PI / 2); };

/** Seberapa padat jalan pada jam tertentu, 0-1. */
export function rush(hour: number): number {
  if ((hour >= 6 && hour < 9) || (hour >= 16 && hour < 20)) return 1;
  if (hour >= 21 || hour < 4) return 0.3;
  return 0.65;
}

export class Crowd {
  /** Orang lain yang mungkin menyeberang, supaya kendaraan berhenti. */
  others: { x: number; z: number }[] = [];
  /** Truk material yang sedang di jalan. Kendaraan lain berhenti di belakangnya. */
  truck: { x: number; z: number } | null = null;
  /** Jarak ke kendaraan terdekat di depan, untuk truk material. */
  gapAhead(x: number, z: number, dir: number) { return Math.min(99, ...this.vehicles.filter((v) => v.active && Math.abs(v.z - z) < 1.5 && (v.x - x) * dir > 0).map((v) => Math.abs(v.x - x) - v.len / 2)); }
  private walkers: Walker[] = [];
  private far: Far[] = [];
  private vehicles: Vehicle[] = [];
  readonly people; private cats; private riders: Person[] = []; private home: Walker[] = []; private wasHome = new Map<number, boolean>();
  private lights; private carts: THREE.Object3D[] = []; private ball; private kinds;
  private o = new THREE.Object3D();
  private first = true;
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(scene: THREE.Scene, free: (p: { x: number; z: number }) => void) {
    const cloth = enhance(new THREE.MeshLambertMaterial({ vertexColors: true }), { tint: true });
    const metal = enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 }), { tint: true, wet: true });
    const inst = (g: THREE.BufferGeometry, n: number, mat: THREE.Material = cloth) => {
      const m = new THREE.InstancedMesh(g, mat, n);
      m.receiveShadow = m.castShadow = true;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      return m;
    };
    const c = new THREE.Color();
    this.people = new People(scene, 90); this.cats = new Cats(scene, free);
    this.ball = new THREE.Mesh(paint(new THREE.IcosahedronGeometry(0.13, 1), '#f2efe6'), cloth);
    scene.add(this.ball);
    for (const [c1, c2, name] of [['#2f7fb8', '#f4d06a', 'bakso'], ['#7a4b2b', '#e8dcc0', 'kopi']] as const) {
      const b = new Builder();
      b.box(0, 0.45, 0, 0.75, 0.7, 1.3, c1).box(0, 1.15, 0, 0.8, 0.05, 1.4, '#d8d2c2').box(0, 1.2, 0.35, 0.6, 0.5, 0.5, '#a9c3cc').box(0, 2.05, 0, 1.1, 0.08, 1.7, c2).box(0, 0.62, 0.66, 0.5, 0.3, 0.02, c2);
      for (const x of [-0.35, 0.35]) for (const z of [-0.6, 0.6]) b.box(x, 1.2, z, 0.04, 0.88, 0.04, '#6d472c');
      for (const x of [-0.42, 0.42]) b.add(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 12).rotateZ(Math.PI / 2).translate(x, 0.32, 0), '#1d1d20').box(x * 0.8, 0.85, -0.95, 0.04, 0.05, 0.7, '#6d472c');
      if (name === 'bakso') b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 12).translate(0, 1.36, -0.3), '#b9c0c4');
      const g = new THREE.Group(); g.add(b.mesh(metal)); 
      scene.add(g); this.carts.push(g);
    }
    for (let i = 0; i < NEAR; i++) this.walkers.push(this.makeWalker(i));
    for (let i = 0; i < 3; i++) { const w = this.walker(i + 200, { path: [[0, 0]], loop: 'once' }); w.shown = false; this.home.push(w); }
    for (let i = 0; i < FAR; i++) {
      const side = i % 2 ? 1 : -1;
      this.far.push({ me: this.person(i * 3 + 7), x: side * (44 + Math.random() * 48), z: i % 4 < 2 ? 21.2 + Math.random() * 1.8 : 33.7 + Math.random() * 2, v: (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 0.4) });
    }

    // Sepuluh motor, enam mobil, empat angkot. Tiap arah punya lajur motor dan lajur mobil.
    const counts = [6, 4, 10];
    for (let i = 0; i < 10; i++) { const p = this.person(i * 5 + 3, 'pengendara'); p.act = 'naik'; p.head.set(PAINTS[(i * 3) % 6]); this.riders.push(p); }
    this.kinds = [carGeo(), angkotGeo(), motorGeo()].map((g, k) => inst(g, counts[k], metal));
    // Lampu depan dan belakang, cukup terang untuk memicu bloom dan memantul di aspal basah.
    const lens = (front: boolean, zs: number[], x: number, y: number) => zs.map((z) => paint(new THREE.SphereGeometry(0.1, 7, 5).scale(0.4, 0.8, 1).translate(x, y, z), front ? new THREE.Color(LAMP_2700K).lerp(new THREE.Color('#fff'), 0.3) : new THREE.Color('#ff1a0c')));
    this.lights = [[1.93, -1.95, 0.76, 0.55], [1.87, -1.9, 0.76, 0.6], [0.52, -0.9, 0.92, 0]].map(([f, b, y, z], k) => inst(mergeGeometries([...lens(true, z ? [z, -z] : [0], f, y), ...lens(false, z ? [z, -z] : [0], b, y)])!, counts[k], new THREE.MeshBasicMaterial({ vertexColors: true })));
    counts.forEach((n, kind) => {
      for (let i = 0; i < n; i++) {
        const dir = i % 2 ? 1 : -1;
        const z = kind === 2 ? (dir > 0 ? 24.95 : 32.05) : dir > 0 ? 26.9 : 30.1;
        const spacing = kind === 2 ? 36 : 37;
        const offset = kind === 1 ? 18 : 0;
        this.kinds[kind].setColorAt(i, c.set(kind === 1 ? '#2c6f8c' : PAINTS[(i * 5 + kind) % PAINTS.length]));
        this.vehicles.push({ kind, slot: i, x: -SPAN + offset + Math.floor(i / 2) * spacing + (dir > 0 ? 0 : 9), z, dir, v: 4, max: [7, 6, 8.5][kind] * (0.9 + Math.random() * 0.2), len: kind === 2 ? 1.9 : 4, active: true });
      }
    });
  }

  private person(i: number, body?: Body): Person {
    const r = (k: number) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }, pick = (a: string[], k: number) => new THREE.Color(a[Math.floor(r(k) * a.length)]).multiplyScalar(0.9 + r(k + 9) * 0.2);
    const b = body ?? (['bapak', 'hijab', 'pemuda', 'mbak', 'hijab', 'pemuda', 'sarung'] as Body[])[Math.floor(r(1) * 7)];
    return { body: b, act: 'jalan', phase: r(2), x: 0, y: 0, z: 0, rot: 0, scale: (b === 'hijab' || b === 'mbak' ? 0.89 : 0.95) + r(3) * 0.09, shirt: pick(SHIRTS, 4), bottom: b === 'sarung' ? pick(['#5a4436', '#3d4c5c', '#5c3f4a', '#3f5444'], 5) : pick(TROUSERS, 5), head: pick(SCARVES, 6), tone: 0.78 + r(7) * 0.5, propColor: pick(SHIRTS, 8), visible: true };
  }
  private walker(i: number, o: Partial<Walker> & { path: [number, number][]; loop: Loop; body?: Body; scale?: number; prop?: Prop }): Walker {
    const me = this.person(i, o.body);
    if (o.scale) me.scale = o.scale;
    me.prop = o.prop;
    return { seg: 0, t: Math.random(), dir: i % 2 ? 1 : -1, speed: 1.05 + Math.random() * 0.4, x: o.path[0][0], z: o.path[0][1], rot: 0, ox: 0, oz: 0, act: 'jalan', shown: true, stride: 0, wait: 0, pause: false, ...o, me };
  }
  /** Siapa melakukan apa. Jam kegiatan dalam pasangan mulai dan selesai. */
  private makeWalker(i: number): Walker {
    const W = this.walker.bind(this, i);
    if (i < 22) { const z = i % 2 ? 22.4 + Math.random() * 0.9 : 33.7 + Math.random() * 1.6; return W({ dir: i % 4 < 2 ? 1 : -1, path: [[-46, z], [46, z]], loop: 'wrap', ...(i % 5 === 2 ? { act: 'bawa', prop: 'belanja' } : {}) }); }
    if (i < 24) return W({ path: [[-8.4, 34.6], [-8.4, 22.6], [-8.4, 10], [-6.2, -9.5], [7.6, -11.5], [8, 11]], loop: 'pingpong', pause: true });
    if (i < 29) return W({ path: [[-6 - (i % 3) * 0.8, 17], [-6 - (i % 3) * 0.8, -11], [7.4 + (i % 2), -11.6], [7.4 + (i % 2), 11]], loop: 'pingpong', pause: true });
    // Anak-anak mengejar bola sepulang sekolah dan sore hari
    if (i < 34) return W({ t: (i - 29) / 5, dir: 1, speed: 2.3 + (i % 3) * 0.12, scale: 0.6 + (i % 3) * 0.06, body: i % 2 ? 'pemuda' : 'mbak', act: 'lari', path: [[2.6, 0.2], [5.4, 0.2], [6, 4.6], [-3, 4.6], [-3, -1.6], [1.8, -1.6]], loop: 'ring', seg: i - 29, hours: [[8, 11], [15, 18.4]], dry: true });
    // Pembeli di warung, dan yang nongkrong di bangku plastik
    if (i < 37) return W({ path: [[[-17.3, 23.05], [-15.6, 23.15], [-14.5, 22.95]][i - 34] as [number, number]], loop: 'stand', rot: Math.PI + (i - 35) * 0.25, act: i === 35 ? 'diam' : 'bicara', hours: [[6, 21.5]], ...(i === 36 ? { body: 'hijab', prop: 'belanja', act: 'bawa' } : {}) });
    if (i < 39) return W({ path: [[[-11.7, 22], [-12.4, 22.3]][i - 37] as [number, number]], loop: 'sit', seat: 0.42, rot: i === 37 ? -0.5 : 0.7, act: 'duduk', body: i === 37 ? 'bapak' : 'sarung', hours: [[7, 11], [15.5, 23]] });
    // Penjual keliling mendorong gerobak
    if (i < 42) return W({ scale: 1, speed: 0.62, act: 'dorong', body: 'bapak', cart: i - 40 < 0 ? undefined : i - 40, path: i === 39 ? [[-44, 34.9], [44, 34.9]] : i === 40 ? [[-34, 34.4], [30, 34.4]] : [[-6.3, 15.5], [-6.3, -10.4], [6.8, -10.4]], loop: 'pingpong', ...(i === 39 ? { act: 'jalan' as Act, speed: 1.1 } : {}) });
    if (i < 46) return W({ path: [[[-3.6, -9.4], [-2.8, -9.4], [9.2, 5.2], [9.2, 6]][i - 42] as [number, number]], loop: 'stand', rot: [Math.PI / 2, -Math.PI / 2, 0, Math.PI][i - 42], act: 'bicara', hours: [[7, 11.5], [15, 22]] });
    if (i < 50) return W({ path: [[-1.3 + ((i - 46) % 2) * 1.1, i < 48 ? -6.55 : -4.65]], loop: 'sit', seat: 0.38, rot: i < 48 ? 0 : Math.PI, act: 'duduk', hours: [[8, 12], [15.5, 22.5]] });
    // Menyapu halaman pagi dan sore, menyiram tanaman, dan penjual gorengan
    if (i < 53) return W({ speed: 0.16, act: 'sapu', prop: 'sapu', body: (['mbak', 'bapak', 'hijab'] as Body[])[i - 50], path: ([[[-4.9, 7], [-4.9, -1]], [[-5.2, 35.7], [-2.6, 35.7]], [[5.6, -13.4], [1.5, -13.4]]] as [number, number][][])[i - 50], loop: 'pingpong', hours: [[5.4, 9], [16, 18.2]], dry: true });
    if (i < 55) return W({ path: [[[-10.05, 2.1], [-4.45, 4.2]][i - 53] as [number, number]], loop: 'stand', rot: i === 53 ? -Math.PI / 2 : Math.PI, act: 'siram', prop: 'gembor', body: i === 53 ? 'sarung' : 'hijab', hours: [[6, 9], [16, 18.2]], dry: true });
    if (i === 55) return W({ path: [[2.9, 20.98]], loop: 'stand', rot: 0, act: 'bicara', body: 'bapak', hours: [[14, 22]] });
    if (i < 58) return W({ path: [[2.5 + (i - 56) * 0.75, 22.65]], loop: 'stand', rot: Math.PI + (i - 56) * 0.3, act: i === 56 ? 'diam' : 'bicara', hours: [[15, 21]] });
    if (i < 60) return W({ path: [[-16.4 - (i - 58) * 1.1, 36.0]], loop: 'stand', rot: (i - 58) * 2.2 + 0.6, act: 'bicara', body: 'sarung', hours: [[4.4, 6], [17.4, 19.8]] });
    const z = i % 2 ? 22.4 + Math.random() * 0.9 : 33.8 + Math.random() * 1.4;
    return W({ dir: i % 4 < 2 ? 1 : -1, path: [[-46, z], [46, z]], loop: 'wrap' });
  }

  /** Penyewa berangkat pagi dan pulang sore, lewat gang dan gerbang. */
  tenants(list: { id: number; home: boolean; leased: boolean; look: number }[]) {
    for (const d of list) {
      const was = this.wasHome.get(d.id); this.wasHome.set(d.id, d.home);
      if (was === undefined || was === d.home || !d.leased) continue;
      const w = this.home.find((x) => !x.shown), s = doorSpots.find((x) => x.id === d.id);
      if (!w || !s || s.y) continue;
      const out = at(s, 0, 0.7), step = at(s, 0, 2.6), far: [number, number] = [d.id % 2 ? 44 : -44, 22.8], via: [number, number][] = s.fx > 0 ? [[8, -11.4], [-6.8, -10.8]] : [];
      const path: [number, number][] = [[out.x, out.z], [step.x, step.z], ...via, [GATE_X + 0.5, 17.6], [GATE_X + 0.5, 22.6], far];
      Object.assign(w, { path: d.home ? path.reverse() : path, seg: 0, t: 0, dir: 1, shown: true, speed: 1.35, ox: 0, oz: 0 });
      Object.assign(w.me, this.person(d.look * 7 + d.id));
    }
  }

  /** Warga yang berjalan menepi dari pemain, calon penyewa, dan satu sama lain. */
  private dodge(w: Walker, i: number, player: { x: number; z: number }, dt: number) {
    let ax = 0, az = 0;
    const from = (x: number, z: number, r: number) => { const dx = w.x + w.ox - x, dz = w.z + w.oz - z, d = Math.hypot(dx, dz); if (d < r && d > 0.01) { const k = (r - d) / d; ax += dx * k; az += dz * k; } };
    from(player.x, player.z, 1.15);
    for (const o of this.others) from(o.x, o.z, 0.9);
    // Saat berpapasan masing-masing menepi ke kirinya sendiri.
    for (let k = 0; k < this.walkers.length; k++) { const o = this.walkers[k]; if (k === i || !o.shown || Math.abs(o.x - w.x) > 1.4 || Math.abs(o.z - w.z) > 1.4) continue; const dx = w.x - o.x, dz = w.z - o.z, d = Math.hypot(dx, dz); if (d < 1.2) { ax += Math.cos(w.rot) * (1.2 - d) * 0.5 + (d > 0.01 ? (dx / d) * (1.2 - d) * 0.3 : 0); az += -Math.sin(w.rot) * (1.2 - d) * 0.5; } }
    const l = Math.hypot(ax, az), k = l > 0.9 ? 0.9 / l : 1;
    w.ox = THREE.MathUtils.damp(w.ox, ax * k, 3.5, dt); w.oz = THREE.MathUtils.damp(w.oz, az * k, 3.5, dt);
  }

  update(dt: number, hour: number, player: { x: number; z: number }, height: (z: number, x?: number) => number, rain: number, water: Splash, eye: THREE.Vector3, detail: number) {
    const busy = rush(hour), o = this.o, crossing: number[] = [], people = Math.round(NEAR * (0.35 + 0.65 * busy)), draw: Person[] = [];
    if (player.z > STREET.z0 - 0.4 && player.z < STREET.z1 + 0.4 && Math.abs(player.x - GATE_X) < 2.4) crossing.push(player.z);
    for (const p of this.others) if (p.z > STREET.z0 + 0.3 && p.z < STREET.z1 - 0.3) crossing.push(p.z);

    [...this.walkers, ...this.home].forEach((w, i) => {
      const { me } = w;
      if (w.loop !== 'once') {
        // Malam hari sebagian orang sudah masuk rumah. Mereka hanya muncul dan hilang saat jauh dari pemain.
        const want = (w.hours ? w.hours.some(([a, b]) => hour >= a && hour < b) : i * 7 % NEAR < people) && !(w.dry && rain > 0.15);
        if (want !== w.shown && (Math.hypot(w.x - player.x, w.z - player.z) > 15 || this.first)) w.shown = want;
      }
      if (w.cart !== undefined) this.carts[w.cart].visible = w.shown;
      if (!w.shown) return;
      const still = w.loop === 'stand' || w.loop === 'sit';
      const covered = rain > 0.2 && i % 5 < 3 && !still && !w.cart && w.act !== 'dorong' && w.act !== 'lari', hurry = rain > 0.25 && !covered && !still && w.act === 'jalan' ? 1.8 : 1;
      if (w.wait > 0) w.wait -= dt; else this.moveWalker(w, dt * hurry);
      const moving = !still && w.wait <= 0;
      if (!still) this.dodge(w, i, player, dt);
      const x = w.x + w.ox, z = w.z + w.oz;
      if (z > STREET.z0 && z < STREET.z1) crossing.push(z);
      const act: Act = !moving && !still ? 'diam' : covered ? 'payung' : hurry > 1 ? 'lari' : w.act, len = this.people.length(act), before = Math.floor(me.phase * 2);
      // Langkah animasi mengikuti jarak yang ditempuh, supaya kakinya tidak meluncur.
      const reach = act === 'lari' ? 2.05 : act === 'dorong' ? 0.86 : 1.12;
      me.phase += moving && act !== 'sapu' ? (dt * w.speed * hurry) / (reach * me.scale) : dt / len;
      me.act = act;
      if (moving && Math.floor(me.phase * 2) !== before) { const side = before % 2 ? 1 : -1, s = Math.sin(me.rot), cs = Math.cos(me.rot); water.foot(x + s * 0.3 + cs * 0.1 * side, height(z, x), z + cs * 0.3 - s * 0.1 * side, s, cs, (act === 'lari' ? 1.5 : 0.9) * me.scale); }
      me.rot += Math.atan2(Math.sin(w.rot - me.rot), Math.cos(w.rot - me.rot)) * Math.min(1, dt * 7);
      if (this.first) me.rot = w.rot;
      me.x = x; me.z = z;
      const ground = w.seat !== undefined ? w.seat - 0.45 * me.scale + height(z, x) : height(z, x);
      me.y = this.first ? ground : THREE.MathUtils.damp(me.y, ground, 14, dt);
      me.visible = true;
      const own = me.prop; if (covered) me.prop = 'payung';
      draw.push(covered ? { ...me } : me); me.prop = own;
      if (w.cart !== undefined) {
        const g = this.carts[w.cart];
        g.position.set(x + Math.sin(me.rot) * 1.4, height(z, x), z + Math.cos(me.rot) * 1.4);
        g.rotation.y = me.rot;
      }
    });
    this.first = false;
    for (const f of this.far) {
      f.x += f.v * dt;
      const ax = Math.abs(f.x);
      if (ax < 47 || ax > SPAN) f.v = Math.sign(f.x) * (ax < 47 ? 1 : -1) * Math.abs(f.v);
      Object.assign(f.me, { x: f.x, y: 0.02, z: f.z, rot: f.v > 0 ? Math.PI / 2 : -Math.PI / 2, phase: f.me.phase + (dt * Math.abs(f.v)) / 1.12 });
      draw.push(f.me);
    }
    this.cats.update(dt, player, height, rain);

    // Bola plastik anak-anak, menggelinding di depan mereka.
    const kid = this.walkers[29];
    this.ball.visible = kid.shown;
    this.ball.position.set(kid.x + Math.sin(kid.me.rot) * 0.9, 0.15 + Math.abs(Math.sin(kid.me.phase * 3)) * 0.22, kid.z + Math.cos(kid.me.rot) * 0.9);
    this.ball.rotation.x += dt * 7;
    for (const m of this.lights) (m.material as THREE.MeshBasicMaterial).color.setScalar(0.5 + Math.max(U.uNight.value, rain * 0.6) * 5);

    o.scale.setScalar(1);

    const active = Math.round(VEHICLES * Math.min(1, 0.2 + busy * 0.85));
    const pace = (busy === 1 ? 0.55 : 1) * (1 - rain * 0.3);
    this.vehicles.forEach((v, i) => {
      const wanted = i * 7 % VEHICLES < active;
      if (!v.active) {
        if (wanted && !this.vehicles.some((u) => u !== v && u.active && u.z === v.z && Math.abs(u.x - v.x) < 9)) v.active = true;
        else { this.kinds[v.kind].setMatrixAt(v.slot, this.zero); this.lights[v.kind].setMatrixAt(v.slot, this.zero); return; }
      }
      let room = 60;
      for (const u of this.vehicles) {
        if (u === v || !u.active || u.z !== v.z) continue;
        const gap = (u.x - v.x) * v.dir;
        if (gap > 0) room = Math.min(room, gap - (u.len + v.len) / 2 - 1.2);
      }
      const toZebra = (GATE_X - v.x) * v.dir - 2.4 - v.len / 2;
      if (toZebra > -0.6 && crossing.some((z) => Math.abs(z - v.z) < 2.6)) room = Math.min(room, toZebra);
      const toPlayer = (player.x - v.x) * v.dir - v.len / 2 - 1;
      if (toPlayer > -1 && Math.abs(player.z - v.z) < 1.5) room = Math.min(room, toPlayer);
      if (this.truck && Math.abs(this.truck.z - v.z) < 1.8) { const gap = (this.truck.x - v.x) * v.dir - v.len / 2 - 3; if (gap > -4) room = Math.min(room, gap); }
      const target = Math.min(v.max * pace, Math.max(0, room * 1.1));
      v.v += THREE.MathUtils.clamp(target - v.v, -14 * dt, 3 * dt);
      const cell = Math.floor(v.x / 0.32);
      v.x += Math.max(0, v.v) * v.dir * dt;
      if (v.v > 0.8 && Math.floor(v.x / 0.32) !== cell) {
        const base = [1.2, 1.15, 0.64][v.kind];
        for (const f of [base, -base]) for (const side of v.kind === 2 ? [0] : [1, -1]) water.wheel(v.x + f, v.z + side * 0.76, v.dir, side, v.v);
      }
      if (v.x * v.dir > SPAN) { v.x = -SPAN * v.dir; v.active = false; }
      o.position.set(v.x, -0.06, v.z); o.rotation.set(0, v.dir > 0 ? 0 : Math.PI, 0); o.updateMatrix();
      // Kendaraan yang melintas tepat di depan kamera tidak digambar, supaya tidak menutupi layar.
      if (v.kind < 2 && Math.abs(v.x - eye.x) < 3.4 && Math.abs(v.z - eye.z) < 2.4 && eye.y < 3) { this.kinds[v.kind].setMatrixAt(v.slot, this.zero); this.lights[v.kind].setMatrixAt(v.slot, this.zero); return; }
      this.kinds[v.kind].setMatrixAt(v.slot, o.matrix); this.lights[v.kind].setMatrixAt(v.slot, o.matrix);
      if (v.kind === 2) { const p = this.riders[v.slot]; Object.assign(p, { x: v.x - 0.25 * v.dir, y: -0.06 - 0.03, z: v.z, rot: v.dir * Math.PI / 2, phase: p.phase + dt }); draw.push(p); }
    });
    for (const m of [...this.kinds, ...this.lights]) m.instanceMatrix.needsUpdate = true;
    this.people.update(draw, eye, 5 + detail * 10, 30 + detail * 75);
  }

  private moveWalker(w: Walker, dt: number) {
    if (w.loop === 'stand' || w.loop === 'sit') { [w.x, w.z] = w.path[0]; return; }
    const n = w.path.length;
    const at = (k: number) => w.path[((k % n) + n) % n];
    let from = at(w.seg), to = at(w.seg + 1);
    w.t += (w.dir * w.speed * dt) / Math.max(0.1, Math.hypot(to[0] - from[0], to[1] - from[1]));
    if (w.t > 1 || w.t < 0) {
      const last = w.loop === 'ring' ? Infinity : n - 2;
      if (w.loop === 'wrap') w.t = w.t > 1 ? 0 : 1;
      else {
        const next = w.seg + w.dir;
        if (next < 0 && w.loop === 'ring') w.seg = n - 1, w.t = 1;
        else if (next > last && w.loop === 'once') { w.shown = false; w.t = 1; }
        else if (next < 0 || next > last) { if (w.pause) w.wait = 3 + Math.random() * 8; w.t = THREE.MathUtils.clamp(w.t, 0, 1); w.dir = -w.dir as 1 | -1; }
        else { w.t = w.dir > 0 ? 0 : 1; w.seg = w.loop === 'ring' ? next % n : next; }
      }
      from = at(w.seg); to = at(w.seg + 1);
    }
    w.x = from[0] + (to[0] - from[0]) * w.t;
    w.z = from[1] + (to[1] - from[1]) * w.t;
    w.rot = Math.atan2((to[0] - from[0]) * w.dir, (to[1] - from[1]) * w.dir);
  }
}
