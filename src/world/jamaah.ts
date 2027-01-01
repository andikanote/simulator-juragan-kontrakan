import { jadwal, type Jadwal } from '../sim/sholat';
import { MASJID, doorSpots, at as front } from './layout';
import type { Agent, Life, Now, Run } from './life';
import type { P } from './nav';
import type { Act } from './people';

// Salat berjamaah di Musala Al-Ikhlas. Adzan berkumandang tepat waktu, warga yang ada meninggalkan kegiatannya, lalu salat mengikuti imam.
/** Kiblat dari Jakarta ke barat. Bangunannya sudah searah, jadi safnya lurus dengan dinding. */
export const KIBLAT = -Math.PI / 2;
/** Lama rekaman adzan dalam detik. Satu jam permainan hanya 25 detik, jadi yang dipakai bagian awalnya sampai akhir satu kalimat. */
export const AZAN = 26.5;
/** Jarak juragan masih bisa melihat jamaahnya. Selama itu jam berjalan pelan dan gerakannya tidak dipercepat. */
export const DEKAT = 24;
const ROW = 7, GAP = 0.68, IMAM: P = { x: MASJID.x - 2.2, z: MASJID.z }, MEN = [MASJID.x - 0.9, MASJID.x + 0.35], WOMEN = [MASJID.x + 2.85, MASJID.x + 1.6], EXTRAS = 13;
/** Orang selain imam yang datang. Maghrib dan Isya paling ramai. */
const CROWD: Record<Jadwal['name'], number> = { Subuh: 7, Dzuhur: 9, Ashar: 9, Maghrib: 12, Isya: 11 };
/** Tempat satu saf, dari yang jauh dari pintu supaya yang datang belakangan tidak melangkahi yang sudah duduk. */
const line = (x: number, n: number): P[] => Array.from({ length: n }, (_, k) => ({ x, z: MASJID.z + 0.15 + ((n - 1) / 2 - k) * GAP }));
export const saf = (rows: number[], n: number): P[] => rows.flatMap((x, i) => line(x, Math.max(0, Math.min(ROW, n - i * ROW))));

export interface Beat { act: Act; from: number; long: number }
const LOOPS = new Set<Act>(['sedekap', 'tasyahud']);
/** Urutan gerakan satu salat. */
export function urutan(rakaat: number): { beats: Beat[]; end: number } {
  const beats: Beat[] = []; let t = 0; const add = (act: Act, long: number) => { beats.push({ act, from: t, long }); t += long; };
  add('takbir', 3);
  for (let r = 1; r <= rakaat; r++) {
    add('sedekap', r === 1 ? 3.5 : 2.2); add('rukuk', 10);
    if (r === rakaat) { add('tahiyat', 1.1); add('tasyahud', 5.4); add('salam', 4.5); }
    else if (r === 2) { add('tahiyat', 1.1); add('tasyahud', 3.6); add('berdiri', 1.5); } else add('bangkit', 1.75);
  }
  return { beats, end: t };
}
/** Pose pada detik ke-`t` sejak takbir. */
export function gerakan(beats: Beat[], t: number): { act: Act; phase: number } {
  const b = [...beats].reverse().find((x) => x.from <= t) ?? beats[0], k = Math.max(0, t - b.from);
  return LOOPS.has(b.act) ? { act: b.act, phase: (k / 3) % 1 } : { act: b.act, phase: Math.min(0.985, k / b.long) };
}

export type Tahap = 'sepi' | 'adzan' | 'iqamah' | 'salat' | 'dzikir';
export class Jamaah {
  tahap: Tahap = 'sepi'; waktu: Jadwal | null = null; clock = 0;
  readonly extras: Agent[] = [];
  private last = NaN; private next: Jadwal | null = null; private plan = urutan(2); private free: Record<'men' | 'women', P[]> = { men: [], women: [] };
  /** Warga harian yang ikut kali ini, dan yang sudah sampai di safnya. */
  private asked = new Set<number>(); private seated = new Set<number>(); private late = new Map<Agent, number>(); /** Jamaah Maghrib tetap duduk sampai Isya. */ private stay = false;
  constructor(private life: Life, make: (i: number) => Agent, private random: () => number) { for (let i = 0; i < EXTRAS; i++) this.extras.push(make(i)); }
  get hadir() { return this.seated.size; }
  /** Warga yang sedang dipanggil adzan dan belum berangkat. */
  wants(a: Agent) { return this.asked.has(a.id) && (this.tahap === 'adzan' || this.tahap === 'iqamah'); }

  /** Juragan ada di musala atau di depannya. */
  get near() { const { player } = this.life.now; return Math.hypot(player.x - MASJID.x, player.z - MASJID.z) < DEKAT; }
  /** Batas kecepatan jam selama berjamaah. Maghrib ke Isya hanya sejam lebih, jadi di kecepatan biasa jamnya ikut ditahan supaya Isya tetap tepat waktu. */
  get clockLimit() {
    if (this.tahap === 'sepi' || this.tahap === 'dzikir') return Infinity;
    const maghrib = this.waktu?.name === 'Maghrib';
    return this.near ? (maghrib ? 44 : 60) : maghrib && (this.life.now.pace ?? 1) < 1.5 ? 76 : Infinity;
  }
  private start(j: Jadwal) {
    // Isya setelah Maghrib: orangnya masih di saf, jadi tidak ada yang perlu dipanggil lagi.
    if (this.stay && this.seated.size > 2) { this.waktu = j; this.tahap = 'adzan'; this.clock = 0; this.plan = urutan(j.rakaat); this.stay = false; this.life.onAzan?.(j); return; }
    this.stay = false; this.seated.clear();
    const { life, random } = this, { hour, day, rain, tenants = [], player } = life.now;
    this.waktu = j; this.tahap = 'adzan'; this.clock = 0; this.plan = urutan(j.rakaat); this.asked.clear();
    for (const a of life.agents) if (a.job !== 'jamaah' && a.job !== 'ronda' && a.job !== 'penyewa' && !a.child && a.shown && rain < 0.3 && random() < 0.85) this.asked.add(a.id);
    const many = Math.max(3, Math.round(CROWD[j.name] * (1 - rain * 0.5)) - Math.floor(this.asked.size / 2)), out = life.busy;
    // Penyewa yang sedang di kamar ikut, sebagian saja dan bergantian orangnya.
    const home = tenants.filter((t) => !out.has(t.id) && doorSpots.some((d) => d.id === t.id && !d.y) && (t.id * 7 + Math.floor(day) * 3 + Math.floor(hour)) % 5 < 3).slice(0, 4);
    this.extras.forEach((a, i) => {
      if (a.run || a.shown || i > many) return;
      a.who = undefined; a.veil = false; a.tool = a.left = undefined; a.lift = 0;
      const t = i ? home.shift() : undefined, lent = i && !t ? life.lend?.(a.id) : null;
      if (i === 0) a.guise = { key: 'imam', woman: false };
      else if (t) { a.who = t; a.name = t.name; a.guise = { key: `penyewa ${t.id}`, woman: t.female }; }
      else if (lent) a.guise = { key: `warga ${lent.key}`, woman: lent.woman };
      else a.guise = { key: `jamaah ${i} ${Math.floor(day) % 5}`, woman: i % 3 === 2 };
      this.late.set(a, i === 0 ? 0 : lent ? 0.5 + random() * 3 : t ? 2 + random() * 8 : random() * 9);
      if (lent) Object.assign(a, { x: lent.x, z: lent.z, rot: lent.rot, shown: true, seat: undefined });
      const inside = i === 0 && Math.hypot(player.x - MASJID.x, player.z - MASJID.z) > 9;
      life.begin(a, 'sholat', `Salat ${j.name} berjamaah`, 'salam', 0, this.come(a, { inside, lent: !!lent, tenant: t?.id }));
    });
    const men = [...this.extras.slice(1).filter((a) => a.run && !a.guise?.woman), ...life.agents.filter((a) => this.asked.has(a.id) && !a.woman)].length, all = this.extras.slice(1).filter((a) => a.run).length + this.asked.size;
    this.free = { men: saf(MEN, men), women: saf(WOMEN, all - men) };
    life.onAzan?.(j);
  }
  /** Kedatangan jamaah tambahan: dari kamar, dari trotoar, atau dari ujung jalan, lalu pulang lewat jalan yang sama. */
  private *come(a: Agent, from: { inside: boolean; lent: boolean; tenant?: number }): Run {
    const { life } = this, wait = this.late.get(a) ?? 0;
    for (let t = 0; t < wait; ) { t += yield; if (a.shown) { life.rest(a); a.phase += 0.004; } }
    const d = from.tenant ? doorSpots.find((q) => q.id === from.tenant) : undefined, step = d && front(d, 0, 0.6);
    if (from.inside) Object.assign(a, { x: IMAM.x, z: IMAM.z, rot: KIBLAT, shown: true, seat: undefined });
    else if (step) Object.assign(a, { x: step.x, z: step.z, rot: d!.ry, shown: true, seat: undefined });
    else if (!a.shown) life.appear(a, { x: MASJID.x, z: 35 });
    const ok = yield* this.pray(a);
    a.step = 'pulang dari musala';
    if (from.lent) { const lane = life.lane?.(a.id) ?? 34.3, side = this.random() < 0.5 ? -1 : 1; yield* life.go(a, { x: MASJID.x + side * (3 + this.random() * 3), z: lane }, 0.15); life.settle?.(a.id, a); a.shown = false; }
    else if (step) { yield* life.go(a, step, 0.25); a.shown = false; }
    else yield* life.leave(a);
    a.who = undefined;
    return ok;
  }
  /** Satu orang dari berangkat sampai keluar musala. Dipakai juga oleh warga harian lewat daftar kegiatannya. */
  *pray(a: Agent): Run {
    const { life } = this, imam = a === this.extras[0], woman = a.guise?.woman ?? a.woman, { rain } = life.now, pace = a.speed * (rain > 0.15 ? 1.7 : 1.12);
    this.asked.delete(a.id); a.step = 'berjalan ke musala';
    let spot = imam ? IMAM : undefined;
    if (!spot) {
      let ok = false; for (let i = 0; i < 3 && !ok; i++) ok = (yield* life.go(a, { x: MASJID.x + (this.random() - 0.5) * 0.5, z: MASJID.z - 2.6 }, 0.5, pace)) !== false;
      spot = ok && this.tahap !== 'sepi' && this.tahap !== 'dzikir' ? this.free[woman ? 'women' : 'men'].shift() : undefined;
      if (!spot) { a.fail ||= ok ? 'salatnya sudah selesai' : 'tidak sampai ke musala'; return false; }
    }
    a.step = 'mengisi saf'; if (!(yield* life.go(a, spot, 0.07, Math.min(pace, 1.2)))) { Object.assign(a, { x: spot.x, z: spot.z }); }
    a.firm = true; a.x = spot.x; a.z = spot.z; yield* life.face(a, KIBLAT); a.rot = KIBLAT; if (woman) a.veil = true;
    this.seated.add(a.id);
    const play = function* (act: Act, seconds: number, back = false): Run { for (let t = 0; t < seconds; ) { t += yield; a.act = act; a.phase = back ? Math.max(0, 1 - t / seconds) * 0.97 : Math.min(0.97, t / seconds); } return true; };
    const lag = imam ? 0 : 0.18 + this.random() * 0.4, now = () => this.tahap;
    for (let sitting = false; ; sitting = true) {
      if (imam) { if (sitting && now() === 'adzan') yield* play('berdiri', 1.6); a.step = 'mengumandangkan adzan'; while (now() === 'adzan') { const dt = yield; if (now() === 'adzan' && this.clock < AZAN) { a.act = 'azan'; a.phase += dt / 3; } else life.rest(a); } }
      else if (now() === 'adzan') { a.step = 'menunggu iqamah'; if (!sitting) yield* play('berdiri', 1.5, true); while (now() === 'adzan') { yield; a.act = 'tasyahud'; a.phase = 0.95; } yield* play('berdiri', 1.5); }
      while (now() === 'iqamah') { const dt = yield; life.rest(a); a.phase += dt / life.world.length(a.act); }
      a.step = 'salat';
      while (now() === 'salat') { Object.assign(a, gerakan(this.plan.beats, Math.max(0, Math.min(this.plan.end, this.clock - lag)))); yield; }
      a.step = 'berdzikir'; const rest = imam ? 12 : 2 + this.random() * 9;
      for (let t = 0; now() === 'dzikir' && (t < rest || this.stay); ) { const dt = yield; t += dt; a.act = 'tasyahud'; a.phase = (a.phase + dt / 3) % 1; }
      if (now() !== 'adzan' || a.step !== 'berdzikir' || !this.seated.has(a.id)) break;
    }
    yield* play('berdiri', 1.6); a.veil = false; a.firm = false; this.seated.delete(a.id);
    // Bagian dalam pintunya sempit, jadi keluarnya lewat tengah.
    yield* life.go(a, { x: MASJID.x + (this.random() - 0.5) * 0.4, z: 36.1 }, 0.5);
    return true;
  }

  update(dt: number, now: Now) {
    const at = now.day * 24 + now.hour, was = this.last; this.last = at;
    // Kalau tidak ada yang melihat, salatnya dipercepat supaya selesai sebelum waktu berikutnya.
    this.clock += this.tahap === 'salat' && !this.near ? dt * 4 * (now.pace ?? 1) : dt;
    if (at > was && at - was < 0.5 && !now.quick) {
      const hit = jadwal(now.day).find((j) => was < Math.floor(now.day) * 24 + j.hour && at >= Math.floor(now.day) * 24 + j.hour);
      if (hit) { if (this.tahap === 'sepi' || (this.tahap === 'dzikir' && this.stay)) this.start(hit); else if ((now.pace ?? 1) > 2) this.life.onAzan?.(hit); else this.next = hit; }
    }
    for (const a of this.extras) { a.moved = 0; if (a.run) { this.life.tick(a, dt); if (!a.run) { if (a.shown && !a.held.length) a.shown = false; this.seated.delete(a.id); } } }
    const going = this.extras.some((a) => a.run && a.step === 'berjalan ke musala') || this.extras.some((a) => a.run && a.step === 'mengisi saf');
    if (this.tahap === 'adzan' && this.clock > AZAN + 1.5 && (!going || this.clock > AZAN + (this.near ? 14 : 7))) this.to('iqamah');
    else if (this.tahap === 'iqamah' && this.clock > 4) this.to('salat');
    else if (this.tahap === 'salat' && this.clock > this.plan.end + 0.6) this.to('dzikir');
    else if (this.tahap === 'dzikir') {
      // Menunggu Isya paling lama selama jam berjalan wajar. Kalau waktunya dilompati, bubar.
      if (this.stay && (now.quick || this.clock > 40)) this.stay = false;
      if (this.next && now.quick) this.next = null;
      if (this.next && (this.stay || this.seated.size < 1)) { const j = this.next; this.next = null; if (Math.floor(now.day) * 24 + j.hour > at - 3) this.start(j); }
      else if (!this.stay && ((!this.seated.size && this.clock > 4) || this.clock > 60)) { this.seated.clear(); this.to('sepi'); }
    }
  }
  private to(t: Tahap) { if (t === 'dzikir') this.stay = this.waktu?.name === 'Maghrib' && (this.life.now.pace ?? 1) < 3; this.tahap = t; this.clock = 0; }
}
