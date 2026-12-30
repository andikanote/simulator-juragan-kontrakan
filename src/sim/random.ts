// Acak yang bisa disimpan, supaya memuat ulang simpanan tidak mengubah nasib penyewa.
export interface Seeded { rng: number }
export function rand(s: Seeded): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const between = (s: Seeded, lo: number, hi: number) => lo + rand(s) * (hi - lo);
export const pick = <T>(s: Seeded, list: readonly T[]): T => list[Math.floor(rand(s) * list.length)];
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const rupiah = (v: number) => `${v < 0 ? '−' : ''}Rp${Math.abs(Math.round(v)).toLocaleString('id-ID')}`;
