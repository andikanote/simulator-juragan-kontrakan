import { describe, expect, it } from 'vitest';
import { berikutnya, jadwal, jamText } from '../src/sim/sholat';
import { MASJID, height } from '../src/world/layout';
import { mosqueWalls } from '../src/world/mosque';
import { SALAT, keyAt, salatClips } from '../src/world/gerak-salat';
import { AZAN, KIBLAT, gerakan, saf, urutan } from '../src/world/jamaah';
import { Life, type Agent, type Now, type World } from '../src/world/life';

const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
const solid = mosqueWalls().filter((c) => !c.y0);
const world: World = {
  solid: () => solid, free: (x, z, r) => !solid.some((c) => x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r), push: () => {}, height, length: () => 3,
  spout: { x: 0, y: 0.7, z: 0.6 }, tips: [{ x: 0, y: 0, z: 0.6 }], touch: [0, 0.5],
};
const TENANTS = [{ id: 3, name: 'Dimas', female: false }, { id: 5, name: 'Sari', female: true }];
/** Jalankan dari menjelang satu waktu salat, dengan jam yang maju seperti di permainan. */
function pray(name: string, seconds: number, more: Partial<Now> = {}, each: (life: Life, t: number) => void = () => {}, until = 24) {
  const j = jadwal(4).find((x) => x.name === name)!, life = new Life(world, [], seeded(7)), calls: string[] = []; life.onAzan = (x) => calls.push(x.name);
  let hour = j.hour - 0.02;
  for (let t = 0; t < seconds; t += 1 / 20) { hour = Math.min(until, hour + Math.min(144, life.jamaah.clockLimit) / 3600 / 20); life.update(1 / 20, { hour, day: 4, rain: 0, player: { x: MASJID.x, z: 35 }, others: [], traffic: [], tenants: TENANTS, ...more }); each(life, t); }
  return { life, calls, hour };
}
const inside = (a: Agent) => a.shown && Math.abs(a.x - MASJID.x) < MASJID.in && a.z > MASJID.front + 0.1;

describe('jadwal salat Jakarta', () => {
  it('jamnya wajar sepanjang tahun dan selalu berurutan', () => {
    const range = { Subuh: [3.9, 4.9], Dzuhur: [11.6, 12.2], Ashar: [14.6, 15.6], Maghrib: [17.5, 18.4], Isya: [18.7, 19.7] };
    for (let day = 1; day <= 365; day += 7) { const list = jadwal(day); list.forEach((j, i) => { const [a, b] = range[j.name]; expect(j.hour, `${j.name} hari ${day}`).toBeGreaterThan(a); expect(j.hour, `${j.name} hari ${day}`).toBeLessThan(b); if (i) expect(j.hour).toBeGreaterThan(list[i - 1].hour); }); }
  });
  it('setelah Isya, berikutnya Subuh besok', () => { expect(berikutnya(1, 12.5).name).toBe('Ashar'); const s = berikutnya(1, 23); expect(s.name).toBe('Subuh'); expect(s.hour).toBeGreaterThan(24); expect(jamText(4.5)).toBe('04.30'); });
});

describe('gerakan salat', () => {
  it('jumlah rukuk sama dengan jumlah rakaat, dan ditutup salam', () => {
    for (const n of [2, 3, 4]) { const { beats, end } = urutan(n); expect(beats.filter((b) => b.act === 'rukuk')).toHaveLength(n); expect(beats.at(-1)!.act).toBe('salam'); expect(gerakan(beats, 0).act).toBe('takbir'); expect(gerakan(beats, end + 5).act).toBe('salam'); }
  });
  it('tiap klip muat di shader, dan telapak tangan tidak menembus lantai', () => {
    for (const { name, frames } of salatClips()) { expect(frames, name).toBeLessThan(256); for (let f = 0; f <= frames; f++) { const k = keyAt(name, f); for (const v of [k.r, k.l]) expect(v[1], `${name} ${f}`).toBeGreaterThan(0.03); expect(k.foot[0]).toBeGreaterThan(0.05); } }
    expect(SALAT).toContain('rukuk');
  });
});

describe('salat berjamaah', () => {
  it('saf tidak bertumpuk, muat di dalam, dan saf putri di belakang', () => {
    const men = saf([MASJID.x - 0.9, MASJID.x + 0.35], 12), women = saf([MASJID.x + 2.85, MASJID.x + 1.6], 9), all = [...men, ...women]; expect(all).toHaveLength(21);
    all.forEach((p, i) => { expect(Math.abs(p.x - MASJID.x)).toBeLessThan(MASJID.in - 0.2); expect(Math.abs(p.z - MASJID.z)).toBeLessThan(MASJID.in - 0.2); for (const q of all.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(0.6); });
    expect(Math.max(...men.map((p) => p.x))).toBeLessThan(Math.min(...women.map((p) => p.x)));
  });
  it('adzan dulu, lalu iqamah, salat menghadap kiblat, dan semua keluar lagi', () => {
    const seen: string[] = []; let most = 0, salat = 0;
    const { life, calls } = pray('Ashar', 200, {}, (l) => {
      const { tahap } = l.jamaah; if (seen.at(-1) !== tahap) seen.push(tahap);
      if (tahap !== 'salat') return;
      const row = l.agents.filter((a) => inside(a) && a.firm && a.step === 'salat'); most = Math.max(most, row.length); salat++;
      for (const a of row) { expect(Math.abs(a.rot - KIBLAT)).toBeLessThan(0.01); expect(SALAT).toContain(a.act); }
    }, 18);
    expect(calls).toEqual(['Ashar']); expect(seen).toEqual(['sepi', 'adzan', 'iqamah', 'salat', 'dzikir', 'sepi']); expect(salat).toBeGreaterThan(200); expect(most).toBeGreaterThan(5);
    expect(life.agents.filter(inside)).toHaveLength(0); expect(life.agents.some((a) => a.veil || a.firm)).toBe(false);
  }, 20000);
  it('jamaah Maghrib menunggu sampai Isya, dan adzan Isya tetap tepat waktu', () => {
    const isya = jadwal(4)[4].hour; let at = 0; const { calls } = pray('Maghrib', 260, { player: { x: 20, z: 22 } }, (l, t) => { if (!at && l.jamaah.waktu?.name === 'Isya') { at = t; expect(l.now.hour - isya).toBeLessThan(0.1); expect(l.jamaah.hadir).toBeGreaterThan(4); } });
    expect(calls).toEqual(['Maghrib', 'Isya']); expect(at).toBeGreaterThan(AZAN);
  }, 20000);
  it('tidak ada adzan saat waktu dilompati', () => { expect(pray('Dzuhur', 12, { quick: true }).calls).toEqual([]); });
  it('musala bisa dimasuki dari depan tapi tidak dari samping', () => {
    for (let z = 36.5; z < 44; z += 0.1) expect(world.free(MASJID.x, z, 0.3), `z ${z}`).toBe(true);
    expect(world.free(MASJID.x - 2, MASJID.front, 0.2)).toBe(false); expect(world.free(MASJID.x + MASJID.in + 0.2, 42, 0.2)).toBe(false); expect(height(42, MASJID.x)).toBe(MASJID.floor);
  });
});
