import * as THREE from 'three';
import { guard, type Collider } from './build';
import { BEDS, GARASI, ISLAND, IN_X, LANE, LOT, OUT_X, PLANTERS, PLOTS, ROW, WARUNG_X } from './layout';
import { U, WIND, enhance } from './materials';

// Tanaman kampung: pohon peneduh Jakarta, pisang, kelapa, bugenvil, semak, pot, dan rumput liar.
// Semuanya instanced dengan dua tingkat detail, dan daunnya kartu dari satu atlas yang digambar kode.
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- Atlas daun ----------
const CELL = 256, GRID = 5;
const enum C { ketapang, ketapang2, mangga, mangga2, angsana, semak, bugenvil, rumput, kelapa, pisang, mertua, keladi, palem, kering, polos, kulit, bunga, bunga2, rambat, tabebuya, pucuk }

function atlas(): THREE.DataTexture {
  const n = CELL * GRID, cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d', { willReadFrequently: true })!, r = rng(7);
  const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;
  /** Satu helai daun dari pangkal, dengan tulang tengah dan sisi yang lebih gelap. */
  const leaf = (x: number, y: number, a: number, len: number, wide: number, h: number, s: number, l: number, belly = 0.55) => {
    g.save(); g.translate(x, y); g.rotate(a);
    const shape = (k: number) => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(wide * k * (1.4 - belly), -len * 0.25, wide * k * (0.5 + belly), -len * 0.75, 0, -len); g.bezierCurveTo(-wide * (0.5 + belly), -len * 0.75, -wide * (1.4 - belly), -len * 0.25, 0, 0); g.fill(); };
    g.fillStyle = hsl(h, s, l); shape(1);
    g.fillStyle = hsl(h - 4, s, l * 0.8); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-wide * (1.4 - belly), -len * 0.25, -wide * (0.5 + belly), -len * 0.75, 0, -len); g.fill();
    g.strokeStyle = hsl(h + 6, s * 0.8, l * 1.45); g.lineWidth = Math.max(0.8, wide * 0.07); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.95); g.stroke();
    if (wide > 9) { g.lineWidth = 0.7; g.globalAlpha = 0.5; for (let i = 1; i < 7; i++) { const t = i / 8; g.beginPath(); g.moveTo(0, -len * t); g.lineTo(wide * 0.75, -len * (t + 0.13)); g.moveTo(0, -len * t); g.lineTo(-wide * 0.75, -len * (t + 0.13)); g.stroke(); } }
    g.restore();
  };
  const cell = (c: C, draw: () => void) => { g.save(); g.beginPath(); g.rect((c % GRID) * CELL + 2, Math.floor(c / GRID) * CELL + 2, CELL - 4, CELL - 4); g.clip(); g.translate((c % GRID) * CELL + CELL / 2, Math.floor(c / GRID) * CELL + CELL / 2); draw(); g.restore(); };
  const twig = (x: number, y: number) => { g.strokeStyle = '#4d3f2c'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(x, y); g.stroke(); };
  for (const [c, old] of [[C.ketapang, 0], [C.ketapang2, 0.07]] as const) cell(c, () => {
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 9 - ring; i++) { const a = (i / (9 - ring)) * 6.283 + ring * 0.4 + r() * 0.35, aged = r() < old; leaf(Math.sin(a) * 6, -Math.cos(a) * 6, a, 112 - ring * 24 + r() * 10, 25 - ring * 3, aged ? 22 + r() * 18 : 82 + r() * 14, aged ? 62 : 44, (aged ? 36 : 25) + ring * 5 + r() * 5, 0.85); }
  });
  for (const c of [C.mangga, C.mangga2]) cell(c, () => {
    for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283 + r(), d = 34 + r() * 26, x = Math.sin(a) * d, y = -Math.cos(a) * d; twig(x, y); const young = r() < 0.12; for (let i = 0; i < 9; i++) leaf(x, y, a + (i - 4) * 0.45 + r() * 0.3, 60 + r() * 24, 9.5, young ? 40 : 88 + r() * 16, young ? 45 : 42, (young ? 36 : 19) + r() * 11, 0.45); }
  });
  cell(C.angsana, () => {
    for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283 + r() * 0.5, len = 92 + r() * 26; g.save(); g.rotate(a); g.strokeStyle = '#5b5a2c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len); g.stroke(); for (let i = 1; i < 7; i++) for (const s of [-1, 1]) leaf(0, (-len * i) / 7, s * (1.15 + r() * 0.2), 27 + r() * 6, 9.5, 78 + r() * 14, 46, 27 + r() * 12, 0.5); leaf(0, -len + 4, 0, 28, 9, 78, 46, 34, 0.5); g.restore(); }
  });
  cell(C.semak, () => { for (let i = 0; i < 90; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 86; leaf(Math.sin(a) * d, -Math.cos(a) * d, a + (r() - 0.5) * 1.6, 28 + r() * 14, 9, 84 + r() * 24, 40, 17 + (d / 86) * 12 + r() * 7); } });
  cell(C.bugenvil, () => {
    for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 86; leaf(Math.sin(a) * d, -Math.cos(a) * d, a + (r() - 0.5) * 2, 27, 9, 92, 38, 21 + r() * 10); }
    // Kelopak hampir putih, warnanya dari vertex supaya satu gambar cukup untuk semua warna bunga.
    for (let i = 0; i < 42; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 92, x = Math.sin(a) * d, y = -Math.cos(a) * d; for (let k = 0; k < 3; k++) leaf(x, y, a + k * 2.1, 17, 9.5, 322, 74, 47 + r() * 14, 0.6); g.fillStyle = '#f6efce'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
  });
  cell(C.rumput, () => { for (let i = 0; i < 46; i++) { const x = (r() - 0.5) * 120, lean = (r() - 0.5) * 1.1 + x * 0.004, dry = r() < 0.22; leaf(x, 126, lean, 110 + r() * 110, 4.4, dry ? 48 : 78 + r() * 18, dry ? 42 : 46, dry ? 45 : 25 + r() * 14, 0.2); } });
  cell(C.kelapa, () => { g.strokeStyle = '#8c8a45'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 126); g.lineTo(0, -120); g.stroke(); for (let i = 0; i < 40; i++) { const t = i / 40, y = 118 - t * 236, len = Math.sin(Math.min(1, t * 1.2 + 0.18) * Math.PI) * 104 + 18; for (const s of [-1, 1]) leaf(0, y, s * (1.32 - t * 0.75), len, 4.6, 74 + r() * 12, 46, 25 + r() * 12, 0.3); } });
  cell(C.pisang, () => {
    leaf(0, 126, 0, 250, 66, 78, 50, 31, 0.62); g.strokeStyle = '#b9bb62'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 126); g.lineTo(0, -118); g.stroke();
    g.strokeStyle = 'hsl(82 45% 23%)'; g.lineWidth = 1; for (let i = 0; i < 46; i++) { const y = 112 - i * 5; g.beginPath(); g.moveTo(0, y); g.lineTo(64, y - 22); g.moveTo(0, y); g.lineTo(-64, y - 22); g.stroke(); }
    // Sobekan karena angin.
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 13; i++) { const s = r() < 0.5 ? -1 : 1, y = 80 - r() * 170, d = 12 + r() * 30; g.beginPath(); g.moveTo(s * d, y - d * 0.34); g.lineTo(s * 90, y - 33); g.lineTo(s * 90, y - 27 + r() * 5); g.fill(); } g.globalCompositeOperation = 'source-over';
  });
  cell(C.mertua, () => { for (let i = 0; i < 11; i++) { const x = (i - 5) * 11 + r() * 5, len = 150 + r() * 90, a = (i - 5) * 0.055; leaf(x, 126, a, len, 13, 62, 48, 50, 0.4); leaf(x, 126, a, len * 0.97, 8.5, 112, 30, 24 + r() * 5, 0.4); } });
  cell(C.keladi, () => { for (let i = 0; i < 13; i++) { const a = (i - 6) * 0.2 + r() * 0.15, d = 76 + r() * 70, x = Math.sin(a) * d, y = 120 - Math.cos(a) * d; g.strokeStyle = '#7f8f52'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 124); g.lineTo(x, y); g.stroke(); leaf(x, y + 10, a + (r() - 0.5), 74, 30, 96, 38, 30 + r() * 8, 0.3); leaf(x, y + 2, a + 0.05, 48, 12, i % 3 ? 86 : 345, i % 3 ? 40 : 50, i % 3 ? 58 : 48, 0.3); } });
  cell(C.palem, () => { for (let k = 0; k < 5; k++) { g.save(); g.translate(0, 124); g.rotate((k - 2) * 0.36); const len = 214 - Math.abs(k - 2) * 26; g.strokeStyle = '#a9a34d'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len); g.stroke(); for (let i = 5; i < 20; i++) for (const s of [-1, 1]) leaf(0, (-len * i) / 20, s * (0.95 - i * 0.02), 54 - Math.abs(i - 10) * 1.6, 5, 78 + r() * 10, 48, 31 + r() * 10, 0.35); g.restore(); } });
  cell(C.kering, () => { leaf(0, 126, 0, 246, 40, 34, 34, 34, 0.6); for (let i = 0; i < 20; i++) leaf((r() - 0.5) * 30, 100 - r() * 190, r() * 6.28, 34, 8, 30 + r() * 10, 30, 28 + r() * 14); });
  cell(C.polos, () => { g.fillStyle = '#fff'; g.fillRect(-128, -128, 256, 256); });
  cell(C.kulit, () => { g.fillStyle = '#8b7d6b'; g.fillRect(-128, -128, 256, 256); for (let i = 0; i < 900; i++) { const l = 28 + r() * 34; g.fillStyle = `hsl(${28 + r() * 16} ${10 + r() * 12}% ${l}% / 0.5)`; g.fillRect(r() * 256 - 128, r() * 256 - 128, 2 + r() * 5, 8 + r() * 34); } });

  // Kembang bak taman: daun rendah dengan kuntum kuning-oranye, dan yang putih-ungu.
  for (const [c, hues] of [[C.bunga, [44, 32, 20]], [C.bunga2, [0, 285, 330]]] as const) cell(c, () => {
    for (let i = 0; i < 60; i++) { const x = (r() - 0.5) * 210, y = 124 - r() * 70; leaf(x, y, (r() - 0.5) * 1.5, 44 + r() * 26, 9, 92 + r() * 18, 40, 20 + r() * 12); }
    for (let i = 0; i < 24; i++) {
      const x = (r() - 0.5) * 200, y = 60 - r() * 120, h = hues[i % 3], white = c === C.bunga2 && i % 3 === 0;
      g.strokeStyle = '#5d7a35'; g.lineWidth = 2; g.beginPath(); g.moveTo(x * 0.9, 118); g.lineTo(x, y); g.stroke();
      for (let k = 0; k < 9; k++) leaf(x, y, (k / 9) * 6.283 + r() * 0.2, 16 + r() * 4, 6, h, white ? 12 : 82, white ? 88 : 52 + r() * 10, 0.6);
      g.fillStyle = white ? '#e8c23a' : '#8a4a14'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
    }
  });
  // Rambatan tembok: daun rapat di atas, menjuntai jarang di bawah.
  cell(C.rambat, () => { for (let i = 0; i < 230; i++) { const y = -122 + r() ** 1.35 * 238, x = (r() - 0.5) * 240, hang = Math.sin(x * 0.09) * 40 + Math.sin(x * 0.23 + 1) * 22; if (y > 62 + hang) continue; leaf(x, y, Math.PI + (r() - 0.5) * 1.7, 24 + r() * 12, 11, 96 + r() * 22, 42, 18 + r() * 15, 0.35); } });
  cell(C.tabebuya, () => { for (let i = 0; i < 12; i++) { const a = r() * 6.283, d = r() * 90; leaf(Math.sin(a) * d, -Math.cos(a) * d, a, 34, 9, 90, 36, 26 + r() * 8); } for (let i = 0; i < 64; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 96, x = Math.sin(a) * d, y = -Math.cos(a) * d; for (let k = 0; k < 5; k++) leaf(x, y, k * 1.257 + a, 15, 7, 330 + r() * 8, 62, 66 + r() * 14, 0.7); } });
  cell(C.pucuk, () => { for (let i = 0; i < 95; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 90, tip = r() < 0.42; leaf(Math.sin(a) * d, -Math.cos(a) * d, a + (r() - 0.5) * 1.2, 32 + r() * 12, 8, tip ? 10 + r() * 14 : 92 + r() * 16, tip ? 70 : 42, tip ? 38 + r() * 12 : 19 + r() * 10); } });

  const img = g.getImageData(0, 0, n, n).data, out = new Uint8Array(n * n * 4);
  // Warna rata-rata sel mengisi piksel kosong, supaya tepi daun tidak bergaris hitam di mipmap kecil.
  for (let c = 0; c < GRID * GRID; c++) {
    const x0 = (c % GRID) * CELL, y0 = Math.floor(c / GRID) * CELL, s = [0, 0, 0, 0];
    for (let y = y0; y < y0 + CELL; y++) for (let x = x0; x < x0 + CELL; x++) { const i = (y * n + x) * 4; if (img[i + 3] > 200) { s[0] += img[i]; s[1] += img[i + 1]; s[2] += img[i + 2]; s[3]++; } }
    for (let y = y0; y < y0 + CELL; y++) for (let x = x0; x < x0 + CELL; x++) { const i = (y * n + x) * 4, j = ((n - 1 - y) * n + x) * 4, a = img[i + 3] / 255; for (let k = 0; k < 3; k++) out[j + k] = img[i + k] * a + (s[k] / Math.max(1, s[3])) * (1 - a); out[j + 3] = img[i + 3]; }
  }
  const t = new THREE.DataTexture(out as Uint8Array<ArrayBuffer>, n, n);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// ---------- Penyusun kartu ----------
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
class Cards {
  p: number[] = []; n: number[] = []; t: number[] = []; c: number[] = []; f: number[] = []; idx: number[] = [];
  private vert(p: THREE.Vector3, n: THREE.Vector3, cell: C, u: number, v: number, tint: THREE.Color, flex: number) {
    this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z);
    this.t.push(((cell % GRID) + 0.01 + u * 0.98) / GRID, (GRID - 1 - Math.floor(cell / GRID) + 0.01 + v * 0.98) / GRID);
    this.c.push(tint.r, tint.g, tint.b); this.f.push(flex);
    return this.p.length / 3 - 1;
  }
  /** Kartu datar. `n` dipakai sebagai arah cahaya, biasanya menjauhi pusat tajuk supaya teduhnya lembut. */
  card(o: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, w: number, h: number, cell: C, n: THREE.Vector3, tint: THREE.Color, flex: number, base = 0.5) {
    const at = (u: number, v: number) => this.vert(o.clone().addScaledVector(right, (u - 0.5) * w).addScaledVector(up, (v - base) * h), n, cell, u, v, tint, base === 0 ? flex * v : flex);
    const a = at(0, 0), b = at(1, 0), c = at(1, 1), d = at(0, 1);
    this.idx.push(a, b, c, a, c, d);
  }
  /** Pelepah melengkung: pisang dan kelapa. */
  blade(o: THREE.Vector3, yaw: number, len: number, wide: number, rise: number, droop: number, cell: C, tint: THREE.Color, seg: number, flex: number, fold = 0.25) {
    const out = V(Math.sin(yaw), 0, Math.cos(yaw)), side = V(Math.cos(yaw), 0, -Math.sin(yaw)), prev: number[] = [];
    let p = o.clone(), a = rise;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, dir = out.clone().multiplyScalar(Math.cos(a)).setY(Math.sin(a)), n = out.clone().multiplyScalar(-Math.sin(a)).setY(Math.cos(a)).lerp(V(0, 1, 0), 0.4).normalize();
      const l = p.clone().addScaledVector(side, -wide / 2).addScaledVector(n, wide * fold * 0.5), r = p.clone().addScaledVector(side, wide / 2).addScaledVector(n, wide * fold * 0.5);
      const row = [this.vert(l, n, cell, 0, t, tint, flex * t), this.vert(p, n, cell, 0.5, t, tint, flex * t), this.vert(r, n, cell, 1, t, tint, flex * t)];
      if (i) for (const k of [0, 1]) this.idx.push(prev[k], prev[k + 1], row[k + 1], prev[k], row[k + 1], row[k]);
      prev.splice(0, 3, ...row);
      p = p.clone().addScaledVector(dir, len / seg); a -= droop / seg;
    }
  }
  /** Batang dan dahan dari titik ke titik. */
  tube(pts: THREE.Vector3[], r0: number, r1: number, sides: number, tint = new THREE.Color('#ffffff'), cell = C.kulit) {
    let prev: number[] = [];
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1), dir = (pts[i + 1] ?? p).clone().sub(pts[i - 1] ?? p).normalize(), a = V(0, 0, 1).cross(dir).normalize(); if (a.lengthSq() < 0.1) a.set(1, 0, 0);
      const b = dir.clone().cross(a), row: number[] = [], r = r0 + (r1 - r0) * t;
      for (let k = 0; k <= sides; k++) { const h = (k / sides) * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(h)).addScaledVector(b, Math.sin(h)); row.push(this.vert(p.clone().addScaledVector(n, r), n, cell, Math.abs(((k / sides) * 2) % 2 - 1), i % 2 ? 0.98 : 0.02, tint, 0)); }
      if (i) for (let k = 0; k < sides; k++) this.idx.push(prev[k], row[k + 1], prev[k + 1], prev[k], row[k], row[k + 1]);
      prev = row;
    });
  }
  geo() {
    const g = new THREE.BufferGeometry(), f = (name: string, a: number[], k: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, k));
    f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.t, 2); f('color', this.c, 3); f('flex', this.f, 1); g.setIndex(this.idx);
    return g;
  }
}

// ---------- Jenis tanaman ----------
type Grow = (c: Cards, r: () => number, k: number) => void;
const tintOf = (r: () => number, dark = 0.72, h = 0.08) => new THREE.Color(1 + (r() - 0.5) * h * 2, 1, 1 - r() * h).multiplyScalar(dark + r() * (1 - dark) * 1.5);
const anyDir = (r: () => number) => { const a = r() * 6.283, y = r() * 2 - 1, s = Math.sqrt(1 - y * y); return V(Math.cos(a) * s, y, Math.sin(a) * s); };
/** Tajuk dari gugus daun. Bagian dalam dan bawah lebih gelap. */
function crown(c: Cards, r: () => number, o: THREE.Vector3, rad: THREE.Vector3, n: number, size: number, cells: C[], flat = 0) {
  for (let i = 0; i < n; i++) {
    const d = anyDir(r), depth = 0.62 + Math.sqrt(r()) * 0.4, lump = 0.86 + 0.18 * Math.sin(d.x * 5 + o.x) * Math.sin(d.z * 5 + d.y * 4), p = o.clone().add(d.clone().multiply(rad).multiplyScalar(depth * lump));
    const face = d.clone().lerp(V(0, 1, 0), 0.25 + flat).add(anyDir(r).multiplyScalar(0.55)).normalize(), right = face.clone().cross(anyDir(r)).normalize(), up = right.clone().cross(face);
    const shade = 0.5 + 0.5 * THREE.MathUtils.smoothstep(depth, 0.6, 0.95), s = size * (0.8 + r() * 0.45);
    c.card(p, right, up, s, s, cells[Math.floor(r() * cells.length)], d.clone().lerp(V(0, 1, 0), 0.25).normalize(), tintOf(r).multiplyScalar(shade * (0.8 + 0.25 * d.y)), 0.9);
  }
}
const branch = (c: Cards, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sag = 0.2) => c.tube([a, a.clone().lerp(b, 0.5).add(V(0, sag, 0)), b], r0, r1, 5);

const KINDS: Record<string, Grow> = {
  mangga: (c, r, k) => {
    c.tube([V(0, -0.1, 0), V(0.05, 0.7, 0.02), V(0, 1.5, 0.05), V(0.04, 2, 0)], 0.24, 0.17, 8);
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + r() * 0.5; branch(c, V(0, 1.5 + (i % 3) * 0.2, 0), V(Math.sin(a) * 1.4, 2.9 + r() * 0.7, Math.cos(a) * 1.4), 0.11, 0.035); }
    crown(c, r, V(0, 3.3, 0), V(2.15, 1.5, 2.15), 250 * k, 1.05 / Math.sqrt(k), [C.mangga, C.mangga2]);
  },
  ketapang: (c, r, k) => {
    // Dahan ketapang mendatar bertingkat seperti payung bersusun.
    c.tube([V(0, -0.1, 0), V(0.04, 1.8, 0), V(-0.03, 3.8, 0.03), V(0, 6.2, 0)], 0.21, 0.07, 8);
    [[2.7, 2.7], [3.9, 2.35], [5, 1.75], [6.1, 0.95]].forEach(([y, rad], t) => {
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + t * 0.5; branch(c, V(0, y - 0.3, 0), V(Math.sin(a) * rad * 0.85, y, Math.cos(a) * rad * 0.85), 0.07, 0.025, 0.05); }
      const n = Math.round((76 - t * 14) * k);
      for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * rad, p = V(Math.sin(a) * d, y + (r() - 0.35) * 0.4 - d * 0.05, Math.cos(a) * d), up = V(0, 1, 0).add(anyDir(r).multiplyScalar(0.42)).normalize(), right = up.clone().cross(anyDir(r)).normalize(); c.card(p, right, right.clone().cross(up), 0.95 / Math.sqrt(k), 0.95 / Math.sqrt(k), r() < 0.45 ? C.ketapang2 : C.ketapang, up.clone().add(V(Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4)).normalize(), tintOf(r, 0.7).multiplyScalar(0.72 + (d / rad) * 0.35), 0.8); }
    });
  },
  angsana: (c, r, k) => {
    c.tube([V(0, -0.1, 0), V(0.08, 1.2, 0), V(0, 2.6, 0.08)], 0.3, 0.22, 9);
    const tops = [V(1.7, 4.9, 0.5), V(-1.5, 5.2, 0.9), V(0.1, 5.6, -1.6), V(-0.2, 6, 0.4)];
    for (const t of tops) { branch(c, V(0, 2.4, 0), t, 0.16, 0.05, 0.1); crown(c, r, t, V(1.75, 1.15, 1.75), 84 * k, 1.15 / Math.sqrt(k), [C.angsana], 0.15); }
    // Ranting menjuntai di tepi tajuk.
    for (let i = 0; i < 34 * k; i++) { const a = r() * 6.283, p = V(Math.sin(a) * (2.4 + r() * 0.7), 4.3 + r() * 0.8, Math.cos(a) * (2.4 + r() * 0.7)); c.card(p, V(Math.cos(a), 0, -Math.sin(a)), V(0, 1, 0), 0.9 / Math.sqrt(k), 1.1 / Math.sqrt(k), C.angsana, V(Math.sin(a), 0.4, Math.cos(a)).normalize(), tintOf(r), 1.2); }
  },
  pisang: (c, r, k) => {
    for (const [x, z, h] of [[0, 0, 2.3], [0.55, 0.3, 1.7], [-0.4, 0.5, 1.2]]) {
      c.tube([V(x, -0.05, z), V(x + 0.04, h * 0.5, z), V(x, h, z)], 0.13, 0.08, 7, new THREE.Color('#b9c47e'));
      const n = Math.round((h > 2 ? 9 : 6) * (k < 1 ? 0.8 : 1));
      for (let i = 0; i < n; i++) c.blade(V(x, h - 0.1, z), i * 2.4 + r() * 0.5, h * (0.8 + r() * 0.25), 0.56, 1.25 - (i / n) * 0.75, 1.5 + (i / n) * 0.8, C.pisang, tintOf(r, 0.82), k < 1 ? 3 : 6, 1.7, 0.35);
      for (let i = 0; i < 2; i++) c.blade(V(x, h - 0.15, z), i * 3 + 1, h * 0.6, 0.32, -0.6, 1.2, C.kering, tintOf(r, 0.8), 3, 1);
    }
  },
  kelapa: (c, r, k) => {
    const top = V(0.9, 7.2, 0.3);
    c.tube([V(0, -0.1, 0), V(0.12, 1.5, 0.05), V(0.35, 3.4, 0.12), V(0.6, 5.3, 0.2), top], 0.2, 0.11, 7, new THREE.Color('#e6ded2'));
    const n = Math.round(17 * (k < 1 ? 0.7 : 1));
    for (let i = 0; i < n; i++) c.blade(top, i * 2.4 + r() * 0.3, 2.7 + r() * 0.5, 1.15, 1.15 - (i / n) * 1.35, 1.35 + r() * 0.35, C.kelapa, tintOf(r, 0.8), k < 1 ? 4 : 7, 2, -0.3);
    for (let i = 0; i < 6; i++) { const a = i * 1.05; c.tube([top.clone().add(V(Math.sin(a) * 0.2, -0.1, Math.cos(a) * 0.2)), top.clone().add(V(Math.sin(a) * 0.24, -0.22, Math.cos(a) * 0.24)), top.clone().add(V(Math.sin(a) * 0.23, -0.36, Math.cos(a) * 0.23))], 0.07, 0.05, 5, new THREE.Color(i % 2 ? '#9bab4c' : '#b08a4a'), C.polos); }
  },
  bugenvil: (c, r, k) => {
    for (let i = 0; i < 5; i++) { const a = i * 1.3; branch(c, V(0, 0, 0), V(Math.sin(a) * 0.55, 1.4 + r() * 0.4, Math.cos(a) * 0.55), 0.035, 0.012, 0.25); }
    crown(c, r, V(0, 1.35, 0), V(0.95, 0.8, 0.95), 74 * k, 0.55 / Math.sqrt(k), [C.bugenvil, C.bugenvil, C.semak]);
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + r(); for (let j = 1; j < 5 * k + 1; j++) { const t = j / 4, p = V(Math.sin(a) * (0.5 + t * 0.75), 1.75 + t * 0.35 - t * t * 0.75, Math.cos(a) * (0.5 + t * 0.75)); c.card(p, anyDir(r).cross(V(0, 1, 0)).normalize(), V(0, 1, 0).add(anyDir(r).multiplyScalar(0.5)).normalize(), 0.4, 0.4, C.bugenvil, V(Math.sin(a), 0.6, Math.cos(a)).normalize(), tintOf(r, 0.9), 1.2); } }
  },
  semak: (c, r, k) => crown(c, r, V(0, 0.38, 0), V(0.5, 0.42, 0.5), 38 * k, 0.42 / Math.sqrt(k), [C.semak]),
  // Tabebuya, si sakura Jakarta: tajuk merah muda di atas batang ramping.
  tabebuya: (c, r, k) => {
    c.tube([V(0, -0.1, 0), V(0.05, 1.1, 0), V(-0.02, 2.1, 0.04)], 0.13, 0.1, 7, new THREE.Color('#cfc4b4'));
    const tops = [V(0.75, 3.5, 0.3), V(-0.7, 3.7, 0.45), V(0.05, 4.2, -0.6), V(-0.15, 3.3, -0.85)];
    for (const t of tops) { branch(c, V(0, 2, 0), t, 0.08, 0.03, 0.1); crown(c, r, t, V(0.95, 0.75, 0.95), 52 * k, 0.72 / Math.sqrt(k), [C.tabebuya, C.tabebuya, C.tabebuya, C.mangga]); }
  },
  // Palem kuning berumpun di sepanjang tembok.
  palem: (c, r, k) => {
    for (const [x, z, h] of [[0, 0, 1.5], [0.22, 0.12, 1.05], [-0.18, 0.16, 0.8]]) {
      c.tube([V(x, -0.05, z), V(x * 1.3, h * 0.5, z * 1.2), V(x * 1.7, h, z * 1.5)], 0.055, 0.04, 6, new THREE.Color('#c9cf86'));
      const n = Math.round(7 * (k < 1 ? 0.7 : 1));
      for (let i = 0; i < n; i++) c.blade(V(x * 1.7, h - 0.05, z * 1.5), i * 2.4 + r() * 0.4, 1 + r() * 0.35, 0.62, 1.25 - (i / n) * 0.7, 1.5 + r() * 0.3, C.kelapa, tintOf(r, 0.92), 4, 1.5, -0.25);
    }
  },
  pucuk: (c, r, k) => { crown(c, r, V(0, 0.55, 0), V(0.36, 0.55, 0.36), 40 * k, 0.4, [C.semak, C.pucuk]); crown(c, r, V(0, 1.15, 0), V(0.27, 0.42, 0.27), 30 * k, 0.36, [C.pucuk]); },
  kembang: (c, r) => { for (let i = 0; i < 4; i++) { const a = i * 0.785 + r() * 0.2; c.card(V((r() - 0.5) * 0.12, -0.03, (r() - 0.5) * 0.12), V(Math.cos(a), 0, Math.sin(a)), V(0, 1, 0), 0.62, 0.5, C.bunga, V(0, 1, 0), tintOf(r, 0.95), 0.3, 0); } },
  kembang2: (c, r) => { for (let i = 0; i < 4; i++) { const a = i * 0.785 + r() * 0.2; c.card(V((r() - 0.5) * 0.12, -0.03, (r() - 0.5) * 0.12), V(Math.cos(a), 0, Math.sin(a)), V(0, 1, 0), 0.62, 0.5, C.bunga2, V(0, 1, 0), tintOf(r, 0.95), 0.3, 0); } },
  // Rambatan menempel di tembok, menghadap +z. Pangkalnya di puncak tembok.
  rambat: (c, r) => {
    const out = V(0, 0.25, 1).normalize();
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.62 + (r() - 0.5) * 0.2, h = 1.35 + r() * 0.5; c.card(V(x, 0.12, 0.05 + (i % 2) * 0.05), V(1, 0, 0), V(0, 1, -0.05).normalize(), 0.95, h, C.rambat, out, tintOf(r, 0.85), 0.12, 1); }
    for (let i = 0; i < 7; i++) c.card(V((i - 3) * 0.42 + (r() - 0.5) * 0.2, 0.05 + r() * 0.1, -0.05 + r() * 0.12), anyDir(r).setY(0).normalize(), V((r() - 0.5) * 0.5, 1, 0.3).normalize(), 0.5, 0.45, r() < 0.4 ? C.bugenvil : C.semak, V(0, 1, 0.3).normalize(), tintOf(r, 0.85), 0.5);
  },
  rumput: (c, r) => { for (let i = 0; i < 3; i++) { const a = i * 1.05 + r() * 0.3; c.card(V((r() - 0.5) * 0.1, -0.02, (r() - 0.5) * 0.1), V(Math.cos(a), 0, Math.sin(a)), V(0, 1, 0), 0.46, 0.36, C.rumput, V(0, 1, 0), tintOf(r, 0.8), 0.5, 0); } },
};
/** Tanaman pot: [gambar, lebar, tinggi, jumlah kartu, warna pot]. */
const POTS: [C, number, number, number, string][] = [[C.mertua, 0.5, 0.75, 3, '#a4532f'], [C.keladi, 0.8, 0.72, 4, '#e6e2d8'], [C.palem, 1.05, 1.25, 4, '#3a3d3c'], [C.keladi, 0.7, 0.6, 4, '#8d4a2c'], [C.semak, 0.55, 0.5, 5, '#5f6d73']];
POTS.forEach(([cell, w, h, n, color], i) => {
  KINDS[`pot${i}`] = (c, r) => {
    const pot = new THREE.Color(color), dark = pot.clone().multiplyScalar(0.7);
    c.tube([V(0, 0, 0), V(0, 0.16, 0), V(0, 0.3, 0)], 0.13, 0.19, 10, pot, C.polos); c.tube([V(0, 0.29, 0), V(0, 0.34, 0)], 0.21, 0.21, 10, dark, C.polos); c.tube([V(0, 0.335, 0), V(0, 0.345, 0)], 0.2, 0.01, 10, new THREE.Color('#2b2018'), C.polos);
    if (cell === C.semak) return crown(c, r, V(0, 0.58, 0), V(0.27, 0.24, 0.27), 22, 0.26, [i % 2 ? C.semak : C.bugenvil, C.semak]);
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI + r() * 0.2, out = V(Math.sin(a), 0, -Math.cos(a)).multiplyScalar(0.12); c.card(V(0, 0.31, 0), V(Math.cos(a), 0, Math.sin(a)), V(0, 1, 0).add(out).normalize(), w, h, cell, V(out.x * 3, 1, out.z * 3).normalize(), tintOf(r, 0.85), 0.35, 0); }
  };
});

/** Bagian padat tiap tanaman: [x, z, jari-jari]. Rumput boleh diinjak. */
const STEMS: Record<string, [number, number, number][]> = { mangga: [[0, 0, 0.24]], ketapang: [[0, 0, 0.2]], angsana: [[0, 0, 0.3]], kelapa: [[0.05, 0, 0.2]], pisang: [[0, 0, 0.13], [0.55, 0.3, 0.13], [-0.4, 0.5, 0.13]], bugenvil: [[0, 0, 0.55]], semak: [[0, 0, 0.42]], tabebuya: [[0, 0, 0.15]], palem: [[0, 0.06, 0.3]], pucuk: [[0, 0, 0.32]], kembang: [[0, 0, 0.18]], kembang2: [[0, 0, 0.18]] };
/** Tanaman kecil: satu tingkat detail, dan tidak digambar dari jauh. Isinya jarak tampilnya. */
const SMALL: Record<string, number> = { rumput: 34, semak: 60, pucuk: 70, kembang: 42, kembang2: 42, rambat: 75 };
const reachOf = (name: string) => SMALL[name] ?? (name.startsWith('pot') ? 60 : 230);
/** Tanaman pengisi dan jari-jarinya, lalu ruang yang dibutuhkan tanaman utama. */
const FILL: Record<string, number> = { semak: 0.4, kembang: 0.14, kembang2: 0.14 };
const ROOM: Record<string, number> = { mangga: 0.3, ketapang: 0.3, angsana: 0.35, kelapa: 0.35, pisang: 0.6, tabebuya: 0.25, bugenvil: 0.3, palem: 0.4, pucuk: 0.35 };
/** Kedua ujung pulau taman membulat, jadi sudut kotaknya bukan tanah. */
const offIsland = ({ x, z }: { x: number; z: number }) => {
  const r = (ISLAND.x1 - ISLAND.x0) / 2, cx = (ISLAND.x0 + ISLAND.x1) / 2, cz = Math.min(Math.max(z, ISLAND.z0 + r), ISLAND.z1 - r);
  return x > ISLAND.x0 && x < ISLAND.x1 && z > ISLAND.z0 && z < ISLAND.z1 && Math.hypot(x - cx, z - cz) > r - 0.12;
};
interface Plant { x: number; z: number; y: number; s: number; ry: number; tint: THREE.Color }
interface Kind { plants: Plant[]; meshes: THREE.InstancedMesh[]; near: number; far: number }

export class Vegetation {
  private kinds = new Map<string, Kind>();
  private mat; private depth; private seen = new THREE.Vector3(1e9, 0, 0); private reach = 0;
  readonly root = new THREE.Group();
  /** Batang, semak, dan pot yang tidak bisa ditembus. */
  readonly solids: Collider[] = [];

  constructor(scene: THREE.Scene, private busy: (x: number, z: number) => boolean) {
    const map = atlas(), cut = 0.36;
    const patch = (s: string) => s.replace('#include <common>', '#include <common>\nattribute float flex; varying float vFlex;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vFlex = flex; if (flex > 0.0) { vec3 root = (instanceMatrix * vec4(position, 1.0)).xyz; transformed += windAt(root, 0.13) * flex; }`);
    this.mat = enhance(new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: cut }), { leaf: true, vertex: (s) => patch(s).replace('attribute float flex;', `uniform float uTime; uniform vec3 uWind; attribute float flex; ${WIND}`), key: 'tanaman' });
    const before = this.mat.onBeforeCompile;
    this.mat.onBeforeCompile = (sh, r) => {
      before.call(this.mat, sh, r);
      // Uniform angin sudah dideklarasikan sekali oleh enhance.
      sh.vertexShader = sh.vertexShader.replace('uniform float uTime, uRain; uniform vec3 uWind;', 'uniform float uRain;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFlex;')
        .replace('#include <map_fragment>', `#include <map_fragment>\n { vec2 q = vMapUv * ${(CELL * GRID).toFixed(1)}; float lod = 0.5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q)))); diffuseColor.a *= 1.0 + max(0.0, lod) * 0.28; }`)
        .replace('directLight.color * back *', 'directLight.color * back * step(0.001, vFlex) *');
    };
    this.depth = new THREE.MeshDepthMaterial({ map, alphaTest: cut, side: THREE.DoubleSide });
    this.depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uTime: U.uTime, uWind: U.uWind }); sh.vertexShader = patch(sh.vertexShader).replace('attribute float flex;', `uniform float uTime; uniform vec3 uWind; attribute float flex; ${WIND}`); };
    this.place();
    for (const [name, k] of this.kinds) {
      const small = reachOf(name) < 230;
      for (const lod of small ? [1] : [1, 0.3]) {
        const c = new Cards(); KINDS[name](c, rng(name.length * 31 + name.charCodeAt(0)), lod);
        const m = new THREE.InstancedMesh(c.geo(), this.mat, k.plants.length);
        m.customDepthMaterial = this.depth; m.castShadow = name !== 'rumput' && name !== 'rambat' && !name.startsWith('kembang'); m.receiveShadow = true; m.frustumCulled = false; m.name = name;
        m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0;
        k.meshes.push(m); this.root.add(m);
      }
    }
    scene.add(this.root);
    for (const [name, k] of this.kinds) for (const p of k.plants) for (const [x, z, r] of STEMS[name] ?? (name.startsWith('pot') ? [[0, 0, 0.19]] : [])) {
      const c = Math.cos(p.ry), s = Math.sin(p.ry), w = r * 2 * p.s * 0.9;
      this.solids.push(guard(p.x + (x * c + z * s) * p.s, p.z + (z * c - x * s) * p.s, w, w));
    }
  }

  /** Semua tanaman selain rumput dan rambatan, untuk warga yang menyiram. */
  get list() { return [...this.kinds].flatMap(([species, k]) => (species === 'rumput' || species === 'rambat' ? [] : k.plants.map((p) => ({ species, x: p.x, z: p.z, y: p.y, size: p.s })))); }
  /** Tajuk pohon besar, supaya hujan berkurang di bawahnya. */
  get crowns() {
    return ['angsana', 'mangga', 'ketapang'].flatMap((name) => {
      const k = this.kinds.get(name); if (!k) return [];
      const g = k.meshes[0].geometry; g.computeBoundingBox(); const b = g.boundingBox!;
      return k.plants.map((p) => ({ x: p.x, z: p.z, r: ((b.max.x - b.min.x + b.max.z - b.min.z) / 4) * 0.8 * p.s, top: p.y + b.max.y * 0.72 * p.s }));
    });
  }

  private add(name: string, x: number, z: number, s = 1, y = 0, ry = this.r() * 6.28) {
    if (!this.kinds.has(name)) this.kinds.set(name, { plants: [], meshes: [], near: name === 'palem' ? 16 : 26, far: reachOf(name) });
    this.kinds.get(name)!.plants.push({ x, z, y, s, ry, tint: new THREE.Color(0.9 + this.r() * 0.2, 0.92 + this.r() * 0.16, 0.85 + this.r() * 0.2) });
  }
  private r = rng(91);

  private place() {
    const { r } = this;
    // Peneduh di pulau taman, sudut kompleks, dan tepi jalan. Tidak ada yang di jalur kendaraan.
    this.add('mangga', (ISLAND.x0 + ISLAND.x1) / 2 - 0.3, 0.6, 1.08, ISLAND.h); this.add('ketapang', 17, 13.6, 0.95); this.add('mangga', -22.6, 13.4, 0.75); this.add('angsana', -22.5, -25.6, 0.85); this.add('ketapang', 16.8, -18, 0.95);
    this.add('pisang', -22.5, -7.5, 0.8); this.add('pisang', 18.2, -20.6, 0.8); this.add('kelapa', 1.5, -27.6, 0.95); this.add('kelapa', 24.7, 17.8, 1.05);
    for (const [x, z, name, s] of [[-27.4, 21.2, 'angsana', 1], [25.4, 21.2, 'angsana', 0.95], [45, 21.3, 'ketapang', 1.05], [-46, 21.2, 'ketapang', 1], [-22.3, 36, 'ketapang', 0.72], [13, 36.1, 'mangga', 0.72], [33, 36.1, 'angsana', 0.8], [-44, 36, 'mangga', 0.8], [62, 21, 'angsana', 1.1], [-63, 21, 'mangga', 1.1]] as const) this.add(name, x, z, s);
    for (const [x, z, name, s] of [[-26, -21, 'mangga', 0.95], [-26.1, -6, 'ketapang', 0.9], [-26, 7.5, 'mangga', 0.85], [-26.2, 16.5, 'mangga', 0.95], [-16, -31, 'mangga', 0.95], [-5, -31.2, 'ketapang', 0.9], [8, -31, 'mangga', 1], [19, -31.2, 'angsana', 0.85], [25.6, -12, 'mangga', 0.85], [25.6, 3, 'ketapang', 0.85]] as const) if (!this.busy(x, z)) this.add(name, x, z, s);
    for (const [x, z, s, y] of [[-23.2, 20.9, 0.6, 0.2], [-15.05, 20.88, 0.62, 0.2], [-4.6, 20.86, 0.7, 0.2], [5.3, 20.86, 0.75, 0.2], [16.2, 20.86, 0.75, 0.2], [19.6, 20.86, 0.65, 0.2], [(ISLAND.x0 + ISLAND.x1) / 2, 5.6, 0.7, ISLAND.h], [15.4, 18.6, 0.9, 0], [-1.6, 36.5, 0.75, 0], [-12.8, 36.5, 0.75, 0]]) this.add('bugenvil', x, z, s, y);
    // Pot di teras, tepi jalur, dan depan rumah. Jaraknya sengaja tidak rata.
    for (const [x, z] of [[-13.9, 1.7], [-14.1, 14.5], [-14.7, 14.45], [-15.6, 19.2], [-21, 15.6], [-15.9, 15.7], [-4.5, 10.75], [-4.5, -1.4], [-1.75, -1.4], [1.5, 14.8], [1.35, 17.2], [2.2, -21.3], [-1.35, 17.2], [-10.95, 36.65], [-11.5, 36.65], [-10.1, 36.7], [-4.1, 36.7], [-3.4, 36.65], [-12.05, 36.65], [WARUNG_X - 3.1, 21.1], [WARUNG_X + 2.9, 21.1], [23.4, 36.65], [-20.6, 36.5], [29.8, 36.6]]) this.add(`pot${Math.floor(r() * 5)}`, x, z, 0.75 + r() * 0.5);
    for (let i = 0; i < 9; i++) this.add(`pot${i % 5}`, ROW.front + 0.35, ROW.top - 0.45 - Math.floor(i / 3) * 4 - (i % 3) * 0.3 - 2.7, 0.5 + r() * 0.2, 0.14);
    // Semak sepanjang tembok, pagar hidup di belakang Blok B, dan bak tanaman depan.
    const row = (x0: number, z0: number, x1: number, z1: number, gap: number, s: number, y = 0.05) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / gap); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n + (r() - 0.5) * 0.25, z = z0 + ((z1 - z0) * i) / n + (r() - 0.5) * 0.25; if (Math.hypot(x + 22.4, z - 8) > 1.3 && !(z > 18 && z < 20 && Math.abs(x) < 7.5)) this.add('semak', x, z, s * (0.8 + r() * 0.45), y); } };
    row(-22.9, -27.6, 19.6, -27.6, 1.8, 1.2); row(-22.8, -24.5, -22.8, 18.4, 1.9, 1.1); row(20.1, -25.5, 20.1, 18.6, 1.8, 0.6); row(-7, 18.8, 7, 18.8, 1.25, 0.7);
    row(8.1, -20.4, 8.1, 13.4, 0.95, 0.5); row(3, 14.8, 8, 14.8, 0.95, 0.5); row(14.3, 9.9, 18.9, 9.9, 1.1, 0.6); row(14.4, -14.2, 18.8, -14.2, 1.1, 0.6); row(-6.5, 20.9, 6.6, 20.9, 1.9, 0.5, 0.2); row(14.9, 20.9, 20.4, 20.9, 1.7, 0.5, 0.2);
    for (const [x, z] of [[-6.7, -1.9], [-7.2, 3.4], [-6.1, 3.2], [-6.6, 6.7]]) this.add('semak', x, z, 0.5, ISLAND.h);
    for (const [x, z] of [[23.3, 21.3], [-29, 21.3], [38.8, 21.3], [-38, 21.3]]) { this.add('semak', x, z, 0.8 + r() * 0.8); if (r() < 0.6) this.add('semak', x + (r() - 0.5) * 1.4, z + (r() - 0.5) * 0.5, 0.6 + r() * 0.5); }
    // Penghijauan: tabebuya, palem, pucuk merah, bak kembang, dan rambatan di tembok keliling.
    for (const [x, z, s] of [[-22.5, -15.5, 0.95], [-22.6, 1.5, 0.9], [-13, -27.5, 0.95], [6.5, -27.5, 1], [13, -27.4, 0.9], [17.2, 17.2, 0.85], [-36.5, 21.3, 1.05], [52.5, 21.2, 1], [-38.6, 36.1, 0.95], [21.4, 36.2, 0.9], [43, 36, 1]] as const) if (!this.busy(x, z)) this.add('tabebuya', x, z, s);
    for (const [x, z] of [[-22.7, -20.5], [-22.7, -11.4], [-22.7, -2.4], [-22.7, 5], [-19, -27.6], [-7.6, -27.6], [-2.6, -27.6], [10, -27.6], [20.05, -22], [20.05, -10.6], [20.05, -5.2], [20.05, 0.2], [20.05, 5.6], [18.4, 11.2], [15.1, -15.4], [-7, 18.75], [7, 18.75]]) this.add('palem', x, z, 0.85 + r() * 0.3, 0.05);
    for (const [x, z] of [[-1.9, 18.7], [1.9, 18.7], [-3.4, 18.9], [3.4, 18.9], [14.5, 12.6], [14.5, 15.6], [14.4, -17], [14.4, -19.8], [18.9, -16.2], [14.7, 20.9], [-21.7, 18.9], [8.12, -20.4], [8.12, 13.4]]) this.add('pucuk', x, z, (x === 8.12 ? 0.6 : 0.85) + r() * 0.3, z > 20 ? 0.2 : 0.05);
    const beds: [number, number, number, number, number, number][] = [[-7.1, 21.2, 7.2, 21.2, 0.42, 0.23], [15, 21.25, 20.4, 21.25, 0.42, 0.23], [-23.6, 21.25, -21.7, 21.25, 0.42, 0.23], [-7.2, 18.15, -0.95, 18.15, 0.5, 0.05], [0.95, 18.15, 7.2, 18.15, 0.5, 0.05], [-7.5, -2.4, -5.9, -2.4, 0.4, ISLAND.h], [-7.5, 7.4, -5.9, 7.4, 0.4, ISLAND.h], [14.1, 10.4, 14.1, 17.8, 0.55, 0.05], [14.1, -21.2, 14.1, -14.6, 0.55, 0.05], [-21.5, -18, -21.5, -21.5, 0.5, 0.05]];
    beds.forEach(([ax, az, bx, bz, gap, y], k) => { const n = Math.round(Math.hypot(bx - ax, bz - az) / gap); for (let i = 0; i <= n; i++) this.add((i >> 2) % 2 === k % 2 ? 'kembang' : 'kembang2', ax + ((bx - ax) * i) / n + (r() - 0.5) * 0.1, az + ((bz - az) * i) / n + (r() - 0.5) * 0.1, 0.75 + r() * 0.35, y); });
    const vines = (x0: number, z0: number, x1: number, z1: number, n: number, y: number, ry: number) => { for (let i = 0; i < n; i++) if (r() < 0.82) this.add('rambat', x0 + ((x1 - x0) * (i + 0.5)) / n + (x1 !== x0 ? (r() - 0.5) * 0.8 : 0), z0 + ((z1 - z0) * (i + 0.5)) / n + (z1 !== z0 ? (r() - 0.5) * 0.8 : 0), 0.95 + r() * 0.25, y, ry); };
    vines(-23.78, -27, -23.78, 18.5, 11, 2.38, Math.PI / 2); vines(20.58, -27, 20.58, 18.5, 11, 2.38, -Math.PI / 2); vines(-23, -28.38, 20, -28.38, 11, 2.38, 0);
    vines(-24.22, -26, -24.22, 17, 9, 2.38, -Math.PI / 2); vines(15, 20.17, 20.4, 20.17, 2, 1.78, 0); vines(14.4, 19.83, 20.4, 19.83, 2, 1.78, Math.PI);
    // Pucuk pohon di sela rumah tetangga, memecah garis atap.
    const names = ['mangga', 'angsana', 'ketapang', 'kelapa', 'pisang', 'mangga', 'kelapa', 'tabebuya'];
    for (let i = 0; i < 120; i++) {
      const a = r() * 6.283, d = 30 + Math.sqrt(r()) * 75, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.9 - 6;
      if (Math.abs(z - 28.5) < 13 || (x > LOT.x0 - 3 && x < LOT.x1 + 5 && z > LOT.z0 - 3 && z < 24) || z > 72 || this.busy(x, z)) continue;
      const n = names[Math.floor(r() * names.length)]; this.add(n, x, z, n === 'pisang' ? 1.3 + r() * 0.4 : 0.85 + r() * 0.5);
    }
    // Rumput liar di kaki tembok, tepi selokan, celah trotoar, dan lahan kosong.
    const along = (x0: number, z0: number, x1: number, z1: number, n: number, wide: number) => { for (let i = 0; i < n; i++) { const t = r() ** 0.9, k = 0.45 + r() * r() * 1.1; this.add('rumput', x0 + (x1 - x0) * t + (r() - 0.5) * wide, z0 + (z1 - z0) * t + (r() - 0.5) * wide, k); } };
    const { x0, x1, z0 } = LOT;
    along(x0 + 0.4, z0 + 0.5, x1 - 0.4, z0 + 0.5, 130, 0.4); along(x0 + 0.4, z0 + 0.5, x0 + 0.4, 19.5, 120, 0.4); along(x1 - 0.4, z0 + 0.5, x1 - 0.4, 19.5, 120, 0.4);
    // Rumput taman, lebih rapat dari rumput liar di tempat lain.
    for (const b of [...BEDS, ...PLANTERS]) { const area = (b.x1 - b.x0) * (b.z1 - b.z0); for (let i = 0; i < Math.min(170, area * 2.4); i++) this.add('rumput', b.x0 + 0.15 + r() * (b.x1 - b.x0 - 0.3), b.z0 + 0.15 + r() * (b.z1 - b.z0 - 0.3), 0.4 + r() * 0.7, b.h - 0.02); }
    along(-60, 20.27, 60, 20.27, 120, 0.1); along(-60, 20.92, 60, 20.92, 130, 0.14); along(-60, 23.75, 60, 23.75, 90, 0.12); along(-60, 33.3, 60, 33.3, 90, 0.12); along(-60, 36.8, 60, 36.8, 160, 0.3);
    for (const p of PLOTS.slice(0, 6)) for (let i = 0; i < 34; i++) { const e = r() < 0.75, x = p.x + (r() - 0.5) * p.w * 0.96, z = p.z + (e ? (r() < 0.5 ? -0.46 : 0.46) * p.d : (r() - 0.5) * p.d * 0.9); this.add('rumput', x, z, 0.35 + r() * 0.8, 0.04); }
    for (let i = this.kinds.get('rumput')!.plants.length - 1; i >= 0; i--) { const p = this.kinds.get('rumput')!.plants[i]; if ((Math.min(Math.abs(p.x - IN_X), Math.abs(p.x - OUT_X)) < LANE + 0.6 && p.z > 14 && p.z < 24) || (p.x > GARASI.x0 - 0.15 && p.x < GARASI.x1 + 0.15 && p.z > 35.9 && p.z < GARASI.z1) || this.busy(p.x, p.z) || offIsland(p)) this.kinds.get('rumput')!.plants.splice(i, 1); }
    this.thin();
  }

  /** Semak dan kembang hanya pengisi: yang menembus tanaman utama, patok lahan, atau lampu taman dibuang. */
  private thin() {
    const fixed = [...PLOTS.flatMap((p) => [-1, 1].flatMap((a) => [-1, 1].map((c) => ({ x: p.x + (a * p.w) / 2, z: p.z + (c * p.d) / 2, r: 0.2 })))), ...[-1.7, 1.7].map((x) => ({ x, z: 21.1, r: 0.1 }))];
    const main = [...this.kinds].flatMap(([name, k]) => (name in FILL || !(name in ROOM) ? [] : k.plants.map((p) => ({ x: p.x, z: p.z, r: ROOM[name] * p.s }))));
    for (const [name, r] of Object.entries(FILL)) {
      const k = this.kinds.get(name); if (!k) continue;
      const near = [...fixed, ...main, ...(name === 'semak' ? [] : this.kinds.get('semak')!.plants.map((p) => ({ x: p.x, z: p.z, r: 0.3 * p.s })))];
      k.plants = k.plants.filter((p) => !near.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < q.r + r * p.s));
    }
  }

  /** Pilih tingkat detail menurut jarak. Dihitung ulang hanya kalau kamera sudah pindah. `reach` 0-1 dari kualitas grafis. */
  update(eye: THREE.Vector3, reach: number, hidden: (x: number, z: number) => boolean, force = false) {
    if (!force && reach === this.reach && eye.distanceToSquared(this.seen) < 4) return;
    this.seen.copy(eye); this.reach = reach;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
    for (const [name, k] of this.kinds) {
      const counts = k.meshes.map(() => 0);
      for (const p of k.plants) {
        const d = Math.hypot(p.x - eye.x, p.z - eye.z), far = k.far === 230 ? 230 : k.far * (0.35 + reach * 0.75);
        if (d > far || (name === 'rumput' && hidden(p.x, p.z))) continue;
        const l = k.meshes.length > 1 && d > k.near * (0.3 + reach * 0.7) ? 1 : 0, i = counts[l]++;
        k.meshes[l].setMatrixAt(i, m.compose(V(p.x, p.y, p.z), q.setFromAxisAngle(up, p.ry), V(p.s, p.s * (0.92 + (p.ry % 1) * 0.16), p.s))); k.meshes[l].setColorAt(i, p.tint);
      }
      k.meshes.forEach((mesh, l) => { mesh.count = counts[l]; mesh.visible = counts[l] > 0; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; });
    }
  }
}
