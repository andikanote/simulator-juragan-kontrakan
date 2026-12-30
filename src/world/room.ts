import * as THREE from 'three';
import type { DesignId, Door, FacilityId } from '../sim/types';
import { Builder, parkedBikeProps } from './build';
import { finished } from './buildings';
import { windowOf } from './doors';
import { twoFloors } from './layout';
import type { Layer } from './materials';

// Gambar untuk toko dan pilihan desain, dibuat dari model 3D yang sama dengan di dunia.
type Fill = (b: Builder) => void;

/** Render satu adegan kecil menjadi gambar PNG. Tanpa latar, hasilnya tembus pandang. */
export function snapshot(renderer: THREE.WebGLRenderer, stage: THREE.Scene, cam: THREE.Camera, w: number, h: number): string {
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), px = new Uint8Array(w * h * 4), old = renderer.getRenderTarget();
  const color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  renderer.setClearColor('#000', 0);
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(stage, cam);
  renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
  renderer.setRenderTarget(old); renderer.setClearColor(color, alpha);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!, img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const from = ((h - 1 - y) * w + x) * 4, to = (y * w + x) * 4, a = px[from + 3];
    for (let i = 0; i < 3; i++) img.data[to + i] = a ? 255 * Math.min(1, px[from + i] / a) ** (1 / 2.2) : 0;
    img.data[to + 3] = a;
  }
  g.putImageData(img, 0, 0);
  rt.dispose();
  return c.toDataURL('image/png');
}

const cyl = (r: number, r2: number, h: number, x: number, y: number, z: number, n = 14) => new THREE.CylinderGeometry(r, r2, h, n).translate(x, y, z);
/** Letak tiap barang di kamar 4 x 5 m. Belakang z = -2,5 dan kiri x = -2. */
const ITEMS: Record<FacilityId, Fill> = {
  kasur: (b) => {
    b.box(-1.2, 0, -1.4, 1.4, 0.24, 2.05, '#8a5a34').box(-1.2, 0.24, -1.4, 1.34, 0.2, 1.98, '#f5f1e8').box(-1.2, 0.4, -1.05, 1.38, 0.08, 1.3, '#4d8fb8').box(-1.2, 0.47, -1.6, 1.38, 0.03, 0.2, '#dcebf2').box(-1.2, 0, -2.42, 1.46, 0.95, 0.07, '#7a4b2b');
    for (const x of [-1.52, -0.88]) b.box(x, 0.44, -2.12, 0.54, 0.14, 0.36, '#ffffff');
  },
  lemari: (b) => { b.box(1.4, 0, -2.2, 1, 1.95, 0.55, '#a9713f').box(1.15, 0.12, -1.915, 0.46, 1.72, 0.03, '#c08a52').box(1.65, 0.12, -1.915, 0.46, 1.72, 0.03, '#c08a52').box(1.35, 0.95, -1.89, 0.03, 0.16, 0.03, '#3b2f27').box(1.45, 0.95, -1.89, 0.03, 0.16, 0.03, '#3b2f27'); },
  meja: (b) => {
    b.box(-1.62, 0.7, 0.35, 0.6, 0.05, 1.05, '#c08a52'); for (const x of [-1.86, -1.38]) for (const z of [-0.1, 0.8]) b.box(x, 0, z, 0.05, 0.7, 0.05, '#8a5a34');
    b.box(-0.95, 0.42, 0.35, 0.42, 0.05, 0.42, '#d8483a').box(-0.76, 0.47, 0.35, 0.05, 0.45, 0.42, '#d8483a'); for (const x of [-1.12, -0.78]) for (const z of [0.18, 0.52]) b.box(x, 0, z, 0.04, 0.42, 0.04, '#5b6168');
    b.box(-1.65, 0.75, 0.15, 0.24, 0.04, 0.32, '#2f6eae').add(cyl(0.05, 0.04, 0.12, -1.6, 0.81, 0.65), '#f4f1ea');
  },
  kipas: (b) => {
    b.add(cyl(0.2, 0.22, 0.05, -0.18, 0.03, -2.05), '#e9e6dd').add(cyl(0.02, 0.02, 1.05, -0.18, 0.55, -2.05, 8), '#c9cfd1').add(new THREE.TorusGeometry(0.25, 0.018, 6, 22).translate(-0.18, 1.2, -1.95), '#3f7fb0').add(new THREE.SphereGeometry(0.06, 10, 8).translate(-0.18, 1.2, -1.97), '#3f7fb0');
    for (let i = 0; i < 4; i++) b.add(new THREE.BoxGeometry(0.1, 0.22, 0.015).translate(0, 0.12, 0).rotateZ((i * Math.PI) / 2 + 0.3).translate(-0.18, 1.2, -1.97), '#9cc6df');
    for (let i = 0; i < 6; i++) b.add(new THREE.BoxGeometry(0.008, 0.5, 0.008).rotateZ((i * Math.PI) / 6).translate(-0.18, 1.2, -1.9), '#dfe5e8');
  },
  kompor: (b) => {
    b.box(1.62, 0, 0.1, 0.55, 0.74, 0.72, '#d9d4c8').box(1.62, 0.74, 0.1, 0.5, 0.1, 0.66, '#b9c0c4'); for (const z of [-0.06, 0.26]) b.add(cyl(0.11, 0.11, 0.03, 1.62, 0.855, z), '#2c3036');
    b.add(cyl(0.13, 0.11, 0.16, 1.62, 0.95, -0.06), '#d8483a').box(1.62, 0.36, 0.1, 0.57, 0.03, 0.74, '#a9a397');
    b.box(1.68, 0, 0.85, 0.42, 1.2, 0.6, '#8fa3ad').box(1.66, 0.95, 0.85, 0.4, 0.2, 0.5, '#f4f1ea').box(1.66, 1.2, 0.72, 0.3, 0.14, 0.2, '#e9b13a').box(1.66, 1.2, 1, 0.3, 0.18, 0.16, '#5c8f5f');
  },
  kulkas: (b) => { b.box(0.5, 0, -2.18, 0.6, 1.45, 0.58, '#b9372f').box(0.5, 1, -1.88, 0.58, 0.02, 0.02, '#7a211c').box(0.27, 0.55, -1.865, 0.04, 0.4, 0.04, '#e8e4d8').box(0.27, 1.1, -1.865, 0.04, 0.24, 0.04, '#e8e4d8').box(0.62, 1.15, -1.885, 0.1, 0.12, 0.01, '#f0d04a'); },
  kamar_mandi: (b) => {
    b.box(-1.35, 0, 1.92, 1.3, 0.03, 1.16, '#8fc4d6').box(-1.35, 0, 1.33, 1.3, 1.05, 0.07, '#cfe6ee').box(-0.7, 0, 1.6, 0.07, 1.05, 0.5, '#cfe6ee').box(-1.96, 0, 1.92, 0.05, 1.05, 1.16, '#cfe6ee');
    for (let i = 0; i < 5; i++) b.box(-1.35, 0.18 + i * 0.2, 1.37, 1.28, 0.012, 0.01, '#8fc4d6');
    b.box(-1.6, 0.03, 1.72, 0.42, 0.1, 0.55, '#ffffff').box(-1.6, 0.13, 1.74, 0.16, 0.01, 0.34, '#7fa3b0').add(cyl(0.2, 0.16, 0.36, -1.02, 0.21, 2.15), '#2f7fb8').box(-1.02, 0.4, 2.02, 0.12, 0.07, 0.12, '#d8483a');
  },
  dapur: (b) => { b.box(1.62, 0, -0.95, 0.56, 0.8, 1.3, '#c9a878').box(1.62, 0.8, -0.95, 0.62, 0.05, 1.36, '#e9e6df').box(1.62, 0.84, -1.25, 0.36, 0.02, 0.44, '#7f8a90').add(cyl(0.015, 0.015, 0.24, 1.82, 0.97, -1.25, 6), '#c9cfd1').box(1.75, 1.08, -1.25, 0.16, 0.025, 0.025, '#c9cfd1').add(cyl(0.12, 0.1, 0.08, 1.58, 0.9, -0.6), '#f4f1ea').box(1.33, 0.1, -0.65, 0.02, 0.6, 0.5, '#b08d5c').box(1.33, 0.1, -1.25, 0.02, 0.6, 0.5, '#b08d5c'); },
  ac: (b) => { b.box(-1.85, 2.1, -1.3, 0.24, 0.3, 0.95, '#f6f7f6').box(-1.72, 2.12, -1.3, 0.02, 0.05, 0.85, '#9aa4a9').box(-1.725, 2.33, -0.95, 0.01, 0.03, 0.06, '#5fd08a'); },
  token: (b) => { b.box(1.4, 2.08, -2.42, 0.26, 0.36, 0.12, '#f0f1ee').box(1.4, 2.28, -2.35, 0.17, 0.09, 0.02, '#2c3a33'); for (let i = 0; i < 6; i++) b.box(1.34 + (i % 3) * 0.06, 2.13 + Math.floor(i / 3) * 0.06, -2.35, 0.04, 0.04, 0.02, '#7f8a90'); },
  parkir: (b) => { parkedBikeProps(b, 1.15, 3.35); },
  dinding: (b) => { b.box(0, 0, 0, 1.2, 1, 0.1, '#f2c9a8').box(-0.36, 0, 0.06, 0.48, 1, 0.02, '#c9b99c').add(cyl(0.17, 0.15, 0.32, 0.25, 0.16, 0.4), '#f4f1ea').add(cyl(0.155, 0.155, 0.02, 0.25, 0.325, 0.4), '#f2c9a8').box(-0.08, 0.5, 0.12, 0.3, 0.1, 0.1, '#e9b13a').box(-0.08, 0.2, 0.14, 0.03, 0.32, 0.03, '#5b6168'); },
  keramik: (b) => { for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) b.box(i * 0.42 - 0.42, 0, k * 0.42 - 0.42, 0.4, 0.04, 0.4, (i + k) % 2 ? '#f1ece2' : '#d9c9b0'); for (let i = 0; i < 4; i++) b.box(0.42, 0.05 + i * 0.05, -0.42, 0.4, 0.04, 0.4, '#f1ece2', { ry: i * 0.06 }); },
};

const flat = new THREE.MeshLambertMaterial({ vertexColors: true });
function lights(stage: THREE.Scene, warm = 1) {
  stage.add(new THREE.HemisphereLight('#ffffff', '#c7b49a', 1.9));
  const sun = new THREE.DirectionalLight('#fff0d8', 1.7 * warm); sun.position.set(3, 6, 4); stage.add(sun);
}
function shoot(renderer: THREE.WebGLRenderer, object: THREE.Object3D, from: THREE.Vector3, w: number, h: number, fov = 24, fill = 1.02) {
  const stage = new THREE.Scene(); stage.add(object); lights(stage);
  const box = new THREE.Box3().setFromObject(object), mid = box.getCenter(new THREE.Vector3()), cam = new THREE.PerspectiveCamera(fov, w / h, 0.1, 200);
  // Jarak dihitung dari sudut kotak pembatas, supaya bendanya pas memenuhi gambar.
  cam.position.copy(mid).addScaledVector(from.clone().normalize(), 60); cam.lookAt(mid); cam.updateMatrixWorld();
  const inv = cam.matrixWorldInverse.clone().setPosition(0, 0, 0), tan = Math.tan((fov * Math.PI) / 360), p = new THREE.Vector3();
  let far = 0;
  for (let i = 0; i < 8; i++) {
    p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(mid).applyMatrix4(inv);
    far = Math.max(far, p.z + Math.abs(p.y) / tan, p.z + Math.abs(p.x) / tan / (w / h));
  }
  cam.position.copy(mid).addScaledVector(from.clone().normalize(), far * fill); cam.updateMatrixWorld();
  const url = snapshot(renderer, stage, cam, w, h);
  object.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
  return url;
}
const mesh = (fill: Fill) => { const b = new Builder(); fill(b); return b.mesh(flat); };

export const itemPhoto = (r: THREE.WebGLRenderer, id: FacilityId) => shoot(r, mesh(ITEMS[id]), new THREE.Vector3(0.75, 0.62, 1), 200, 160);

/** Isi kamar tanpa tembok depan dan kanan. */
export function roomPhoto(r: THREE.WebGLRenderer, door: Door): string {
  const has = (f: FacilityId) => door.facilities.includes(f);
  return shoot(r, mesh((b) => {
    const wall = has('dinding') ? '#f3d3b4' : '#d8cdb6';
    b.box(0, -0.12, 0.6, 4.2, 0.12, 6.4, has('keramik') ? '#d9cfbf' : '#a9a59c').box(-0.05, 0, -2.56, 4.1, 2.6, 0.12, wall).box(-2.06, 0, 0, 0.12, 2.6, 5, wall);
    if (has('dinding')) b.box(0, 0, -2.49, 4, 0.14, 0.03, '#fffaf0').box(-1.99, 0, 0, 0.03, 0.14, 5, '#fffaf0').box(0.1, 1.45, -2.49, 0.55, 0.42, 0.03, '#8a5a34').box(0.1, 1.49, -2.47, 0.47, 0.34, 0.02, '#8fc4a8');
    else for (const [x, y, w, h] of [[-0.6, 0, 0.9, 0.4], [1.6, 0, 0.5, 0.7], [0.4, 1.9, 0.7, 0.25], [-1.6, 1.1, 0.35, 0.5]]) b.box(x, y, -2.495, w, h, 0.01, '#c4b698');
    if (has('keramik')) for (let i = 0; i < 8; i++) for (let k = 0; k < 10; k++) b.box(-1.75 + i * 0.5, 0, -2.25 + k * 0.5, 0.485, 0.006, 0.485, (i + k) % 2 ? '#f6f2ea' : '#eae2d4');
    else b.box(0.5, 0, 0.8, 1.2, 0.003, 0.02, '#8b877e', { ry: 0.5 }).box(-0.4, 0, -0.3, 0.9, 0.003, 0.02, '#8b877e', { ry: -0.7 });
    b.add(cyl(0.008, 0.008, 0.5, 0.2, 2.45, 0, 5), '#3b3b3b').add(new THREE.SphereGeometry(0.07, 10, 8).translate(0.2, 2.16, 0), '#ffe2a6');
    for (const f of door.facilities) if (f !== 'dinding' && f !== 'keramik') ITEMS[f](b);
  }), new THREE.Vector3(0.82, 0.78, 1), 640, 460, 22, 0.99);
}

/** Bangunan jadi, lengkap dengan pintu dan jendela. */
export function designPhoto(r: THREE.WebGLRenderer, mats: Record<Layer, THREE.Material>, id: DesignId, rooms: number): string {
  const g = finished(mats, id, rooms), [wx, ww] = windowOf(id), look = { lama: ['#7a4326', '#5f3a22'], petak: ['#3f6b57', '#f1ead9'], modern: ['#8a5a35', '#262a30'], susun: ['#2b5a86', '#f4f2ec'], griya: ['#5a3620', '#2a2c2f'] }[id];
  g.add(mesh((b) => {
    b.box(0, -0.08, -1.6, rooms * 4 + 1.6, 0.1, 9.2, '#b79a70').box(0, 0, 0.98, rooms * 4, 0.14, 1.9, '#cbb9a3');
    for (let f = 0; f < (twoFloors(id) ? 2 : 1); f++) for (let i = 0; i < rooms; i++) { const x = (i - (rooms - 1) / 2) * 4, y = f * 3.06; b.box(x, y + 0.14, 0.05, 1.1, 2.18, 0.08, look[1]).box(x, y + 0.14, 0.08, 0.93, 2.08, 0.08, look[0]).box(x + wx, y + 0.95, 0.05, ww, 1.05, 0.08, look[1]).box(x + wx, y + 1.05, 0.08, ww - 0.18, 0.85, 0.06, '#ffd48a'); }
  }));
  return shoot(r, g, new THREE.Vector3(0.62, 0.5, 1), 560, 380, 24, 0.96);
}
