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
  const tex = (d: Uint8Array, srgb = false) => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(map, true), normalMap: tex(nor), roughnessMap: tex(rough) };
}

export const TEXTURES = {
  /** Aspal kasar: kerikil timbul, tambalan, dan retakan. */
  asphalt: () => make(512, 5, (u, v) => {
    const [a, , id] = cells(u, v, 58, 1), [c1, c2] = cells(u + fbm(u, v, 6, 2, 5) * 0.06, v, 4, 40);
    const stone = Math.max(0, 1 - a * 1.35), big = fbm(u, v, 3, 4, 7), crack = Math.max(0, 1 - (c2 - c1) * 26) * (big > 0.5 ? 1 : 0.25);
    const h = stone * (0.35 + id * 0.45) + big * 0.3 - crack * 0.5;
    return { h: Math.max(0, h), albedo: 0.62 + stone * id * 0.36 + big * 0.12 - crack * 0.35, rough: 0.98 - stone * 0.12, extra: big };
  }),
  paving: () => make(512, 7, (u, v) => {
    // Conblock: bata berselang-seling dengan celah.
    const rows = 10, cols = 5, r = Math.floor(v * rows), x = u * cols + (r % 2) * 0.5, y = v * rows, fx = x - Math.floor(x), fy = y - r;
    const id = hash(mod(Math.floor(x), cols), r, 3), edge = Math.min(Math.min(fx, 1 - fx) * 2, Math.min(fy, 1 - fy)), gap = THREE.MathUtils.smoothstep(edge, 0.03, 0.12), grain = fbm(u, v, 32, 3, 8), big = fbm(u, v, 3, 3, 12);
    return { h: gap * (0.6 + id * 0.15) + grain * 0.18, albedo: (0.72 + id * 0.16 + grain * 0.14) * (0.55 + gap * 0.45) * (0.86 + big * 0.16), rough: 0.92 - gap * 0.08, extra: big };
  }),
  plaster: () => make(256, 3, (u, v) => {
    const grain = fbm(u, v, 24, 3, 2), stain = fbm(u, v, 3, 4, 6), [a, b] = cells(u, v, 3, 33), crack = Math.max(0, 1 - (b - a) * 40) * (stain > 0.6 ? 0.45 : 0);
    return { h: grain * 0.5 - crack * 0.4 + 0.3, albedo: 0.8 + stain * 0.22 + grain * 0.05 - crack * 0.25, rough: 0.92 };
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
