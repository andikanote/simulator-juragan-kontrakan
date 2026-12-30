import { BACK_Z, BIKES, CARS, IN_X, ISLAND, OUT_X, POS, ROW, STREET, ZEBRA_X } from './layout';

export type P = { x: number; z: number };
export interface Rect { x0: number; x1: number; z0: number; z1: number }

/** Bangunan besar yang harus dikitari orang. Benda kecil cukup dihindari sambil berjalan. */
export const BLOCKS: Rect[] = [
  { x0: ROW.back, x1: ROW.front, z0: -20, z1: ROW.top }, { x0: 2.6, x1: 7.8, z0: -21, z1: ROW.top },
  { x0: POS.x - 2.3, x1: POS.x + 2.3, z0: 15.2, z1: 19.6 }, ISLAND, { x0: BIKES.x - 1.4, x1: -1.5, z0: BIKES.z0 - 0.1, z1: BIKES.z0 + BIKES.n * BIKES.step + 0.1 },
  { x0: CARS.x - 2.1, x1: CARS.x + 2.1, z0: CARS.z0, z1: CARS.z0 + CARS.n * CARS.step },
  // Tembok depan dengan bak tanamannya, terbuka di kedua gerbang.
  { x0: -70, x1: IN_X - 2.45, z0: 19.6, z1: 21.5 }, { x0: IN_X + 2.45, x1: OUT_X - 2.45, z0: 19.6, z1: 21.5 }, { x0: OUT_X + 2.45, x1: 70, z0: 19.6, z1: 21.5 },
  // Jalan raya hanya diseberangi di zebra cross.
  { x0: -70, x1: ZEBRA_X - 1.6, z0: STREET.z0 + 0.2, z1: STREET.z1 - 0.2 }, { x0: ZEBRA_X + 1.6, x1: 70, z0: STREET.z0 + 0.2, z1: STREET.z1 - 0.2 },
];
const NODES: P[] = ([
  [IN_X, 22.5], [IN_X, 17.8], [OUT_X, 22.5], [OUT_X, 17.2], [ZEBRA_X, 23.2], [ZEBRA_X, 33.9], [-13.2, 14.9], [IN_X, 9], [IN_X, -4], [-8.8, 9], [-8.8, -4.2], [-5, 9.4], [-4.9, -4.2], [-5, 12.4],
  [-0.4, 12.2], [-0.4, -2.2], [-0.4, 16.2], [9.6, 16.2], [IN_X, BACK_Z], [-0.4, BACK_Z], [OUT_X, BACK_Z], [OUT_X, 0], [1.2, -22.2], [-15, 14.8],
] as [number, number][]).map(([x, z]) => ({ x, z }));

const inside = (p: P, r: Rect, pad = 0) => p.x > r.x0 - pad && p.x < r.x1 + pad && p.z > r.z0 - pad && p.z < r.z1 + pad;
/** Apakah garis lurus dari a ke b melewati kotak yang dilebarkan `pad`. */
export function hits(a: P, b: P, r: Rect, pad: number): boolean {
  let lo = 0, hi = 1;
  for (const [p, d, min, max] of [[a.x, b.x - a.x, r.x0 - pad, r.x1 + pad], [a.z, b.z - a.z, r.z0 - pad, r.z1 + pad]]) {
    if (Math.abs(d) < 1e-9) { if (p <= min || p >= max) return false; continue; }
    const t0 = (min - p) / d, t1 = (max - p) / d;
    lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
  }
  return lo < hi;
}
/** Kotak tempat salah satu ujungnya berada tidak menghalangi, misalnya tukang di dalam bangunan. */
const clear = (a: P, b: P, pad: number) => BLOCKS.every((r) => inside(a, r) || inside(b, r) || !hits(a, b, r, pad));
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);
const LINKS = NODES.map((a, i) => NODES.map((b, k) => (i !== k && clear(a, b, 0.3) ? dist(a, b) : Infinity)));

/** Titik-titik belok dari a ke b, berakhir di b. */
export function route(a: P, b: P): P[] {
  if (clear(a, b, 0.05)) return [b];
  const n = NODES.length, end = NODES.map((p) => (clear(p, b, 0.05) ? dist(p, b) : Infinity));
  const cost = NODES.map((p) => (dist(a, p) > 0.4 && clear(a, p, 0.05) ? dist(a, p) : Infinity)), from = new Array<number>(n).fill(-1), done = new Array<boolean>(n).fill(false);
  for (;;) {
    let i = -1;
    for (let k = 0; k < n; k++) if (!done[k] && cost[k] < Infinity && (i < 0 || cost[k] < cost[i])) i = k;
    if (i < 0) break;
    done[i] = true;
    for (let k = 0; k < n; k++) if (cost[i] + LINKS[i][k] < cost[k]) { cost[k] = cost[i] + LINKS[i][k]; from[k] = i; }
  }
  let best = -1;
  for (let k = 0; k < n; k++) if (cost[k] + end[k] < Infinity && (best < 0 || cost[k] + end[k] < cost[best] + end[best])) best = k;
  const out = [b];
  for (let k = best; k >= 0; k = from[k]) out.unshift(NODES[k]);
  return out;
}
/** Titik berikutnya yang dituju supaya sampai ke `to` tanpa menembus bangunan. */
export const via = (from: P, to: P): P => route(from, to)[0];
