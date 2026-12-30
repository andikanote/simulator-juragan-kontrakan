import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TILE_SIZE, enhance, type Layer } from './materials';

export interface Collider { /** Dasar benda yang menggantung, hanya menghalangi kamera. */ y0?: number; x0: number; x1: number; z0: number; z1: number; h: number }

const tint = new THREE.Color();
export function paint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  tint.set(color);
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) tint.toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}

export interface BoxOpts { rx?: number; ry?: number; rz?: number }
export function boxGeo(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, o: BoxOpts = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)));
  g.translate(x, y, z);
  return paint(g, color);
}

/** Kumpulkan banyak kotak menjadi satu mesh per material, supaya seluruh kampung hanya belasan draw call. */
export class Builder {
  private parts = new Map<Layer, THREE.BufferGeometry[]>();
  private layer: Layer = 'plain';
  readonly colliders: Collider[] = [];
  /** Pilih material untuk bentuk-bentuk berikutnya. */
  use(layer: Layer) { this.layer = layer; return this; }
  private push(g: THREE.BufferGeometry, layer = this.layer) {
    if (!this.parts.has(layer)) this.parts.set(layer, []);
    this.parts.get(layer)!.push(g);
  }
  /** y adalah dasar kotak, bukan titik tengah. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, o?: BoxOpts) {
    this.push(boxGeo(x, y + h / 2, z, w, h, d, color, o));
    return this;
  }
  solid(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation) {
    this.colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h: y + h });
    return this.box(x, y, z, w, h, d, color);
  }
  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
    this.push(paint(geo, color));
    return this;
  }
  /** Atap pelana dengan bubungan sejajar sumbu z. */
  gable(x: number, y: number, z: number, w: number, d: number, rise: number, color: THREE.ColorRepresentation, roof: Layer = 'tile', wall = '#d8c9ae') {
    const keep = this.layer;
    const half = w / 2;
    const len = Math.hypot(half, rise);
    const a = Math.atan2(rise, half);
    for (const side of [-1, 1]) {
      this.push(boxGeo(x + (side * half) / 2, y + rise / 2, z, len + 0.12, 0.14, d, color, { rz: -side * a }), roof);
    }
    const tri = new THREE.BufferGeometry();
    const p: number[] = [];
    for (const [ez, s] of [[z + d / 2 - 0.25, 1], [z - d / 2 + 0.25, -1]]) {
      const a1 = [x - half + 0.2, y, ez], b1 = [x + half - 0.2, y, ez], c1 = [x, y + rise - 0.1, ez];
      p.push(...(s > 0 ? [a1, b1, c1] : [b1, a1, c1]).flat());
    }
    tri.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    tri.computeVertexNormals();
    this.use('plaster').add(tri, wall);
    return this.use(keep);
  }
  tree(x: number, z: number, s = 1, y = 0) {
    const keep = this.layer;
    this.use('wood');
    this.add(new THREE.CylinderGeometry(0.13 * s, 0.22 * s, 2.4 * s, 7).translate(x, y + 1.2 * s, z), '#7a5a40');
    this.box(x + 0.35 * s, y + 1.7 * s, z, 0.12 * s, 1 * s, 0.12 * s, '#7a5a40', { rz: -0.7 });
    this.use('foliage');
    // Rimbun dari banyak gumpalan kecil, makin ke atas makin terang.
    const greens = ['#3c6b2b', '#4a7f33', '#5c9440', '#73a94c'];
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4, lift = i / 22, r = Math.sqrt(1 - Math.abs(lift - 0.35)) * 1.25 * (0.55 + ((i * 7) % 5) * 0.11);
      const g = new THREE.IcosahedronGeometry((0.62 + ((i * 3) % 4) * 0.09) * s, 1);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const n = 1 + Math.sin(p.getX(k) * 9 / s + i) * Math.sin(p.getY(k) * 11 / s) * 0.16; p.setXYZ(k, p.getX(k) * n, p.getY(k) * n * 0.8, p.getZ(k) * n); }
      this.add(g.translate(x + Math.cos(a) * r * s, y + (2.2 + lift * 2) * s, z + Math.sin(a) * r * s), greens[Math.min(3, Math.floor(lift * 3 + (i % 2)))]);
    }
    return this.use(keep);
  }
  plant(x: number, z: number, s = 1) {
    const keep = this.layer;
    this.use('plaster').add(new THREE.CylinderGeometry(0.24 * s, 0.17 * s, 0.36 * s, 9).translate(x, 0.18 * s, z), '#b0573a');
    this.use('foliage');
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, tilt = 0.35 + (i % 3) * 0.28;
      this.add(new THREE.ConeGeometry(0.1 * s, 0.75 * s, 4).translate(0, 0.38 * s, 0).rotateX(tilt).rotateY(a).translate(x, 0.33 * s, z), ['#4a8534', '#63a043', '#3a702b'][i % 3]);
    }
    return this.use(keep);
  }
  /** Satu mesh dengan satu material, untuk benda kecil yang bergerak atau disembunyikan. */
  mesh(material: THREE.Material) {
    const m = new THREE.Mesh(mergeGeometries([...this.parts.values()].flat())!, material);
    m.castShadow = m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    return m;
  }
  /** Satu mesh per material. Tekstur dipetakan menurut posisi dunia, jadi ukurannya sama di semua benda. */
  meshes(mats: Record<Layer, THREE.Material>): Map<Layer, THREE.Mesh> {
    const out = new Map<Layer, THREE.Mesh>();
    for (const [layer, list] of this.parts) {
      const g = mergeGeometries(list)!;
      const size = TILE_SIZE[layer];
      if (size) worldUv(g, size);
      const m = new THREE.Mesh(g, mats[layer]);
      m.castShadow = !['asphalt', 'paving', 'water', 'glow', 'tower'].includes(layer);
      m.receiveShadow = layer !== 'glow' && layer !== 'tower';
      m.matrixAutoUpdate = false;
      m.name = layer;
      out.set(layer, m);
    }
    return out;
  }
}

function worldUv(g: THREE.BufferGeometry, size: number) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay > ax && ay > az ? [p.getZ(i), p.getX(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u / size; uv[i * 2 + 1] = v / size;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export interface SignOpts { bg?: string; fg?: string; border?: string; size?: number; w: number; h: number; radius?: number }
/** Papan nama dari teks. Baris pertama lebih besar. */
export function signTexture(lines: string[], o: SignOpts): THREE.CanvasTexture {
  const px = 160;
  const c = document.createElement('canvas');
  c.width = Math.round(o.w * px); c.height = Math.round(o.h * px);
  const g = c.getContext('2d')!;
  if (o.bg) {
    g.fillStyle = o.bg;
    g.beginPath(); g.roundRect(4, 4, c.width - 8, c.height - 8, o.radius ?? 12); g.fill();
    if (o.border) { g.strokeStyle = o.border; g.lineWidth = 8; g.stroke(); }
  }
  g.fillStyle = o.fg ?? '#fff';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const unit = c.height / (lines.length + 0.5 + (lines.length > 1 ? 0.4 : 0));
  let y = c.height / 2 - ((lines.length - 1) * unit) / 2 - (lines.length > 1 ? unit * 0.08 : 0);
  lines.forEach((line, i) => {
    let size = unit * (o.size ?? 0.8) * (i === 0 ? 1.15 : 0.72);
    g.font = `700 ${size}px "Baloo 2 Variable", "Trebuchet MS", sans-serif`;
    const fit = (c.width * 0.88) / g.measureText(line).width;
    if (fit < 1) { size *= fit; g.font = `700 ${size}px "Baloo 2 Variable", "Trebuchet MS", sans-serif`; }
    g.fillText(line, c.width / 2, y + size * 0.06);
    y += unit;
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function sign(lines: string[], o: SignOpts): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(o.w, o.h),
    enhance(new THREE.MeshLambertMaterial({ map: signTexture(lines, o), transparent: true, polygonOffset: true, polygonOffsetFactor: -1 })),
  );
  return m;
}

/** Motor baru di depan kamar, bukti untuk alasan palsu. */
export function parkedBikeProps(b: Builder, x: number, z: number) {
  for (const dz of [-0.55, 0.55]) b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 12).rotateZ(Math.PI / 2).translate(x, 0.3, z + dz), '#18181b');
  b.box(x, 0.38, z - 0.1, 0.28, 0.42, 1, '#e03a2f').box(x, 0.8, z - 0.25, 0.3, 0.1, 0.72, '#dfe9ee').box(x, 0.5, z + 0.45, 0.24, 0.6, 0.2, '#e03a2f').box(x, 1.08, z + 0.45, 0.62, 0.05, 0.06, '#202226');
}
