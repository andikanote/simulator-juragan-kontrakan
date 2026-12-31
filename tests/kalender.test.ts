import { describe, expect, it } from 'vitest';
import * as sim from '../src/sim/sim';

describe('kalender', () => {
  it('game baru selalu mulai 1 Januari', () => {
    for (const seed of [1, 99, 2027]) expect(sim.dateText(sim.newGame(seed).day)).toBe('1 Januari');
  });
  it('panjang bulan mengikuti kalender biasa', () => {
    expect([31, 32, 59, 60, 365].map(sim.dateText)).toEqual(['31 Januari', '1 Februari', '28 Februari', '1 Maret', '31 Desember']);
    expect(sim.dateText(366)).toBe('1 Januari thn 2');
    expect([1, 32, 365, 366].map(sim.monthOf)).toEqual([1, 2, 12, 13]);
  });
  it('sewa berakhir di tanggal yang sama', () => {
    expect(sim.dateText(sim.addMonths(5, 1))).toBe('5 Februari');
    expect(sim.dateText(sim.addMonths(31, 1))).toBe('28 Februari');
    expect(sim.dateText(sim.addMonths(340, 3))).toBe('6 Maret thn 2');
    for (let d = 1; d < 800; d++) { const e = sim.addMonths(d, 1) - d; expect(e).toBeGreaterThan(27); expect(e).toBeLessThan(32); expect(sim.monthOf(sim.addMonths(d, 12)) - sim.monthOf(d)).toBe(12); }
  });
});
