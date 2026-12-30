import * as THREE from 'three';

// Semua tekstur dibuat dari kode saat game dibuka, jadi tidak menambah unduhan.
const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647 / 7 | 0);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const mod = (a: number, n: number) => ((a % n) + n) % n;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Noise yang tersambung mulus di tepi. `p` adalah jumlah kotak per ubin. */
function noise(u: number, v: number, p: number, seed: number) {
  const x = u * p, y = v * p, ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
  const h = (a: number, b: number) => hash(mod(ix + a, p), mod(iy + b, p), seed);
  const a = h(0, 0) + (h(1, 0) - h(0, 0)) * fx, b = h(0, 1) + (h(1, 1) - h(0, 1)) * fx;
  return a + (b - a) * fy;
}
function fbm(u: number, v: number, p: number, oct: number, seed: number) {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < oct; i++) { sum += noise(u, v, p << i, seed + i) * amp; total += amp; amp *= 0.5; }
  return sum / total;
}
/** Jarak ke dua butir terdekat, untuk kerikil aspal dan retakan. */
function cells(u: number, v: number, p: number, seed: number): [number, number, number] {
  const x = u * p, y = v * p, ix = Math.floor(x), iy = Math.floor(y);
  let a = 9, b = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = mod(ix + i, p), cy = mod(iy + j, p);
    const d = Math.hypot(ix + i + hash(cx, cy, seed) - x, iy + j + hash(cx, cy, seed + 9) - y);
    if (d < a) { b = a; a = d; id = hash(cx, cy, seed + 21); } else if (d < b) b = d;
  }
  return [a, b, id];
}

interface Texel { h: number; albedo: number; rough: number; tint?: [number, number, number]; extra?: number }
export interface TextureSet { map: THREE.DataTexture; normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture }

function make(size: number, bump: number, f: (u: number, v: number) => Texel): TextureSet {
  const H = new Float32Array(size * size), map = new Uint8Array(size * size * 4), rough = new Uint8Array(size * size * 4), nor = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, t = f(x / size, y / size), tint = t.tint ?? [1, 1, 1];
    H[i] = t.h;
    for (let k = 0; k < 3; k++) map[i * 4 + k] = Math.max(0, Math.min(255, t.albedo * tint[k] * 255));
    map[i * 4 + 3] = rough[i * 4 + 3] = nor[i * 4 + 3] = 255;
    // R tinggi permukaan, G kekasaran, B noda besar untuk genangan.
    rough[i * 4] = t.h * 255; rough[i * 4 + 1] = t.rough * 255; rough[i * 4 + 2] = (t.extra ?? 0.5) * 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (a: number, b: number) => H[mod(b, size) * size + mod(a, size)];
    const dx = (at(x - 1, y) - at(x + 1, y)) * bump, dy = (at(x, y - 1) - at(x, y + 1)) * bump, l = 1 / Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    nor[i] = (dx * l * 0.5 + 0.5) * 255; nor[i + 1] = (dy * l * 0.5 + 0.5) * 255; nor[i + 2] = (l * 0.5 + 0.5) * 255;
  }
  const tex = (d: Uint8Array, srgb = false) => dataTexture(d, size, srgb);
  return { map: tex(map, true), normalMap: tex(nor), roughnessMap: tex(rough) };
}
function dataTexture(d: Uint8Array, size: number, srgb = false) {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
}
/** Empat noise berbeda untuk noda, lumut, karat, dan retak yang melintasi ubin tekstur. */
export function noiseTexture(): THREE.DataTexture {
  const n = 256, d = new Uint8Array(n * n * 4), k = (v: number) => Math.max(0, Math.min(255, (v - 0.5) * 1.7 * 255 + 128));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = (y * n + x) * 4, [a, b] = cells(u + fbm(u, v, 8, 2, 70) * 0.05, v, 7, 71);
    d[i] = k(fbm(u, v, 4, 5, 50)); d[i + 1] = k(fbm(u, v, 9, 4, 60)); d[i + 2] = k(fbm(u, v, 32, 3, 65)); d[i + 3] = Math.max(0, 1 - (b - a) * 16) * 255;
  }
  return dataTexture(d, n);
}

/**
 * Permukaan karakter, satu lapis per jenis: kulit, kain, rambut, kulit sepatu, karet, logam.
 * RG normal tangent-space, B terang gelap, A kekasaran untuk GGX. Satu ubin mewakili 10 cm.
 */
export function characterTexture(): THREE.DataArrayTexture {
  const n = 256, d = new Uint8Array(n * n * 4 * 6), H = new Float32Array(n * n), T = Math.PI * 2;
  const layers: [number, (u: number, v: number) => [number, number, number]][] = [
    [1.6, (u, v) => { const [a, b] = cells(u, v, 26, 90), pore = Math.max(0, 1 - a * 2.6), line = Math.min(1, (b - a) * 3), big = fbm(u, v, 4, 3, 91); return [line * 0.3 - pore * 0.55 + big * 0.5, 0.42 + big * 0.18 + pore * 0.12, 0.46 + big * 0.14 + (1 - line) * 0.1]; }],
    [2.2, (u, v) => { const k = 32, x = Math.sin(u * T * k), y = Math.sin(v * T * k), over = x * y > 0, h = over ? Math.abs(Math.cos(u * T * k * 0.5)) : Math.abs(Math.cos(v * T * k * 0.5)), slub = fbm(u, v, 12, 3, 92); return [h * 0.5 + slub * 0.5, 0.36 + h * 0.16 + slub * 0.2, 0.86 + slub * 0.12 - h * 0.06]; }],
    [2.4, (u, v) => { const wave = u + Math.sin(v * T * 2) * 0.012, s = fbm(wave, 0.3, 64, 2, 94), clump = fbm(u, v, 5, 2, 95); return [s * 0.8 + clump * 0.4, 0.3 + s * 0.35, 0.4 + s * 0.25]; }],
    [1.4, (u, v) => { const [a, b] = cells(u, v, 18, 96), grain = Math.min(1, (b - a) * 4), big = fbm(u, v, 5, 3, 97); return [grain * 0.5 + big * 0.3, 0.42 + grain * 0.12, 0.44 + (1 - grain) * 0.2 + big * 0.12]; }],
    // Karet: butiran halus dan alur dangkal. Logam: goresan searah.
    [1.3, (u, v) => { const groove = Math.min(1, Math.abs(Math.sin(v * T * 12)) * 3), fine = fbm(u, v, 48, 2, 98); return [groove * 0.5 + fine * 0.3, 0.44 + groove * 0.08, 0.78 + fine * 0.14]; }],
    [0.5, (u, v) => { const s = fbm(0.3, v, 96, 2, 99), big = fbm(u, v, 5, 3, 89); return [s * 0.6, 0.46 + s * 0.08, 0.24 + s * 0.16 + big * 0.12]; }],
  ];
  layers.forEach(([bump, f], l) => {
    const base = l * n * n * 4;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, [h, a, r] = f(x / n, y / n); H[i] = h; d[base + i * 4 + 2] = Math.min(255, a * 255); d[base + i * 4 + 3] = Math.min(255, r * 255); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const at = (a: number, b: number) => H[mod(b, n) * n + mod(a, n)], dx = (at(x - 1, y) - at(x + 1, y)) * bump, dy = (at(x, y - 1) - at(x, y + 1)) * bump, k = 1 / Math.hypot(dx, dy, 1), i = base + (y * n + x) * 4;
      d[i] = (dx * k * 0.5 + 0.5) * 255; d[i + 1] = (dy * k * 0.5 + 0.5) * 255;
    }
  });
  const t = new THREE.DataArrayTexture(d, n, n, 6);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export const TEXTURES = {
  /** Aspal kasar: kerikil timbul, tambalan, dan retakan. */
  asphalt: () => make(512, 5, (u, v) => {
    const [a, , id] = cells(u, v, 92, 1), [c1, c2] = cells(u + fbm(u, v, 6, 2, 5) * 0.06, v, 4, 40);
    const stone = Math.max(0, 1 - a * 1.35), big = fbm(u, v, 3, 4, 7), crack = Math.max(0, 1 - (c2 - c1) * 26) * (big > 0.5 ? 1 : 0.25), lost = THREE.MathUtils.smoothstep(fbm(u, v, 7, 3, 17), 0.6, 0.72);
    // Di beberapa bagian butirnya lepas, menyisakan aspal cekung yang lebih gelap.
    const h = stone * (0.35 + id * 0.45) * (1 - lost * 0.6) + big * 0.3 + 0.08 - crack * 0.5 - lost * 0.12;
    return { h: Math.max(0, h), albedo: 0.6 + stone * id * 0.34 + big * 0.16 - crack * 0.35 - lost * 0.1, rough: 0.98 - stone * 0.12, tint: [1, 0.985 + id * 0.01, 0.96 + id * 0.03], extra: big };
  }),
  paving: () => make(512, 7, (u, v) => {
    // Conblock: bata berselang-seling dengan celah.
    const rows = 10, cols = 5, r = Math.floor(v * rows), x = u * cols + (r % 2) * 0.5, y = v * rows, fx = x - Math.floor(x), fy = y - r;
    const id = hash(mod(Math.floor(x), cols), r, 3), edge = Math.min(Math.min(fx, 1 - fx) * 2, Math.min(fy, 1 - fy)), gap = THREE.MathUtils.smoothstep(edge, 0.03, 0.12), grain = fbm(u, v, 32, 3, 8), big = fbm(u, v, 3, 3, 12);
    return { h: gap * (0.6 + id * 0.15) + grain * 0.18, albedo: (0.72 + id * 0.16 + grain * 0.14) * (0.55 + gap * 0.45) * (0.86 + big * 0.16), rough: 0.92 - gap * 0.08, extra: big };
  }),
  /** Beton tua: pori, garis papan cetakan, dan rambatan retak. */
  concrete: () => make(256, 4, (u, v) => {
    const grain = fbm(u, v, 28, 3, 21), big = fbm(u, v, 3, 4, 22), [a, b] = cells(u + fbm(u, v, 7, 2, 24) * 0.08, v, 3, 23), crack = Math.max(0, 1 - (b - a) * 45) * (big > 0.45 ? 0.8 : 0), pore = noise(u, v, 90, 25) > 0.86 ? 0.3 : 0;
    return { h: 0.5 + grain * 0.35 - crack * 0.5 - pore * 0.5, albedo: 0.7 + big * 0.3 + grain * 0.1 - crack * 0.3 - pore * 0.25, rough: 0.95, extra: big };
  }),
  /** Bata merah yang belum diplester. */
  brick: () => make(256, 6, (u, v) => {
    const rows = 10, cols = 4, r = Math.floor(v * rows), x = u * cols + (r % 2) * 0.5, fx = x - Math.floor(x), fy = v * rows - r, id = hash(mod(Math.floor(x), cols), r, 31);
    const gap = THREE.MathUtils.smoothstep(Math.min(Math.min(fx, 1 - fx) * 2.4, Math.min(fy, 1 - fy)) + (fbm(u, v, 20, 2, 32) - 0.5) * 0.12, 0.06, 0.17), grain = fbm(u, v, 30, 3, 33);
    const t: [number, number, number] = gap > 0.5 ? [1, 0.98 - id * 0.14, 0.96 - id * 0.2] : [0.86, 1.3, 1.6];
    return { h: gap * (0.55 + id * 0.2) + grain * 0.25, albedo: gap > 0.5 ? 0.66 + id * 0.24 + grain * 0.16 : 0.56 + grain * 0.12, rough: 0.94, tint: t };
  }),
  /** Keramik 40 cm dengan nat kusam. */
  ceramic: () => make(256, 3, (u, v) => {
    const x = u * 4, y = v * 4, fx = x - Math.floor(x), fy = y - Math.floor(y), id = hash(Math.floor(x), Math.floor(y), 41), nat = THREE.MathUtils.smoothstep(Math.min(fx, 1 - fx, fy, 1 - fy), 0.012, 0.035), vein = fbm(u, v, 6, 4, 42);
    return { h: 0.35 + nat * 0.5, albedo: (0.84 + id * 0.08 + vein * 0.1) * (0.6 + nat * 0.4), rough: 0.72 - nat * 0.5 + vein * 0.12 };
  }),
  plaster: () => make(256, 3, (u, v) => {
    const grain = fbm(u, v, 24, 3, 2), stain = fbm(u, v, 3, 4, 6), [a, b] = cells(u, v, 3, 33), crack = Math.max(0, 1 - (b - a) * 40) * (stain > 0.6 ? 0.45 : 0);
    return { h: grain * 0.5 - crack * 0.4 + 0.3, albedo: 0.8 + stain * 0.22 + grain * 0.05 - crack * 0.25, rough: 0.92, extra: stain };
  }),
  tile: () => make(256, 9, (u, v) => {
    const cu = u * 5, rv = v * 4, row = Math.floor(rv), fv = rv - row, col = Math.floor(cu), id = hash(col, row, 4);
    const curve = Math.sin((cu - col) * Math.PI), h = curve * 0.55 + (1 - fv) * 0.4, moss = fbm(u, v, 5, 3, 9);
    return { h, albedo: (0.62 + id * 0.3) * (0.6 + curve * 0.35 + (1 - fv) * 0.1) + 0.08, rough: 0.85, tint: moss > 0.62 ? [0.8, 0.9, 0.75] : [1, 1, 1] };
  }),
  metal: () => make(256, 6, (u, v) => {
    const w = Math.sin(u * Math.PI * 2 * 9) * 0.5 + 0.5, rust = THREE.MathUtils.smoothstep(fbm(u, v, 4, 4, 14), 0.5, 0.68);
    return { h: w * 0.8 + fbm(u, v, 20, 2, 3) * 0.1, albedo: 0.72 + w * 0.22 - rust * 0.2, rough: 0.5 + rust * 0.45, tint: [1, 1 - rust * 0.28, 1 - rust * 0.45] };
  }),
  wood: () => make(256, 3, (u, v) => {
    const plank = Math.floor(v * 6), f = v * 6 - plank, grain = noise(u + hash(plank, 1, 2), v * 9 - Math.floor(v * 9), 4, 3) * 0.4 + noise(u, v, 64, 5) * 0.4;
    return { h: (Math.min(f, 1 - f) < 0.05 ? 0 : 0.5) + grain * 0.4, albedo: 0.72 + hash(plank, 3, 1) * 0.12 + grain * 0.16, rough: 0.82 };
  }),
  soil: () => make(256, 6, (u, v) => {
    const [a, , id] = cells(u, v, 22, 6), big = fbm(u, v, 4, 4, 2), peb = id > 0.72 ? Math.max(0, 1 - a * 2) : 0;
    return { h: big * 0.6 + peb * 0.5, albedo: 0.68 + big * 0.28 + peb * 0.12, rough: 1, extra: big };
  }),
};
