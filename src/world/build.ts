import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TILE_SIZE, enhance, type Layer } from './materials';

export interface Collider { /** Benda pendek atau kecil: menahan badan, tapi kamera dan klik boleh melewatinya. */ body?: boolean; /** Dasar benda yang menggantung, hanya menghalangi kamera. */ y0?: number; x0: number; x1: number; z0: number; z1: number; h: number }

/** Benda yang hanya menahan badan. x dan z titik tengahnya. */
export const guard = (x: number, z: number, w: number, d: number, h = 1): Collider => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h, body: true });
/** Orang yang sedang berdiri atau berjalan. */
export const person = (x: number, z: number) => guard(x, z, 0.24, 0.24, 1.7);
/** Tukar sekelompok benda di daftar tabrakan, misalnya saat barangnya muncul atau hilang. */
export function swap(list: Collider[], was: Collider[], now: Collider[]) {
  for (const c of was) { const i = list.indexOf(c); if (i >= 0) list.splice(i, 1); }
  list.push(...now);
  return now;
}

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
  private parts = new Map<string, THREE.BufferGeometry[]>();
  private layer: Layer = 'plain';
  readonly colliders: Collider[] = [];
  /** Pilih material untuk bentuk-bentuk berikutnya. */
  use(layer: Layer) { this.layer = layer; return this; }
  /** Benda di luar jangkauan pemain masuk mesh terpisah menurut arahnya, supaya bisa dilewati saat tidak terlihat dan tidak menggambar bayangan. */
  private push(g: THREE.BufferGeometry, layer = this.layer) {
    let key: string = layer;
    if (this.split) {
      g.computeBoundingBox();
      const c = g.boundingBox!.getCenter(new THREE.Vector3()), wide = g.boundingBox!.max.x - g.boundingBox!.min.x > 60;
      if (!wide && (Math.abs(c.x) > 47 || c.z < -39 || c.z > 47)) key += c.z < -39 ? (c.x < -20 ? '*a' : c.x > 20 ? '*b' : '*c') : c.x < -47 ? '*d' : c.x > 47 ? '*e' : '*f';
    }
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key)!.push(g);
  }
  constructor(private split = false) {}
  /** y adalah dasar kotak, bukan titik tengah. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, o?: BoxOpts) {
    this.push(boxGeo(x, y + h / 2, z, w, h, d, color, o));
    return this;
  }
  solid(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation) {
    this.colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h: y + h });
    return this.box(x, y, z, w, h, d, color);
  }
  /** Tandai benda yang sudah digambar supaya tidak bisa ditembus. */
  guard(x: number, z: number, w: number, d: number, h?: number) { this.colliders.push(guard(x, z, w, d, h)); return this; }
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
  /** Satu mesh dengan satu material, untuk benda kecil yang bergerak atau disembunyikan. */
  mesh(material: THREE.Material) {
    const m = new THREE.Mesh(mergeGeometries([...this.parts.values()].flat())!, material);
    m.castShadow = m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    return m;
  }
  /** Satu mesh per material. Tekstur dipetakan menurut posisi dunia, jadi ukurannya sama di semua benda. */
  meshes(mats: Record<Layer, THREE.Material>): Map<string, THREE.Mesh> {
    const out = new Map<string, THREE.Mesh>();
    for (const [key, list] of this.parts) {
      const layer = key.split('*')[0] as Layer, far = key !== layer;
      const g = mergeGeometries(list)!;
      const size = TILE_SIZE[layer];
      if (size) worldUv(g, size);
      const m = new THREE.Mesh(g, mats[layer]);
      m.castShadow = !far && !['asphalt', 'paving', 'water', 'glow', 'tower'].includes(layer);
      m.receiveShadow = layer !== 'glow' && layer !== 'tower';
      m.matrixAutoUpdate = false;
      m.name = key;
      out.set(key, m);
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

/** Motor bebek yang diparkir, menghadap +z. */
export function bike(b: Builder, x: number, z: number, color: string, seat = '#1c1d20') {
  const side = (pts: [number, number][], w: number, c: string) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, y]) => new THREE.Vector2(a, y))), { depth: w - 0.06, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, steps: 1 });
    b.add(g.translate(0, 0, -(w - 0.06) / 2).rotateY(-Math.PI / 2).translate(x, 0, z), c);
  };
  const cyl = (r: number, h: number, y: number, dz: number, c: string, n = 14, dx = 0) => b.add(new THREE.CylinderGeometry(r, r, h, n).rotateZ(Math.PI / 2).translate(x + dx, y, z + dz), c);
  for (const dz of [-0.6, 0.62]) { b.add(new THREE.TorusGeometry(0.235, 0.05, 7, 18).rotateY(Math.PI / 2).translate(x, 0.285, z + dz), '#17181a'); cyl(0.195, 0.02, 0.285, dz, '#35383a'); cyl(0.05, 0.12, 0.285, dz, '#9aa0a3', 8); }
  side([[-0.86, 0.66], [-0.3, 0.47], [0.12, 0.36], [0.3, 0.44], [0.2, 0.55], [-0.12, 0.72], [-0.82, 0.82]], 0.24, color);
  side([[0.3, 0.4], [0.42, 0.38], [0.5, 0.92], [0.36, 1.0]], 0.34, color); side([[0.42, 0.56], [0.86, 0.5], [0.84, 0.56], [0.46, 0.64]], 0.13, color);
  side([[-0.84, 0.82], [-0.14, 0.74], [-0.08, 0.8], [-0.42, 0.87], [-0.84, 0.92]], 0.25, seat);
  b.box(x, 0.26, z - 0.1, 0.2, 0.22, 0.34, '#5d6164').box(x + 0.15, 0.3, z - 0.5, 0.07, 0.08, 0.62, '#8f9497', { rx: 0.14 });
  b.add(new THREE.CylinderGeometry(0.014, 0.014, 0.66, 6).rotateZ(Math.PI / 2).translate(x, 1.04, z + 0.36), '#2a2b2d').add(new THREE.SphereGeometry(0.085, 10, 7).scale(1, 0.85, 0.6).translate(x, 0.92, z + 0.47), '#e9ecec').add(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6).rotateX(-0.35).translate(x, 0.58, z + 0.52), '#8c9194');
  for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.007, 0.007, 0.2, 4).rotateZ(-s * 0.5).translate(x + s * 0.27, 1.13, z + 0.38), '#222').add(new THREE.SphereGeometry(0.05, 8, 5).scale(1.2, 0.8, 0.25).translate(x + s * 0.32, 1.23, z + 0.38), '#2b3034');
  b.box(x, 0.74, z - 0.88, 0.16, 0.08, 0.04, '#8e1a14').box(x, 0.56, z - 0.9, 0.24, 0.11, 0.015, '#e8e6df', { rx: 0.2 });
}
/** Motor baru di depan kamar, bukti untuk alasan palsu. */
export const parkedBikeProps = (b: Builder, x: number, z: number) => bike(b, x, z, '#b3261d', '#2a2c30');
