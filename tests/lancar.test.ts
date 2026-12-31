import { describe, expect, it } from 'vitest';
import { Governor, ladder } from '../src/world/governor';

const GOAL = 1000 / 60;
/** Jalankan `sec` detik. `cost` adalah waktu gambar menurut anak tangga yang sedang dipakai. */
const run = (g: Governor, sec: number, cost: (rung: number) => number) => { const out: string[] = []; for (let t = 0; t < sec * 1000;) { const raw = cost(g.rung); t += raw; const v = g.add(raw, GOAL); if (v) out.push(v); } return out; };

describe('penjaga fps', () => {
  it('tidak berbuat apa-apa kalau sudah lancar', () => { const g = new Governor(5); expect(run(g, 60, () => GOAL)).toEqual([]); expect(g.rung).toBe(0); });
  it('turun sampai lancar lalu berhenti', () => { const g = new Governor(5); run(g, 10, (r) => (r < 2 ? 22 - r * 2 : GOAL)); expect(g.rung).toBe(2); });
  it('kembali ke gambar penuh setelah bebannya hilang', () => { const g = new Governor(5); run(g, 10, (r) => (r < 2 ? 22 - r * 2 : GOAL)); run(g, 60, () => GOAL); expect(g.rung).toBe(0); });
  it('tidak bolak-balik terus saat bebannya tetap', () => { const g = new Governor(5), n = run(g, 600, (r) => (r ? GOAL : 22)).length; expect(n).toBeLessThan(14); });
  it('mengembalikan gambar kalau yang membatasi layarnya', () => { const g = new Governor(5); expect(run(g, 30, () => 33.3).at(-1)).toBe('naik'); expect(g.rung).toBe(0); expect(run(g, 30, () => 33.3)).toEqual([]); });
  it('melapor kalau anak tangganya habis', () => { const g = new Governor(5); expect(run(g, 40, (r) => 60 - r * 6)).toContain('habis'); });
  it('mengurangi penghalus tepi sebelum resolusi', () => { expect(ladder(4)).toEqual([{ samples: 4, scale: 1 }, { samples: 2, scale: 1 }, { samples: 2, scale: 0.85 }, { samples: 2, scale: 0.7 }, { samples: 2, scale: 0.6 }]); expect(ladder(0)[0]).toEqual({ samples: 0, scale: 1 }); });
});
