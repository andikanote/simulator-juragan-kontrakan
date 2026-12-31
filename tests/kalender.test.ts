import { describe, expect, it } from 'vitest';
import * as sim from '../src/sim/sim';

describe('kalender', () => {
  it('game baru selalu mulai Sabtu 01-01-2028', () => {
    for (const seed of [1, 99, 2027]) { const { day } = sim.newGame(seed); expect(sim.dateText(day)).toBe('01-01-2028'); expect(sim.weekday(day)).toBe('Sabtu'); }
  });
  it('panjang bulan mengikuti kalender 2028, termasuk 29 Februari', () => {
    expect([31, 32, 59, 60, 61, 366, 367].map(sim.dateText)).toEqual(['31-01-2028', '01-02-2028', '28-02-2028', '29-02-2028', '01-03-2028', '31-12-2028', '01-01-2029']);
    expect([1, 32, 366, 367].map(sim.monthOf)).toEqual([1, 2, 12, 13]);
    expect([1, 2, 3, 7, 8].map(sim.isWeekend)).toEqual([true, true, false, false, true]);
  });
  it('sewa berakhir di tanggal yang sama', () => {
    expect(sim.dateText(sim.addMonths(5, 1))).toBe('05-02-2028');
    expect(sim.dateText(sim.addMonths(31, 1))).toBe('29-02-2028');
    expect(sim.dateText(sim.addMonths(341, 3))).toBe('06-03-2029');
    for (let d = 1; d < 800; d++) { const e = sim.addMonths(d, 1) - d; expect(e).toBeGreaterThan(27); expect(e).toBeLessThan(32); expect(sim.monthOf(sim.addMonths(d, 12)) - sim.monthOf(d)).toBe(12); }
  });
  it('satu bulan tidak pernah ditutup dua kali', () => {
    const s = sim.newGame(4); for (let i = 0; i < 400; i++) sim.advanceDay(s);
    const m = s.reports.map((r) => r.month); expect(new Set(m).size).toBe(m.length); expect(m.length).toBeGreaterThan(11);
  });
});
