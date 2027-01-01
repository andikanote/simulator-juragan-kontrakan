import { isWeekend } from '../sim/calendar';
import { BACK_Z, BENCHES, BINS, FIELD, IN_X, ISLAND, LANE, OUT_X, PLOTS, POS, RACKS, TAP, WARUNG_X, at as front, doorSpots } from './layout';
import { guardJobs, type Guard } from './jaga';
import type { Jadwal } from '../sim/sholat';
import { Jamaah } from './jamaah';
import { BLOCKS, Grid, hits, route, type P, type Rect } from './nav';
import type { Act, Prop } from './people';
import { Playground, type Kid } from './play';

// Kegiatan warga yang punya tujuan. Setiap kegiatan memilih sasaran, memesannya, mendatanginya, mengerjakannya, mengubah dunia, lalu selesai.
// Berkas ini tidak menggambar apa pun. Gambarnya ada di lifefx.ts, permainan anak-anak ada di play.ts.

/** Satu langkah kegiatan. Tiap `yield` menerima lama frame berikutnya, dan hasil akhirnya berhasil atau tidak. */
export type Run = Generator<void, boolean, number>;
export type SmartKind = 'tanaman' | 'keran' | 'rak' | 'tong' | 'bangku' | 'area' | 'warung' | 'lapangan';
/** Benda yang bisa dipakai warga. `by` pemakainya, paling banyak `room` orang. */
export interface Smart { id: string; kind: SmartKind; x: number; z: number; /** Kegiatan yang boleh memakainya. */ uses: string[]; radius: number; room: number; by: Set<number>; /** Arah hadap pemakainya kalau harus tertentu. */ face?: number }
export interface Plant extends Smart { species: string; size: number; y: number; stem: number; /** Kelembapan tanah 0-1. */ moist: number }
export interface Litter { x: number; y: number; z: number; rot: number; vy: number; kind: number; area: number; on: boolean; size: number }
/** Area kebersihan: siapa pun yang bertugas menyapu ke `pile`, lalu membuangnya ke tong dan rak terdekat. */
export interface Area extends Smart { name: string; x0: number; x1: number; z0: number; z1: number; pile: P; bin: number; rack: number; cap: number; kinds: number[]; /** Debu 0-1. */ dust: number }
export interface Bin extends Smart { fill: number }
export interface Traits { rajin: number; ramah: number; lincah: number }

export interface Agent {
  id: number; name: string; child: boolean; job: string; traits: Traits; hours: [number, number][]; areas: number[];
  x: number; z: number; rot: number; lift: number; act: Act; phase: number; scale: number; speed: number; shown: boolean; seat?: number;
  /** Rak tempat alatnya dipinjam, -1 kalau alat sendiri. */ rack: number; /** Penyewa yang sedang diperankan. */ who?: Resident;
  /** Sedang melangkahi bangku, jadi tidak boleh digeser orang lain. */ firm?: boolean; tool?: Prop; left?: Prop; energy: number; /** Isi gembor dan isi pengki. */ water: number; load: number;
  /** Perempuan, dan sedang memakai mukena. */ woman?: boolean; veil?: boolean; /** Orang yang dipinjam badannya oleh jamaah. */ guise?: { key: string; woman: boolean };
  activity: string; goal: string; step: string; until: string; target: Smart | null; spot: P | null; look: P | null; path: P[]; progress: number; clock: number; limit: number;
  cool: Map<string, number>; fail: string; run: Run | null; held: Smart[]; /** Jarak yang benar-benar ditempuh frame ini. */ moved: number; idle: number;
}
export interface World {
  /** Titik kosong untuk berdiri dengan jari-jari `r`. */ free(x: number, z: number, r: number): boolean;
  /** Semua benda padat setinggi badan. */ solid(): Rect[];
  /** Keluarkan dari benda padat. */ push(p: P): void;
  height(z: number, x?: number): number;
  /** Lama satu putaran gerakan dalam detik. */ length(act: Act): number;
  /** Ujung corong dan jalur ujung sapu di ruang badan. */ spout: { x: number; y: number; z: number }; tips: { x: number; y: number; z: number }[];
  /** Bagian ayunan sapu yang menyentuh tanah. */ touch: readonly [number, number];
}
export interface Resident { id: number; name: string; female: boolean }
/** Tukang bakso keliling: tempat berdiri pembeli, dan cara menahannya supaya berhenti. */
export interface Seller { id: number; name: string; x: number; z: number; spot: P; rot: number; stop(seconds: number): void; free: boolean }
export interface Now { /** Waktu sedang dipercepat atau dilompati. */ quick?: boolean; /** Kelipatan kecepatan jam, 1 sampai 4. */ pace?: number; /** Penyewa yang sedang ada di kamarnya. */ tenants?: Resident[]; sellers?: Seller[]; hour: number; day: number; rain: number; player: P; /** Orang lain yang perlu dihindari. */ others: P[]; /** Kendaraan yang sedang bergerak. */ traffic: { x: number; z: number; half: number; v: number }[] }
/** Kejadian yang digambar: air dari corong, debu sapu, dan sampah yang jatuh ke tong. */
export type Fx = { kind: 'air' | 'debu' | 'buang'; x: number; y: number; z: number; tx: number; ty: number; tz: number; plant?: Plant };
/** Jejak satu kegiatan, untuk pemeriksa dan pengujian. */
export interface Report { id: number; activity: string; ok: boolean; why: string }

interface Job { name: string; goal: string; until: string; limit: number; cooldown: number; score(a: Agent): number; run(a: Agent): Run }
export const THIRSTY = 0.45, WET = 0.92;
const LITTER = 130, REACH = 0.42;
const angle = (from: P, to: P) => Math.atan2(to.x - from.x, to.z - from.z), dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const within = (hours: [number, number][], h: number) => hours.some(([a, b]) => h >= a && h < b);
/** Jam kegiatan warga. Di luar jam ini mereka di rumah, kecuali yang ronda. */
export const OPEN = 8, CLOSE = 19;
/** Jalur kendaraan di dalam kompleks dan aspal jalan raya. */
export const onLane = (x: number, z: number) => (z < 23.9 && (Math.min(Math.abs(x - IN_X), Math.abs(x - OUT_X)) < LANE || (Math.abs(z - BACK_Z) < LANE && Math.abs(x) < 13))) || (z > 23.9 && z < 33.1);
const onPlot = (x: number, z: number) => PLOTS.some((p) => Math.abs(x - p.x) < p.w / 2 + 0.1 && Math.abs(z - p.z) < p.d / 2 + 0.1) && !(x > -16 && x < -14.1);
/** Apakah jalan kaki dari a ke b tidak menembus bangunan. */
export function reachable(a: P, b: P) {
  const inside = (p: P, r: (typeof BLOCKS)[number]) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1, way = [a, ...route(a, b)];
  return way.every((p, i) => !i || BLOCKS.every((r) => inside(way[i - 1], r) || inside(p, r) || !hits(way[i - 1], p, r, 0)));
}
/** Ruang batang yang tidak bisa didekati, dikalikan ukuran tanamannya. */
const STEM: Record<string, number> = { bugenvil: 0.55, semak: 0.42, pucuk: 0.32, palem: 0.32, pisang: 0.3 };

const AREAS: Omit<Area, keyof Smart | 'dust'>[] = [
  { name: 'Teras deret lama', x0: -15.25, x1: -14.85, z0: 3, z1: 13.2, pile: { x: -15.05, z: 13.4 }, bin: 0, rack: 0, cap: 12, kinds: [0, 1, 3] },
  { name: 'Halaman depan', x0: -7.4, x1: 0.6, z0: 12.6, z1: 16, pile: { x: 1, z: 15.7 }, bin: 0, rack: 0, cap: 20, kinds: [0, 1, 0, 2, 4] },
  { name: 'Lapangan bermain', x0: -7.4, x1: -2.6, z0: -16, z1: -5, pile: { x: -3, z: -4.5 }, bin: 0, rack: 0, cap: 18, kinds: [0, 0, 1, 2, 4] },
  { name: 'Trotoar depan', x0: -6.5, x1: 6.5, z0: 21.9, z1: 22.9, pile: { x: -6.9, z: 22.3 }, bin: 0, rack: 0, cap: 14, kinds: [0, 1, 2, 3] },
  { name: 'Depan Rumah Juragan', x0: -10, x1: -1.4, z0: 34.6, z1: 35.8, pile: { x: -2.75, z: 35.7 }, bin: 2, rack: 2, cap: 14, kinds: [0, 0, 1, 4] },
  { name: 'Sekitar warung', x0: 27.6, x1: 34, z0: 22.7, z1: 23.2, pile: { x: 27.2, z: 22.9 }, bin: 1, rack: 1, cap: 14, kinds: [2, 3, 3, 1, 2] },
];
/** Tempat warga masuk dan pulang: ujung trotoar dan depan gerbang. */
const DOORS: P[] = [{ x: -46, z: 22.75 }, { x: 46, z: 22.75 }, { x: -46, z: 34.4 }, { x: 46, z: 34.4 }, { x: -11, z: 22.7 }, { x: 14.4, z: 22.7 }, { x: -19.8, z: 34.8 }, { x: 5, z: 34.8 }];
const SHOP: P[] = [{ x: WARUNG_X - 0.45, z: 22.75 }, { x: WARUNG_X + 0.95, z: 22.75 }, { x: WARUNG_X - 2.1, z: 22.75 }];

const ADULTS: { name: string; job: string; areas: number[]; hours: [number, number][]; traits: Traits; at: P }[] = [
  { name: 'Bu Yati', job: 'pengurus halaman', areas: [0, 1, 2], hours: [[OPEN, CLOSE]], traits: { rajin: 0.95, ramah: 0.5, lincah: 0.5 }, at: { x: -13.7, z: 12 } },
  { name: 'Pak Slamet', job: 'tukang kebun', areas: [3], hours: [[OPEN, CLOSE]], traits: { rajin: 0.9, ramah: 0.4, lincah: 0.4 }, at: { x: -8.8, z: 34.9 } },
  { name: 'Mbak Lastri', job: 'penjaga rumah', areas: [4], hours: [[OPEN, CLOSE]], traits: { rajin: 0.7, ramah: 0.85, lincah: 0.6 }, at: { x: -4.6, z: 35.2 } },
  { name: 'Pak Dul', job: 'penjaga warung', areas: [5, 3], hours: [[OPEN, CLOSE]], traits: { rajin: 0.75, ramah: 0.95, lincah: 0.4 }, at: { x: 27, z: 22.8 } },
  { name: 'Bu Imah', job: 'pencinta tanaman', areas: [1], hours: [[OPEN, CLOSE]], traits: { rajin: 0.65, ramah: 0.8, lincah: 0.5 }, at: { x: 24.5, z: 22.8 } },
];
const KIDS = ['Bagas', 'Sari', 'Ucok', 'Nisa', 'Rizki', 'Putri'];
/** Aturan lingkungan: anak-anak hanya boleh bermain Senin sampai Jumat, jam 15.00 sampai 18.00. */
export const playHours = (day: number): [number, number][] => (isWeekend(day) ? [] : [[15, 18]]);
/** Penyewa menyiram sebelum berangkat dan sepulang kerja. */
const TENANT_HOURS: [number, number][] = [[6.3, 8.6], [16, 18.2]];
/** Tanaman di dalam kompleks dan di depan temboknya diurus penyewa. Warga hanya mengurus sekitar warung dan seberang jalan. */
export const ofKontrakan = (p: P) => p.x < 21 && p.z < 24;

export interface Saved { moist: number[]; dust: number[]; dirt: number[]; bins: number[] }

export class Life {
  readonly agents: Agent[] = []; readonly plants: Plant[] = []; readonly areas: Area[] = []; readonly litter: Litter[] = []; readonly bins: Bin[]; readonly smart: Smart[] = [];
  readonly jamaah: Jamaah;
  /** Pinjam orang yang sedang lewat untuk ikut salat, trotoar tempat dia biasa berjalan, dan pengembaliannya. Diisi dari crowd.ts. */
  lend?: (id: number) => { x: number; z: number; rot: number; woman: boolean; key: number } | null; lane?: (id: number) => number; settle?: (id: number, at: P) => void;
  onAzan?: (j: Jadwal) => void;
  readonly play: Playground; readonly fx: Fx[] = []; readonly reports: Report[] = [];
  /** Pengki yang tergeletak di depan tumpukan. */
  readonly pans = new Map<number, { x: number; z: number; rot: number }>();
  /** Gembor yang sedang diisi di bawah keran. */
  filling = false;
  private grid: Grid; private stale = NaN;
  private slots = new Map<number, number>();
  now: Now = { hour: 8, day: 1, rain: 0, player: { x: 0, z: 0 }, others: [], traffic: [] };
  private clock = NaN; private racks: Smart[]; private tap: Smart; private benches: Smart[]; private shop: Smart; private started = false; private leafDebt = 0;
  private jobs: Job[];

  constructor(readonly world: World, plants: { species: string; x: number; z: number; y: number; size: number }[], private random: () => number = Math.random) {
    // Jalur kendaraan dan taman dilewati hanya kalau memang lebih dekat.
    this.grid = new Grid((x, z) => (x > ISLAND.x0 && x < ISLAND.x1 && z > ISLAND.z0 && z < ISLAND.z1 ? 4 : onPlot(x, z) ? 2 : onLane(x, z) ? 1.4 : 1));
    const smart = <T extends object>(kind: SmartKind, id: string, x: number, z: number, uses: string[], radius: number, room: number, more: T): Smart & T => { const s = { id, kind, x, z, uses, radius, room, by: new Set<number>(), ...more }; this.smart.push(s); return s; };
    plants.forEach((p, i) => { if (p.species.startsWith('pot') || p.species in STEM) this.plants.push(smart('tanaman', `${p.species}-${i}`, p.x, p.z, ['siram'], 1.2, 1, { species: p.species, size: p.size, y: p.y, stem: (STEM[p.species] ?? 0.19) * p.size, moist: 0.2 + random() * 0.6 })); });
    AREAS.forEach((a, i) => this.areas.push(smart('area', `area-${i}`, a.pile.x, a.pile.z, ['sapu'], 2, 1, { ...a, dust: 0.3 + random() * 0.4 })));
    this.bins = BINS.map((b, i) => smart('tong', `tong-${i}`, b.x, b.z, ['buang'], 0.7, 1, { fill: random() * 0.4 }));
    this.racks = RACKS.map((r, i) => smart('rak', `rak-${i}`, r.x, r.z, ['sapu', 'siram'], 0.7, 3, { face: r.face }));
    this.tap = smart('keran', 'keran-0', TAP.x, TAP.z + 0.32, ['siram'], 0.7, 1, { face: Math.PI });
    this.benches = BENCHES.map((b, i) => smart('bangku', `bangku-${i}`, b.x, b.z, ['istirahat'], 0.6, 3, { face: b.rot }));
    this.shop = smart('warung', 'warung-0', WARUNG_X, 22, ['belanja'], 1.2, 3, { face: Math.PI });
    const field = smart('lapangan', 'lapangan-0', (FIELD.x0 + FIELD.x1) / 2, (FIELD.z0 + FIELD.z1) / 2, ['main', 'sapu'], 6, 9, {});
    for (let i = 0; i < LITTER; i++) this.litter.push({ x: 0, y: 0, z: 0, rot: 0, vy: 0, kind: 0, area: -1, on: false, size: 1 });
    this.areas.forEach((a, i) => { const n = Math.round(a.cap * (0.45 + random() * 0.45)); for (let k = 0; k < n; k++) this.drop(i, 0); });
    ADULTS.forEach((d, i) => { const a = this.agent(i, d.name, false, d.job, d.traits, d.hours, d.areas, d.at); a.woman = !d.name.startsWith('Pak'); this.agents.push(a); });
    KIDS.forEach((name, i) => this.agents.push(this.agent(ADULTS.length + i, name, true, 'murid', { rajin: 0.3, ramah: 0.4 + random() * 0.6, lincah: 0.6 + random() * 0.4 }, [], [], { x: -6.8 + i * 0.8, z: -7 - (i % 2) * 2 })));
    this.guards = guardJobs(this).map((g, i) => { const a = this.agent(ADULTS.length + KIDS.length + i, g.name, false, 'ronda', { rajin: 0.8, ramah: 0.8, lincah: 0.4 }, [], [], { x: POS.x, z: POS.z + 3 }); this.agents.push(a); return { ...g, a }; });
    for (let i = 0; i < 2; i++) { const a = this.agent(this.agents.length, 'Penyewa', false, 'penyewa', { rajin: 0.8, ramah: 0.6, lincah: 0.5 }, TENANT_HOURS, [], { x: 0, z: 0 }); this.helpers.push(a); this.agents.push(a); }
    this.jamaah = new Jamaah(this, (i) => { const a = this.agent(this.agents.length, i ? 'Jamaah' : 'Ustaz Hamid', false, 'jamaah', { rajin: 1, ramah: 0.6, lincah: 0.3 + random() * 0.5 }, [], [], { x: -46, z: 34.4 }); this.agents.push(a); return a; }, random);
    this.play = new Playground(this, field, random);
    this.jobs = this.makeJobs();
  }
  private agent(id: number, name: string, child: boolean, job: string, traits: Traits, hours: [number, number][], areas: number[], at: P): Agent {
    return { id, name, child, job, traits, hours, areas, x: at.x, z: at.z, rot: this.random() * 6, lift: 0, act: 'diam', phase: this.random(), scale: 1, speed: child ? 1.35 : 1.1 + traits.lincah * 0.3, shown: false, energy: 0.7 + this.random() * 0.3, water: 0, load: 0, activity: '', goal: '', step: '', until: '', target: null, spot: null, look: null, path: [], progress: 0, clock: 0, limit: 0, cool: new Map(), fail: '', run: null, held: [], moved: 0, idle: 0, rack: -1 };
  }
  get kids() { return this.agents.filter((a) => a.child) as Kid[]; }
  /** Yang ronda malam, dan dua penyewa yang bisa sedang menyiram. */
  readonly guards: Guard[]; /** Gelas kopi di meja pos. */ cups: { x: number; y: number; z: number; held: boolean }[] = []; private helpers: Agent[] = [];
  private done = new Map<number, number>();
  /** Penyewa yang sedang di luar mengurus tanaman, supaya tidak disuruh berangkat juga. */
  get busy(): Set<number> { return new Set([...this.helpers, ...this.jamaah.extras].flatMap((a) => ((a.shown || a.job === 'jamaah') && a.run && a.who ? [a.who.id] : []))); }
  /** Kamar lantai bawah yang terasnya memuat tanaman ini, 0 kalau milik bersama. */
  owner(p: P): number {
    for (const d of doorSpots) { if (d.y) continue; const s = Math.sin(d.ry), c = Math.cos(d.ry), dx = p.x - d.fx, dz = p.z - d.fz; if (Math.abs(dx * c - dz * s) <= d.w / 2 && dx * s + dz * c > 0 && dx * s + dz * c < 3.2) return d.id; }
    return 0;
  }

  // ---------- Keadaan dunia ----------
  /** Kebersihan satu area, 0 kotor sampai 1 bersih. */
  clean(i: number) { const a = this.areas[i]; return 1 - 0.65 * Math.min(1, this.dirt(i).length / a.cap) - 0.35 * a.dust; }
  dirt(i: number) { return this.litter.filter((l) => l.on && l.area === i); }
  /** Jatuhkan sehelai daun atau sampah di satu area. `high` tinggi jatuhnya. */
  private drop(area: number, high: number) {
    const a = this.areas[area], l = this.litter.find((x) => !x.on);
    if (!l || this.dirt(area).length >= a.cap) return;
    for (let k = 0; k < 8; k++) {
      const x = a.x0 + this.random() * (a.x1 - a.x0), z = a.z0 + this.random() * (a.z1 - a.z0);
      if (!this.world.free(x, z, 0.12)) continue;
      Object.assign(l, { x, z, y: high, vy: 0, rot: this.random() * 6.28, kind: a.kinds[Math.floor(this.random() * a.kinds.length)], area, on: true, size: 0.8 + this.random() * 0.5 });
      return;
    }
  }
  private weather(dt: number) {
    const { hour, day, rain } = this.now, at = day * 24 + hour, raw = Number.isNaN(this.clock) ? 0 : at - this.clock, passed = clamp(raw, 0, 48);
    const before = this.clock; this.clock = at;
    // Tanah mengering lebih cepat di siang hari, dan basah lagi oleh hujan.
    const sun = hour > 9 && hour < 16 ? 0.05 : 0.015;
    for (const p of this.plants) p.moist = clamp(p.moist - passed * sun * (p.species.startsWith('pot') ? 1 : 0.3) + rain * dt * 0.02, 0, 1);
    for (const a of this.areas) a.dust = clamp(a.dust + passed * 0.02 - rain * dt * 0.01, 0, 1);
    // Waktu yang dilompati pemain tetap dipakai warga untuk mengurus halaman, hanya tidak digambar.
    if (passed > 0.75) {
      const shift = Math.min(1, passed / 12);
      for (const p of this.plants) if (this.thirsty(p) && (!ofKontrakan(p) || this.now.tenants?.length) && this.random() < shift) p.moist = 0.5 + this.random() * 0.4;
      this.areas.forEach((a, i) => { if (this.open(a, this.agents[0]) && this.random() < shift) { const l = this.dirt(i), n = Math.floor(l.length * 0.7); for (const x of l.slice(0, n)) x.on = false; a.dust *= 0.5; this.bins[a.bin].fill = Math.min(1, this.bins[a.bin].fill + n * 0.012); } });
    }
    this.leafDebt += Math.min(passed, 6) * 0.5 + dt / 60;
    for (; this.leafDebt > 1; this.leafDebt--) this.drop(Math.floor(this.random() * this.areas.length), 2.4 + this.random());
    // Truk sampah mengosongkan tong tiap jam lima pagi.
    if (Number.isFinite(before) && passed > 0 && Math.floor((at - 5) / 24) > Math.floor((before - 5) / 24)) for (const b of this.bins) b.fill = 0;
    for (const l of this.litter) if (l.on && l.y > 0) { l.y = Math.max(0, l.y - dt * 0.75); const s = Math.sin(l.y * 5 + l.rot) * dt * 0.35; l.x += s; l.rot += s * 4; }
  }
  save(): Saved { const r = (v: number) => Math.round(v * 100) / 100; return { moist: this.plants.map((p) => r(p.moist)), dust: this.areas.map((a) => r(a.dust)), dirt: this.areas.map((_, i) => this.dirt(i).length), bins: this.bins.map((b) => r(b.fill)) }; }
  /** Simpanan dari denah yang berbeda diabaikan, jadi simpanan lama tetap bisa dibuka. */
  restore(s: Saved | undefined) {
    this.clock = NaN;
    if (!s) return;
    const fits = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v));
    if (fits(s.moist, this.plants.length)) this.plants.forEach((p, i) => { p.moist = clamp(s.moist[i], 0, 1); });
    if (fits(s.dust, this.areas.length)) this.areas.forEach((a, i) => { a.dust = clamp(s.dust[i], 0, 1); });
    if (fits(s.bins, this.bins.length)) this.bins.forEach((b, i) => { b.fill = clamp(s.bins[i], 0, 1); });
    if (fits(s.dirt, this.areas.length)) { for (const l of this.litter) l.on = false; this.areas.forEach((a, i) => { for (let k = 0; k < Math.min(a.cap, s.dirt[i]); k++) this.drop(i, 0); }); }
  }

  // ---------- Pesan benda ----------
  open(s: Smart, a: Agent) { return s.by.has(a.id) || s.by.size < s.room; }
  take(s: Smart, a: Agent) { if (!this.open(s, a)) return false; s.by.add(a.id); if (!a.held.includes(s)) a.held.push(s); a.target = s; return true; }
  drop_(s: Smart, a: Agent) { s.by.delete(a.id); a.held = a.held.filter((x) => x !== s); if (a.target === s) a.target = null; }

  // ---------- Gerak dasar ----------
  /** Pose berdiri sesuai alat yang dibawa. */
  rest(a: Agent) { a.act = a.tool === 'senter' ? 'sorot' : a.tool === 'pemukul' ? 'siaga' : a.tool ? 'pegang' : 'diam'; }
  /** Putar badan pelan ke satu arah. Hasilnya sisa sudutnya. */
  turn(a: Agent, to: number, dt: number, pace = 6) { const off = wrap(to - a.rot); a.rot += off * Math.min(1, dt * pace); return Math.abs(off); }
  /** Satu langkah ke arah `p`: berputar halus, menepi dari orang lain, dan menunggu kendaraan lewat. */
  toward(a: Agent, p: P, speed: number, dt: number, crowd = true) {
    let dx = p.x - a.x, dz = p.z - a.z; const d = Math.hypot(dx, dz);
    if (d < 1e-4) return 0;
    dx /= d; dz /= d;
    let pace = 1;
    if (crowd) {
      // Seperti orang sungguhan: yang ada di depan dilewati dari samping sejak beberapa langkah sebelumnya. Yang beradu muka sama-sama mengambil kiri, jadi tidak saling menghadang.
      const fx = dx, fz = dz; let side = 0, back = 0;
      const pass = (o: P, wide: number) => {
        const ox = o.x - a.x, oz = o.z - a.z, l = Math.hypot(ox, oz); if (l > 2.4 || l < 0.01) return;
        const along = ox * fx + oz * fz, off = ox * fz - oz * fx; if (along < -0.15 || Math.abs(off) > wide) return;
        side += (Math.abs(off) < 0.14 ? 1 : -Math.sign(off)) * (1 - along / 2.5) * (1.15 - Math.abs(off) / wide);
        if (l < 0.62) { back += (0.62 - l) / 0.62; pace = Math.min(pace, 0.55); }
      };
      pass(this.now.player, 0.72);
      for (const o of this.now.others) if (Math.abs(o.x - a.x) < 2.4 && Math.abs(o.z - a.z) < 2.4) pass(o, 0.62);
      for (const o of this.agents) if (o !== a && o.shown && Math.abs(o.x - a.x) < 2.4 && Math.abs(o.z - a.z) < 2.4) pass(o, 0.56);
      if (side) {
        side = clamp(side, -1.25, 1.25);
        // Sisi yang tertutup pot atau tembok tidak dipilih.
        const open = (k: number) => this.world.free(a.x + fx * 0.35 + fz * k * 0.42, a.z + fz * 0.35 - fx * k * 0.42, 0.2), way = Math.sign(side); if (!open(way)) side = open(-way) ? -side : side * 0.2;
        dx = fx * (1 - Math.min(0.8, back)) + fz * side; dz = fz * (1 - Math.min(0.8, back)) - fx * side; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      }
    }
    // Kendaraan yang bergerak ditunggu, kecuali kalau sudah telanjur di depannya.
    const car = this.now.traffic.find((c) => c.v > 0.4 && Math.hypot(c.x - a.x - dx * 1.6, c.z - a.z - dz * 1.6) < c.half + 1.2);
    if (car && !onLane(a.x, a.z)) { this.rest(a); return 0; }
    const off = this.turn(a, Math.atan2(dx, dz), dt, 8), go = Math.min(d, speed * pace * dt * (off > 1.2 ? 0.25 : 1)), was = { x: a.x, z: a.z }, to = { x: a.x + dx * go, z: a.z + dz * go };
    const px = to.x - this.now.player.x, pz = to.z - this.now.player.z, near = Math.hypot(px, pz);
    if (near < 0.5 && near > 0.01) { to.x += (px / near) * (0.5 - near); to.z += (pz / near) * (0.5 - near); }
    this.world.push(to); a.x = to.x; a.z = to.z;
    a.moved = Math.hypot(a.x - was.x, a.z - was.z);
    a.act = a.tool === 'senter' ? 'senter' : a.tool === 'pemukul' ? 'patroli' : a.tool || a.left ? 'bawa' : speed > 1.75 ? 'lari' : 'jalan';
    // Senter menyapu kiri ke kanan sekali tiap empat langkah.
    a.phase += a.moved / ((a.act === 'lari' ? 2.05 : a.act === 'senter' ? 4.48 : 1.12) * a.scale);
    return a.moved;
  }
  /** Jalan sampai ke satu titik. Gagal kalau tidak ada kemajuan setelah beberapa kali mencoba memutar. */
  /** Jalan kaki dari a ke b yang mengitari semua benda. Kosong kalau petanya belum siap atau tidak ada jalan. */
  route(a: P, b: P): P[] | null { return Number.isNaN(this.stale) ? null : this.grid.path(a, b); }
  *go(a: Agent, to: P, near = 0.08, speed = a.speed): Run {
    a.spot = to; const way = this.grid.path(a, to);
    if (!way) { a.path = []; this.rest(a); a.fail = `tidak ada jalan ke ${to.x.toFixed(1)}, ${to.z.toFixed(1)}`; return false; }
    a.path = way;
    let best = Infinity, stuck = 0, tries = 0;
    while (a.path.length) {
      const dt = yield, p = a.path[0], d = dist(a, p);
      if (d <= (a.path.length > 1 ? 0.3 : near)) { a.path.shift(); best = Infinity; stuck = 0; continue; }
      const moved = this.toward(a, p, a.path.length > 1 || d > 0.5 ? speed : Math.min(speed, 0.9), dt, d > 0.7);
      if (d < best - 0.03) { best = d; stuck = 0; } else stuck += dt;
      // Yang menghalangi biasanya orang yang sedang berdiri. Jalannya dicari lagi dengan memutari mereka, lalu kalau masih buntu mundur selangkah.
      if (stuck > 0.9) {
        if (++tries > 7) { a.path = []; this.rest(a); a.fail = `terhalang menuju ${to.x.toFixed(1)}, ${to.z.toFixed(1)}`; return false; }
        const near = (o: P) => dist(o, a) < 5, people = [this.now.player, ...this.now.others, ...this.agents.filter((o) => o !== a && o.shown && o.moved < 0.002)].filter(near), around = tries % 3 ? this.grid.around(a, to, people) : null;
        if (around) a.path = around;
        else { const side = tries % 2 ? 1 : -1, r = a.rot, q = { x: a.x + Math.cos(r) * side * 0.8 - Math.sin(r) * 0.35, z: a.z - Math.sin(r) * side * 0.8 - Math.cos(r) * 0.35 }; if (this.world.free(q.x, q.z, 0.2)) a.path.unshift(q); else yield* this.wait(a, 0.5 + this.random() * 0.8); }
        best = Infinity; stuck = moved > 0 ? 0.3 : 0;
      }
    }
    this.rest(a);
    return true;
  }
  *face(a: Agent, to: number): Run { this.rest(a); for (let t = 0; t < 1.6; ) { const dt = yield; t += dt; a.phase += dt / this.world.length(a.act); if (this.turn(a, to, dt) < 0.05) break; } return true; }
  /** Mainkan satu gerakan dari awal sampai akhir. `mark` dipanggil sekali saat putarannya melewati `at`. */
  *once(a: Agent, act: Act, seconds: number, at = 1, mark: () => void = () => {}): Run { a.act = act; let done = false; for (let t = 0; t < seconds; ) { const dt = yield; t += dt; a.act = act; a.phase = Math.min(0.999, t / seconds); if (!done && a.phase >= at) { done = true; mark(); } } if (!done) mark(); this.rest(a); return true; }
  *wait(a: Agent, seconds: number, act?: Act): Run { for (let t = 0; t < seconds; ) { const dt = yield; t += dt; if (act) a.act = act; else this.rest(a); a.phase += dt / this.world.length(a.act); } return true; }

  /** Titik berdiri di sekitar sasaran yang kosong, di luar jalur kendaraan, dan bisa didatangi. */
  stand(a: P, s: P, radius: number, road = false, plot = false): P | null {
    const list: { p: P; k: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const r = (i / 16) * Math.PI * 2, p = { x: s.x + Math.sin(r) * radius, z: s.z + Math.cos(r) * radius };
      if (!this.world.free(p.x, p.z, 0.24) || (!plot && onPlot(p.x, p.z)) || (!road && onLane(p.x, p.z)) || p.z > 36.35) continue;
      // Sisi yang sama dengan tanamannya, supaya tidak menyiram dari balik tembok.
      if (s.z < 19.9 ? p.z > 19.5 : s.z < 23 && p.z < 21.5) continue;
      const bed = p.x > ISLAND.x0 && p.x < ISLAND.x1 && p.z > ISLAND.z0 && p.z < ISLAND.z1;
      list.push({ p, k: dist(a, p) + (bed ? 4 : 0) });
    }
    return list.sort((p, q) => p.k - q.k).find(({ p }) => reachable(a, p))?.p ?? null;
  }
  /** Jarak berdiri supaya air dari corong jatuh di tanah tanamannya. */
  reach(a: Agent, p: Plant) { return Math.max(this.world.spout.z * a.scale + 0.16, p.stem + 0.3); }
  /** Titik tanah yang dibidik air: di pot tepat di tengah, di semak di sisi yang menghadap penyiram. */
  soil(p: Plant, from: P) { const pot = p.species.startsWith('pot'), d = dist(p, from) || 1, r = pot ? 0 : p.stem * 0.75; return { x: p.x + ((from.x - p.x) / d) * r, y: p.y + (pot ? 0.345 * p.size : 0.02), z: p.z + ((from.z - p.z) / d) * r, r: pot ? 0.09 * p.size : 0.16 }; }
  thirsty(p: Plant) { return p.moist < THIRSTY; }

  // ---------- Kegiatan ----------
  private makeJobs(): Job[] {
    const { rain, hour } = { rain: () => this.now.rain, hour: () => this.now.hour }, sun = () => (hour() >= OPEN && hour() < 11.5) || (hour() >= 14 && hour() < 17.3);
    return [
      { name: 'sholat', goal: 'Salat berjamaah di musala', until: 'salam', limit: 0, cooldown: 20, score: (a) => (this.jamaah.wants(a) ? 9 : 0), run: (a) => this.jamaah.pray(a) },
      { name: 'siram', goal: 'Menyiram tanaman yang tanahnya kering', until: 'semua tanaman pilihannya lembap', limit: 260, cooldown: 14,
        score: (a) => { const n = this.plants.filter((p) => this.mine(a, p) && this.thirsty(p)).length; return rain() > 0.08 || !sun() || n < 2 ? 0 : (a.job === 'tukang kebun' || a.job === 'pencinta tanaman' ? 1.2 : 0.35) * a.traits.rajin * Math.min(1, 0.5 + n / 14); }, run: (a) => this.water(a) },
      { name: 'sapu', goal: 'Membersihkan area tanggung jawabnya', until: 'sampah sudah di tong dan areanya bersih', limit: 240, cooldown: 14,
        score: (a) => { const w = Math.max(0, ...a.areas.map((i) => (this.dirty(i, a) ? 1 - this.clean(i) : 0))); return rain() > 0.12 || !sun() ? 0 : w * 1.9 * a.traits.rajin; }, run: (a) => this.sweep(a) },
      { name: 'belanja', goal: 'Membeli jajanan di warung', until: 'belanjaan sudah di tangan', limit: 130, cooldown: 90,
        score: (a) => (hour() > 17.8 || !this.open(this.shop, a) || a.areas.includes(5) ? 0 : 0.28 + 0.15 * (1 - a.energy)), run: (a) => this.buy(a) },
      { name: 'bakso', goal: 'Jajan bakso yang sedang lewat', until: 'baksonya sudah dibayar', limit: 45, cooldown: 110,
        score: (a) => (hour() > 18 || !this.nearSeller(a) ? 0 : 0.62 + 0.2 * (1 - a.energy)), run: (a) => this.bakso(a) },
      { name: 'istirahat', goal: 'Duduk melepas lelah', until: 'tenaganya pulih', limit: 60, cooldown: 20, score: (a) => (rain() > 0.12 ? 0 : (1 - a.energy) * 0.95), run: (a) => this.relax(a) },
      { name: 'ngobrol', goal: 'Ngobrol dengan tetangga', until: 'obrolannya selesai', limit: 50, cooldown: 35, score: (a) => (this.friend(a) ? 0.55 * a.traits.ramah : 0), run: (a) => this.chat(a) },
      { name: 'santai', goal: 'Melihat-lihat sekitar', until: 'cukup lama berhenti', limit: 20, cooldown: 0, score: () => 0.12, run: (a) => this.linger(a) },
    ];
  }
  /** Penyewa mengurus tanaman kontrakan: di depan kamarnya sendiri dan taman bersama. Warga tidak menyentuhnya. */
  mine(a: Agent, p: Plant) {
    if (this.stuck.get(p) === Math.floor(this.now.day)) return false;
    if (a.job === 'penyewa') { const o = this.owner(p); return ofKontrakan(p) && (!o || o === a.who?.id); }
    if (ofKontrakan(p)) return false;
    return a.job === 'penjaga rumah' || a.job === 'tukang kebun' ? p.z > 33 : a.job === 'penjaga warung' || a.job === 'pencinta tanaman' ? p.x >= 21 && p.z > 20 && p.z < 24 : false;
  }
  /** Tanaman yang terjepit benda lain, jadi hari itu tidak dicoba lagi. */
  private stuck = new Map<Plant, number>();
  /** Hampir jam pulang: alat dikembalikan dulu, tidak mulai yang baru. */
  private dusk(a: Agent) { return this.jamaah.wants(a) || a.job !== 'penyewa' && this.now.hour > CLOSE - 1; }
  private nearSeller(a: Agent) { return this.now.sellers?.find((s) => s.free && dist(s, a) < 13); }
  private *bakso(a: Agent): Run {
    const s = this.nearSeller(a); if (!s) { a.fail = 'tukang baksonya sudah lewat'; return false; }
    const live = () => this.now.sellers?.find((q) => q.id === s.id), me = () => ({ x: a.x, z: a.z }), him = () => live() ?? s;
    a.step = 'memanggil tukang bakso'; this.talk(a.id, 'Bang, bakso!', me); s.stop(14); yield* this.wait(a, 0.8);
    // Sisi pembeli bisa tertutup bangku atau orang lain: ambil tempat lain di sekeliling gerobaknya.
    const spots = () => { const q = him(), c = Math.cos(q.rot), t = Math.sin(q.rot); return [q.spot, ...[[1, 0.2], [0.9, 1.5], [0, 2.1], [-1, 1.4]].map(([u, v]) => ({ x: q.spot.x - c * (1 - u) * 0.9 + t * (v - 0.8), z: q.spot.z + t * (1 - u) * 0.9 + c * (v - 0.8) }))].find((p) => this.world.free(p.x, p.z, 0.24) && !this.now.others.some((o) => dist(o, p) < 0.45) && !(p.z > 23.9 && p.z < 33.2)) ?? q.spot; };
    if (!(yield* this.go(a, spots(), 0.25)) && dist(a, him()) > 2.6) return false;
    yield* this.face(a, angle(a, him())); a.step = 'memesan bakso';
    const hot = a.traits.ramah > 0.6, lines: [boolean, string][] = [[true, 'Monggo, mau berapa porsi?'], [false, 'Satu aja, Bang. Dibungkus ya.'], [true, 'Siap. Pakai sambal nggak?'], [false, hot ? 'Yang banyak, Bang!' : 'Dikit aja, Bang.'], [true, 'Ini baksonya. Makasih ya!']];
    for (const [seller, text] of lines) { him().stop(4); this.talk(seller ? -500 - s.id : a.id, text, seller ? him : me); yield* this.wait(a, 2.1, seller ? 'diam' : 'bicara'); }
    a.tool = 'belanja'; a.energy = 1; a.step = 'membawa bakso'; yield* this.leave(a); a.idle = 8 + this.random() * 10;
    return true;
  }
  /** Kalimat yang diucapkan warga, ditampilkan sebagai balon di atas kepalanya. */
  readonly said: { id: number; text: string; at: () => P }[] = [];
  talk(id: number, text: string, at: () => P) { this.said.push({ id, text, at }); }
  private dirty(i: number, a: Agent) { return this.dirt(i).length >= 4 && this.open(this.areas[i], a) && !(i === 2 && this.play.busy); }
  private friend(a: Agent) { return this.agents.find((o) => o !== a && !o.child && o.shown && (o.activity === 'santai' || o.activity === 'istirahat') && o.seat === undefined && o.step !== 'menemani' && dist(o, a) < 14); }

  private *borrow(a: Agent, rack: number, tool: Prop, pan = false): Run {
    const r = this.racks[rack];
    a.step = 'mengambil alat';
    for (let t = 0; !this.take(r, a); ) { t += yield; this.rest(a); if (t > 12) { a.fail = 'rak alat dipakai orang lain'; return false; } }
    // Tiga orang bisa mengambil alat berdampingan.
    const side = [0, -0.4, 0.4].find((x) => ![...r.by].some((id) => id !== a.id && this.slots.get(id) === x)) ?? 0; this.slots.set(a.id, side);
    if (!(yield* this.go(a, { x: r.x + side, z: r.z + (r.face === 0 ? -0.5 : 0.5) }, 0.2))) return false;
    yield* this.face(a, r.face!); yield* this.once(a, 'pungut', 0.7); a.tool = tool; a.rack = rack; if (pan) a.left = 'pengki'; this.drop_(r, a);
    return true;
  }
  private *giveBack(a: Agent, rack: number): Run {
    const r = this.racks[rack];
    a.step = 'mengembalikan alat'; a.progress = 1;
    yield* this.go(a, { x: r.x + 0.2, z: r.z + (r.face === 0 ? -0.5 : 0.5) }, 0.3); yield* this.face(a, r.face!); yield* this.wait(a, 0.4);
    a.tool = undefined; a.left = undefined; a.load = 0; a.rack = -1; this.rest(a);
    return true;
  }
  private *refill(a: Agent): Run {
    a.step = 'mengisi gembor di keran';
    for (let t = 0; !this.take(this.tap, a); ) { t += yield; this.rest(a); if (t > 15) { a.fail = 'keran dipakai orang lain'; return false; } }
    if (!(yield* this.go(a, { x: this.tap.x, z: this.tap.z + 0.5 }, 0.12))) return false;
    yield* this.face(a, this.tap.face!);
    a.tool = undefined; this.filling = true; a.look = this.tap;
    while (a.water < 1) { const dt = yield; a.act = 'jongkok'; a.phase += dt / this.world.length('jongkok'); a.water = Math.min(1, a.water + dt / 3.2); this.fx.push({ kind: 'air', x: TAP.x, y: 0.74, z: TAP.z + 0.2, tx: TAP.x, ty: 0.24, tz: TAP.z + 0.21 }); }
    this.filling = false; a.tool = 'gembor'; a.look = null; this.drop_(this.tap, a); yield* this.wait(a, 0.3);
    return true;
  }
  private *water(a: Agent): Run {
    const own = a.job === 'penyewa', rack = own ? 0 : a.job === 'penjaga rumah' || a.job === 'tukang kebun' ? 2 : 1, want = 3 + Math.round(this.random() * 3 * a.energy + a.traits.rajin), skip = new Set<Plant>();
    // Penyewa membawa gembornya sendiri yang sudah diisi di kamar mandi.
    if (own) { a.tool = 'gembor'; a.water = 1; } else if (!(yield* this.borrow(a, rack, 'gembor'))) return false;
    // Gembor di rak yang jauh dari keran sudah diisi dari rumah.
    if (rack) a.water = 1;
    let done = 0;
    while (done < want && this.now.rain < 0.08 && !this.dusk(a)) {
      a.step = 'memilih tanaman'; a.progress = done / want;
      if (a.water < 0.12) { if (rack) break; if (!(yield* this.refill(a))) return false; }
      let pick: Plant | null = null, best = -Infinity;
      for (const p of this.plants) { if (skip.has(p) || !this.mine(a, p) || !this.thirsty(p) || !this.open(p, a)) continue; const k = (THIRSTY - p.moist) * 6 - dist(a, p) * 0.35 + this.random() * 0.6 + (own && this.owner(p) ? 5 : 0); if (k > best) { best = k; pick = p; } }
      if (!pick) break;
      const p: Plant = pick, at = this.stand(a, p, this.reach(a, p), false, own);
      skip.add(p);
      if (!at) this.stuck.set(p, Math.floor(this.now.day));
      if (!at || !this.take(p, a)) { a.fail = `${p.id} tidak bisa didekati`; continue; }
      a.step = 'mendatangi tanaman'; a.look = p;
      if (!(yield* this.go(a, at, 0.07))) { this.drop_(p, a); continue; }
      yield* this.face(a, angle(a, p));
      // Sasaran dicek lagi: bisa saja sudah basah oleh hujan sementara berjalan.
      if (this.thirsty(p)) { a.step = 'menyiram'; yield* this.pour(a, p); done++; }
      this.drop_(p, a); a.look = null; a.energy -= 0.05;
      yield* this.wait(a, 0.4 + this.random() * 1.1);
    }
    if (!own) yield* this.giveBack(a, rack);
    if (!done) { a.fail ||= 'tidak ada tanaman kering yang bisa didekati'; return false; }
    return true;
  }
  /** Air baru keluar setelah gembor miring penuh, dan berhenti sebelum gembornya ditegakkan. */
  private *pour(a: Agent, p: Plant): Run {
    const goal = WET - this.random() * 0.1, size = Math.max(0.5, p.size) * (p.species.startsWith('pot') ? 0.8 : 1.25), aim = this.soil(p, a);
    let ph = 0, t = 0, debt = 0;
    while (ph < 0.25) { const dt = yield; ph = Math.min(0.25, ph + dt / 2.8); a.act = 'siram'; a.phase = ph; this.turn(a, angle(a, p), dt); }
    while (p.moist < goal && a.water > 0 && t < 9) {
      const dt = yield; t += dt; a.act = 'siram'; a.phase = 0.5 + Math.sin(t * 1.7) * 0.22;
      const flow = dt * (0.26 / size); a.water = Math.max(0, a.water - dt * 0.05); p.moist = Math.min(1, p.moist + flow);
      for (debt += dt * 46; debt > 1; debt--) {
        const { spout } = this.world, s = Math.sin(a.rot), c = Math.cos(a.rot), k = this.random() * 6.283, r = Math.sqrt(this.random()) * aim.r, q = (this.random() - 0.5) * 0.06;
        this.fx.push({ kind: 'air', x: a.x + (spout.x * c + spout.z * s) * a.scale + c * q, y: this.world.height(a.z, a.x) + spout.y * a.scale, z: a.z + (-spout.x * s + spout.z * c) * a.scale - s * q, tx: aim.x + Math.cos(k) * r, ty: aim.y, tz: aim.z + Math.sin(k) * r, plant: p });
      }
    }
    for (ph = 0.75; ph < 1; ) { const dt = yield; ph = Math.min(0.999, ph + dt / 2.8); a.act = 'siram'; a.phase = ph; if (ph >= 0.999) break; }
    this.rest(a);
    return true;
  }

  private *sweep(a: Agent): Run {
    const i = [...a.areas].filter((k) => this.dirty(k, a)).sort((p, q) => this.clean(p) - this.clean(q))[0], area = this.areas[i];
    if (!area || !this.take(area, a)) { a.fail = 'tidak ada area kotor'; return false; }
    if (!(yield* this.borrow(a, area.rack, 'sapu', true))) return false;
    this.take(area, a); a.look = area.pile;
    // Pengki diletakkan dulu di dekat tumpukan, supaya kedua tangan bebas memegang sapu.
    a.step = 'meletakkan pengki';
    const lay = this.stand(a, area.pile, 0.9) ?? area.pile;
    if (!(yield* this.go(a, lay, 0.2))) return false;
    yield* this.face(a, angle(a, area.pile));
    yield* this.once(a, 'pungut', 0.8, 0.5, () => { a.left = undefined; this.pans.set(a.id, { x: area.pile.x + Math.sin(a.rot) * 0.1, z: area.pile.z + Math.cos(a.rot) * 0.1, rot: a.rot + Math.PI }); });
    const total = this.dirt(i).length, skip = new Set<Litter>(), away = (l: Litter) => dist(l, area.pile);
    a.step = 'mendatangi area';
    for (let pass = 0; pass < 9 && this.now.rain < 0.12 && !this.dusk(a) && !(i === 2 && this.play.busy); pass++) {
      const left = this.dirt(i).filter((l) => !skip.has(l) && l.y <= 0 && away(l) > 0.55);
      if (!left.length) break;
      // Mulai dari yang terdekat ke penyapu di antara yang terjauh dari tumpukan, supaya yang lain ikut terbawa.
      const first = left.sort((p, q) => away(q) - away(p) - (dist(q, a) - dist(p, a)) * 0.2)[0], way = angle(first, area.pile), s = Math.sin(way), c = Math.cos(way), back = 0.5 * a.scale;
      skip.add(first);
      const from = { x: first.x - s * back, z: first.z - c * back };
      if (!this.world.free(from.x, from.z, 0.2)) this.world.push(from);
      a.step = 'mendatangi sampah';
      if (!(yield* this.go(a, from, 0.1))) continue;
      yield* this.face(a, angle(a, area.pile));
      a.step = 'menyapu ke tumpukan';
      yield* this.strokes(a, area, i, 'sapu', () => dist(a, area.pile) > 0.75);
      a.energy -= 0.03;
      a.progress = 1 - this.dirt(i).filter((l) => away(l) > 0.55).length / Math.max(1, total);
      if (this.random() < 0.3) yield* this.wait(a, 0.5 + this.random() * 1.2);
    }
    const pile = this.dirt(i).filter((l) => away(l) <= 0.75);
    if (pile.length) {
      // Pengki diletakkan di seberang tumpukan, lalu sampahnya disapu masuk.
      a.step = 'menyerok ke pengki';
      const r = angle(a, area.pile), s = Math.sin(r), c = Math.cos(r), at = { x: area.pile.x - s * 0.72, z: area.pile.z - c * 0.72 };
      yield* this.go(a, at, 0.1); yield* this.face(a, angle(a, area.pile));
      yield* this.once(a, 'pungut', 0.7); this.pans.set(a.id, { x: area.pile.x + Math.sin(a.rot) * 0.24, z: area.pile.z + Math.cos(a.rot) * 0.24, rot: a.rot + Math.PI });
      let n = 0; yield* this.strokes(a, area, i, 'serok', () => n++ < 1e4 && this.dirt(i).some((l) => away(l) <= 0.75), 7);
      yield* this.once(a, 'pungut', 0.8, 0.5, () => { this.pans.delete(a.id); a.left = 'pengki'; });
      a.step = 'membuang ke tong sampah';
      const bin = this.bins[area.bin], to = this.stand(a, bin, 0.62);
      if (a.load && to) {
        for (let t = 0; !this.take(bin, a) && t < 8; ) { t += yield; this.rest(a); }
        if (yield* this.go(a, to, 0.1)) { yield* this.face(a, angle(a, bin)); yield* this.once(a, 'buang', 1.7, 0.45, () => { for (let k = 0; k < Math.min(10, a.load); k++) this.fx.push({ kind: 'buang', x: a.x + Math.sin(a.rot) * 0.45, y: 0.95, z: a.z + Math.cos(a.rot) * 0.45, tx: bin.x, ty: 0.6, tz: bin.z }); bin.fill = Math.min(1, bin.fill + a.load * 0.012); a.load = 0; }); }
        this.drop_(bin, a);
      }
    }
    yield* this.giveBack(a, area.rack);
    if (!pile.length) { a.fail ||= 'sampahnya tidak terjangkau'; return false; }
    return true;
  }
  /** Ayunan sapu. Sampah hanya bergerak selama ujung sapu menyentuh tanah dan memang mengenainya. */
  private *strokes(a: Agent, area: Area, i: number, act: 'sapu' | 'serok', more: () => boolean, seconds = 16): Run {
    const { tips, touch } = this.world, beat = 1.05, pan = act === 'serok' ? this.pans.get(a.id) : undefined;
    let t = 0, last: P | null = null; a.act = act; a.phase = 0;
    while (t < seconds && more()) {
      const dt = yield; t += dt; a.act = act; a.phase = (a.phase + dt / beat) % 1;
      if (act === 'sapu') { this.turn(a, angle(a, area.pile), dt, 3); const to = { x: a.x + Math.sin(a.rot) * dt * 0.52 * a.scale / beat, z: a.z + Math.cos(a.rot) * dt * 0.52 * a.scale / beat }; this.world.push(to); a.moved = dist(a, to); a.x = to.x; a.z = to.z; }
      const tip = tips[Math.min(tips.length - 1, Math.floor(a.phase * tips.length))], s = Math.sin(a.rot), c = Math.cos(a.rot), now = { x: a.x + (tip.x * c + tip.z * s) * a.scale, z: a.z + (-tip.x * s + tip.z * c) * a.scale };
      if (a.phase < touch[0] || a.phase > touch[1]) { last = null; continue; }
      if (last) {
        const mx = now.x - last.x, mz = now.z - last.z, step = Math.hypot(mx, mz);
        if (step > 1e-4) for (const l of this.litter) {
          if (!l.on || l.area !== i || l.y > 0.05) continue;
          const wide = pan ? 0.55 : REACH, ox = l.x - now.x, oz = l.z - now.z, ahead = (ox * mx + oz * mz) / step, side = Math.abs(ox * mz - oz * mx) / step;
          if (side > wide || ahead < -0.25 || ahead > (pan ? 0.6 : 0.2)) continue;
          // Terdorong searah ayunan, sekaligus merapat ke tumpukan. Yang sudah sampai tidak terdorong lewat.
          const goal = pan ?? area.pile, d = dist(l, goal) || 1, k = Math.min(1, (step * 1.1) / d);
          if (pan || (goal.x - l.x) * mx + (goal.z - l.z) * mz > 0) { l.x += mx * 0.55 + (goal.x - l.x) * k * 0.55 + (this.random() - 0.5) * 0.012; l.z += mz * 0.55 + (goal.z - l.z) * k * 0.55 + (this.random() - 0.5) * 0.012; l.rot += step * 3; }
          if (pan && dist(l, pan) < 0.17) { l.on = false; a.load++; }
        }
        if (step > 1e-4 && this.random() < dt * 26) this.fx.push({ kind: 'debu', x: now.x, y: 0.05, z: now.z, tx: now.x + (mx / step) * 0.4, ty: 0.25, tz: now.z + (mz / step) * 0.4 });
        area.dust = Math.max(0, area.dust - dt * 0.03);
      }
      last = now;
    }
    this.rest(a);
    return true;
  }

  private *buy(a: Agent): Run {
    if (!this.take(this.shop, a)) return false;
    const spot = SHOP.find((p) => !this.agents.some((o) => o !== a && o.shown && dist(o, p) < 0.8) && !this.now.others.some((o) => dist(o, p) < 0.5));
    if (!spot) { a.fail = 'warung sedang penuh'; return false; }
    a.step = 'berjalan ke warung'; if (!(yield* this.go(a, spot, 0.15))) return false;
    yield* this.face(a, Math.PI); a.step = 'memilih dan membayar'; yield* this.wait(a, 3 + this.random() * 5, 'bicara');
    a.tool = 'belanja'; this.drop_(this.shop, a); a.energy = Math.min(1, a.energy + 0.25);
    a.step = 'membawa pulang belanjaan'; yield* this.wait(a, 0.6);
    // Belanjaannya dibawa pulang, jadi orangnya selesai di luar untuk sementara.
    yield* this.leave(a); a.idle = 12 + this.random() * 20;
    return true;
  }
  /** Duduk di bangku kosong terdekat. Dipakai juga oleh anak-anak. */
  /** Bagian bangku yang sudah dipilih tiap orang, juga selama ia masih berjalan ke sana. */
  private sits = new Map<Agent, { bench: Smart; dx: number }>();
  *relax(a: Agent, seconds = 9 + this.random() * 9): Run {
    const bench = this.benches.filter((b) => this.open(b, a)).sort((p, q) => dist(p, a) - dist(q, a))[0];
    if (!bench || dist(bench, a) > 30 || !this.take(bench, a)) { a.step = 'beristirahat sambil berdiri'; yield* this.wait(a, seconds * 0.6); a.energy = Math.min(1, a.energy + 0.35); return true; }
    const taken = (dx: number) => this.agents.some((o) => { const s = this.sits.get(o); return o !== a && o.shown && ((s?.bench === bench && s.dx === dx && o.held.includes(bench)) || Math.hypot(o.x - bench.x - dx, o.z - bench.z) < 0.4); }), free = [0, -0.65, 0.65].find((dx) => !taken(dx)) ?? 0, front = { x: bench.x + free, z: bench.z + Math.cos(bench.face!) * 0.5 };
    this.sits.set(a, { bench, dx: free }); a.step = 'mendatangi bangku'; if (!(yield* this.go(a, front, 0.12))) return false;
    yield* this.face(a, bench.face!); a.step = 'duduk';
    const seat = { x: front.x, z: bench.z + Math.cos(bench.face!) * 0.06 };
    a.rot = bench.face!; a.seat = 0.42; a.look = null;
    for (let t = 0; t < seconds; ) { const dt = yield; t += dt; a.act = 'duduk'; a.phase += dt / this.world.length('duduk'); const k = Math.min(1, t / 0.45, Math.max(0, seconds - t) / 0.45); a.z = front.z + (seat.z - front.z) * k; }
    a.seat = undefined; a.x = front.x; a.z = front.z; a.energy = Math.min(1, a.energy + 0.5); this.drop_(bench, a);
    return true;
  }
  private *chat(a: Agent): Run {
    const o = this.friend(a);
    if (!o) { a.fail = 'tetangganya sudah pergi'; return false; }
    const way = angle(o, a), at = { x: o.x + Math.sin(way) * 1.05, z: o.z + Math.cos(way) * 1.05 };
    a.step = 'menghampiri tetangga'; o.step = 'menemani'; o.look = a;
    if (!(yield* this.go(a, at, 0.2)) || dist(a, o) > 2) { o.step = ''; o.look = null; a.fail ||= 'tetangganya sudah pergi'; return false; }
    a.look = o; a.step = 'ngobrol'; yield* this.face(a, angle(a, o));
    const long = 9 + this.random() * 9 * a.traits.ramah;
    for (let t = 0; t < long && o.look === a; ) { const dt = yield; t += dt; a.act = Math.floor(t / 3.4) % 2 ? 'diam' : 'bicara'; if (a.act === 'bicara' ? o.act !== 'diam' : o.act !== 'bicara') o.act = a.act === 'bicara' ? 'diam' : 'bicara'; a.phase += dt / this.world.length(a.act); this.turn(a, angle(a, o), dt); a.progress = t / long; }
    if (o.look === a) { o.look = null; o.step = ''; }
    return true;
  }
  private *linger(a: Agent): Run {
    a.step = 'berhenti sejenak';
    // Tidak berhenti di jalur kendaraan atau menempel di pintu gerbang.
    if (onLane(a.x, a.z)) { const side = this.stand(a, a, 2.6) ?? this.stand(a, a, 4.5); if (side) yield* this.go(a, side, 0.2); }
    const t0 = 3 + this.random() * 5;
    for (let t = 0; t < t0 || a.look; ) { const dt = yield; t += dt; if (t > 18) break; const o = a.look as Agent | null; if (o) { this.turn(a, angle(a, o), dt); if (a.step !== 'menemani') a.look = null; if (a.act !== 'bicara') a.act = 'diam'; } else a.act = 'diam'; a.phase += dt / this.world.length(a.act); }
    a.look = null; a.energy = Math.min(1, a.energy + 0.06);
    return true;
  }
  /** Pulang: berjalan ke jalan keluar yang jauh dari pemain, lalu masuk. */
  *leave(a: Agent): Run {
    a.step = 'pulang'; const { player } = this.now, d = DOORS.filter((p) => dist(p, player) > 15).sort((p, q) => dist(p, a) - dist(q, a))[0] ?? DOORS[0];
    yield* this.go(a, d, 0.4); a.shown = false; a.tool = a.left = undefined; a.water = a.load = 0;
    return true;
  }

  // ---------- Siklus ----------
  begin(a: Agent, name: string, goal: string, until: string, limit: number, run: Run) { Object.assign(a, { activity: name, goal, until, limit, run, clock: 0, progress: 0, fail: '', step: 'bersiap' }); }
  /** Akhiri kegiatan dan bereskan semua yang dipakainya. */
  finish(a: Agent, ok: boolean, why = '') {
    a.firm = false;
    for (const s of [...a.held]) this.drop_(s, a);
    if (this.pans.delete(a.id)) a.left = undefined;
    if (a.step.startsWith('mengisi')) this.filling = false;
    if (a.seat !== undefined) { a.seat = undefined; const p = { x: a.x, z: a.z }; this.world.push(p); a.x = p.x; a.z = p.z; }
    if (a.activity) this.reports.push({ id: a.id, activity: a.activity, ok, why: ok ? '' : why || a.fail }); if (this.reports.length > 60) this.reports.shift();
    const job = this.jobs.find((j) => j.name === a.activity);
    if (job) a.cool.set(job.name, (ok ? 1 : 0.6) * job.cooldown * (0.7 + this.random() * 0.6));
    Object.assign(a, { run: null, activity: '', target: null, spot: null, look: null, path: [], lift: 0, fail: ok ? '' : why || a.fail });
    if (!a.child && a.tool !== 'belanja') { a.tool = a.left = undefined; a.rack = -1; }
    this.rest(a);
  }
  private choose(a: Agent) {
    let best: Job | null = null, top = 0.01;
    for (const j of this.jobs) { if ((a.cool.get(j.name) ?? 0) > 0) continue; const s = j.score(a) * (0.85 + this.random() * 0.3); if (s > top) { top = s; best = j; } }
    if (best) this.begin(a, best.name, best.goal, best.until, best.limit, best.run(a));
  }
  /** Muncul di tempat kerjanya kalau pemain jauh, atau berjalan masuk dari jalan. */
  enter(a: Agent, at: P) {
    const { player } = this.now, d = this.started && dist(at, player) < 18 ? DOORS.filter((p) => dist(p, player) > 15).sort((p, q) => dist(p, at) - dist(q, at))[0] ?? DOORS[0] : at;
    const p = { x: d.x, z: d.z }; this.world.push(p); a.x = p.x; a.z = p.z; a.shown = true; a.seat = undefined; a.tool = a.left = undefined; this.rest(a);
  }
  /** Muncul di salah satu jalan masuk terdekat dari `at` yang jauh dari pemain. */
  appear(a: Agent, at: P) {
    const { player } = this.now, d = DOORS.filter((p) => dist(p, player) > 15).sort((p, q) => dist(p, at) - dist(q, at)), from = d[Math.floor(this.random() * Math.min(3, d.length))] ?? DOORS[0], p = { x: from.x + (this.random() - 0.5) * 1.6, z: from.z };
    this.world.push(p); Object.assign(a, { ...p, rot: angle(p, at), shown: true, seat: undefined }); this.rest(a);
  }
  /** Berjalan masuk dari ujung jalan yang jauh dari pemain. */
  comeFromStreet(a: Agent) {
    const { player } = this.now, d = DOORS.filter((p) => dist(p, player) > 15 && p.z < 24).sort((p, q) => dist(p, POS) - dist(q, POS)), far = d.find((p) => Math.abs(p.x) > 40) ?? d[0] ?? DOORS[0];
    // Tidak berangkat dari titik yang persis sama, supaya tidak berimpitan.
    const near = d.find((p) => dist(p, player) > 24) ?? far, p = { x: near.x + (this.random() - 0.5) * 2, z: near.z };
    this.world.push(p); a.x = p.x; a.z = p.z; a.rot = near.x < POS.x ? Math.PI / 2 : -Math.PI / 2; a.shown = true; a.seat = undefined; this.rest(a);
  }
  private adult(a: Agent, i: number, dt: number) {
    a.idle = Math.max(0, a.idle - dt); for (const [k, v] of a.cool) a.cool.set(k, v - dt);
    // Tiap orang punya selisih jam sendiri, jadi tidak semuanya keluar bersamaan.
    const shift = (((i * 37 + Math.floor(this.now.day) * 13) % 11) / 11) * 0.5, { hour } = this.now, on = within(a.hours, hour) && hour > OPEN + shift && hour < CLOSE - shift && this.now.rain < 0.3, late = this.now.rain >= 0.3 || hour >= CLOSE || hour < OPEN;
    if (!a.shown) { if (on && !a.idle) this.enter(a, ADULTS[i].at); else return; }
    // Pekerjaan yang sudah dimulai dibereskan dulu, kecuali hujan deras atau sudah larut.
    if (!on && a.activity !== 'pulang' && a.activity !== 'sholat' && (!a.run || late)) { if (a.run) this.finish(a, false, 'waktunya pulang'); if (dist(a, this.now.player) > 24) { a.shown = false; return; } this.begin(a, 'pulang', 'Kembali ke rumah', 'sampai di rumah', 120, this.leave(a)); }
    if (!a.run) this.choose(a);
    this.tick(a, dt);
  }
  tick(a: Agent, dt: number) {
    if (!a.run) return;
    a.clock += dt;
    if (a.limit && a.clock > a.limit) return this.finish(a, false, 'melebihi batas waktu');
    const r = a.run.next(dt);
    // Generator baru butuh satu panggilan kosong sebelum menerima waktu frame.
    if (r.done) this.finish(a, r.value !== false);
  }
  /** Penyewa yang ada di rumah keluar menyiram tanaman kontrakan, sekali tiap pagi dan sore. */
  private tenant(a: Agent, dt: number) {
    a.idle = Math.max(0, a.idle - dt);
    const { hour, day, rain, tenants = [] } = this.now;
    if (a.run) { if (!tenants.some((t) => t.id === a.who?.id)) { this.finish(a, false, 'penyewanya sudah tidak di sini'); a.shown = false; return; } this.tick(a, dt); if (!a.run) a.shown = false; return; }
    if (a.idle || rain > 0.08 || !within(TENANT_HOURS, hour)) return;
    a.idle = 2; const turn = Math.floor(day) * 2 + (hour > 12 ? 1 : 0), out = this.busy;
    const r = tenants.find((t) => this.done.get(t.id) !== turn && !out.has(t.id) && doorSpots.some((d) => d.id === t.id && !d.y));
    if (!r) return;
    a.who = r; a.name = r.name;
    if (!this.plants.some((p) => this.mine(a, p) && this.thirsty(p))) return;
    this.done.set(r.id, turn);
    const door = front(doorSpots.find((d) => d.id === r.id)!, 0, 0.6), step = { x: door.x, z: door.z };
    Object.assign(a, { ...step, rot: doorSpots.find((d) => d.id === r.id)!.ry, shown: true, seat: undefined });
    const life = this;
    this.begin(a, 'siram', 'Menyiram tanaman kontrakan', 'tanaman di depan kamarnya lembap', 150, (function* (): Run { const ok = yield* life.water(a); a.step = 'masuk ke kamar'; a.tool = 'gembor'; yield* life.go(a, step, 0.25); return ok; })());
  }
  /** Ketukan kentongan yang mulai frame ini, lengkap dengan detik jatuhnya. */
  readonly knocks: { x: number; z: number; times: number[] }[] = [];
  /** Peronda yang sedang bicara, dari ronda.ts. */
  speaker: string | null = null;
  /** Minta satu titir kentongan. False kalau tidak ada yang sedang siap memukul. */
  strike(): boolean { return this.guards.some((g) => g.strike?.()); }

  /** Yang jauh dari pemain cukup dihitung beberapa kali sedetik. */
  private sleep = new Map<number, number>();
  update(dt: number, now: Now) {
    this.now = now; this.fx.length = 0; this.said.length = 0; this.knocks.length = 0; this.weather(dt);
    // Petanya diperbarui kalau ada bangunan baru, pintu yang bergerak, atau kendaraan yang parkir.
    const solid = this.world.solid(); let v = solid.length; for (const c of solid) v += c.x0 * 3.1 + c.z1 * 7.7;
    if (v !== this.stale) { this.stale = v; this.grid.fill(solid); }
    this.agents.forEach((a, i) => {
      a.moved = 0;
      if (a.child || i >= ADULTS.length) return;
      const d = dist(a, now.player), hold = (this.sleep.get(a.id) ?? 0) + dt;
      if (d > 55 && hold < 0.12) { this.sleep.set(a.id, hold); return; }
      this.sleep.set(a.id, 0); this.adult(a, i, Math.min(hold, 0.2));
    });
    this.play.update(dt);
    for (const g of this.guards) g.update(g.a, dt);
    this.helpers.forEach((a) => this.tenant(a, dt));
    this.jamaah.update(dt, now);
    this.started = true;
  }
  /** Masalah yang terlihat sekarang, untuk pemeriksa NPC. */
  problems(): string[] {
    const out: string[] = [];
    for (const a of this.agents) {
      if (!a.shown) continue;
      if (a.act === 'siram' && !(a.target?.kind === 'tanaman')) out.push(`${a.name}: menyiram tanpa tanaman`);
      if (a.act === 'siram' && a.tool !== 'gembor') out.push(`${a.name}: menyiram tanpa gembor`);
      if ((a.act === 'sapu' || a.act === 'serok') && a.tool !== 'sapu') out.push(`${a.name}: menyapu tanpa sapu`);
      if (a.run && a.limit && a.clock > a.limit * 0.95) out.push(`${a.name}: ${a.activity} hampir melewati batas waktu`);
      if (a.fail) out.push(`${a.name}: ${a.fail}`);
    }
    return out;
  }
}
