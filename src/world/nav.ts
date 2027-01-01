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

const CELL = 0.25, GX = -48, GZ = -25, W = 392, H = 286, MAX = 70000;
/** Pencari jalan berpetak untuk warga yang punya tujuan. Benda kecil seperti pot, bangku, dan daun gerbang ikut dikitari. */
export class Grid {
  /** 1 berarti terhalang. */
  private cell = new Uint8Array(W * H); private fee = new Float32Array(W * H); private cost = new Float32Array(W * H); private from = new Int32Array(W * H);
  constructor(dear: (x: number, z: number) => number = () => 1) { for (let i = 0; i < W * H; i++) { const p = this.pos(i); this.fee[i] = dear(p.x, p.z); } }
  /** Tandai petak yang tertutup benda. Jalan raya selalu tertutup kecuali di zebra cross. */
  fill(solid: Rect[], r = 0.21) {
    this.cell.fill(0);
    const mark = (c: Rect, pad: number) => {
      const x0 = Math.max(0, Math.ceil((c.x0 - pad - GX) / CELL)), x1 = Math.min(W - 1, Math.floor((c.x1 + pad - GX) / CELL)), z0 = Math.max(0, Math.ceil((c.z0 - pad - GZ) / CELL)), z1 = Math.min(H - 1, Math.floor((c.z1 + pad - GZ) / CELL));
      for (let z = z0; z <= z1; z++) if (x1 >= x0) this.cell.fill(1, z * W + x0, z * W + x1 + 1);
    };
    for (const c of solid) mark(c, r);
    for (const c of BLOCKS.slice(-2)) mark(c, 0);
  }
  /** Cari jalan sambil menganggap orang yang sedang diam sebagai penghalang. */
  around(a: P, b: P, people: P[]): P[] | null {
    const keep = this.cell; this.cell = keep.slice();
    for (const p of people) { if (dist(p, a) < 0.3 || dist(p, b) < 0.35) continue; const r = 0.42, n = Math.ceil(r / CELL); for (let z = -n; z <= n; z++) for (let x = -n; x <= n; x++) { const i = this.at({ x: p.x + x * CELL, z: p.z + z * CELL }); if (i >= 0 && dist(this.pos(i), p) < r) this.cell[i] = 1; } }
    const way = this.path(a, b); this.cell = keep;
    return way;
  }
  private at(p: P) { const x = Math.round((p.x - GX) / CELL), z = Math.round((p.z - GZ) / CELL); return x < 0 || z < 0 || x >= W || z >= H ? -1 : z * W + x; }
  private pos(i: number): P { return { x: GX + (i % W) * CELL, z: GZ + Math.floor(i / W) * CELL }; }
  private ok(i: number) { return !this.cell[i]; }
  /** Petak kosong terdekat, untuk orang yang berdiri mepet ke benda. */
  private near(p: P) {
    let best = -1, d = 0.75;
    for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) { const i = this.at({ x: p.x + x * CELL, z: p.z + z * CELL }); if (i < 0 || !this.ok(i)) continue; const k = dist(this.pos(i), p); if (k < d) { d = k; best = i; } }
    return best;
  }
  private sees(a: P, b: P) { const n = Math.ceil(dist(a, b) / 0.12); for (let k = 0; k <= n; k++) { const i = this.at({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }); if (i < 0 || !this.ok(i)) return false; } return true; }
  /** Titik belok dari a ke b, atau null kalau tidak ada jalannya. */
  path(a: P, b: P): P[] | null {
    if (dist(a, b) < 0.6) return [b];
    const s = this.near(a), e = this.near(b);
    if (s < 0 || e < 0) return null;
    const goal = this.pos(e), { cost, from } = this, heap: number[] = [], key: number[] = [];
    cost.fill(Infinity); cost[s] = 0; from[s] = -1;
    const push = (i: number, k: number) => { let n = heap.length; heap.push(i); key.push(k); while (n) { const p = (n - 1) >> 1; if (key[p] <= k) break; heap[n] = heap[p]; key[n] = key[p]; n = p; } heap[n] = i; key[n] = k; };
    const pop = () => { const top = heap[0], i = heap.pop()!, k = key.pop()!, m = heap.length; if (m) { let n = 0; for (;;) { let c = n * 2 + 1; if (c >= m) break; if (c + 1 < m && key[c + 1] < key[c]) c++; if (key[c] >= k) break; heap[n] = heap[c]; key[n] = key[c]; n = c; } heap[n] = i; key[n] = k; } return top; };
    push(s, 0);
    for (let n = 0; heap.length && n < MAX; n++) {
      const i = pop();
      if (i === e) break;
      const x = i % W, z = Math.floor(i / W);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dz) || x + dx < 0 || x + dx >= W || z + dz < 0 || z + dz >= H) continue;
        const k = i + dz * W + dx;
        // Tidak memotong sudut benda.
        if (!this.ok(k) || (dx && dz && (!this.ok(i + dx) || !this.ok(i + dz * W)))) continue;
        const p = this.pos(k), c = cost[i] + (dx && dz ? 1.414 : 1) * CELL * this.fee[k];
        if (c < cost[k] - 1e-6) { cost[k] = c; from[k] = i; push(k, c + dist(p, goal)); }
      }
    }
    if (cost[e] === Infinity) return null;
    const raw: P[] = []; for (let i = e; i >= 0; i = from[i]) raw.unshift(this.pos(i));
    // Luruskan: lompati titik selama garisnya kosong, tapi tetap di zebra cross.
    const out: P[] = []; let i = 0;
    while (i < raw.length - 1) { let k = i + 1; while (k + 1 < raw.length && k - i < 60 && this.sees(raw[i], raw[k + 1])) k++; out.push(raw[k]); i = k; }
    out[Math.max(0, out.length - 1)] = b;
    return out;
  }
}
