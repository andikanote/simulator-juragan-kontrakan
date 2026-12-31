import { FIELD } from './layout';
import { playHours, within, type Agent, type Life, type Run, type Smart } from './life';
import type { P } from './nav';

// Permainan anak kampung. Tiap permainan punya alat, peran, giliran, dan akhir yang jelas.
export interface Kid extends Agent { run: Run | null }
export type Game = 'bola' | 'petak umpet' | 'kejar-kejaran' | 'engklek' | 'kelereng';
export interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; on: boolean }
export interface Marble { x: number; z: number; vx: number; vz: number; on: boolean; shot: boolean }

export const GOAL = 0.85, MID = (FIELD.x0 + FIELD.x1) / 2, CENTER = (FIELD.z0 + FIELD.z1) / 2;
/** Lingkaran kelereng dan kotak engklek. Kotak ke-4 dan ke-7 berdampingan dua. */
export const RING = { x: -5.2, z: -9.6, r: 0.42 };
const CELL = 0.44;
export const HOPS: { x: number; z: number; pair: boolean }[] = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ x: -3.2, z: -9 - i * CELL, pair: i === 3 || i === 6 }));
/** Pemain petak umpet menghitung sambil menghadap tiang lampu. */
export const POST: P = { x: -2.2, z: -13 };
/** Tempat sembunyi: titik berdirinya, semuanya di luar jalur kendaraan. */
export const HIDES: P[] = [{ x: -4.8, z: -19.85 }, { x: -7, z: 1.25 }, { x: -5.95, z: 2.7 }, { x: -3, z: -0.25 }, { x: -5, z: -1.55 }, { x: -6.7, z: 4.8 }];

const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z), angle = (a: P, b: P) => Math.atan2(b.x - a.x, b.z - a.z);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
interface Player { kid: Kid; team: 0 | 1; keeper: boolean; role: 'kejar' | 'dukung' | 'kiper'; kick: { t: number; vx: number; vy: number; vz: number; hit: boolean } | null; rest: number }

export class Playground {
  game: Game | '' = ''; phase = 'sepi'; score: [number, number] = [0, 0];
  readonly ball: Ball = { x: MID, y: 0.11, z: CENTER, vx: 0, vy: 0, vz: 0, spin: 0, on: false };
  readonly marbles: Marble[] = Array.from({ length: 8 }, () => ({ x: 0, z: 0, vx: 0, vz: 0, on: false, shot: false }));
  /** Batu gacuk di kotak engklek. */ stone: P | null = null;
  /** Riwayat permainan yang selesai, dengan alasannya. */ readonly history: { game: Game; why: string }[] = [];
  /** Yang sedang jadi. */ it: Kid | null = null;
  /** Permainan berikutnya kalau ingin ditentukan, untuk menguji. */ next: Game | null = null;
  tags = 0; found = 0; turns = 0;
  private flow: Generator<void, void, number> | null = null;
  constructor(private life: Life, private field: Smart, private random: () => number) {}
  /** Lapangannya sedang dipakai bermain. */
  get busy() { return !!this.flow; }
  private get kids() { return this.life.kids; }

  update(dt: number) {
    const { life } = this, { hour, day, rain } = life.now, on = within(playHours(day), hour) && rain < 0.12;
    // Waktu bermain datang lagi sebelum semua sampai rumah: yang masih di jalan berbalik ke lapangan.
    if (this.flow && on && this.phase === 'pulang') { for (const k of this.kids) { this.life.finish(k, true); k.speed = 1.35; } this.flow = null; }
    if (!this.flow && on) this.flow = this.session();
    else if (this.flow && !on && this.phase !== 'pulang') { this.end(rain >= 0.12 ? 'hujan turun' : 'waktunya pulang'); this.phase = 'pulang'; this.flow = this.home(); }
    if (this.flow) for (const k of this.kids) k.clock += dt;
    if (this.flow?.next(dt).done) { this.flow = null; this.phase = 'sepi'; }
    this.roll(dt);
  }
  // ---------- Alur satu sore ----------
  private *session(): Generator<void, void, number> {
    const { life, kids } = this;
    this.phase = 'datang'; this.field.by.clear();
    kids.forEach((k, i) => { if (!k.shown) life.enter(k, { x: -6.9 + (i % 3) * 1.6, z: -8 - Math.floor(i / 3) * 1.8 }); k.energy = 0.75 + this.random() * 0.25; this.field.by.add(k.id); });
    let last: Game | '' = '', first = true;
    yield* this.all((k, i) => life.go(k, { x: MID - 1.6 + (i % 3) * 1.5, z: CENTER + 2.2 + Math.floor(i / 3) * 1.4 }, 0.3, 1.6), 60, 'berkumpul di lapangan');
    for (;;) {
      const fit = kids.filter((k) => k.shown).reduce((n, k) => n + k.energy, 0) / Math.max(1, kids.length);
      // Tenaga menentukan jenis permainannya: yang berlari hanya saat masih segar.
      const list: [Game, number][] = [['bola', fit > 0.5 ? 1.2 : 0], ['petak umpet', fit > 0.4 ? 0.9 : 0.1], ['kejar-kejaran', fit > 0.55 ? 0.8 : 0], ['engklek', 0.7], ['kelereng', fit < 0.5 ? 1.1 : 0.7]];
      const day = Math.floor(life.now.day), pick = first ? list[day % list.length] : list.map(([g, w]) => [g, g === last ? 0 : w * (0.5 + this.random())] as [Game, number]).sort((a, b) => b[1] - a[1])[0];
      first = false; this.game = last = this.next ?? pick[0]; this.next = null; this.phase = 'main'; this.score = [0, 0]; this.tags = this.found = this.turns = 0;
      for (const k of kids) Object.assign(k, { activity: this.game, goal: GOALS[this.game], until: ENDS[this.game], clock: 0, limit: 0, progress: 0, fail: '', target: this.field, lift: 0 });
      const why = yield* this.start(this.game);
      this.end(why); this.phase = 'istirahat';
      yield* this.rest_();
    }
  }
  private start(g: Game): Generator<void, string, number> { return g === 'bola' ? this.football() : g === 'petak umpet' ? this.hide() : g === 'kejar-kejaran' ? this.tag() : g === 'engklek' ? this.hopscotch() : this.marble(); }
  private end(why: string) {
    if (this.game) { this.history.push({ game: this.game, why }); if (this.history.length > 20) this.history.shift(); }
    this.game = ''; this.it = null; this.stone = null; this.ball.on = false; for (const m of this.marbles) m.on = false;
    for (const k of this.kids) { this.life.finish(k, true); k.tool = undefined; k.lift = 0; this.field.by.add(k.id); }
  }
  /** Minum, duduk di bangku, dan ngobrol sebelum permainan berikutnya. */
  private *rest_() {
    const { life } = this;
    const each = (k: Kid, i: number): Run => {
      const self = this;
      return (function* () {
        if (i % 2 === 0) return yield* life.relax(k, 6 + self.random() * 3);
        yield* life.go(k, { x: -6.6 + i * 0.8, z: -17.6 + (i % 4) * 0.35 }, 0.25);
        yield* life.face(k, angle(k, { x: -4.8, z: -18.4 }));
        k.tool = 'botol'; k.step = 'minum'; yield* life.once(k, 'minum', 3); k.tool = undefined; k.step = 'ngobrol';
        yield* life.wait(k, 2 + self.random() * 3, i % 4 === 1 ? 'bicara' : 'diam');
        return true;
      })();
    };
    for (const k of this.kids) Object.assign(k, { activity: 'istirahat', goal: 'Beristirahat setelah bermain', until: 'tenaganya pulih' });
    yield* this.all(each, 22, 'beristirahat');
    for (const k of this.kids) { k.energy = Math.min(1, k.energy + 0.3); life.finish(k, true); this.field.by.add(k.id); }
  }
  private *home() {
    for (const k of this.kids) Object.assign(k, { activity: 'pulang', goal: 'Pulang ke rumah', until: 'sampai di rumah' });
    const rain = this.life.now.rain > 0.12;
    yield* this.all((k, i) => { const { life } = this; return (function* () { if (dist(k, life.now.player) > 24) { k.shown = false; return true; } yield* life.wait(k, i * 0.5); k.speed = rain ? 2.3 : 1.7; yield* life.leave(k); k.speed = 1.35; return true; })(); }, 90, 'berjalan pulang');
    for (const k of this.kids) { k.shown = false; this.life.finish(k, true); }
    this.field.by.clear();
  }
  /** Jalankan satu kegiatan untuk tiap anak sampai semuanya selesai. */
  private *all(make: (k: Kid, i: number) => Run, limit: number, step: string): Generator<void, void, number> {
    const runs = this.kids.map((k, i) => { k.step = step; return make(k, i); }), done = runs.map(() => false);
    let dt = yield;
    for (let t = 0; t < limit && done.some((d) => !d); t += dt) { runs.forEach((r, i) => { if (!done[i]) done[i] = !!r.next(dt).done; else { this.life.rest(this.kids[i]); this.kids[i].phase += dt / 3; } }); dt = yield; }
    for (const k of this.kids) if (k.seat !== undefined) { k.seat = undefined; k.z += 0.45; }
  }
  /** Diam di tempat sambil melihat sesuatu. */
  private watch(k: Kid, at: P, dt: number, act: Kid['act'] = 'diam') { k.act = act; k.phase += dt / this.life.world.length(act); this.life.turn(k, angle(k, at), dt, 5); }
  /** Lari ke satu titik, atau berhenti dan melihat `look` kalau sudah dekat. */
  private run(k: Kid, to: P, speed: number, look: P, dt: number, near = 0.35) {
    // Yang lelah lari lebih pelan, dan hanya yang berlari yang kehilangan tenaga.
    if (dist(k, to) < near) { this.watch(k, look, dt); k.energy = Math.min(1, k.energy + dt * 0.006); return false; }
    this.life.toward(k, to, speed * (0.72 + 0.28 * k.energy), dt); if (speed > 1.75) k.energy = Math.max(0, k.energy - dt * 0.009);
    return true;
  }

  // ---------- Bola ----------
  private roll(dt: number) {
    const b = this.ball;
    if (!b.on) return;
    const steps = Math.max(1, Math.ceil(dt / 0.02)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      b.vy -= 9.8 * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      const floor = this.life.world.height(b.z, b.x) + 0.11;
      if (b.y < floor) { b.y = floor; b.vy = b.vy < -0.6 ? -b.vy * 0.55 : 0; const f = Math.exp(-1.15 * h); b.vx *= f; b.vz *= f; }
      // Memantul dari tiang, pot, dan tembok pendek.
      if (b.y < 1 && !this.life.world.free(b.x, b.z, 0.11)) { const p = { x: b.x, z: b.z }; this.life.world.push(p); const nx = p.x - b.x, nz = p.z - b.z, l = Math.hypot(nx, nz); if (l > 1e-4) { const v = (b.vx * nx + b.vz * nz) / l; if (v < 0) { b.vx -= (1.5 * v * nx) / l; b.vz -= (1.5 * v * nz) / l; } b.x += nx * 0.5; b.z += nz * 0.5; } }
    }
    b.spin += Math.hypot(b.vx, b.vz) * dt * 9;
  }
  private *football(): Generator<void, string, number> {
    const { life, ball } = this, kids = this.kids, team = kids.map((kid, i): Player => ({ kid, team: (i % 2) as 0 | 1, keeper: i < 2, role: i < 2 ? 'kiper' : 'dukung', kick: null, rest: 0 }));
    // Tim 0 menyerang ke utara (z kecil), tim 1 ke selatan.
    const goalOf = (t: number) => ({ x: MID, z: t ? FIELD.z1 : FIELD.z0 }), own = (t: number) => goalOf(1 - t);
    const reset = () => Object.assign(ball, { x: MID, y: 0.11, z: CENTER, vx: 0, vy: 0, vz: 0, on: true });
    reset();
    let think = 0, clock = 0, out = 0, save = 0, dt = yield;
    const formation = (p: Player, i: number) => (p.keeper ? { x: MID, z: own(p.team).z + (p.team ? 0.5 : -0.5) } : { x: MID + (i % 4 < 2 ? -1.3 : 1.3), z: CENTER + (p.team ? -1.8 : 1.8) });
    for (let t = 0; t < 8 && team.map((p, i) => this.run(p.kid, formation(p, i), 1.9, ball, dt)).some(Boolean); t += dt) dt = yield;
    while (clock < 55) {
      clock += dt; think -= dt; save -= dt;
      for (const p of team) p.kid.progress = Math.max(clock / 55, Math.max(...this.score) / 3);
      if (think <= 0) {
        think = 0.35;
        // Hanya satu anak per tim yang mengejar bola. Yang lain membuka ruang atau menjaga gawang.
        for (const t of [0, 1]) { const field = team.filter((p) => p.team === t && !p.keeper).sort((a, b) => dist(a.kid, ball) - dist(b.kid, ball)); field.forEach((p, i) => { p.role = i ? 'dukung' : 'kejar'; }); const k = team.find((p) => p.team === t && p.keeper)!; k.role = dist(k.kid, ball) < 1.3 && Math.abs(ball.z - own(t).z) < 2 ? 'kejar' : 'kiper'; }
      }
      const outside = ball.x < FIELD.x0 - 0.1 || ball.x > FIELD.x1 + 0.1 || ball.z < FIELD.z0 - 0.15 || ball.z > FIELD.z1 + 0.15;
      out = outside ? out + dt : 0;
      const fetch = outside ? team.filter((p) => !p.keeper).sort((a, b) => dist(a.kid, ball) - dist(b.kid, ball))[0] : null;
      for (const p of team) {
        const { kid } = p, home = own(p.team), goal = goalOf(p.team); p.rest -= dt;
        kid.look = ball; kid.step = p.kick ? 'menendang' : fetch === p ? 'mengambil bola' : p.role;
        if (p.kick) {
          const k = p.kick; k.t += dt; kid.act = 'tendang'; kid.phase = Math.min(0.99, k.t / 0.5); life.turn(kid, Math.atan2(k.vx, k.vz), dt, 12);
          // Bola baru lepas saat kakinya sampai di depan.
          if (!k.hit && k.t >= 0.22) { k.hit = true; if (dist(kid, ball) < 0.85 && ball.y < 0.7) Object.assign(ball, { vx: k.vx, vy: k.vy, vz: k.vz }); }
          if (k.t >= 0.5) { p.kick = null; p.rest = 0.35; }
          continue;
        }
        const d = dist(kid, ball), fast = Math.hypot(ball.vx, ball.vz);
        if (p.keeper && d < 0.6 && fast > 2.2 && save <= 0 && (ball.z - home.z) * (p.team ? 1 : -1) < 1.5) { save = 0.8; if (this.random() < 0.55) { ball.vz = -ball.vz * 0.35; ball.vx += (this.random() - 0.5) * 2; } }
        if (outside && fetch !== p) { this.watch(kid, ball, dt); continue; }
        if (d < 0.5 && ball.y < 0.45 && p.rest <= 0 && fast < 6) { this.decide(p, team, goal, outside); continue; }
        if (p.role === 'kejar' || fetch === p) {
          // Datang dari belakang bola, supaya tendangannya mengarah ke gawang lawan.
          const lead = { x: ball.x + ball.vx * 0.25, z: ball.z + ball.vz * 0.25 }, way = angle(lead, outside ? { x: MID, z: CENTER } : goal), off = d > 1 ? 0.3 : 0.12;
          this.run(kid, { x: lead.x - Math.sin(way) * off, z: lead.z - Math.cos(way) * off }, 2.7, ball, dt, 0.08);
        } else if (p.role === 'kiper') this.run(kid, { x: clamp(MID + (ball.x - MID) * 0.45, MID - GOAL, MID + GOAL), z: home.z + (p.team ? 0.45 : -0.45) }, 1.7, ball, dt, 0.25);
        else this.run(kid, { x: clamp(MID - (ball.x - MID) * 0.8 + (p.team ? 0.7 : -0.7), FIELD.x0 + 0.5, FIELD.x1 - 0.5), z: clamp(ball.z + (goal.z - ball.z) * 0.35, FIELD.z0 + 1, FIELD.z1 - 1) }, 1.9, ball, dt, 0.6);
      }
      // Gol: bola melewati garis di antara kedua sandal.
      const scored = Math.abs(ball.x - MID) < GOAL && ball.y < 1.2 ? (ball.z < FIELD.z0 && ball.z > FIELD.z0 - 0.8 ? 0 : ball.z > FIELD.z1 && ball.z < FIELD.z1 + 0.8 ? 1 : -1) : -1;
      if (scored !== -1) {
        this.score[scored]++; for (const p of team) p.kick = null; ball.vx *= 0.3; ball.vz *= 0.3;
        for (let t = 0; t < 2.4; t += dt) { dt = yield; for (const p of team) { p.kid.step = p.team === scored ? 'merayakan gol' : 'kecewa'; this.watch(p.kid, p.team === scored ? team.find((q) => q.team === scored && q !== p)!.kid : ball, dt, p.team === scored ? 'sorak' : 'diam'); } }
        if (this.score[scored] >= 3) return `menang ${Math.max(...this.score)}-${Math.min(...this.score)}`;
        reset(); think = 0;
        for (let t = 0; t < 4 && team.map((p, i) => this.run(p.kid, formation(p, i), 1.6, ball, dt)).some(Boolean); t += dt) dt = yield;
      }
      // Bola yang tersangkut terlalu lama dilempar kembali ke tengah.
      if (out > 14) { reset(); out = 0; }
      dt = yield;
    }
    return `waktu habis, ${this.score[0]}-${this.score[1]}`;
  }
  /** Pilih menembak, mengoper, atau menggiring. */
  private decide(p: Player, team: Player[], goal: P, outside: boolean) {
    const { ball } = this, kid = p.kid, go = (to: P, power: number, vy: number) => { const a = angle(ball, to); p.kick = { t: 0, vx: Math.sin(a) * power, vz: Math.cos(a) * power, vy, hit: false }; };
    if (outside) return go({ x: MID, z: CENTER }, 4, 1);
    const left = dist(ball, goal), rival = Math.min(...team.filter((q) => q.team !== p.team).map((q) => dist(q.kid, kid))), mate = team.find((q) => q.team === p.team && !q.keeper && q !== p);
    if (left < 4.6) return go({ x: goal.x + (this.random() - 0.5) * 2.1, z: goal.z }, 5.6 + this.random() * 1.6, 0.6 + this.random() * 1.3);
    if (mate && (p.keeper || rival < 1.2) && dist(mate.kid, kid) > 1.2) return go({ x: mate.kid.x, z: mate.kid.z + (goal.z < kid.z ? -0.5 : 0.5) }, 2.4 + dist(mate.kid, kid) * 0.75, 0.3);
    if (p.keeper) return go({ x: MID + (this.random() - 0.5) * 3, z: CENTER }, 5.5, 1.6);
    // Menggiring: sentuhan kecil di sela langkah, menjauh dari lawan terdekat.
    const foe = team.filter((q) => q.team !== p.team).sort((a, b) => dist(a.kid, kid) - dist(b.kid, kid))[0].kid, a = angle(ball, goal) + (dist(foe, kid) < 1.6 ? (foe.x > kid.x ? 1 : -1) * (goal.z < kid.z ? 0.6 : -0.6) * -1 : 0);
    ball.vx = Math.sin(a) * 3; ball.vz = Math.cos(a) * 3; p.rest = 0.32;
  }

  // ---------- Petak umpet ----------
  private *hide(): Generator<void, string, number> {
    const { life } = this, kids = this.kids; let seeker = kids[Math.floor(this.random() * kids.length)], total = 0, dt = yield;
    for (let round = 0; round < 1; round++) {
      this.it = seeker; this.found = 0;
      const others = kids.filter((k) => k !== seeker), spots = [...HIDES].sort(() => this.random() - 0.5), place = new Map(others.map((k, i) => [k, spots[i % spots.length]])), runs = new Map<Kid, Run>(others.map((k) => [k, life.go(k, place.get(k)!, 0.2, 2.3)])), hidden = new Set<Kid>(), caught = new Set<Kid>();
      const sneak = () => { for (const [k, r] of runs) if (r.next(dt).done) { runs.delete(k); hidden.add(k); } for (const k of hidden) if (!caught.has(k)) { k.step = 'bersembunyi'; k.act = 'jongkok'; k.phase += dt / 3; k.look = seeker; } };
      const base = life.go(seeker, POST, 0.15, 1.8);
      for (const k of others) k.step = 'mencari tempat sembunyi';
      for (let t = 0; t < 10 && !base.next(dt).done; t += dt) { sneak(); dt = yield; }
      seeker.step = 'berhitung';
      for (let t = 0; t < 9; t += dt) { seeker.act = 'hitung'; seeker.phase += dt / life.world.length('hitung'); life.turn(seeker, Math.PI / 2, dt); seeker.look = null; sneak(); dt = yield; }
      // Mencari dari satu tempat ke tempat lain. Yang terlihat dari dekat ketahuan.
      const visit = [...HIDES].sort((a, b) => dist(a, seeker) - dist(b, seeker) + (this.random() - 0.5) * 5); let walk: Run | null = null, clock = 0;
      seeker.step = 'mencari'; const back = new Map<Kid, Run>();
      while (clock < 38 && caught.size < others.length) {
        clock += dt; sneak();
        if (!walk) { const next = visit.shift(); if (!next) break; seeker.look = next; const way = angle(next, seeker); walk = life.go(seeker, { x: next.x + Math.sin(way) * 1.1, z: next.z + Math.cos(way) * 1.1 }, 0.35, 1.7); }
        if (walk.next(dt).done) { walk = null; }
        for (const k of others) if (!caught.has(k) && hidden.has(k) && dist(k, seeker) < 1.9 && Math.abs(Math.atan2(Math.sin(angle(seeker, k) - seeker.rot), Math.cos(angle(seeker, k) - seeker.rot))) < 1.4) {
          caught.add(k); this.found++; total++; k.step = 'ketahuan'; back.set(k, this.giveUp(k, caught.size));
          for (let t = 0; t < 0.9; t += dt) { dt = yield; this.watch(seeker, k, dt, 'sorak'); this.watch(k, seeker, dt); }
        }
        for (const [k, r] of back) if (r.next(dt).done) { back.delete(k); }
        for (const k of caught) if (!back.has(k)) { k.step = 'menonton'; this.watch(k, seeker, dt); }
        for (const k of kids) k.progress = caught.size / others.length;
        dt = yield;
      }
      // Yang tidak ketahuan keluar dan menang. Yang pertama ketahuan jadi pencari berikutnya.
      const free = others.filter((k) => !caught.has(k)), out = new Map<Kid, Run>([...free.map((k, i) => [k, this.giveUp(k, caught.size + i + 1)] as const), ...back, [seeker, life.go(seeker, { x: POST.x - 1.2, z: POST.z + 1.2 }, 0.3)]]);
      for (let t = 0; t < 16 && out.size; t += dt) { for (const [k, r] of out) if (r.next(dt).done) out.delete(k); for (const k of kids) if (!out.has(k)) this.watch(k, seeker, dt, free.includes(k) ? 'sorak' : 'diam'); dt = yield; }
      seeker = [...caught][0] ?? free[0];
    }
    return `${total} anak ketahuan`;
  }
  private giveUp(k: Kid, n: number) { return this.life.go(k, { x: POST.x - 0.9 - (n % 3) * 0.75, z: POST.z - 0.9 + Math.floor(n / 3) * 0.8 }, 0.25, 1.7); }

  // ---------- Kejar-kejaran ----------
  private *tag(): Generator<void, string, number> {
    const kids = this.kids, box = { x0: FIELD.x0 + 0.3, x1: FIELD.x1 - 0.2, z0: FIELD.z0, z1: FIELD.z1 }; let it = kids[Math.floor(this.random() * kids.length)], safe: Kid | null = null, pause = 1.5, clock = 0, dt = yield;
    const aim = new Map<Kid, { p: P; t: number }>();
    while (clock < 48 && this.tags < 7) {
      clock += dt; pause -= dt; this.it = it;
      const prey = kids.filter((k) => k !== it && !(k === safe && pause > -2.5)).sort((a, b) => dist(a, it) - dist(b, it))[0];
      for (const k of kids) {
        k.progress = Math.max(clock / 48, this.tags / 7);
        if (k === it) { k.step = 'mengejar'; k.look = prey; if (pause > 0) this.watch(k, prey, dt); else this.run(k, prey, 2.75, prey, dt, 0.1); continue; }
        const d = dist(k, it), a = aim.get(k);
        k.look = it; k.step = d < 3 ? 'menghindar' : 'waspada';
        // Yang jauh dari pengejar berhenti dan mengamati, jadi tidak semua anak berlari terus.
        if (d > 3.2 && (!a || dist(k, a.p) < 0.4)) { aim.delete(k); this.watch(k, it, dt); k.energy = Math.min(1, k.energy + dt * 0.01); continue; }
        if (!a || a.t <= 0 || dist(k, a.p) < 0.3) {
          let best = -Infinity, p: P = k;
          for (let i = 0; i < 12; i++) { const r = (i / 12) * 6.283 + this.random() * 0.3, q = { x: clamp(k.x + Math.sin(r) * 2.6, box.x0, box.x1), z: clamp(k.z + Math.cos(r) * 2.6, box.z0, box.z1) }, s = dist(q, it) * 1.2 + dist(q, k) * 0.3 - Math.max(0, 1.2 - Math.min(q.x - box.x0, box.x1 - q.x, q.z - box.z0, box.z1 - q.z)) * 0.8 + Math.cos(r - k.rot) * 0.4 + this.random() * 0.3; if (s > best && this.life.world.free(q.x, q.z, 0.2)) { best = s; p = q; } }
          aim.set(k, { p, t: 0.7 });
        } else a.t -= dt;
        this.run(k, aim.get(k)!.p, 2.45 + k.traits.lincah * 0.25, it, dt, 0.1);
      }
      if (pause <= 0 && prey && dist(prey, it) < 0.62) { this.tags++; safe = it; it = prey; pause = 1.3; }
      dt = yield;
    }
    for (let t = 0; t < 1.6; t += dt) { dt = yield; for (const k of kids) { k.step = 'tertawa'; this.watch(k, it, dt, k === it ? 'diam' : 'sorak'); } }
    return `${this.tags} kali berganti pengejar`;
  }

  // ---------- Engklek ----------
  private *hopscotch(): Generator<void, string, number> {
    const { life } = this, queue = [...this.kids], start = { x: HOPS[0].x, z: HOPS[0].z + 0.75 }, line = (i: number) => ({ x: start.x - 0.75 - (i % 2) * 0.55, z: start.z + 0.35 - i * 0.62 }); let dt = yield;
    for (let t = 0; t < 9 && queue.map((k, i) => this.run(k, line(i), 1.6, HOPS[3], dt)).some(Boolean); t += dt) dt = yield;
    for (let n = 0; n < Math.min(4, queue.length); n++) {
      const k = queue.shift()!, goal = 2 + Math.floor(this.random() * 5), slip = this.random() < 0.25 + (1 - k.energy) * 0.2 ? 2 + Math.floor(this.random() * 5) : 99; this.it = k; this.turns++;
      const idle = () => queue.forEach((q, i) => { q.step = 'menunggu giliran'; q.look = k; this.run(q, line(i), 1.3, k, dt, 0.25); });
      const walk = life.go(k, start, 0.08, 1.4); k.step = 'maju';
      for (let t = 0; t < 7 && !walk.next(dt).done; t += dt) { idle(); dt = yield; }
      for (let t = 0; t < 0.6; t += dt) { this.watch(k, HOPS[7], dt); idle(); dt = yield; }
      k.step = 'melempar gacuk';
      for (let t = 0; t < 0.6; t += dt) { k.act = 'bicara'; k.phase = t; idle(); if (t > 0.35) this.stone = { x: HOPS[goal].x, z: HOPS[goal].z }; dt = yield; }
      // Maju melewati kotak yang ada batunya, lalu kembali sambil mengambil batu.
      const way = [...HOPS.keys(), ...[...HOPS.keys()].reverse().slice(1)].filter((i) => i !== goal), cells = way.map((i) => HOPS[i]); let ok = true, from: P = { x: k.x, z: k.z }; k.step = 'melompat';
      for (let c = 0; c <= cells.length; c++) {
        const to = c < cells.length ? cells[c] : start, far = dist(from, to) > CELL * 1.5, time = far ? 0.46 : 0.36;
        for (let t = 0; t < time; t += dt) { const u = Math.min(1, t / time), e = u * u * (3 - 2 * u); k.x = from.x + (to.x - from.x) * e; k.z = from.z + (to.z - from.z) * e; k.lift = Math.sin(u * Math.PI) * (far ? 0.26 : 0.17); k.act = 'pair' in to && to.pair ? 'diam' : 'engklek'; k.phase = u * 0.99; life.turn(k, c > 7 - (goal < 8 ? 1 : 0) ? 0 : Math.PI, dt, 12); idle(); dt = yield; }
        k.lift = 0; k.x = to.x; k.z = to.z; from = to;
        if (c === slip) { ok = false; break; }
        for (let t = 0; t < 0.1; t += dt) { idle(); dt = yield; }
      }
      this.stone = null; k.step = ok ? 'berhasil' : 'kakinya menginjak garis';
      for (let t = 0; t < 1.3; t += dt) { this.watch(k, queue[0], dt, ok ? 'sorak' : 'diam'); idle(); dt = yield; }
      k.energy = Math.max(0, k.energy - 0.06); queue.push(k); for (const q of this.kids) q.progress = this.turns / 4;
    }
    return `${this.turns} anak sudah dapat giliran`;
  }

  // ---------- Kelereng ----------
  private *marble(): Generator<void, string, number> {
    const { life } = this, kids = this.kids, four = kids.slice(0, 4), rest = kids.slice(4), wins = new Map<Kid, number>(), seat = (i: number, r = 1.15) => ({ x: RING.x + Math.sin(i * 1.571 + 0.5) * r, z: RING.z + Math.cos(i * 1.571 + 0.5) * r }); let dt = yield;
    this.marbles.forEach((m, i) => { const a = i * 1.05, r = i ? 0.2 : 0; Object.assign(m, { x: RING.x + Math.sin(a) * r, z: RING.z + Math.cos(a) * r, vx: 0, vz: 0, on: i < 7, shot: i === 7 }); });
    const move = kids.map((k, i) => life.go(k, i < 4 ? seat(i) : { x: RING.x - 1.9 + (i - 4) * 0.7, z: RING.z + 1.9 }, 0.12, 1.5)), there = kids.map(() => false);
    for (let t = 0; t < 10 && there.some((x) => !x); t += dt) { move.forEach((m, i) => { if (!there[i]) there[i] = !!m.next(dt).done; else this.watch(kids[i], RING, dt, i < 4 ? 'jongkok' : 'diam'); }); dt = yield; }
    const shot = this.marbles[7], targets = this.marbles.slice(0, 7), sit = (but?: Kid) => { for (const k of four) if (k !== but) { k.step = 'menunggu giliran'; k.look = RING; this.watch(k, RING, dt, 'jongkok'); } for (const k of rest) { k.step = 'menonton'; k.look = RING; this.watch(k, RING, dt, k.phase % 4 < 1 ? 'bicara' : 'diam'); } };
    for (let turn = 0; turn < 10 && targets.some((m) => m.on); turn++) {
      const k = four[turn % 4], live = targets.filter((m) => m.on), m = live[Math.floor(this.random() * live.length)]; this.it = k; this.turns++; k.step = 'menyentil kelereng'; k.look = m; let hit = false;
      for (let t = 0; t < 1.7; t += dt) {
        k.act = 'sentil'; k.phase = Math.min(0.99, t / 1.7); life.turn(k, angle(k, m), dt); sit(k);
        const s = Math.sin(k.rot), c = Math.cos(k.rot), hand = { x: k.x + s * 0.42, z: k.z + c * 0.42 };
        if (!hit) { Object.assign(shot, { ...hand, vx: 0, vz: 0, on: true }); if (k.phase > 0.52) { hit = true; const a = angle(hand, m) + (this.random() - 0.5) * 0.22; shot.vx = Math.sin(a) * 2.5; shot.vz = Math.cos(a) * 2.5; } }
        this.collide(dt); dt = yield;
      }
      for (let t = 0; t < 1.1; t += dt) { this.collide(dt); sit(); dt = yield; }
      // Kelereng yang keluar lingkaran jadi milik penyentilnya.
      const gone = targets.filter((x) => x.on && Math.hypot(x.x - RING.x, x.z - RING.z) > RING.r); for (const x of gone) x.on = false;
      shot.on = false; if (gone.length) { wins.set(k, (wins.get(k) ?? 0) + gone.length); this.score[turn % 2] += gone.length; }
      for (const q of kids) q.progress = Math.max(turn / 10, 1 - live.length / 7);
    }
    const best = [...wins].sort((a, b) => b[1] - a[1]).at(0);
    for (let t = 0; t < 2.2; t += dt) { dt = yield; for (const k of kids) { k.step = best && k === best[0] ? 'menang' : 'menonton'; this.watch(k, best ? best[0] : RING, dt, best && k === best[0] ? 'sorak' : 'diam'); } }
    return best ? `${best[0].name} menang ${best[1]} kelereng` : 'tidak ada yang kena';
  }
  private collide(dt: number) {
    const list = this.marbles.filter((m) => m.on), R = 0.036, n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n;
    for (let s = 0; s < n; s++) {
      for (const m of list) { m.x += m.vx * h; m.z += m.vz * h; const f = Math.exp(-1.9 * h); m.vx *= f; m.vz *= f; }
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d >= R * 2 || d < 1e-6) continue; const nx = dx / d, nz = dz / d, v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (v > 0) { a.vx -= v * nx * 0.95; a.vz -= v * nz * 0.95; b.vx += v * nx * 0.95; b.vz += v * nz * 0.95; } const o = (R * 2 - d) / 2; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o; }
    }
  }
}

const GOALS: Record<Game, string> = { bola: 'Mencetak gol ke gawang sandal lawan', 'petak umpet': 'Menemukan semua yang bersembunyi', 'kejar-kejaran': 'Menyentuh anak lain supaya berganti jadi', engklek: 'Melompati semua kotak tanpa menginjak garis', kelereng: 'Mengeluarkan kelereng dari lingkaran' };
const ENDS: Record<Game, string> = { bola: 'tiga gol atau 55 detik', 'petak umpet': 'semua ketahuan atau pencari menyerah', 'kejar-kejaran': 'tujuh kali berganti atau 48 detik', engklek: 'empat anak sudah dapat giliran', kelereng: 'kelereng habis atau 10 giliran' };
