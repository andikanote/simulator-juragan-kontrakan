import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder, bike, boxGeo, guard, paint, person, type Collider } from './build';
import { GORENGAN_X, MASJID, POS, height, STREET, WARUNG_X, ZEBRA_X } from './layout';
import type { Watcher } from './ronda';
import { Greetings, type Talker } from './greet';
import { Cats, People, type Act, type Body, type Person, type Prop } from './people';
import type { Cart } from './cart';
import type { Splash } from './splash';
import { LAMP_2700K, U, enhance } from './materials';
import { route, type P } from './nav';
import type { Cover } from './shelter';
import { CLOSE, OPEN, type Life, type Seller } from './life';
import { SELLERS } from '../sim/bakso';
import { LifeView } from './lifefx';

// Dokumen meminta 40 orang bergerak di dekat pemain; sekarang 64, 100 sosok sederhana di kejauhan, 20 kendaraan.
export const NEAR = 72, FAR = 80, VEHICLES = 20;
const SPAN = 92;

const WHITE = new THREE.Color('#efece4');
type Loop = 'tugas' | 'wrap' | 'pingpong' | 'ring' | 'stand' | 'sit' | 'once' | 'meet';
/** Dua warga yang datang, ngobrol sebentar di satu tempat, lalu pulang. */
interface Meeting { pair: [Walker, Walker]; phase: 'pergi' | 'datang' | 'ngobrol' | 'pulang'; left: number; spot: number }
/** Tempat ngobrol di tepi trotoar dan halaman, di luar jalur kendaraan. `via` titik yang dilewati supaya tidak menabrak tiang gerbang. Pasangan pertama memakai yang ganjil, pasangan kedua yang genap. */
export const CHATS: { x: number; z: number; via: P[] }[] = [
  { x: 3.9, z: 17.4, via: [{ x: -9.6, z: 16.4 }, { x: 3.9, z: 16.4 }] }, ...[1, 17.5, -24.5].map((x) => ({ x, z: 22.05, via: [{ x, z: 22.75 }] })),
];
/** Jalur kaki melewati titik-titik `via`. */
export const stroll = (from: P, to: P, via: P[] = []): P[] => [...via, to].flatMap((p, i) => route(i ? via[i - 1] : from, p));
/** Ujung trotoar, tempat warga datang dan pulang. */
const ENDS = [-46, 46], ENDS_Z = 22.75;
/** Titik jalan: x, z, dan tinggi lantai kalau bukan di tanah. */
export type Step3 = [number, number, number?];
export interface Walker { /** Sedang dipinjam untuk ikut salat berjamaah, oleh agen nomor ini. */ away?: number; /** Baju siapa yang sedang dipakai, dan baju aslinya selama memakai mukena. */ guise?: string; plain?: Partial<Person>; /** Titik belok yang masih harus dilewati, di luar jalur biasanya. */ trek?: P[]; /** Sedang pulang, lalu hilang sesampainya. */ leaving?: boolean; /** Penyewa yang sedang berjalan ini, dan apa yang terjadi sesampainya. */ who?: { id: number; name: string }; mood?: 'pergi' | 'pulang'; done?: () => void; lift?: number; /** Sisa waktu melambai. */ greet?: number; path: Step3[]; loop: Loop; seg: number; t: number; dir: 1 | -1; speed: number; x: number; z: number; rot: number; /** Bergeser untuk menghindar. */ ox: number; oz: number; act: Act; me: Person; hours?: [number, number][]; dry?: boolean; shown: boolean; stride: number; cart?: number; seat?: number; wait: number; pause: boolean }
interface Far { on?: boolean; x: number; z: number; v: number; me: Person }
interface Vehicle { /** Jeda sebelum klakson lagi, dan lama tertahan orang di depannya. */ cool?: number; held?: number; kind: number; slot: number; x: number; z: number; dir: 1 | -1; v: number; max: number; len: number; active: boolean }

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
/** Lampu depan dan belakang: 0 mobil, 1 angkot, 2 motor. */
export const lampGeo = (kind: number) => {
  const lens = (front: boolean, zs: number[], x: number, y: number) => zs.map((z) => paint(new THREE.SphereGeometry(0.1, 7, 5).scale(0.4, 0.8, 1).translate(x, y, z), front ? new THREE.Color(LAMP_2700K).lerp(new THREE.Color('#fff'), 0.3) : new THREE.Color('#ff1a0c')));
  const [f, b, y, z] = [[1.93, -1.95, 0.76, 0.55], [1.87, -1.9, 0.76, 0.6], [0.52, -0.9, 0.92, 0]][kind];
  return mergeGeometries([...lens(true, z ? [z, -z] : [0], f, y), ...lens(false, z ? [z, -z] : [0], b, y)])!;
};
export const carGeo = () => mergeGeometries([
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
export const motorGeo = () => { const b = new Builder(); bike(b, 0, 0, '#ffffff'); return b.mesh(new THREE.Material()).geometry.rotateY(Math.PI / 2); };

/** Jam ramai: berangkat kerja dan pulang kerja. Ubah angka di sini untuk memindahkan jamnya. */
export const RUSH: [number, number][] = [[8, 9], [16, 18]];
export type Busy = 'jam ramai' | 'sepi' | 'ramai';
const QUIET = 0.14;
/** Seberapa padat jalan pada jam tertentu, 0-1. Naik dan turunnya bertahap selama setengah jam. */
export function rush(hour: number, mode: Busy = 'jam ramai'): number {
  if (mode === 'sepi') return QUIET;
  const list: [number, number][] = mode === 'ramai' ? [[OPEN, CLOSE]] : RUSH;
  return Math.max(QUIET, ...list.map(([a, b]) => Math.min(1, 1 - Math.max(a - hour, hour - b, 0) / 0.5)));
}

/** Jam keliling Mang Ujang dan Cak Man. Ubah angka di sini untuk memindahkan jamnya. Sekali keliling kompleks butuh sekitar 5 jam. */
export const BAKSO: [[number, number], [number, number]] = [[9, 17], [12, 20]];
const selling = (id: number, hour: number) => hour >= BAKSO[id][0] && hour < BAKSO[id][1];
/** Tempat tukang bakso berkeliling: trotoar depan, trotoar seberang, lalu dalam kompleks yang dibagi beberapa perhentian. */
const FRONT = { z: 22.8, x0: -25, x1: 20 }, ACROSS = { z: 34.4, x0: -32, x1: 28 };
/** Titik yang dilewati tengah gerobak. Jaraknya ke bibir jalur dan ke lintasan mobil sudah memperhitungkan setengah lebar gerobak. */
const INSIDE: P[][] = [[{ x: -9.45, z: 22.3 }, { x: -9.45, z: 8 }], [{ x: -9.45, z: -7 }], [{ x: -9.45, z: -21.6 }, { x: -8.4, z: -22.95 }, { x: -4, z: -22.55 }], [{ x: 8.1, z: -22.95 }, { x: 9.45, z: -21.4 }, { x: 9.45, z: -4 }], [{ x: 9.45, z: 21.9 }]];
/** `at` tempatnya sekarang, `leg` bagian dalam kompleks yang sedang dijalani, `strolls` berapa kali sudah menyusuri trotoar sejak keluar. */
interface Round { at: 'depan' | 'seberang' | 'dalam'; leg: number; strolls: number; rest: number; calling: number; /** Penjual di samping gerobak: 0 di gagang, 1 sudah sampai. `side` sisi mana, 0 kalau kedua sisinya sempit. */ out: number; side: number; /** Sisa waktu sebelum mau melayani warga lagi, supaya tidak mangkal terlalu lama. */ quiet?: number; /** Lama jalannya dihalangi juragan, dan sisa waktu memutarinya. */ jam?: number; around?: number; /** Hari ini sudah masuk kompleks. */ done?: boolean; /** Arah putar pengganti waktu arah yang biasa terhalang juragan. */ spin?: number }
export class Crowd {
  /** Orang lain yang mungkin menyeberang, supaya kendaraan berhenti. */
  others: { x: number; z: number }[] = [];
  /** Truk material yang sedang di jalan. Kendaraan lain berhenti di belakangnya. */
  truck: { x: number; z: number } | null = null;
  /** Kendaraan penyewa yang sedang jalan. Kendaraan di jalan raya berhenti di belakangnya, warga menepi. */
  traffic: { x: number; z: number; half: number; wide: number; dir: number; v: number }[] = [];
  /** Gerobak yang sedang didorong, dengan ukuran badannya. Dihitung ulang tiap frame. */
  private rolling: { x: number; z: number; half: number; wide: number; dir: number; by: Walker }[] = [];
  /** Keluarkan satu titik dari badan gerobak dan kendaraan yang lewat, ke sisi terdekat. */
  shove(p: P, pad = 0.32, own?: Walker) {
    for (const c of [...this.traffic, ...this.rolling]) {
      if ('by' in c && c.by === own) continue;
      const dx = p.x - c.x, dz = p.z - c.z, k = Math.cos(c.dir), s = Math.sin(c.dir), along = dx * k - dz * s, side = dx * s + dz * k, a = c.half + pad - Math.abs(along), b = c.wide + pad - Math.abs(side);
      if (a <= 0 || b <= 0) continue;
      if (b <= a) { const m = side < 0 ? -b : b; p.x += s * m; p.z += k * m; } else { const m = along < 0 ? -a : a; p.x += k * m; p.z -= s * m; }
    }
  }
  /** Ada orang di jalur gerobak, tepat di depan moncongnya. */
  private ahead(w: Walker, list: P[]) {
    const c = this.rolling.find((r) => r.by === w); if (!c) return false;
    const k = Math.cos(c.dir), s = Math.sin(c.dir);
    return list.some((p) => { const dx = p.x - c.x, dz = p.z - c.z, along = dx * k - dz * s; return along > 0 && along < c.half + 1.1 && Math.abs(dx * s + dz * k) < c.wide + 0.2; });
  }
  private halt = new Map<Walker, number>();
  /** Titik di dalam badan kendaraan penyewa yang dilebarkan `pad`. */
  private inCar(x: number, z: number, pad: number) { return this.traffic.find((c) => { const dx = x - c.x, dz = z - c.z, k = Math.cos(c.dir), s = Math.sin(c.dir); return Math.abs(dx * k - dz * s) < c.half + pad && Math.abs(dx * s + dz * k) < c.wide + pad; }); }
  /** Pengendara motor penyewa yang ikut digambar, dan yang bisa disapa. */
  /** Penyewa yang sedang ada di kamarnya, diisi dari commute. */
  residents: { id: number; name: string; female: boolean }[] = [];
  extra: Person[] = []; riding: Talker[] = [];
  readonly greet = new Greetings();
  private porch: (Walker | null)[] = [null, null, null, null];
  /** Apakah lajur `z` kosong dari `back` meter sebelum sampai `front` meter sesudah `x`, untuk arus ke timur. */
  laneClear(z: number, x: number, back: number, front: number) { return !this.vehicles.some((v) => v.active && Math.abs(v.z - z) < 0.9 && v.x > x - back - v.v * 0.8 && v.x < x + front) && !this.traffic.some((v) => Math.abs(v.z - z) < 0.9 && v.x > x - back && v.x < x + front); }
  /** Penyewa selalu tampil dengan orang yang sama: jalan kaki, naik motor, atau duduk di teras. */
  private look(r: { name: string; female: boolean }, body?: Body): Person { let n = 5; for (const c of r.name) n = (n * 31 + c.charCodeAt(0)) % 9973; return this.person(n, body ?? (r.female ? (n % 3 ? 'hijab' : 'mbak') : n % 2 ? 'pemuda' : 'bapak')); }
  rider(r: { name: string; female: boolean }, helmet: THREE.Color): Person { const p = this.look(r, 'pengendara'); p.act = 'naik'; p.head = helmet.clone(); return p; }
  /** Suruh seorang penyewa berjalan. Null kalau semua sedang dipakai. */
  send(r: { id: number; name: string; female: boolean }, path: Step3[], out: boolean, done: () => void): Walker | null {
    const w = this.home.find((x) => !x.shown);
    if (!w) return null;
    const [a, b] = path, rot = Math.atan2(b[0] - a[0], b[1] - a[1]);
    Object.assign(w, { who: { id: r.id, name: r.name }, mood: out ? 'pergi' : 'pulang', done, path, seg: 0, t: 0, dir: 1, shown: true, speed: 1.45, ox: 0, oz: 0, wait: 0, greet: 0, x: a[0], z: a[1], rot, lift: a[2] });
    const phase = w.me.phase;
    w.me = this.look(r); Object.assign(w.me, { phase, x: a[0], z: a[1], y: a[2] ?? 0.14, rot });
    return w;
  }
  /** Dudukkan seorang penyewa di bangku terasnya, atau kosongkan tempatnya. */
  sit(i: number, r: { id: number; name: string; female: boolean } | null, p: { x: number; z: number; rot: number } | null) {
    this.porch[i] = null;
    if (!r || !p) return;
    const w = this.walker(300 + i, { path: [[p.x, p.z]], loop: 'sit', seat: 0.42, act: 'duduk', rot: p.rot });
    w.me = this.look(r); Object.assign(w.me, { x: p.x, z: p.z, rot: p.rot }); w.who = { id: r.id, name: r.name };
    this.porch[i] = w;
  }
  /** Yang sedang ronda: duduk di pos, dan yang keliling. */
  watch() {
    // Nama mengikuti orangnya, supaya suara tiap orang di obrolan ronda selalu sama.
    const here = (names: Watcher[]) => (this.life?.guards ?? []).flatMap(({ a }) => { const who = a.name.toLowerCase() as Watcher, me = this.bodyOf(a.id); return names.includes(who) && a.shown && a.activity === 'ronda' && me ? [{ who, x: me.x, y: a.seat === undefined ? me.y : me.y - 0.35, z: me.z, rot: me.rot }] : []; });
    return { post: here(['dina', 'udin', 'rini', 'tomo']).filter((p) => Math.hypot(p.x - POS.x, p.z - POS.z) < 3.4), patrol: here(['jali', 'ipul']) };
  }
  private bodyOf(id: number): Person | undefined { return this.tasked[this.life?.agents.findIndex((a) => a.id === id) ?? -1]?.me; }
  /** Letak kaca dan arah cahaya senter di dunia, dibaca dari pose tangan yang sedang tampil. */
  beam(at: THREE.Vector3, way: THREE.Vector3): boolean {
    const a = this.life?.agents.find((x) => x.shown && x.tool === 'senter'), me = a && this.bodyOf(a.id), list = me && this.people.beams.get(me.act);
    if (!me || !list) return false;
    const f = (me.phase - Math.floor(me.phase)) * list.length, i = Math.floor(f) % list.length, k = f - Math.floor(f), n = list[(i + 1) % list.length], turn = this.up;
    at.copy(list[i].at).lerp(n.at, k).multiplyScalar(me.scale).applyAxisAngle(turn, me.rot).add(this.v.set(me.x, me.y, me.z));
    way.copy(list[i].way).lerp(n.way, k).normalize().applyAxisAngle(turn, me.rot);
    return true;
  }
  private up = new THREE.Vector3(0, 1, 0); private v = new THREE.Vector3();
  /** Kedua tukang bakso. `spot` tempat pembeli berdiri, di samping penjualnya. */
  get sellers(): Seller[] {
    return this.walkers.flatMap((w) => {
      if (w.cart === undefined || !w.shown) return [];
      // Pembeli berdiri di sisi gerobak yang berseberangan dengan penjualnya.
      const { me } = w, o = this.rounds[w.cart as 0 | 1], rot = this.carts[w.cart].rotation.y, s = Math.sin(rot), c = Math.cos(rot), side = -(o.side || 1), x = w.x + w.ox, z = w.z + w.oz;
      return [{ id: w.cart, name: SELLERS[w.cart].name, x: me.x, z: me.z, rot: me.rot, spot: { x: x + c * side * 1.02 + s * 1.05, z: z - s * side * 1.02 + c * 1.05 }, free: selling(w.cart, this.hour) && (o.quiet ?? 0) <= 0 && this.talking !== w.cart && (this.serving.get(w) ?? 0) <= 0, stop: (t: number) => { this.serving.set(w, t); } }];
    });
  }
  private serving = new Map<Walker, number>(); private shout = new Map<Walker, number>();
  /** Gerobak yang penjualnya sedang diajak bicara juragan, -1 kalau tidak ada. */
  talking = -1;
  onShout: (x: number, z: number) => void = () => {};
  /** Klakson: `kind` 0 mobil, 1 angkot, 2 motor. `long` kalau pengemudinya sudah tidak sabar. */
  onHorn: (x: number, z: number, kind: number, long: boolean) => void = () => {};
  private hush = 0; /** Waktu sedang dipercepat atau dilompati. */ quick = false; pace = 1;
  /** Orang yang ada di aspal di luar zebra cross. */
  private jaywalk(player: P): P[] { return [player, ...this.others].filter((p) => p.z > STREET.z0 + 0.1 && p.z < STREET.z1 - 0.1 && Math.abs(p.x - ZEBRA_X) > 2.3); }
  /** Pengemudi mengklakson orang yang menyeberang sembarangan di depannya, lalu mengerem. Hasilnya jarak yang masih boleh ditempuh. */
  private warn(v: Vehicle, list: P[], dt: number): number {
    let room = 60, near = Infinity; v.cool = Math.max(0, (v.cool ?? 0) - dt);
    for (const p of list) {
      const gap = (p.x - v.x) * v.dir - v.len / 2, side = Math.abs(p.z - v.z); if (gap < -1) continue;
      if (side < 1.5) room = Math.min(room, gap - 1); if (side < 2.7) near = Math.min(near, gap);
    }
    v.held = near < 5 && v.v < 0.6 ? (v.held ?? 0) + dt : 0;
    if (near < 4 + v.v * 1.9 && !v.cool && this.hush <= 0 && (v.v > 1 || v.held > 1.4)) {
      const long = v.held > 1.4; v.cool = long ? 3 + Math.random() * 3 : 1.8 + Math.random() * 1.6; this.hush = 0.5; this.onHorn(v.x, v.z, v.kind, long);
      if (Math.random() < 0.4) { const say = ['Woi, lewat zebra cross!', 'Awas, Pak!', 'Jangan nyebrang sembarangan!', 'Minggir, minggir!']; this.greet.say(-800 - v.kind * 20 - v.slot, say[Math.floor(Math.random() * say.length)], () => ({ x: v.x, y: 1.9, z: v.z }), 0, 2); }
    }
    return room;
  }
  /** Jarak ke kendaraan terdekat di depan, untuk truk material. */
  gapAhead(x: number, z: number, dir: number) { return Math.min(99, ...this.vehicles.filter((v) => v.active && Math.abs(v.z - z) < 1.5 && (v.x - x) * dir > 0).map((v) => Math.abs(v.x - x) - v.len / 2), ...this.traffic.filter((v) => Math.abs(v.z - z) < 1.5 && (v.x - x) * dir > 0.1).map((v) => Math.abs(v.x - x) - v.half)); }
  /** Benda bergerak di sekitar satu titik yang tidak bisa ditembus: warga, gerobak, kendaraan, bola, dan kucing. */
  solids(at: { x: number; z: number }): Collider[] {
    const out: Collider[] = [], near = (x: number, z: number, r: number) => Math.abs(x - at.x) < r && Math.abs(z - at.z) < r;
    for (const w of [...this.walkers, ...this.home, ...this.porch]) if (w?.shown && (w.lift ?? 0) < 1 && near(w.me.x, w.me.z, 4)) {
      out.push(person(w.me.x, w.me.z));
      if (w.cart !== undefined) { const c = this.carts[w.cart], s = Math.abs(Math.sin(c.rotation.y)), k = Math.abs(Math.cos(c.rotation.y)); out.push(guard(c.position.x, c.position.z, 0.95 * k + 1.9 * s, 0.95 * s + 1.9 * k, 2)); }
    }
    for (const v of this.vehicles) if (v.active && near(v.x, v.z, 6)) out.push(guard(v.x, v.z, v.kind === 2 ? 1.9 : 3.9, v.kind === 2 ? 0.5 : 1.7, 1.6));
    const ball = this.life?.play.ball; if (ball?.on && near(ball.x, ball.z, 3)) out.push(guard(ball.x, ball.z, 0.14, 0.14, 0.3));
    for (const [x, z] of this.cats.spots) if (near(x, z, 3)) out.push(guard(x, z, 0.12, 0.12, 0.4));
    return out;
  }
  /** Gerobak, kendaraan, dan payung yang menahan hujan. */
  covers(at: { x: number; z: number }): Cover[] {
    const out: Cover[] = [], near = (x: number, z: number) => Math.abs(x - at.x) < 16 && Math.abs(z - at.z) < 16;
    for (const w of this.walkers) if (w.cart !== undefined && w.shown && near(w.me.x, w.me.z)) {
      const c = this.carts[w.cart], s = Math.abs(Math.sin(c.rotation.y)), k = Math.abs(Math.cos(c.rotation.y)); out.push({ x: c.position.x, z: c.position.z, hx: 0.5 * k + 0.85 * s, hz: 0.5 * s + 0.85 * k, top: c.position.y + 2 });
    }
    for (const p of this.shaded) if (near(p.x, p.z)) out.push({ x: p.x + Math.sin(p.rot) * 0.25 - Math.cos(p.rot) * 0.2, z: p.z + Math.cos(p.rot) * 0.25 + Math.sin(p.rot) * 0.2, hx: 0.55, hz: 0.55, top: p.y + 1.95 * p.scale });
    for (const v of this.vehicles) if (v.active && v.kind !== 2 && near(v.x, v.z)) out.push({ x: v.x, z: v.z, hx: 1.9, hz: 0.8, top: 1.35 });
    return out;
  }
  /** Warga yang sedang memakai payung. */
  private shaded: Person[] = [];
  /** Orang yang sedang berjalan, untuk palang gerbang. */
  get walking() { return [...this.walkers, ...this.home].filter((w) => w.shown).map((w) => w.me); }
  private walkers: Walker[] = [];
  private meets: Meeting[] = [];
  private far: Far[] = [];
  private vehicles: Vehicle[] = [];
  readonly people; private cats; private riders: Person[] = []; private home: Walker[] = [];
  private lights; private carts: THREE.Object3D[] = []; private models: (Cart | null)[] = []; private kinds;
  private o = new THREE.Object3D();
  private first = true;
  /** Ganti gerobak bentuk lama dengan model yang sudah dimuat. */
  useCarts(scene: THREE.Scene, models: (Cart | null)[]) {
    this.models = models;
    models.forEach((m, i) => { if (!m) return; scene.remove(this.carts[i]); this.carts[i] = m.root; scene.add(m.root); });
  }
  /** Lampu gerobak yang menyala saat gelap. */
  get lamps() { return this.models.flatMap((m) => (m ? [m.lamp] : [])); }
  life: Life | null = null; private view: LifeView | null = null; private tasked: Walker[] = [];
  /** Sambungkan warga yang punya kegiatan. Badannya tetap digambar bersama warga lain. */
  live(scene: THREE.Scene, life: Life) {
    this.life = life; this.view = new LifeView(scene, life);
    life.lend = (id) => {
      const near = this.walkers.filter((w) => w.loop === 'wrap' && w.shown && w.away === undefined && !w.trek && Math.abs(w.me.x - MASJID.x) < 30 && (w.z > 30 || Math.random() < 0.5)), w = near[Math.floor(Math.random() * near.length)]; if (!w) return null;
      w.away = id; w.shown = false; return { x: w.me.x, z: w.me.z, rot: w.me.rot, woman: w.me.body === 'hijab' || w.me.body === 'mbak', key: this.walkers.indexOf(w) };
    };
    life.lane = (id) => this.walkers.find((w) => w.away === id)?.path[0][1] ?? 34.3;
    life.settle = (id, at) => {
      const w = this.walkers.find((x) => x.away === id); if (!w) return;
      const [a, b] = w.path; w.away = undefined; w.shown = true; w.t = THREE.MathUtils.clamp((at.x - a[0]) / (b[0] - a[0]), 0, 1); w.x = at.x; w.z = a[1]; w.ox = 0; w.oz = at.z - a[1]; w.rot = Math.PI / 2 * w.dir;
      const from = life.agents.find((x) => x.id === id); Object.assign(w.me, { x: at.x, z: at.z, rot: from?.rot ?? w.rot, y: height(at.z, at.x) });
    };
    const free = this.walkers.filter((w) => w.loop === 'tugas'), bodies: Body[] = ['hijab', 'bapak', 'mbak', 'sarung', 'hijab'], night: Record<string, Body> = { Dina: 'hijab', Udin: 'bapak', Rini: 'mbak', Tomo: 'sarung', Jali: 'sarung', Ipul: 'pemuda' };
    life.agents.forEach((a, i) => {
      const w = free[i] ?? this.walker(400 + i, { path: [[-46, 22.75]], loop: 'tugas' }); if (!free[i]) this.walkers.push(w);
      w.me = this.person(500 + i * 7, a.child ? (i % 2 ? 'pemuda' : 'mbak') : night[a.name] ?? bodies[i] ?? 'bapak', true); if (a.child) w.me.scale = 0.62 + ((i * 5) % 6) * 0.018; a.scale = w.me.scale; this.tasked.push(w);
    });
  }
  /** Salin keadaan warga berkegiatan ke badan yang digambar. */
  private follow(a: Life['agents'][number], w: Walker, dt: number, height: (z: number, x?: number) => number, water: Splash) {
    if (a.guise && w.guise !== a.guise.key) {
      const lent = this.walkers.find((x) => x.away === a.id); w.guise = a.guise.key; w.plain = undefined;
      w.me = lent ? { ...lent.me } : a.who ? this.look(a.who) : this.person(700 + a.id * 13 + a.guise.key.length * 5 + (a.guise.key.charCodeAt(a.guise.key.length - 1) || 0), a.guise.key === 'imam' ? 'sarung' : a.guise.woman ? 'hijab' : (['bapak', 'sarung', 'pemuda', 'sarung'] as Body[])[a.id % 4], true);
      if (a.guise.key === 'imam') { w.me.shirt = new THREE.Color('#e9e6dc'); w.me.head = new THREE.Color('#f2f0ea'); }
      a.scale = w.me.scale; w.who = a.who ? { id: a.who.id, name: a.who.name } : undefined;
    }
    // Mukena putih dipakai di saf, dan dilepas lagi sebelum pulang.
    if (!!a.veil !== !!w.plain) { const { me } = w; if (a.veil) { w.plain = { body: me.body, shirt: me.shirt, bottom: me.bottom, head: me.head }; Object.assign(me, { body: 'hijab', shirt: WHITE, bottom: WHITE, head: WHITE }); } else { Object.assign(me, w.plain); w.plain = undefined; } }
    if (!a.guise && a.who && w.who?.id !== a.who.id) { w.me = this.look(a.who); w.who = { id: a.who.id, name: a.who.name }; a.scale = w.me.scale; }
    const { me } = w, fresh = !w.shown, before = Math.floor(me.phase * 2);
    w.shown = a.shown; w.x = a.x; w.z = a.z; w.rot = a.rot; w.ox = w.oz = 0;
    if (!a.shown) return;
    Object.assign(me, { x: a.x, z: a.z, rot: a.rot, act: a.act, phase: a.phase, prop: a.tool, left: a.left, visible: true });
    const ground = a.seat !== undefined ? a.seat - 0.45 * me.scale + height(a.z, a.x) : height(a.z, a.x);
    this.floor.set(a.id, fresh ? ground : THREE.MathUtils.damp(this.floor.get(a.id) ?? ground, ground, 12, dt)); me.y = this.floor.get(a.id)! + a.lift;
    if (a.moved > 0 && Math.floor(me.phase * 2) !== before) { const side = before % 2 ? 1 : -1, s = Math.sin(me.rot), c = Math.cos(me.rot); water.foot(a.x + s * 0.3 + c * 0.1 * side, height(a.z, a.x), a.z + c * 0.3 - s * 0.1 * side, s, c, (a.act === 'lari' ? 1.5 : 0.9) * me.scale); }
  }
  private floor = new Map<number, number>();
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);

  /** `free` mengeluarkan kucing dari benda padat, `push` untuk orang. */
  constructor(scene: THREE.Scene, free: (p: { x: number; z: number }) => void, private push: (p: { x: number; z: number }) => void) {
    const cloth = enhance(new THREE.MeshLambertMaterial({ vertexColors: true }), { tint: true });
    const metal = enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 }), { tint: true });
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
    for (const i of [42, 44]) this.meets.push({ pair: [this.walkers[i], this.walkers[i + 1]], phase: 'pergi', left: 0, spot: i === 42 ? 1 : 0 });
    for (let i = 0; i < 9; i++) { const w = this.walker(i + 200, { path: [[0, 0]], loop: 'once' }); w.shown = false; this.home.push(w); }
    for (let i = 0; i < FAR; i++) {
      const side = i % 2 ? 1 : -1;
      this.far.push({ me: this.person(i * 3 + 7), x: side * (44 + Math.random() * 48), z: i % 4 < 2 ? 21.2 + Math.random() * 1.8 : 33.7 + Math.random() * 2, v: (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 0.4) });
    }

    // Sepuluh motor, enam mobil, empat angkot. Tiap arah punya lajur motor dan lajur mobil.
    const counts = [6, 4, 10];
    for (let i = 0; i < 10; i++) { const p = this.person(i * 5 + 3, 'pengendara'); p.act = 'naik'; p.head.set(PAINTS[(i * 3) % 6]); this.riders.push(p); }
    this.kinds = [carGeo(), angkotGeo(), motorGeo()].map((g, k) => inst(g, counts[k], metal));
    // Lampu depan dan belakang, cukup terang untuk memicu bloom dan memantul di aspal basah.
    this.lights = [0, 1, 2].map((k) => inst(lampGeo(k), counts[k], new THREE.MeshBasicMaterial({ vertexColors: true })));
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

  /** Berapa orang yang sudah memakai badan dan warna baju yang sama. */
  private worn = new Map<string, number>();
  /** `fresh` memilih baju yang paling jarang dipakai badan yang sama, supaya tidak ada orang kembar di jalan. */
  private person(i: number, body?: Body, fresh = false): Person {
    const r = (k: number) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }, pick = (a: string[], k: number) => new THREE.Color(a[Math.floor(r(k) * a.length)]).multiplyScalar(0.9 + r(k + 9) * 0.2);
    const b = body ?? (['bapak', 'hijab', 'pemuda', 'mbak', 'hijab', 'pemuda', 'sarung'] as Body[])[Math.floor(r(1) * 7)];
    let shirt = pick(SHIRTS, 4);
    if (fresh) {
      const n = SHIRTS.length, first = Math.floor(r(4) * n), count = (k: number) => this.worn.get(b + k) ?? 0;
      let best = first; for (let k = 1; k < n; k++) if (count((first + k) % n) < count(best)) best = (first + k) % n;
      this.worn.set(b + best, count(best) + 1); shirt = new THREE.Color(SHIRTS[best]).multiplyScalar(0.9 + r(13) * 0.2);
    }
    return { body: b, act: 'jalan', phase: r(2), x: 0, y: 0, z: 0, rot: 0, scale: (b === 'hijab' || b === 'mbak' ? 0.89 : 0.95) + r(3) * 0.09, shirt, bottom: b === 'sarung' ? pick(['#5a4436', '#3d4c5c', '#5c3f4a', '#3f5444'], 5) : pick(TROUSERS, 5), head: pick(SCARVES, 6), tone: 0.78 + r(7) * 0.5, propColor: pick(SHIRTS, 8), visible: true };
  }
  private walker(i: number, o: Partial<Walker> & { path: Step3[]; loop: Loop; body?: Body; scale?: number; prop?: Prop }): Walker {
    const me = this.person(i, o.body, o.loop !== 'tugas');
    if (o.scale) me.scale = o.scale;
    me.prop = o.prop;
    return { seg: 0, t: Math.random(), dir: i % 2 ? 1 : -1, speed: 1.05 + Math.random() * 0.4, x: o.path[0][0], z: o.path[0][1], rot: 0, ox: 0, oz: 0, act: 'jalan', shown: true, stride: 0, wait: 0, pause: false, ...o, me };
  }
  /** Siapa melakukan apa. Jam kegiatan dalam pasangan mulai dan selesai. */
  private makeWalker(i: number): Walker {
    const W = this.walker.bind(this, i);
    // Semua berjalan di sisi kirinya sendiri, jadi yang berlawanan arah tidak bertemu muka.
    // Jalurnya di antara warung, bangku, dan tiang listrik, supaya tidak ada yang ditembus.
    if (i < 22) { const dir = i % 4 < 2 ? 1 : -1, r = Math.random(), z = i % 2 ? (dir > 0 ? 22.64 + r * 0.08 : 22.96 + r * 0.08) : dir > 0 ? 33.65 + r * 0.35 : 34.65 + r * 0.35; return W({ dir, path: [[-46, z], [46, z]], loop: 'wrap', ...(i % 5 === 2 ? { act: 'bawa', prop: 'belanja' } : {}) }); }
    if (i < 24) return W({ path: [[ZEBRA_X, 34.6], [ZEBRA_X, 22.9], [-9.3, 22.6], [-9.3, 10], [-9.3, -20], [0, -22.3]], loop: 'pingpong', pause: true });
    if (i < 29) return W({ path: [[-8.9 - (i % 3) * 0.3, 16.4], [-8.9 - (i % 3) * 0.3, -20.5], [-0.05 + (i % 2) * 0.15, -22.3], [-0.05 + (i % 2) * 0.15, 15.8]], loop: 'pingpong', pause: true });
    // Anak-anak dan warga yang mengurus halaman, digerakkan oleh life.ts
    if ((i > 28 && i < 34) || (i > 45 && i < 55)) return W({ path: [[-46, 22.75]], loop: 'tugas', shown: false });
    // Pembeli di warung, dan yang nongkrong di bangku plastik
    if (i < 37) return W({ path: [[[WARUNG_X - 1.3, 23.05], [WARUNG_X + 0.4, 23.15], [WARUNG_X + 1.5, 22.95]][i - 34] as [number, number]], loop: 'stand', rot: Math.PI + (i - 35) * 0.25, act: i === 35 ? 'diam' : 'bicara', hours: [[8, 19]], ...(i === 36 ? { body: 'hijab', prop: 'belanja', act: 'pegang' } : {}) });
    if (i < 39) return W({ path: [[[WARUNG_X + 4.3, 22], [WARUNG_X + 3.6, 22.3]][i - 37] as [number, number]], loop: 'sit', seat: 0.42, rot: i === 37 ? -0.5 : 0.7, act: 'duduk', body: i === 37 ? 'bapak' : 'sarung', hours: [[8, 11.5], [15.5, 19]] });
    // Penjual keliling mendorong gerobak
    if (i === 39) return W({ path: [[-44, 34.9], [44, 34.9]], loop: 'pingpong', scale: 1, speed: 1.1, body: 'bapak' });
    if (i < 42) return W({ scale: 1, speed: 0.85, act: 'dorong', body: 'bapak', cart: i - 40, path: i === 40 ? [[-20, ACROSS.z]] : [[2, FRONT.z]], loop: 'ring', rot: Math.PI / 2, dir: 1, hours: [BAKSO[i - 40]] });
    // Dua pasang warga yang datang untuk ngobrol sebentar, diatur oleh meet().
    if (i < 46) return W({ path: [[ENDS[i % 2], ENDS_Z]], loop: 'meet', speed: 1.15, act: 'jalan', shown: false });
    if (i === 55) return W({ path: [[GORENGAN_X, 20.98]], loop: 'stand', rot: 0, act: 'bicara', body: 'bapak', hours: [[14, 19]] });
    if (i < 58) return W({ path: [[GORENGAN_X - 0.4 + (i - 56) * 0.75, 22.65]], loop: 'stand', rot: Math.PI + (i - 56) * 0.3, act: i === 56 ? 'diam' : 'bicara', hours: [[15, 19]], dry: true });
    if (i < 60) return W({ path: [[-19.2 - (i - 58) * 1.1, 35.75]], loop: 'stand', rot: i === 58 ? -Math.PI / 2 : Math.PI / 2, act: 'bicara', body: 'sarung', hours: [[17, 19]], dry: true });
    const z = i % 2 ? 22.7 + Math.random() * 0.34 : 33.8 + Math.random() * 1.15;
    return W({ dir: i % 4 < 2 ? 1 : -1, path: [[-46, z], [46, z]], loop: 'wrap' });
  }

  /** Pengaman terakhir: badan yang masih bersinggungan digeser sampai lepas. Yang duduk, bekerja, atau berjualan tidak ikut bergeser. */
  private separate(dt: number, height: (z: number, x?: number) => number, player: P) {
    const { life } = this, list: { w: Walker; me: Person; a?: Life['agents'][number]; free: number; r: number; x: number; z: number }[] = [], IDLE = new Set<Act>(['diam', 'bicara', 'pegang', 'siaga', 'sorot', 'sapa']);
    for (const w of [...this.walkers, ...this.home]) {
      if (!w?.shown || w.lift || w.seat !== undefined) continue;
      const k = this.tasked.indexOf(w), a = k < 0 ? undefined : life?.agents[k], { me } = w;
      if (a && (a.seat !== undefined || a.lift || a.firm)) continue;
      const free = a ? (a.moved > 0.001 && a.act !== 'sapu' ? 1 : IDLE.has(a.act) && a.step !== 'serah terima alat' ? 0.35 : 0) : w.cart !== undefined || w.loop === 'sit' ? 0 : w.loop === 'stand' && !w.trek ? 0.15 : w.loop === 'meet' && !w.trek ? 0.2 : 1;
      list.push({ w, me, a, free, r: 0.24 * me.scale, x: me.x, z: me.z });
    }
    const most = dt * 1.8;
    for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) {
      const p = list[i], q = list[k], dx = p.x - q.x, dz = p.z - q.z, need = p.r + q.r, sum = p.free + q.free; if (!sum || Math.abs(dx) > need || Math.abs(dz) > need) continue;
      const d = Math.hypot(dx, dz); if (d >= need) continue;
      // Persis berimpit atau beradu muka: digeser ke kiri arah jalannya, bukan mundur.
      const lead = p.free >= q.free ? p : q, side = lead === p ? 1 : -1, lx = Math.cos(lead.me.rot) * side, lz = -Math.sin(lead.me.rot) * side;
      let nx = d > 0.02 ? dx / d : lx, nz = d > 0.02 ? dz / d : lz; const flat = nx * lx + nz * lz, turn = flat < 0 ? -0.7 : 0.7; nx += lx * turn; nz += lz * turn; const l = Math.hypot(nx, nz) || 1, m = Math.min(need - d, most) / l;
      p.x += (nx * m * p.free) / sum; p.z += (nz * m * p.free) / sum; q.x -= (nx * m * q.free) / sum; q.z -= (nz * m * q.free) / sum;
    }
    for (const p of list) {
      const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz), need = p.r + 0.3; if (p.free && d < need && d > 0.01) { const m = Math.min(need - d, most) / d; p.x += dx * m; p.z += dz * m; }
      if (p.x === p.me.x && p.z === p.me.z) continue;
      this.push(p); const mx = p.x - p.me.x, mz = p.z - p.me.z;
      if (p.a) { p.a.x = p.w.x = p.x; p.a.z = p.w.z = p.z; } else { p.w.ox += mx; p.w.oz += mz; }
      p.me.x = p.x; p.me.z = p.z; if (p.w.seat === undefined && !p.a) p.me.y = Math.max(p.me.y, height(p.z, p.x) - 0.02);
    }
  }
  /** Orang yang sedang bekerja di tempat, dengan titik tengah yang memuat sapunya. Dihitung sekali tiap frame. */
  private posted = new Map<Walker, P>();
  private post() {
    this.posted.clear();
    this.life?.agents.forEach((a, i) => {
      if (!a.shown || a.seat !== undefined || a.lift || (a.moved > 0.002 && a.act !== 'sapu')) return;
      const far = a.act === 'sapu' ? 0.3 : 0.1; this.posted.set(this.tasked[i], { x: a.x + Math.sin(a.rot) * far, z: a.z + Math.cos(a.rot) * far });
    });
  }
  /** Warga yang berjalan menepi dari pemain, calon penyewa, dan satu sama lain. */
  private dodge(w: Walker, i: number, player: { x: number; z: number }, dt: number) {
    let ax = 0, az = 0;
    const from = (x: number, z: number, r: number) => { const dx = w.x + w.ox - x, dz = w.z + w.oz - z, d = Math.hypot(dx, dz); if (d < r && d > 0.01) { const k = (r - d) / d; ax += dx * k; az += dz * k; } };
    from(player.x, player.z, 1.15);
    for (const o of this.others) from(o.x, o.z, 0.9);
    for (const o of this.traffic) if (Math.abs(o.x - w.x) < 3.5 && Math.abs(o.z - w.z) < 3.5) from(o.x, o.z, o.half + 0.5);
    // Gerobak dilewati dari samping: yang datang dari depan atau belakang menepi ke sisi yang lebih dekat.
    for (const c of this.rolling) {
      if (c.by === w) continue;
      const dx = w.x + w.ox - c.x, dz = w.z + w.oz - c.z, ck = Math.cos(c.dir), s = Math.sin(c.dir), along = Math.abs(dx * ck - dz * s), off = (w.x - c.x) * s + (w.z - c.z) * ck, room = c.wide + 0.5 - Math.abs(off);
      if (along > c.half + 1.6 || room <= 0) continue;
      const m = (off < 0 ? -1 : 1) * room; ax += s * m; az += ck * m;
    }
    // Orang lain dilewati dari sisi yang ruangnya cukup, mulai beberapa langkah sebelumnya. Yang berpapasan masing-masing menepi separuh, yang lebih lambat didahului.
    let most = 0.9, left = 0, right = 0; const s = Math.sin(w.rot), c = Math.cos(w.rot), pave = w.z > 21 ? (w.z < 24 ? [21.85, 23.8] : [33.2, 36.2]) : null;
    const pass = (x: number, z: number, room: number, share: number, reach: number) => {
      const dx = x - w.x, dz = z - w.z, along = dx * s + dz * c, off = dz * s - dx * c;
      if (along < -0.7 || along > reach || Math.abs(off) >= room) return;
      const step = (side: number) => { const m = side * room - off, at = w.z - s * m, out = pave ? Math.max(0, pave[0] - at, at - pave[1]) : 0; const shut = this.life && !this.life.world.free(w.x + s * along + c * m * share, w.z + c * along - s * m * share, 0.22) ? 2 : 0; return { m, bad: shut + out * 3 + Math.abs(m) - (side > 0 ? 0.05 : 0) }; };
      const [{ m }] = [step(1), step(-1)].sort((a, b) => a.bad - b.bad), v = m * share; if (v > 0) left = Math.max(left, v); else right = Math.min(right, v);
      if (share === 1) most = 1.3;
    };
    for (const at of this.posted.values()) pass(at.x, at.z, 0.9, 1, 2.6);
    for (let k = 0; k < this.walkers.length; k++) {
      const o = this.walkers[k]; if (k === i || !o.shown || o.cart !== undefined || this.posted.has(o) || Math.abs(o.x - w.x) > 3 || Math.abs(o.z - w.z) > 3) continue;
      const still = !o.trek && (o.loop === 'stand' || o.loop === 'sit' || o.loop === 'meet'), facing = Math.sin(o.rot) * s + Math.cos(o.rot) * c;
      if (still) pass(o.me.x, o.me.z, 0.75, 1, 2.4); else if (facing < -0.3) pass(o.x, o.z, 0.75, 0.5, 2.8); else pass(o.x, o.z, 0.65, facing > 0.7 && o.speed > w.speed ? 0.2 : 0.8, 1.5);
    }
    ax += c * (left + right); az -= s * (left + right);
    const l = Math.hypot(ax, az), k = l > most ? most / l : 1;
    w.ox = THREE.MathUtils.damp(w.ox, ax * k, 3.5, dt); w.oz = THREE.MathUtils.damp(w.oz, az * k, 3.5, dt);
  }

  update(dt: number, hour: number, player: { x: number; z: number }, height: (z: number, x?: number) => number, rain: number, water: Splash, cam: THREE.PerspectiveCamera, detail: number, day = 1) {
    this.shaded.length = 0; this.hour = hour; this.day = day;
    const eye = cam.position;
    const busy = rush(hour, this.busy), o = this.o, crossing: number[] = [], out = hour >= OPEN && hour < CLOSE, people = out ? Math.round(NEAR * busy) : 0, draw: Person[] = [];
    if (player.z > STREET.z0 - 0.4 && player.z < STREET.z1 + 0.4 && Math.abs(player.x - ZEBRA_X) < 2.4) crossing.push(player.z);
    for (const p of this.others) if (p.z > STREET.z0 + 0.3 && p.z < STREET.z1 - 0.3) crossing.push(p.z);

    // Arah kotaknya memakai aturan yang sama dengan kendaraan: 0 menghadap +x.
    this.rolling = this.walkers.filter((w) => w.cart !== undefined && w.shown && !this.first).map((by) => { const c = this.carts[by.cart!]; return { x: c.position.x, z: c.position.z, half: 0.92, wide: 0.5, dir: c.rotation.y - Math.PI / 2, by }; });
    if (this.life) {
      const life = this.life, tasked = new Set(this.tasked);
      life.update(Math.min(dt, 0.1), { quick: this.quick, pace: this.pace, sellers: this.sellers, tenants: this.residents, hour, day, rain, player, traffic: this.traffic, others: [...this.others, ...this.walkers.filter((w) => w.shown && !tasked.has(w)).map((w) => w.me), ...this.rolling.flatMap((c) => [-0.6, 0, 0.6].map((d) => ({ x: c.x + Math.cos(c.dir) * d, z: c.z - Math.sin(c.dir) * d })))] });
      for (const a of life.agents) if (a.shown && a.seat === undefined && !a.lift) this.shove(a);
      for (const { id, text, at } of life.said) this.greet.say(-700 - id, text, () => { const p = at(); return { x: p.x, y: height(p.z, p.x) + 1.95, z: p.z }; }, 0, 2.6);
      life.agents.forEach((a, i) => { this.follow(a, this.tasked[i], dt, height, water); if (a.shown && a.z > STREET.z0 && a.z < STREET.z1) crossing.push(a.z); });
      this.view!.update(dt, eye, detail, height); this.post();
    }
    this.neighbours(dt, hour);
    this.clock += dt;
    for (const m of this.meets) this.meet(m, dt, ((hour >= OPEN && hour < 11.5) || (hour >= 15 && hour < CLOSE - 0.7)) && rain <= 0.15, player);
    [...this.walkers, ...this.home, ...this.porch].forEach((w, i) => {
      if (!w) return;
      const { me } = w;
      if (w.loop === 'tugas') { if (w.shown) draw.push(me); return; }
      if (w.away !== undefined) return;
      if (w.loop !== 'once' && w.loop !== 'meet' && !w.who) {
        // Malam hari sebagian orang sudah masuk rumah. Mereka hanya muncul dan hilang saat jauh dari pemain.
        const want = (w.hours ? w.hours.some(([a, b]) => hour >= a && hour < b) : i * 7 % NEAR < people) && !(w.dry && rain > 0.15);
        // Tukang bakso datang dari trotoar seberang, di titik yang jauh dari pemain. Keduanya tidak berimpitan.
        if (want && !w.shown && w.cart !== undefined && !this.first) { const x = player.x > 0 ? -34 : 34; w.x = x; w.z = FRONT.z; w.rot = me.rot = x < 0 ? Math.PI / 2 : -Math.PI / 2; w.trek = undefined; const g = this.carts[w.cart], far = this.models[w.cart]?.ahead ?? 1.4; g.position.set(x - Math.sign(x) * far, height(w.z, x), w.z); g.rotation.y = w.rot; this.rounds[w.cart] = { at: 'depan', leg: 0, strolls: 0, rest: 0, calling: 0, out: 0, side: 0 }; }
        // Satu setengah jam sesudah tutup gerobaknya pasti sudah pulang, juga kalau waktunya dipercepat atau dilompati.
        const late = w.cart !== undefined && !want && this.talking !== w.cart && (hour < BAKSO[w.cart][0] || hour > BAKSO[w.cart][1] + 1.5);
        if (want !== w.shown && (late || Math.hypot(w.x - player.x, w.z - player.z) > (w.cart === undefined ? 15 : 22) || this.first)) { w.shown = want; w.trek = undefined; w.leaving = false; w.ox = w.oz = 0; }
        // Yang sedang berdiri tidak menunggu sampai pemain pergi. Kalau waktunya habis atau hujan turun, mereka berjalan pulang.
        else if (!want && w.shown && w.loop === 'stand' && !w.trek) this.goHome(w, player);
      }
      if (w.cart !== undefined) { this.carts[w.cart].visible = w.shown; if (!w.shown) this.models[w.cart]?.update(dt, 0, false, false, 0); }
      if (!w.shown) return;
      const chat = w.loop === 'meet' && !w.trek, still = (w.loop === 'stand' && !w.trek) || w.loop === 'sit' || chat, usual: Act = w.trek && w.cart === undefined ? (me.prop === 'belanja' ? 'bawa' : 'jalan') : w.act;
      const covered = rain > 0.2 && i % 5 < 3 && !still && !w.cart && w.act !== 'dorong' && w.act !== 'lari', hurry = rain > 0.25 && !covered && !still && usual === 'jalan' ? 1.8 : 1;
      // Penjual gerobak berhenti kalau ada orang tepat di depan gerobaknya.
      // Gerobak hanya menunggu juragan yang benar-benar berdiri di jalurnya, bukan yang cuma dekat.
      const lane = w.cart === undefined ? undefined : this.carts[w.cart], ls = lane ? Math.sin(lane.rotation.y) : 0, lc = lane ? Math.cos(lane.rotation.y) : 0, lx = lane ? player.x - lane.position.x : 0, lz = lane ? player.z - lane.position.z : 0, fore = lx * ls + lz * lc;
      const going = lane ? this.rounds[w.cart!].around ?? 0 : 0, held = lane ? fore > 0 && fore < (going > 0 ? 1.3 : 2.3) && Math.abs(lx * lc - lz * ls) < (going > 0 ? 0.66 : 0.8) : w.act === 'dorong' && Math.hypot(w.x + w.ox + Math.sin(me.rot) * 2 - player.x, w.z + w.oz + Math.cos(me.rot) * 2 - player.z) < 1.5;
      // Untuk warga lain juga, tapi paling lama 12 detik supaya jalannya tidak macet. Sesudah itu mereka yang menepi.
      let block = false; const ring = w.cart === undefined ? undefined : this.rounds[w.cart as 0 | 1];
      if (w.cart !== undefined) { const t = this.halt.get(w) ?? 0; block = this.ahead(w, [...this.others, ...[...this.walkers, ...this.home].filter((o) => o?.shown && o !== w && !o.lift).map((o) => o.me)]); this.halt.set(w, block ? t + dt : Math.max(0, t - dt * 4)); if (t > 2.5) block = false; }
      if (w.cart !== undefined) {
        const vend = this.sell(w, dt, player), o = this.rounds[w.cart]; if (this.first) block = true;
        // Juragan berdiri di jalurnya: ditunggu sebentar, lalu gerobaknya memutar lewat samping atau berbalik arah.
        if (ring) { ring.around = Math.max(0, (ring.around ?? 0) - dt); ring.jam = held && !vend && w.trek ? (ring.jam ?? 0) + dt : 0; if (ring.jam > 2.2) { ring.jam = 0; this.bypass(w, fore, lx * lc - lz * ls); } }
        if (!this.first && (vend || o.out > 0)) { this.tend(w, o, vend, dt, player, height); w.wait = 0; this.models[w.cart]?.update(dt, 0, false, Math.hypot(me.x - eye.x, me.z - eye.z) < (detail ? 14 : 8), U.uNight.value); draw.push(me); const gz = this.carts[w.cart].position.z; if (gz > STREET.z0 - 1 && gz < STREET.z1 + 1) crossing.push(THREE.MathUtils.clamp(gz, STREET.z0 + 0.3, STREET.z1 - 0.3)); return; }
        if (!this.first) { const gz = this.carts[w.cart].position.z; this.haul(w, held || block, dt, player, height, Math.hypot(me.x - eye.x, me.z - eye.z) < (detail ? 14 : 8)); draw.push(me); if (gz > STREET.z0 - 1 && gz < STREET.z1 + 1) crossing.push(THREE.MathUtils.clamp(gz, STREET.z0 + 0.3, STREET.z1 - 0.3)); return; }
      }
      // Kendaraan yang sedang lewat tepat di depan ditunggu dulu.
      const pass = !still && !w.lift && this.traffic.length ? this.inCar(w.x + w.ox + Math.sin(w.rot) * 0.9, w.z + w.oz + Math.cos(w.rot) * 0.9, 0.35) : undefined;
      let went = false;
      if (w.wait > 0) w.wait -= dt; else if (held || block || (pass && pass.v > 0.4 && !this.inCar(w.x + w.ox, w.z + w.oz, 0.3))) w.wait = w.cart === undefined ? 0.3 : 0.8; else { this.moveWalker(w, dt * hurry); went = true; }
      const moving = !still && went;
      // Di selasar dan tangga tidak ada yang perlu dihindari.
      if (w.lift) w.ox = w.oz = 0;
      // Gerobak yang sedang berhenti tidak ikut terdorong orang di dekatnya.
      else if (!still && (went || w.cart === undefined)) {
        this.dodge(w, i, player, dt);
        // Menepi saja kadang kurang, jadi warga tidak pernah masuk ke badan pemain atau ke benda padat.
        const p = { x: w.x + w.ox, z: w.z + w.oz }, dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
        if (d < 0.5) { const side = d > 0.01 ? [dx / d, dz / d] : [Math.cos(w.rot), -Math.sin(w.rot)]; p.x = player.x + side[0] * 0.5; p.z = player.z + side[1] * 0.5; }
        const car = this.inCar(p.x, p.z, 0.22);
        if (car) { const s = Math.sin(car.dir), k = Math.cos(car.dir), v = (p.x - car.x) * s + (p.z - car.z) * k, move = (v < 0 ? -1 : 1) * (car.wide + 0.22) - v; p.x += s * move; p.z += k * move; }
        for (const o of this.tasked) if (o.shown && o.me.act !== 'duduk') { const ex = p.x - o.me.x, ez = p.z - o.me.z, e = Math.hypot(ex, ez); if (e < 0.5 && e > 0.01) { const m = Math.min(0.5 - e, dt * 1.6) / e; p.x += ex * m; p.z += ez * m; } }
        this.shove(p, 0.32, w); this.push(p); w.ox = p.x - w.x; w.oz = p.z - w.z;
      }
      if (chat) { w.ox = THREE.MathUtils.damp(w.ox, 0, 3, dt); w.oz = THREE.MathUtils.damp(w.oz, 0, 3, dt); }
      const x = w.x + w.ox, z = w.z + w.oz;
      if (z > STREET.z0 && z < STREET.z1) crossing.push(z);
      if (w.cart !== undefined) { const g = this.carts[w.cart].position.z; if (g > STREET.z0 - 1 && g < STREET.z1 + 1) crossing.push(THREE.MathUtils.clamp(g, STREET.z0 + 0.3, STREET.z1 - 0.3)); }
      if (w.greet) w.greet = Math.max(0, w.greet - dt);
      const act: Act = w.greet ? (w.loop === 'sit' ? 'sapaduduk' : 'sapa') : !moving && !still ? 'diam' : covered ? 'payung' : hurry > 1 ? 'lari' : (chat || (w.loop === 'stand' && w.path[0][1] === 35.75)) && !w.trek ? (this.together(w, i) && Math.floor(this.clock / 4.5 + (i >> 1)) % 2 === i % 2 ? 'bicara' : 'diam') : usual, len = this.people.length(act), before = Math.floor(me.phase * 2);
      // Langkah animasi mengikuti jarak yang ditempuh, supaya kakinya tidak meluncur.
      const reach = act === 'lari' ? 2.05 : act === 'dorong' ? 0.86 : 1.12;
      me.phase += moving && act !== 'sapu' ? (dt * w.speed * hurry) / (reach * me.scale) : dt / len;
      me.act = act;
      if (moving && Math.floor(me.phase * 2) !== before) { const side = before % 2 ? 1 : -1, s = Math.sin(me.rot), cs = Math.cos(me.rot); water.foot(x + s * 0.3 + cs * 0.1 * side, height(z, x), z + cs * 0.3 - s * 0.1 * side, s, cs, (act === 'lari' ? 1.5 : 0.9) * me.scale); }
      const face = w.greet ? this.facing.get(w) ?? w.rot : w.rot;
      // Gerobak berat, jadi beloknya pelan.
      me.rot += Math.atan2(Math.sin(face - me.rot), Math.cos(face - me.rot)) * Math.min(1, dt * (w.cart === undefined ? 7 : 2));
      if (this.first) me.rot = w.rot;
      me.x = x; me.z = z;
      const ground = w.seat !== undefined ? w.seat - 0.45 * me.scale + height(z, x) : w.lift ?? height(z, x);
      me.y = this.first ? ground : THREE.MathUtils.damp(me.y, ground, 14, dt);
      me.visible = true;
      me.over = covered ? 'payung' : undefined; draw.push(me);
      if (covered) this.shaded.push(me);
      if (w.cart !== undefined) {
        const g = this.carts[w.cart], model = this.models[w.cart], ahead = model?.ahead ?? 1.4, from = [g.position.x, g.position.z];
        g.position.set(x + Math.sin(me.rot) * ahead, height(z, x), z + Math.cos(me.rot) * ahead);
        g.rotation.y = me.rot;
        model?.update(dt, Math.min(0.2, Math.hypot(g.position.x - from[0], g.position.z - from[1])), act === 'dorong', Math.hypot(g.position.x - eye.x, g.position.y - eye.y, g.position.z - eye.z) < (detail ? 14 : 8), U.uNight.value);
      }
    });
    if (!this.first) this.separate(dt, height, player);
    this.first = false;
    draw.push(...this.extra);
    this.far.forEach((f, i) => {
      f.x += f.v * dt;
      const ax = Math.abs(f.x);
      if (ax < 47 || ax > SPAN) f.v = Math.sign(f.x) * (ax < 47 ? 1 : -1) * Math.abs(f.v);
      Object.assign(f.me, { x: f.x, y: 0.02, z: f.z, rot: f.v > 0 ? Math.PI / 2 : -Math.PI / 2, phase: f.me.phase + (dt * Math.abs(f.v)) / 1.12 });
      // Orang di kejauhan ikut berkurang di luar jam ramai. Mereka muncul dan hilang hanya saat jauh dari pemain.
      const want = i * 7 % FAR < (out ? FAR * busy : 0); if (want !== f.on && (this.fresh || Math.hypot(f.x - player.x, f.z - player.z) > 26)) f.on = want;
      if (f.on) draw.push(f.me);
    }); this.fresh = false;
    this.cats.update(dt, player, height, rain);

    for (const m of this.lights) (m.material as THREE.MeshBasicMaterial).color.setScalar(0.5 + Math.max(U.uNight.value, rain * 0.6) * 5);

    o.scale.setScalar(1);

    const active = Math.round(VEHICLES * Math.min(1, 0.12 + busy * 0.9));
    const pace = (busy === 1 ? 0.55 : 1) * (1 - rain * 0.3);
    const jay = this.jaywalk(player); this.hush -= dt;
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
      const toZebra = (ZEBRA_X - v.x) * v.dir - 2.4 - v.len / 2;
      if (toZebra > -0.6 && crossing.some((z) => Math.abs(z - v.z) < 2.6)) room = Math.min(room, toZebra);
      if (jay.length) room = Math.min(room, this.warn(v, jay, dt)); else v.held = 0;
      for (const u of this.traffic) if (Math.abs(u.z - v.z) < 1.3) { const gap = (u.x - v.x) * v.dir; if (gap > 0) room = Math.min(room, gap - v.len / 2 - u.half - 1.2); }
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
    this.people.update(draw, cam, 5 + detail * 10, 30 + detail * 75, dt);
  }

  private facing = new Map<Walker, number>();
  /** Penyewa yang berpapasan saling menyapa. */
  private neighbours(dt: number, hour: number) {
    const list: Talker[] = [...this.riding];
    for (const w of [...this.home, ...this.porch]) {
      if (!w?.shown || !w.who || (w.lift ?? 0) > 0.5) continue;
      const wave = (x: number, z: number) => { this.facing.set(w, Math.atan2(x - w.me.x, z - w.me.z)); w.greet = 1.9; if (w.loop === 'once') w.wait = 1.9; };
      list.push({ ...w.who, x: w.me.x, y: w.me.y, z: w.me.z, mood: w.mood && w.loop === 'once' ? w.mood : 'santai', face: wave });
    }
    for (const t of list) { const old = this.seen.get(t.id); if (old) { Object.assign(old, t); } else this.seen.set(t.id, t); }
    for (const id of [...this.seen.keys()]) if (!list.some((t) => t.id === id)) this.seen.delete(id);
    this.greet.update(dt, hour, [...this.seen.values()]);
  }
  private seen = new Map<number, Talker>();

  private clock = 0;
  /** Lawan bicaranya sudah di tempat. Pasangan selalu bernomor genap lalu ganjil. */
  private together(w: Walker, i: number) { const o = this.walkers[i ^ 1]; return o.shown && !o.trek && Math.hypot(o.x - w.x, o.z - w.z) < 2; }
  /** Jalan yang mengitari pot, tiang, dan bangku. Kalau petanya tidak menemukan jalan, dipakai jalur `via`. */
  private way(a: P, b: P, via?: P[]): P[] { return this.life?.route(a, b) ?? stroll(a, b, via); }
  /** Jalan kaki ke ujung trotoar yang lebih jauh dari pemain, lalu menghilang di sana. */
  private goHome(w: Walker, player: P, lag = 0, via?: P[]) {
    const x = Math.abs(ENDS[0] - player.x) > Math.abs(ENDS[1] - player.x) ? ENDS[0] : ENDS[1];
    w.trek = this.way({ x: w.x, z: w.z }, { x, z: w.z > STREET.z1 ? 34.2 : ENDS_Z }, via); w.leaving = true; w.wait = lag;
  }
  private meet(m: Meeting, dt: number, want: boolean, player: P) {
    const { pair } = m;
    if (m.phase === 'pergi') {
      m.left -= dt;
      if (!want || m.left > 0) return;
      m.spot = (m.spot + 2) % CHATS.length;
      const c = CHATS[m.spot], side = Math.abs(ENDS[0] - player.x) > Math.abs(ENDS[1] - player.x) ? 0 : 1;
      pair.forEach((w, k) => {
        const to = { x: c.x + (k ? 0.55 : -0.55), z: c.z };
        // Saat permainan baru dibuka mereka sudah di tempatnya. Selebihnya datang dari ujung trotoar, yang satu sedikit di belakang.
        const at = this.first ? to : { x: ENDS[side], z: ENDS_Z };
        Object.assign(w, { x: at.x, z: at.z, ox: 0, oz: 0, shown: true, leaving: false, wait: this.first ? 0 : k * 1.1, trek: this.first ? undefined : this.way(at, to, c.via) });
      });
      m.phase = 'datang';
    } else if (m.phase === 'datang' || m.phase === 'ngobrol') {
      const ready = pair.every((w) => !w.trek);
      if (ready && m.phase === 'datang') { m.phase = 'ngobrol'; m.left = 25 + Math.random() * 25; }
      for (const [w, o] of [pair, [pair[1], pair[0]]]) if (!w.trek) w.rot = Math.atan2(o.x + o.ox - w.x, o.z + o.oz - w.z);
      if (m.phase === 'ngobrol') m.left -= dt;
      if (!want || (m.phase === 'ngobrol' && m.left <= 0)) { m.phase = 'pulang'; pair.forEach((w, k) => this.goHome(w, player, k * 1.1, m.phase === 'pulang' && !w.trek ? [...CHATS[m.spot].via].reverse() : undefined)); }
    } else if (pair.every((w) => !w.shown)) { m.phase = 'pergi'; m.left = 30 + Math.random() * 60; }
  }

  /** Mendorong gerobak. Yang mengikuti jalur adalah gerobaknya, dan beloknya berputar di roda, jadi moncongnya tidak menyapu trotoar atau taman. */
  private haul(w: Walker, stop: boolean, dt: number, player: P, height: (z: number, x?: number) => number, sharp: boolean) {
    const { me } = w, g = this.carts[w.cart!], model = this.models[w.cart!], far = model?.ahead ?? 1.4, c = g.position, from = { x: c.x, z: c.z }; let rot = g.rotation.y, x = c.x, z = c.z;
    if (w.wait > 0) w.wait -= dt;
    else {
      const nose = this.traffic.length ? this.inCar(x + Math.sin(rot) * 1.3, z + Math.cos(rot) * 1.3, 0.35) : undefined;
      if (stop || (nose && nose.v > 0.4)) w.wait = 0.8;
      else if (w.trek) {
        while (w.trek.length && Math.hypot(w.trek[0].x - x, w.trek[0].z - z) < (w.trek.length > 1 ? 0.12 : 0.05)) w.trek.shift();
        const [to] = w.trek;
        if (!to) w.trek = undefined;
        else {
          let off = Math.atan2(to.x - x, to.z - z) - rot; off = Math.atan2(Math.sin(off), Math.cos(off));
          // Putar balik di trotoar: pendorongnya memutar lewat sisi tembok, bukan lewat jalan raya.
          if (Math.abs(off) > 2.2 && z > 21 && Math.cos(rot + off / 2) * (z < 28 ? 1 : -1) < 0) off -= Math.sign(off) * Math.PI * 2;
          const o = this.rounds[w.cart!]; if (Math.abs(off) < 0.3) o.spin = undefined; else if (o.spin && Math.sign(off) !== o.spin) off += o.spin * Math.PI * 2;
          const turn = THREE.MathUtils.clamp(off, -dt * 0.85, dt * 0.85), go = Math.abs(off) > 0.12 ? 0 : Math.min(w.speed * dt, Math.hypot(to.x - x, to.z - z));
          rot += turn; x += Math.sin(rot) * go; z += Math.cos(rot) * go;
        }
      }
    }
    let bx = x - Math.sin(rot) * far, bz = z - Math.cos(rot) * far; const d = Math.hypot(bx - player.x, bz - player.z);
    // Juragan berdiri di tempat yang mau dilewati pendorongnya: tunggu.
    if (d < 0.45 && d < Math.hypot(me.x - player.x, me.z - player.z)) { const by = rot - g.rotation.y; if (Math.abs(by) > 1e-4) { this.rounds[w.cart!].spin = -Math.sign(by); w.wait = 0.8; } rot = g.rotation.y; ({ x, z } = from); bx = x - Math.sin(rot) * far; bz = z - Math.cos(rot) * far; }
    const step = Math.hypot(bx - me.x, bz - me.z), act: Act = step > 1e-4 ? 'dorong' : 'diam';
    me.phase += act === 'dorong' ? step / (0.86 * me.scale) : dt / this.people.length(act); me.act = act; me.rot = w.rot = rot; me.x = w.x = bx; me.z = w.z = bz; w.ox = w.oz = 0; me.y = THREE.MathUtils.damp(me.y, height(bz, bx), 14, dt); me.visible = true; me.over = undefined;
    c.set(x, height(z, x), z); g.rotation.y = rot;
    model?.update(dt, Math.min(0.2, Math.hypot(x - from.x, z - from.z)), act === 'dorong', sharp, U.uNight.value);
  }
  /** Lewat samping orang yang berdiri di jalur gerobak. Kalau trotoarnya terlalu sempit, berbalik arah. */
  private bypass(w: Walker, fore: number, beside: number) {
    const g = this.carts[w.cart!], o = this.rounds[w.cart!], { x, z } = g.position, s = Math.sin(g.rotation.y), c = Math.cos(g.rotation.y), at = (f: number, m: number): P => ({ x: x + s * f + c * m, z: z + c * f - s * m });
    const clear = (p: P) => (this.life?.world.free(p.x, p.z, 0.5) ?? true) && (p.z < 21 || (p.z < 28 ? p.z > 21.85 && p.z < 23.45 : p.z > 33.7 && p.z < 35.9));
    o.around = 9;
    for (const m of [beside + 1.05, beside - 1.05, beside + 0.9, beside - 0.9].sort((a, b) => Math.abs(a) - Math.abs(b))) {
      const way = [at(0.3, m), at(fore + 2, m), at(fore + 3.1, 0)]; if (![...way, at(fore, m), at(fore + 1, m)].every(clear)) continue;
      const [to] = w.trek!, far = (to.x - x) * s + (to.z - z) * c; w.trek = [...way.slice(0, far > fore + 3.4 ? 3 : 2), ...w.trek!]; return;
    }
    // Menuju kompleks: mundur dulu ke ujung trotoar, lalu dicoba lagi.
    if (o.at === 'dalam') { const back = { x: THREE.MathUtils.clamp(x - Math.sign(s || 1) * 7, FRONT.x0, FRONT.x1), z: FRONT.z }; if (Math.abs(back.x - x) > 1 && z > 21) w.trek = [back, ...w.trek!]; return; }
    const r = o.at === 'depan' ? FRONT : ACROSS; w.trek = [{ x: THREE.MathUtils.clamp(x - Math.sign(s || 1) * 9, r.x0, r.x1), z: r.z }];
  }
  /** Samping kiri gerobak cukup lapang untuk penjualnya berdiri melayani. */
  private roomy(w: Walker): boolean {
    const { y: rot } = this.carts[w.cart!].rotation, s = Math.sin(rot), c = Math.cos(rot), x = w.x + w.ox, z = w.z + w.oz;
    return [0, 1.05].every((f) => this.life?.world.free(x + c * 0.98 + s * f, z - s * 0.98 + c * f, 0.2) ?? true);
  }
  /** Berhenti berjualan: gerobaknya diam di tempat, penjualnya berjalan ke samping gerobak untuk melayani, lalu kembali ke gagang sebelum mendorong lagi. */
  private tend(w: Walker, o: Round, vend: boolean, dt: number, player: P, height: (z: number, x?: number) => number) {
    const { me } = w, { y: rot } = this.carts[w.cart!].rotation, s = Math.sin(rot), c = Math.cos(rot), bx = w.x + w.ox, bz = w.z + w.oz, WIDE = 0.98, LONG = 1.05, len = WIDE + LONG;
    const spot = (side: number, d: number): P => { const a = Math.min(d, WIDE) * side, f = Math.max(0, d - WIDE); return { x: bx + c * a + s * f, z: bz - s * a + c * f }; };
    // Penjual selalu melayani dari sisi kiri gerobak dan pembelinya di kanan. Kalau kirinya tertutup, dia melayani dari gagang.
    if (vend && o.out === 0) o.side = this.roomy(w) ? 1 : 0;
    const was = o.out; let want = rot, step = 0;
    if (o.side) {
      const next = THREE.MathUtils.clamp(was + ((vend ? 1 : -1) * dt * 1.05) / len, 0, 1), p = spot(o.side, next * len);
      // Tidak menabrak juragan yang berdiri di jalannya.
      if (Math.hypot(p.x - player.x, p.z - player.z) > 0.48 || Math.hypot(p.x - player.x, p.z - player.z) > Math.hypot(me.x - player.x, me.z - player.z)) o.out = next;
      step = Math.abs(o.out - was) * len; if (step < 1e-3) step = 0;
      // Frame terakhir masih menghadap arah jalannya. Berputar ke gagang dimulai sesudah itu.
      if (step > 0 && !vend && o.out === 0) o.out = 1e-5;
      if (step > 0) { const side = (o.out + was) * 0.5 * len < WIDE; want = (side ? rot + (o.side * Math.PI) / 2 : rot) + (vend ? 0 : Math.PI); }
      else if (vend) want = rot - (o.side * Math.PI) / 2;
    }
    if (vend && step === 0 && this.talking === w.cart) want = Math.atan2(player.x - me.x, player.z - me.z);
    const off = Math.atan2(Math.sin(want - me.rot), Math.cos(want - me.rot)); me.rot += THREE.MathUtils.clamp(off * Math.min(1, dt * 8), -dt * 7, dt * 7);
    // Menghadap gagang dulu, baru gerobaknya didorong lagi.
    if (!vend && step === 0 && o.out <= 1e-5) { if (Math.abs(off) > 0.05) o.out = 1e-5; else { me.rot = rot; o.side = 0; o.out = 0; } }
    const at = spot(o.side, o.out * len), act: Act = step > 0 ? 'jalan' : vend && (this.talking === w.cart || o.calling > 0 || (this.serving.get(w) ?? 0) > 0) ? 'bicara' : 'diam';
    me.phase += step > 0 ? step / (1.12 * me.scale) : dt / this.people.length(act); me.act = act; me.x = at.x; me.z = at.z; me.y = THREE.MathUtils.damp(me.y, height(at.z, at.x), 14, dt); me.visible = true; me.over = undefined;
  }
  /** Keliling tiap tukang bakso. Yang masuk kompleks bergantian tiap hari, yang satunya berjualan di trotoar. */
  readonly rounds: [Round, Round] = [{ at: 'seberang', leg: 0, strolls: 0, rest: 3, calling: 0, out: 0, side: 0 }, { at: 'depan', leg: 0, strolls: 1, rest: 1, calling: 0, out: 0, side: 0 }]; private rap = new Map<Walker, number>();
  private hour = 8; private fresh = true;
  private day = 1;
  /** Pilihan pemain di Settings. */
  busy: Busy = 'jam ramai';
  /** Tujuan berikutnya: menyusuri trotoar, sesekali menyeberang, atau masuk kalau gilirannya. Tidak pernah menunggu yang lain. */
  private roam(w: Walker, player: P) {
    const o = this.rounds[w.cart!], pick = (r: typeof FRONT): P => { const far = 8 + Math.random() * 10, { x } = this.carts[w.cart!].position, side = x + far > r.x1 ? -1 : x - far < r.x0 ? 1 : Math.random() < 0.5 ? 1 : -1; return { x: THREE.MathUtils.clamp(x + side * far, r.x0, r.x1), z: r.z }; };
    if (o.at === 'dalam') {
      if (++o.leg < INSIDE.length) { w.trek = [...INSIDE[o.leg]]; return; }
      o.at = 'depan'; o.strolls = 0;
    }
    // Sudah waktunya pulang: menyusuri trotoar ke ujung yang jauh dari juragan, tanpa mangkal lagi.
    if (!selling(w.cart!, this.hour)) { const { x } = this.carts[w.cart!].position, side = Math.abs(x - player.x) > 1 ? Math.sign(x - player.x) : 1; w.trek = [{ x: side * 44, z: o.at === 'depan' ? FRONT.z : ACROSS.z }]; return; }
    const mine = !o.done && (Math.floor(this.day) + w.cart!) % 2 === 0 && this.rounds[1 - w.cart!].at !== 'dalam' && this.hour < BAKSO[w.cart!][1] - 5;
    if (o.at === 'depan' && mine) { o.at = 'dalam'; o.leg = 0; o.done = true; w.trek = [...INSIDE[0]]; return; }
    if (mine || (o.strolls > 0 && Math.random() < 0.35)) {
      // Menyeberang di zebra cross. Arah yang berlawanan memakai sisi yang berbeda.
      const over = o.at === 'depan', x = over ? -5.9 : -7.2, from = over ? FRONT.z + 0.12 : ACROSS.z, to = over ? ACROSS.z : FRONT.z;
      o.at = over ? 'seberang' : 'depan'; w.trek = [{ x, z: from }, { x, z: to }]; if (mine) return; o.strolls = 0; return;
    }
    o.strolls++; w.trek = [pick(o.at === 'depan' ? FRONT : ACROSS)];
  }
  /** Berjualan: berkeliling, mengetuk mangkok, berhenti menawarkan, dan melayani pembeli. True kalau gerobaknya sedang berhenti. */
  private sell(w: Walker, dt: number, player: P): boolean {
    const o = this.rounds[w.cart!], near = Math.hypot(w.me.x - player.x, w.me.z - player.z), left = Math.max(0, (this.serving.get(w) ?? 0) - dt), busy = left > 0 || this.talking === w.cart, call = (this.shout.get(w) ?? 4 + w.cart! * 5) - dt, rap = (this.rap.get(w) ?? 2) - dt;
    if (left > 0) o.quiet = 22; else o.quiet = Math.max(0, (o.quiet ?? 0) - dt);
    this.serving.set(w, left); this.shout.set(w, call); this.rap.set(w, rap); o.calling = Math.max(0, o.calling - dt);
    const shut = !selling(w.cart!, this.hour);
    if (shut && this.talking !== w.cart && left <= 0) { o.rest = o.calling = 0; w.speed = 1.15;
      // Jalan pulangnya dihalangi juragan: ambil ujung yang satunya.
      const c = this.carts[w.cart!].position; if (w.trek && Math.abs(w.trek[0].x) > 40 && Math.abs(player.z - c.z) < 0.8 && Math.abs(player.x - c.x) < 2.6 && (w.trek[0].x - c.x) * (player.x - c.x) > 0) w.trek = undefined;
      if (!w.trek && o.out === 0) this.roam(w, player); return false; }
    w.speed = 0.85;
    // Baru buka lagi padahal tadi sedang pulang: batalkan pulangnya.
    if (w.trek && Math.abs(w.trek[0].x) > 40) w.trek = undefined;
    const offer = () => {
      this.shout.set(w, 9 + Math.random() * 6); this.rap.set(w, 3.5 + Math.random() * 2); o.calling = 2.6;
      if (near < 26) { const list = SELLERS[w.cart!].sound; this.greet.say(-500 - w.cart!, list[Math.floor(Math.random() * list.length)], () => ({ x: w.me.x, y: w.me.y + 1.95, z: w.me.z })); this.onShout(w.me.x, w.me.z); }
    };
    if (busy) return true;
    if (call < 0) offer(); else if (rap < 0) { this.rap.set(w, 3.5 + Math.random() * 2); this.onShout(w.me.x, w.me.z); }
    // Lamanya mangkal dihitung sejak penjualnya sampai di samping gerobak.
    if (o.rest > 0) { if (o.out >= 1 || !o.side) o.rest -= dt; return true; }
    if (!w.trek && o.out === 0) {
      // Sampai di satu perhentian: mangkal sebentar sambil menawarkan. Di tengah zebra cross tidak berhenti.
      if (o.rest === 0 && this.roomy(w)) { o.rest = 5 + Math.random() * 3; offer(); return true; }
      o.rest = 0; this.roam(w, player);
    }
    return false;
  }
  private moveWalker(w: Walker, dt: number) {
    if (w.trek) {
      let go = w.speed * dt;
      while (w.trek.length && go > 0) {
        const [to] = w.trek, dx = to.x - w.x, dz = to.z - w.z, d = Math.hypot(dx, dz);
        if (d > 0.01) w.rot = Math.atan2(dx, dz);
        if (d <= go) { w.x = to.x; w.z = to.z; go -= d; w.trek.shift(); } else { w.x += (dx / d) * go; w.z += (dz / d) * go; go = 0; }
      }
      if (!w.trek.length) { w.trek = undefined; if (w.leaving) { w.leaving = false; w.shown = false; if (w.loop === 'stand') [w.x, w.z] = w.path[0]; } }
      return;
    }
    if (w.loop === 'meet') return;
    if (w.loop === 'stand' || w.loop === 'sit') { w.x = w.path[0][0]; w.z = w.path[0][1]; return; }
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
        else if (next > last && w.loop === 'once') { w.shown = false; w.t = 1; const done = w.done; w.done = undefined; done?.(); }
        else if (next < 0 || next > last) { if (w.pause) w.wait = 3 + Math.random() * 8; w.t = THREE.MathUtils.clamp(w.t, 0, 1); w.dir = -w.dir as 1 | -1; }
        else { w.t = w.dir > 0 ? 0 : 1; w.seg = w.loop === 'ring' ? next % n : next; }
      }
      from = at(w.seg); to = at(w.seg + 1);
    }
    w.lift = from[2] === undefined && to[2] === undefined ? undefined : (from[2] ?? 0) + ((to[2] ?? 0) - (from[2] ?? 0)) * w.t;
    w.x = from[0] + (to[0] - from[0]) * w.t;
    w.z = from[1] + (to[1] - from[1]) * w.t;
    w.rot = Math.atan2((to[0] - from[0]) * w.dir, (to[1] - from[1]) * w.dir);
  }
}
