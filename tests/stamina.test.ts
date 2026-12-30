import { describe, expect, it } from 'vitest';
import { READY, RUN_SECONDS, newStamina, tickStamina } from '../src/sim/stamina';
import economy from '../src/data/economy.json';

const go = (s: ReturnType<typeof newStamina>, seconds: number, moving: boolean, run: boolean) => { let ran = 0; for (let i = 0; i < seconds * 20; i++) if (tickStamina(s, 0.05, moving, run)) ran += 0.05; return ran; };

describe('stamina', () => {
  it('habis setelah lari terus, lalu harus pulih dulu', () => {
    const s = newStamina();
    expect(go(s, RUN_SECONDS + 1, true, true)).toBeCloseTo(RUN_SECONDS, 0);
    expect(s.tired).toBe(true);
    expect(tickStamina(s, 0.05, true, true)).toBe(false);
    while (s.tired) tickStamina(s, 0.05, false, false);
    expect(s.left).toBeGreaterThanOrEqual(READY);
    expect(tickStamina(s, 0.05, true, true)).toBe(true);
  });
  it('jalan tidak menguras, diam pulih lebih cepat, dan tidak lewat penuh', () => {
    const walk = { left: 0.2, tired: false }, rest = { left: 0.2, tired: false };
    go(walk, 3, true, false); go(rest, 3, false, true);
    expect(walk.left).toBeGreaterThan(0.2);
    expect(rest.left).toBeGreaterThan(walk.left);
    go(rest, 60, false, false);
    expect(rest.left).toBe(1);
  });
});

it('satu hari di x1 paling lama 10 menit, x2 dan x4 kelipatannya', () => {
  const { x1, x2, x4 } = economy.clockSpeed;
  expect(1440 / x1).toBeLessThanOrEqual(10);
  expect([x2 / x1, x4 / x1]).toEqual([2, 4]);
});
