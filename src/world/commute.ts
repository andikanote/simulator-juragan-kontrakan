import * as THREE from 'three';
import type { TenantType } from '../sim/types';
import { guard, swap, type Collider } from './build';
import { carGeo, lampGeo, motorGeo, type Crowd, type Step3, type Walker } from './crowd';
import { BACK_Z, BIKES, CARS, IN_X, OUT_X, PLOTS, at, doorSpots, height, twoFloors, type DoorSpot } from './layout';
import { U, enhance } from './materials';
import type { Cover } from './shelter';
import { route } from './nav';
import type { Person } from './people';
import { Track, type Leg } from './track';

// Penyewa keluar masuk kompleks: jalan kaki, naik motor, atau naik mobil, selalu searah panah di jalur.
type P = { x: number; z: number };
export type Ride = 'motor' | 'mobil';
export interface Resident { id: number; name: string; female: boolean; type: TenantType; home: boolean }
interface Trip { id: number; no: number; out: boolean; stage: 'jalan' | 'siap' | 'kendara'; wait: number; walker: Walker | null; track: Track | null; s: number; v: number; pass: Set<number>; stops: [number, () => boolean][]; stuck: number; /** Jeda sebelum klakson lagi. */ horn?: number }
interface Car { kind: Ride; slot: number; color: THREE.Color; /** Penyewa pemiliknya, 0 untuk kendaraan tamu. */ owner: number; x: number; z: number; y: number; dir: number; shown: boolean; moving: boolean }

const SIZE: Record<Ride, { long: number; wide: number; tall: number; lane: number; road: number }> = { motor: { long: 1.9, wide: 0.62, tall: 1.2, lane: 3.9, road: 7.5 }, mobil: { long: 3.9, wide: 1.8, tall: 1.65, lane: 3.2, road: 6.8 } };
const COLORS: Record<Ride, string[]> = { motor: ['#26282b', '#a3221c', '#d9d7d0', '#2a4f7c', '#8f1f1a', '#c9ccce', '#2f5e47'], mobil: ['#ecebe6', '#4b4648', '#a8231d', '#b9bdc0', '#2d4a6b', '#6b6f73'] };
/** Lajur jalan raya yang dipakai: motor di kiri, mobil di tengah. */
const ROAD: Record<Ride, number> = { motor: 24.95, mobil: 26.9 }, EDGE = 88;
/** Kendaraan yang umum dipakai tiap jenis penyewa: peluang mobil, lalu motor. Sisanya jalan kaki. */
const OWNS: Record<TenantType, [number, number]> = { mahasiswa: [0, 0.7], karyawan: [0.25, 0.6], pabrik: [0, 0.75], keluarga: [0.5, 0.45], pedagang: [0.1, 0.75] };
const hash = (s: string, k = 7) => { let h = k; for (const c of s) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
export function rideOf(name: string, type: TenantType): Ride | null { const h = hash(name), [car, bike] = OWNS[type]; return h < car ? 'mobil' : h < car + bike ? 'motor' : null; }

export const slotAt = (kind: Ride, slot: number): P => (kind === 'motor' ? { x: BIKES.x - 0.1, z: BIKES.z0 + (slot + 0.5) * BIKES.step } : { x: CARS.x - 0.05, z: CARS.z0 + (slot + 0.5) * CARS.step });
/** Lorong di timur parkir motor, dan garis tunggu sebelum palang keluar supaya trotoarnya tidak terhalang. */
const AISLE = -0.95, WAIT_Z = 17.2;
/** Lintasan lengkap antara petak parkir dan ujung jalan. Masuk selalu lewat kiri, keluar selalu lewat kanan. */
export function legs(kind: Ride, slot: number, out: boolean): Leg[] {
  const { x, z } = slotAt(kind, slot), road = ROAD[kind];
  if (kind === 'motor') return out
    ? [{ pts: [[x, z], [AISLE + 0.1, z, 0.62], [AISLE, z + 1.3]], back: true }, { pts: [[AISLE, z + 1.3], [AISLE, BACK_Z, 2.6], [OUT_X, BACK_Z, 2.8], [OUT_X, road, 2.3], [EDGE, road]] }]
    : [{ pts: [[-EDGE, road], [IN_X - 1, road, 2.3], [IN_X - 1, 13.4, 2.2], [AISLE, 13.4, 1.6], [AISLE, z, 0.95], [x, z]] }];
  return out
    ? [{ pts: [[x, z], [OUT_X, z, 2.7], [OUT_X, road, 2.8], [EDGE, road]] }]
    : [{ pts: [[-EDGE, road], [IN_X - 0.4, road, 2.8], [IN_X - 0.4, BACK_Z, 3], [OUT_X, BACK_Z, 3], [OUT_X, z + 4.8]] }, { pts: [[OUT_X, z + 4.8], [OUT_X, z, 2.8], [x, z]], back: true }];
}
/** Dari pintu ke halaman, termasuk selasar dan tangga untuk lantai atas. */
export function doorWay(s: DoorSpot): Step3[] {
  const v = (p: P, y?: number): Step3 => [p.x, p.z, y];
  if (!s.y) return [v(at(s, 0, 0.6)), v(at(s, 0, twoFloors(s.style) ? 0.95 : 2.5)), ...(twoFloors(s.style) ? [v(at(s, 0, 2.9))] : [])];
  const p = PLOTS.find((q) => q.ry === s.ry && Math.abs(q.fz - s.fz) < q.d / 2)!, L = p.d / 2, deck = s.y + 0.12;
  return [v(at(s, 0, 0.6), deck), v(at(s, 0, 0.78), deck), v(at(p, L - 3.95, 0.78), deck), v(at(p, L - 3.95, 1.8), deck), v(at(p, L - 0.25, 1.8), 0.1), v(at(p, L + 0.3, 1.9)), v(at(p, L + 0.3, 2.9))];
}
const BUSY_MAX = 4, WALK_MAX = 5, PORCH_AT: [number, number][] = [[5.5, 8.8], [15.5, 21.8]];

export class Commute {
  cars: Car[] = [];
  /** Sedang ada truk material, jadi tidak ada yang berangkat dulu. */
  hold = false;
  trips: Trip[] = [];
  /** Penyewa yang sedang di halaman, jadi tidak berangkat atau duduk di teras dulu. */
  busy = new Set<number>();
  /** Penyewa yang sedang ada di dalam kamarnya. */
  get inside(): Resident[] { return [...this.people.values()].filter((r) => r.home && !this.away.get(r.id) && !this.errand.has(r.id) && !this.porch.includes(r.id) && !this.trips.some((t) => t.id === r.id)); }
  /** Orang yang sedang duduk santai di teras: pintu tiap tempat, 0 kalau kosong. */
  readonly porch = [0, 0, 0, 0];
  private people = new Map<number, Resident>(); private away = new Map<number, boolean>(); private errand = new Map<number, number>(); private late = new Map<number, number>();
  private no = 0; private time = 0; private nextStart = 0; private nextErrand = 12; private porchCheck = 0;
  private mesh: Record<Ride, THREE.InstancedMesh>; private lamps: Record<Ride, THREE.InstancedMesh>; private parked: Collider[] = []; private parkedFor = '';
  private o = new THREE.Object3D(); private riders = new Map<number, Person>(); private dirty = true;

  constructor(scene: THREE.Scene, private colliders: Collider[], private crowd: Crowd) {
    const paint = enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 }), { tint: true });
    const make = (geo: THREE.BufferGeometry, n: number, mat: THREE.Material, shadow: boolean) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = m.receiveShadow = shadow; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
    this.mesh = { motor: make(motorGeo(), BIKES.n, paint, true), mobil: make(carGeo(), CARS.n, paint, true) };
    this.lamps = { motor: make(lampGeo(2), BIKES.n, new THREE.MeshBasicMaterial({ vertexColors: true }), false), mobil: make(lampGeo(0), CARS.n, new THREE.MeshBasicMaterial({ vertexColors: true }), false) };
    // Kendaraan tamu di petak paling belakang, supaya parkiran tidak kosong melompong. Petaknya dipakai penyewa kalau sudah penuh.
    for (const [kind, slot] of [['mobil', 0], ['mobil', 5], ['motor', 6], ['motor', 7]] as const) this.cars.push(this.put(kind, slot, 0, `tamu${slot}`));
  }
  private put(kind: Ride, slot: number, owner: number, seed: string): Car {
    const p = slotAt(kind, slot);
    return { kind, slot, owner, color: new THREE.Color(COLORS[kind][Math.floor(hash(seed, 3) * COLORS[kind].length)]), ...p, y: 0, dir: Math.PI + Math.sin(slot * 5.1) * 0.04, shown: true, moving: false };
  }
  carOf(id: number) { return this.cars.find((c) => c.owner === id); }
  /** Kendaraan yang sedang berjalan, untuk palang, warga, dan jalan raya. */
  get moving() { return this.cars.filter((c) => c.moving); }
  get traffic() { return this.moving.map((c) => ({ x: c.x, z: c.z, half: SIZE[c.kind].long / 2, wide: SIZE[c.kind].wide / 2, dir: c.dir, v: this.trips.find((t) => t.id === c.owner)?.v ?? 0 })); }
  /** Kendaraan bergerak sebagai kotak yang tidak bisa ditembus. */
  solids(p: P): Collider[] {
    return this.moving.filter((c) => Math.abs(c.x - p.x) < 5 && Math.abs(c.z - p.z) < 5).map((c) => { const s = SIZE[c.kind], a = Math.abs(Math.cos(c.dir)), b = Math.abs(Math.sin(c.dir)); return guard(c.x, c.z, a * s.long + b * s.wide, b * s.long + a * s.wide, s.tall); });
  }
  /** Mobil penyewa yang terparkir atau berjalan, untuk menahan hujan. */
  covers(p: P): Cover[] {
    return this.cars.filter((c) => c.kind === 'mobil' && Math.abs(c.x - p.x) < 16 && Math.abs(c.z - p.z) < 16).map((c) => { const s = SIZE[c.kind], a = Math.abs(Math.cos(c.dir)), b = Math.abs(Math.sin(c.dir)); return { x: c.x, z: c.z, hx: (a * s.long + b * s.wide) / 2, hz: (b * s.long + a * s.wide) / 2, top: 1.35 }; });
  }
  /** Kendaraan terdekat dari satu titik, untuk suara mesinnya. */
  nearest(p: P) {
    let best: Car | null = null, d = 1e9;
    for (const c of this.cars) if (c.moving) { const k = Math.hypot(c.x - p.x, c.z - p.z); if (k < d) { d = k; best = c; } }
    return best && { x: best.x, z: best.z, speed: this.trips.find((t) => t.id === best!.owner)?.v ?? 0, car: best.kind === 'mobil' };
  }

  private assign(list: Resident[]) {
    for (const c of [...this.cars]) if (c.owner && (!this.people.has(c.owner) || rideOf(this.people.get(c.owner)!.name, this.people.get(c.owner)!.type) === null)) { this.cars.splice(this.cars.indexOf(c), 1); this.dirty = true; }
    for (const r of list) {
      const want = rideOf(r.name, r.type);
      if (!want || this.carOf(r.id)) continue;
      const n = want === 'motor' ? BIKES.n : CARS.n, taken = (k: number) => this.cars.find((c) => c.kind === want && c.slot === k);
      let slot = -1;
      for (let k = 0; k < n && slot < 0; k++) if (!taken(k)) slot = k;
      for (let k = 0; k < n && slot < 0; k++) if (taken(k)?.owner === 0) { this.cars.splice(this.cars.indexOf(taken(k)!), 1); slot = k; }
      if (slot < 0) continue;
      const c = this.put(want, slot, r.id, r.name);
      c.shown = !this.away.get(r.id);
      this.cars.push(c); this.dirty = true;
    }
  }
  private cancel(t: Trip) {
    this.trips.splice(this.trips.indexOf(t), 1);
    if (t.walker) { t.walker.shown = false; t.walker.done = undefined; }
    this.riders.delete(t.id);
    const c = this.carOf(t.id);
    if (c) { Object.assign(c, this.put(c.kind, c.slot, c.owner, ''), { color: c.color, shown: !t.out }); }
    this.away.set(t.id, t.out); this.dirty = true;
  }

  /** `people` orang lain yang harus ditunggu lewat. `lively` false saat waktu dipercepat atau di layar judul. */
  update(dt: number, list: Resident[], hour: number, player: P, others: P[], lively: boolean): boolean {
    this.time += dt;
    const was = this.people;
    this.people = new Map(list.map((r) => [r.id, r]));
    // Penyewa berganti atau pindah: perjalanannya dibatalkan, kendaraannya ikut pergi.
    for (const [id, r] of was) if (this.people.get(id)?.name !== r.name) { const t = this.trips.find((x) => x.id === id); if (t) this.cancel(t); this.away.delete(id); this.errand.delete(id); this.late.delete(id); this.cars = this.cars.filter((c) => c.owner !== id); this.dirty = true; }
    for (const r of list) if (!this.away.has(r.id)) this.away.set(r.id, !r.home);
    this.assign(list);
    if (!lively) {
      for (const t of [...this.trips]) this.cancel(t);
      this.errand.clear(); this.late.clear();
      for (const r of list) { this.away.set(r.id, !r.home); const c = this.carOf(r.id); if (c && c.shown !== r.home) { c.shown = r.home; this.dirty = true; } }
    } else {
      this.plan(list, hour, player);
      for (const t of [...this.trips]) this.go(t, dt, player, others);
    }
    this.sitOut(dt, list, hour, player, lively);
    return this.draw();
  }

  /** Siapa yang harus berangkat atau pulang sekarang. */
  private plan(list: Resident[], hour: number, player: P) {
    // Keluar sebentar beli makan atau ke warung, supaya kompleksnya hidup sepanjang hari.
    if (this.nextErrand < this.time && hour >= 7 && hour < 21.5) {
      this.nextErrand = this.time + 14 + Math.random() * 16;
      const idle = list.filter((r) => r.home && !this.away.get(r.id) && !this.busy.has(r.id) && !this.errand.has(r.id) && !this.trips.some((t) => t.id === r.id) && !this.porch.includes(r.id));
      if (idle.length && this.errand.size < 3) this.errand.set(idle[Math.floor(Math.random() * idle.length)].id, Infinity);
    }
    for (const r of list) {
      if (this.busy.has(r.id) || this.trips.some((t) => t.id === r.id)) continue;
      const until = this.errand.get(r.id), out = this.away.get(r.id)!;
      if (until !== undefined && out && until === Infinity) this.errand.set(r.id, this.time + 12 + Math.random() * 25);
      if (until !== undefined && this.time > until) this.errand.delete(r.id);
      const want = !r.home || this.errand.has(r.id);
      if (want === out) { this.late.delete(r.id); continue; }
      if (!this.late.has(r.id)) this.late.set(r.id, this.time);
      if (this.start(r, want)) { this.late.delete(r.id); continue; }
      // Terlalu lama mengantre: pindahkan langsung selama pemain tidak melihat.
      const c = this.carOf(r.id), p = c ?? doorSpots.find((d) => d.id === r.id), seen = p && Math.hypot(('fx' in p ? p.fx : p.x) - player.x, ('fz' in p ? p.fz : p.z) - player.z) < 22;
      if (this.time - this.late.get(r.id)! > 40 && !seen) { this.away.set(r.id, want); this.late.delete(r.id); if (c) { c.shown = !want; this.dirty = true; } }
    }
  }
  private start(r: Resident, out: boolean): boolean {
    const spot = doorSpots.find((d) => d.id === r.id), car = this.carOf(r.id), riding = this.trips.filter((t) => this.carOf(t.id)).length;
    if (!spot || this.time < this.nextStart || this.hold || (car ? riding >= BUSY_MAX : this.trips.length - riding >= WALK_MAX)) return false;
    // Kalau batal di bawah ini, coba lagi sebentar lagi, bukan tiap frame: mencari rute itu mahal.
    this.nextStart = this.time + 0.5;
    const t: Trip = { id: r.id, no: this.no + 1, out, stage: 'jalan', wait: 0, walker: null, track: null, s: 0, v: 0, pass: new Set(), stops: [], stuck: 0 };
    if (!car) {
      const way = this.walkWay(spot, { x: r.id % 2 ? 44 : -44, z: 22.8 });
      t.walker = this.crowd.send(r, out ? way : way.reverse(), out, () => { this.finish(t); });
      if (!t.walker) return false;
    } else if (out) {
      const seat = this.porch.indexOf(r.id);
      t.walker = this.crowd.send(r, this.walkWay(spot, null, car), true, () => { t.walker = null; t.stage = 'siap'; t.wait = car.kind === 'mobil' ? 1.1 : 0.7; });
      if (!t.walker) return false;
      if (seat >= 0) this.leavePorch(seat);
    } else {
      // Muncul dari ujung jalan, asal lajurnya kosong.
      const z = ROAD[car.kind];
      if (!this.crowd.laneClear(z, -EDGE, 9, 12) || this.moving.some((c) => Math.abs(c.z - z) < 1.2 && c.x < -EDGE + 14)) return false;
      this.ride(t, car); t.stage = 'kendara'; t.v = SIZE[car.kind].road * 0.8;
    }
    this.no++;
    this.nextStart = this.time + 2.2 + Math.random() * 2.5;
    this.trips.push(t);
    return true;
  }
  /** Jalan kaki dari pintu ke gerbang, atau ke samping kendaraannya. */
  private walkWay(spot: DoorSpot, gate: P | null, car?: Car): Step3[] {
    const way = doorWay(spot), last = way.at(-1)!, from = { x: last[0], z: last[1] };
    if (gate) return [...way, ...route(from, gate).map((p): Step3 => [p.x, p.z])];
    const { x, z } = slotAt(car!.kind, car!.slot), [near, side]: [P, P] = car!.kind === 'motor' ? [{ x: -1.3, z: z - 0.62 }, { x: x + 0.95, z: z - 0.62 }] : [{ x: 13.9, z: z - 1.5 }, { x: x - 0.4, z: z - 1.42 }];
    return [...way, ...route(from, near).map((p): Step3 => [p.x, p.z]), [side.x, side.z]];
  }
  private ride(t: Trip, car: Car) {
    const track = t.track = new Track(legs(car.kind, car.slot, t.out)), road = ROAD[car.kind];
    Object.assign(car, { shown: true, moving: true }); this.dirty = true;
    if (car.kind === 'motor') this.riders.set(t.id, this.crowd.rider(this.people.get(t.id)!, car.color));
    // Berhenti di tempat jalurnya bertemu jalan raya sampai ada celah.
    t.stops = t.out ? [[track.find((p) => p.z > WAIT_Z && p.x > 5 && p.x < 20), () => this.crowd.laneClear(road, OUT_X + 2, 24, 6) && (car.kind === 'motor' || this.crowd.laneClear(ROAD.motor, OUT_X, 16, 5))]]
      : car.kind === 'mobil' ? [[track.find((p) => p.x > IN_X - 5.6), () => this.crowd.laneClear(ROAD.motor, IN_X - 1, 9, 5)]] : [];
  }
  private finish(t: Trip) {
    this.trips.splice(this.trips.indexOf(t), 1);
    this.away.set(t.id, t.out);
  }

  private go(t: Trip, dt: number, player: P, others: P[]) {
    const car = this.carOf(t.id);
    if (t.stage === 'jalan' || !car) return;
    const size = SIZE[car.kind], half = size.long / 2, side = size.wide / 2 + 0.32;
    if (t.stage === 'siap') {
      if ((t.wait -= dt) > 0) return;
      // Truk material sedang di dalam: tunggu di samping kendaraannya.
      if (this.hold) return;
      // Keluar petak hanya kalau tidak ada kendaraan lain yang sedang lewat di dekatnya.
      if (this.moving.some((c) => c !== car && c.z < 23 && Math.hypot(c.x - car.x, c.z - car.z) < 11)) return;
      // Mobil butuh waktu untuk keluar petak, jadi yang sedang mendekat dari belakang kompleks dibiarkan lewat dulu.
      if (car.kind === 'mobil' && this.moving.some((c) => c !== car && c.x > -4 && c.z < car.z + 8)) return;
      this.ride(t, car); t.stage = 'kendara';
    }
    const track = t.track!, now = track.at(t.s), street = now.z > 24;
    let room = track.length - t.s, want = now.back ? 1.15 : street ? size.road : size.lane;
    // Pelan di tikungan, dan berhenti sejenak saat berganti maju atau mundur.
    for (const d of [0, 1, 2.2]) want = Math.min(want, Math.max(1.1, Math.sqrt(2.6 / Math.max(0.02, track.bend(t.s + d)))));
    for (const k of track.turns) if (t.s < k) want = Math.min(want, 0.25 + Math.sqrt(2.4 * (k - t.s)));
    if (!(street && t.out)) want = Math.min(want, 0.35 + Math.sqrt(2.6 * Math.max(0, room)));
    t.stops.forEach(([s, clear], i) => { if (t.pass.has(i) || t.s > s) return; if (s - t.s < 2.5 && clear()) t.pass.add(i); else room = Math.min(room, s - t.s); });
    // Mobil di depan yang akan mundur ke petaknya butuh ruang di belakangnya: berhenti sebelum tempat manuvernya.
    const lane = (c: { x: number; z: number }) => Math.abs(c.x - OUT_X) < 1.8 && c.z < WAIT_Z;
    for (const o of this.trips) {
      const c = o !== t && !o.out && o.stage === 'kendara' ? this.carOf(o.id) : undefined;
      if (!c || c.kind !== 'mobil' || c.z > 23 || c.x < OUT_X - 1.8 || (lane(now) ? now.z > c.z : now.x > OUT_X)) continue;
      const edge = slotAt('mobil', c.slot).z - 2.7 - half, s = track.find((p) => lane(p) && p.z > edge);
      if (s < Infinity && s > t.s - 0.3) room = Math.min(room, s - t.s);
    }
    if (street) room = Math.min(room, this.crowd.gapAhead(now.x, now.z, 1) - half - 1.4);
    // Titik-titik di depan sepanjang lintasan: orang selalu didahulukan, kendaraan lain menurut giliran.
    const people = [player, ...others].filter((p) => Math.abs(p.x - now.x) < 9 && Math.abs(p.z - now.z) < 9);
    const rivals = this.moving.filter((c) => { if (c === car || Math.abs(c.x - now.x) > 13 || Math.abs(c.z - now.z) > 13) return false; const o = this.trips.find((x) => x.id === c.owner), same = Math.cos(c.dir - now.dir) > 0.5; return same || !o || o.no < t.no; });
    let owner = false; t.horn = Math.max(0, (t.horn ?? 1) - dt);
    for (let d = half; d < half + 1.2 + (t.v * t.v) / 5; d += 0.4) {
      const p = track.at(t.s + d), stop = d - half - 0.45;
      if (stop > room) break;
      if (people.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < side)) { room = Math.min(room, stop); owner = Math.hypot(player.x - p.x, player.z - p.z) < side; break; }
      if (rivals.some((c) => { const s = SIZE[c.kind], u = Math.cos(c.dir), w = -Math.sin(c.dir), k = Math.max(-s.long / 2, Math.min(s.long / 2, (p.x - c.x) * u + (p.z - c.z) * w)); return Math.hypot(p.x - c.x - u * k, p.z - c.z - w * k) < size.wide / 2 + s.wide / 2 + 0.25; })) { room = Math.min(room, stop - 0.6); break; }
    }
    const target = Math.min(want, Math.max(0, room) * 1.6);
    t.v += THREE.MathUtils.clamp(target - t.v, -11 * dt, 2.4 * dt);
    t.v = Math.max(0, t.v);
    t.stuck = t.v < 0.05 ? t.stuck + dt : 0;
    // Juragan yang berdiri di jalur diberi tahu dengan klakson pendek.
    if (owner && !t.horn && (t.v > 1.2 || t.stuck > 1.2)) { t.horn = 3.5 + Math.random() * 2.5; this.crowd.onHorn(now.x, now.z, car.kind === 'motor' ? 2 : 0, false); }
    t.s += t.v * dt;
    const p = track.at(t.s);
    Object.assign(car, { x: p.x, z: p.z, dir: p.dir, y: THREE.MathUtils.damp(car.y, height(p.z, p.x), 12, dt) });
    if (t.s < track.length - 0.06) return;
    this.riders.delete(t.id); car.moving = false; this.dirty = true;
    // Tempatnya selalu kembali ke petak, supaya muncul di sana lagi walau pulangnya tidak lewat jalan.
    Object.assign(car, this.put(car.kind, car.slot, car.owner, ''), { color: car.color });
    if (t.out) { car.shown = false; return this.finish(t); }
    // Turun, lalu jalan ke pintunya.
    const spot = doorSpots.find((d) => d.id === t.id), r = this.people.get(t.id);
    t.stage = 'jalan'; t.v = 0;
    t.walker = spot && r ? this.crowd.send(r, this.walkWay(spot, null, car).reverse(), false, () => this.finish(t)) : null;
    if (!t.walker) this.finish(t);
  }

  // ---------- Duduk di teras ----------
  private leavePorch(i: number) { this.porch[i] = 0; this.crowd.sit(i, null, null); }
  private sitOut(dt: number, list: Resident[], hour: number, player: P, lively: boolean) {
    const open = lively && PORCH_AT.some(([a, b]) => hour >= a && hour < b);
    this.porch.forEach((id, i) => {
      if (!id) return;
      const r = this.people.get(id), s = doorSpots.find((d) => d.id === id);
      if (!r || !s || !lively) return this.leavePorch(i);
      // Masuk lagi saat pemain tidak dekat, supaya tidak hilang di depan mata.
      if ((!open || !r.home) && Math.hypot(s.fx - player.x, s.fz - player.z) > 13) this.leavePorch(i);
    });
    if ((this.porchCheck -= dt) > 0 || !open) return;
    this.porchCheck = 1.5;
    const i = this.porch.indexOf(0);
    if (i < 0) return;
    const free = list.filter((r) => r.home && !this.away.get(r.id) && !this.busy.has(r.id) && !this.porch.includes(r.id) && !this.errand.has(r.id) && !this.trips.some((t) => t.id === r.id));
    const spots = free.flatMap((r) => { const s = doorSpots.find((d) => d.id === r.id && !d.y); return s && Math.hypot(s.fx - player.x, s.fz - player.z) > 13 ? [{ r, s }] : []; });
    if (!spots.length) return;
    const { r, s } = spots[Math.floor(hash(`${Math.floor(hour * 2)}`, i + 11) * spots.length)];
    this.porch[i] = r.id;
    const p = at(s, -(s.w / 2 - 0.55), twoFloors(s.style) ? 0.46 : 1.36);
    this.crowd.sit(i, r, { ...p, rot: s.ry });
  }

  // ---------- Gambar ----------
  private draw(): boolean {
    const changed = this.dirty; this.dirty = false;
    const key = this.cars.map((c) => (c.shown && !c.moving ? `${c.kind}${c.slot}` : '')).join();
    if (key !== this.parkedFor) { this.parkedFor = key; this.parked = swap(this.colliders, this.parked, this.cars.filter((c) => c.shown && !c.moving).map((c) => guard(c.x, c.z, SIZE[c.kind].long, SIZE[c.kind].wide, SIZE[c.kind].tall))); }
    const lit: Person[] = [], glow = 0.5 + Math.max(U.uNight.value, U.uRain.value * 0.6) * 5;
    if (changed || this.trips.length) for (const kind of ['motor', 'mobil'] as const) {
      const m = this.mesh[kind], l = this.lamps[kind];
      let n = 0, k = 0;
      for (const c of this.cars) {
        if (c.kind !== kind || !c.shown) continue;
        this.o.position.set(c.x, c.y, c.z); this.o.rotation.set(0, c.dir, 0); this.o.updateMatrix();
        m.setMatrixAt(n, this.o.matrix); m.setColorAt(n++, c.color);
        if (c.moving) l.setMatrixAt(k++, this.o.matrix);
      }
      m.count = n; m.visible = n > 0; l.count = k; l.visible = k > 0;
      m.instanceMatrix.needsUpdate = l.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      (l.material as THREE.MeshBasicMaterial).color.setScalar(glow);
    }
    this.crowd.riding = [];
    for (const [id, p] of this.riders) {
      const c = this.carOf(id)!, t = this.trips.find((x) => x.id === id)!;
      Object.assign(p, { x: c.x - 0.25 * Math.cos(c.dir), y: c.y - 0.03, z: c.z + 0.25 * Math.sin(c.dir), rot: c.dir + Math.PI / 2 });
      p.phase += 0.004; lit.push(p);
      if (c.z < 23.5) this.crowd.riding.push({ id, name: this.people.get(id)!.name, x: c.x, y: c.y, z: c.z, mood: t.out ? 'pergi' : 'pulang', riding: true, face: () => {} });
    }
    this.crowd.extra = lit;
    return changed;
  }
}
