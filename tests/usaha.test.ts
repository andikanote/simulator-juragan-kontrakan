import { describe, expect, it } from 'vitest';
import * as sim from '../src/sim/sim';
import { SHOPS, dayProfit, monthlyOf, shopBlocker, shopIds, shopOf } from '../src/sim/usaha';

const rich = () => { const s = sim.newGame(); s.cash = 200e6; s.reputation = 90; return s; };
describe('toko yang bisa dibeli', () => {
  it('ditolak kalau reputasi atau kas kurang, dan tidak bisa dibeli dua kali', () => {
    const s = rich(); s.reputation = 5; expect(sim.buyShop(s, 'bengkel')).toBeNull(); s.reputation = 90; s.cash = 1000; expect(shopBlocker(s, 'bengkel')).toContain('Kas'); s.cash = 200e6;
    expect(sim.buyShop(s, 'bengkel')).toBeTruthy(); expect(s.cash).toBe(200e6 - SHOPS.bengkel.price); expect(sim.buyShop(s, 'bengkel')).toBeNull(); expect(s.shops).toHaveLength(1);
  });
  it('hasil hariannya masuk kas dan laporan', () => {
    const s = rich(); sim.buyShop(s, 'pulsa'); sim.buyShop(s, 'fotokopi'); let cash = 0;
    for (let i = 0; i < 20; i++) sim.advanceDay(s);
    for (const x of s.shops!) { expect(x.total).toBeGreaterThan(0); cash += x.total; } expect(cash).toBeGreaterThan(1e6); expect(JSON.parse(JSON.stringify(s)).shops).toEqual(s.shops);
  });
  it('rata-rata sebulan cocok dengan yang ditampilkan, dan balik modalnya wajar', () => {
    for (const id of shopIds) { let sum = 0; for (let d = 1; d <= 280; d++) sum += dayProfit(id, d, (d * 0.618) % 1); const month = (sum / 280) * 30; expect(Math.abs(month / monthlyOf(id) - 1), id).toBeLessThan(0.12); const back = SHOPS[id].price / monthlyOf(id); expect(back, id).toBeGreaterThan(6); expect(back, id).toBeLessThan(16); }
  });
  it('simpanan lama tanpa toko tetap jalan', () => { const s = rich(); delete s.shops; expect(() => sim.advanceDay(s)).not.toThrow(); expect(shopOf(s, 'pulsa')).toBeUndefined(); expect(Number.isFinite(s.cash)).toBe(true); });
});
