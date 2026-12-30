import * as THREE from 'three';
import type { DesignId } from '../sim/types';
import { Builder, type Collider } from './build';
import { windowOf } from './doors';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { twoFloors } from './layout';
import type { Layer } from './materials';

// Desain kontrakan, dari galian pondasi sampai jadi. Koordinat muka bangunan: x ke samping, z ke depan, tembok depan di z = 0.
const ROOM = 4, DEEP = 5, FLOOR = 3;
/** Bagian yang terlihat selama kemajuan ada di antara `from` dan `to`. */
export interface Part { from: number; to: number; object: THREE.Object3D }
type Mats = Record<Layer, THREE.Material>;

const LOOK: Record<DesignId, { wall: string[]; base: string; post: string }> = {
  lama: { wall: ['#e6d8b8'], base: '#a9785c', post: '#6d472c' },
  petak: { wall: ['#f0ddb6', '#d3e0c3'], base: '#8f5b45', post: '#6d472c' },
  modern: { wall: ['#f3f0ea'], base: '#3c424a', post: '#2c3036' },
  susun: { wall: ['#d6e4ec', '#f4eedd'], base: '#2f5f8a', post: '#f4f2ec' },
  griya: { wall: ['#f5f2ec', '#e7dfd0'], base: '#4b423a', post: '#2a2c2f' },
};
const BRICK = ['#b5573a', '#a84f35', '#c26545', '#9c4a33', '#b86044'];

function pack(mats: Mats, fill: (b: Builder) => void, clean = false): THREE.Group {
  const b = new Builder(), g = new THREE.Group();
  // Bangunan premium terawat: tembok dan besinya tidak memakai material yang lapuk dan berkarat.
  if (clean) { const use = b.use.bind(b); b.use = (l) => use(l === 'plaster' || l === 'metal' ? 'plain' : l); }
  fill(b);
  for (const m of b.meshes(mats).values()) g.add(m);
  return g;
}
const cx = (i: number, rooms: number) => (i - (rooms - 1) / 2) * ROOM;

/** Atap pelana dengan bubungan sejajar deret. `half` memilih satu sisi supaya bisa dipasang bertahap. */
function pitched(b: Builder, L: number, y: number, half: 1 | -1, color: string) {
  const rise = 1.5, run = 3.4, mid = -2.1, len = Math.hypot(run, rise), a = Math.atan2(rise, run);
  b.use('tile').box(0, y + rise / 2 - 0.07, mid + (half * run) / 2, L + 0.8, 0.14, len + 0.12, color, { rx: half * a });
}
const floorsOf = (id: DesignId) => (twoFloors(id) ? 2 : 1);
const roofBase = (floors: number) => (floors === 2 ? 6.12 : FLOOR);

/** Bangunan jadi, tanpa pintu dan jendela karena itu ada di doors.ts. */
export function finished(mats: Mats, id: DesignId, rooms: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < rooms; i++) g.add(plaster(mats, id, rooms, i));
  g.add(floor(mats, rooms), trim(mats, id, rooms));
  for (const r of roof(mats, id, rooms)) g.add(r);
  // Bangunan jadi tidak berubah lagi, jadi digabung per material supaya sedikit draw call.
  const by = new Map<THREE.Material, THREE.Mesh[]>(), out = new THREE.Group();
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) by.set(m.material as THREE.Material, [...(by.get(m.material as THREE.Material) ?? []), m]); });
  for (const [mat, list] of by) {
    const m = new THREE.Mesh(mergeGeometries(list.map((x) => x.geometry))!, mat);
    m.castShadow = list.some((x) => x.castShadow); m.receiveShadow = list.some((x) => x.receiveShadow); m.renderOrder = list[0].renderOrder;
    for (const x of list) x.geometry.dispose();
    out.add(m);
  }
  return out;
}

/** Lantai cor kamar dan teras. */
const floor = (mats: Mats, rooms: number) => pack(mats, (b) => b.use('paving').box(0, 0.02, -DEEP / 2, rooms * ROOM + 0.1, 0.12, DEEP + 0.1, '#a9a59c').use('ceramic').box(0, 0, 0.98, rooms * ROOM, 0.14, 1.9, '#c9b79c'));

function plaster(mats: Mats, id: DesignId, rooms: number, i: number) {
  const k = LOOK[id], floors = floorsOf(id), x = cx(i, rooms);
  return pack(mats, (b) => {
    b.use('plaster');
    for (let f = 0; f < floors; f++) b.box(x, f * 3.06, -DEEP / 2, ROOM + 0.02, FLOOR + (f ? 0.06 : 0), DEEP + 0.04, k.wall[(i + f) % k.wall.length]);
    b.box(x, 0.14, 0.03, ROOM + 0.02, id === 'lama' ? 0.8 : 0.5, 0.04, k.base);
    if (id === 'griya') for (let f = 0; f < 2; f++) {
      const y = f * 3.06 + 0.14;
      b.use('wood'); for (let n = 0; n < 7; n++) b.box(x - 1.74 + n * 0.14, y + 0.5 * (1 - f), 0.07, 0.07, 2.72 - 0.5 * (1 - f), 0.08, '#8f5c33');
      b.use('plaster').box(x + ROOM / 2 - 0.09, y, 0.05, 0.18, 2.86, 0.1, k.base);
    }
    if (id === 'modern') b.box(x + ROOM / 2 - 0.09, 0.14, 0.05, 0.18, 2.86, 0.1, k.base);
  }, id === 'griya');
}

function trim(mats: Mats, id: DesignId, rooms: number) {
  const L = rooms * ROOM, k = LOOK[id];
  return pack(mats, (b) => {
    if (id === 'lama') {
      b.use('concrete').box(0, 0, 1.87, L, 0.142, 0.06, '#8f887c');
      for (let i = 0; i < 4; i++) b.use('wood').box(-L / 2 + 0.4 + (i * (L - 0.8)) / 3, 2.86, 0.65, 0.12, 0.12, 1.7, k.post);
      b.use('metal').box(0, 2.9, 1.28, L + 0.8, 0.1, 0.13, '#9ba1a2').use('plaster');
      for (let i = 0; i <= rooms; i++) { const x = -L / 2 + i * ROOM; b.box(x, 0.14, 0.25, 0.16, 2.86, 0.5, '#c3b495').box(x, 0.14, 1.65, 0.3, 0.75, 0.3, '#bdb5a5').box(x, 0.89, 1.65, 0.36, 0.06, 0.36, '#a19a8c'); }
      // Meteran, sandal, sapu lidi, ember, galon, dan tabung gas di sepanjang teras
      b.use('plain');
      const cyl = (x: number, y: number, z: number, r0: number, r1: number, h: number, c: string) => b.add(new THREE.CylinderGeometry(r0, r1, h, 12).translate(x, y + h / 2, z), c);
      for (let i = 0; i < rooms; i++) {
        const x = cx(i, rooms);
        b.box(x + 0.78, 1.75, 0.07, 0.24, 0.32, 0.12, '#d9dde0').box(x + 0.78, 1.93, 0.14, 0.16, 0.1, 0.02, '#2c3a33').box(x + 0.78, 2.07, 0.05, 0.04, 0.9, 0.04, '#8c9094');
        for (const [z, dx, ry] of [[0.55, 0.35, 0.2], [0.62, 0.52, 0.5]]) b.box(x + dx, 0.143, z, 0.09, 0.025, 0.24, ['#2f4a68', '#7a3b2c', '#3d3d3d'][i % 3], { ry });
        b.box(x - 1.72, 0.3, 0.12, 0.03, 1.1, 0.03, '#8a5a34', { rz: 0.08 }).add(new THREE.ConeGeometry(0.1, 0.4, 7).translate(x - 1.76, 0.34, 0.14), '#a58a55');
      }
      cyl(-5.4, 0.14, 0.25, 0.15, 0.13, 0.27, '#3f7fa3'); cyl(3.3, 0.14, 0.3, 0.135, 0.135, 0.34, '#9fc0cf'); cyl(3.3, 0.48, 0.28, 0.04, 0.06, 0.08, '#4d8fb0'); cyl(2.9, 0.14, 0.28, 0.14, 0.14, 0.26, '#5d8f4a'); cyl(2.9, 0.4, 0.28, 0.05, 0.05, 0.08, '#8d9296');
    } else if (id === 'petak') {
      b.use('wood');
      for (let i = 0; i <= rooms; i++) { const x = -L / 2 + i * ROOM + (i === 0 ? 0.12 : i === rooms ? -0.12 : 0); b.box(x, 0.14, 1.55, 0.14, 2.3, 0.14, k.post).box(x, 2.34, 0.75, 0.1, 0.12, 1.7, k.post); }
      b.box(0, 2.38, 1.55, L, 0.12, 0.12, k.post);
      // Pagar teras rendah di antara kamar
      for (let i = 1; i < rooms; i++) b.use('plaster').box(-L / 2 + i * ROOM, 0.14, 0.8, 0.12, 0.75, 1.5, '#cdbd9f');
    } else if (id === 'modern') {
      for (let i = 0; i < rooms; i++) {
        const x = cx(i, rooms);
        b.use('wood'); for (let n = 0; n < 7; n++) b.box(x - 1.72 + n * 0.14, 0.64, 0.07, 0.07, 2.3, 0.08, '#a8713f');
        b.use('plaster').box(x + 1.2, 0.14, 0.42, 1.2, 0.36, 0.36, k.base).use('foliage');
        for (let n = 0; n < 6; n++) b.add(new THREE.IcosahedronGeometry(0.17, 0).translate(x + 0.75 + n * 0.18, 0.6 + (n % 2) * 0.06, 0.42), ['#4a8534', '#63a043', '#3a702b'][n % 3]);
      }
      for (const s of [-1, 1]) b.use('metal').box(s * (L / 2 - 0.1), 0.14, 1.6, 0.1, 2.6, 0.1, k.post);
    } else {
      // Selasar lantai atas, pagar, tiang, dan tangga luar
      b.use('plaster').box(0, 2.98, 0.66, L, 0.2, 1.34, '#dcdcd4');
      for (let i = 0; i <= rooms; i++) { const x = -L / 2 + i * ROOM + (i === 0 ? 0.1 : i === rooms ? -0.1 : 0); b.use('metal').box(x, 0.14, 1.25, 0.12, 5.7, 0.12, k.post); }
      const stairX = L / 2 - 4.4;
      for (const [x0, x1] of [[-L / 2, stairX - 0.05], [stairX + 0.95, L / 2]]) {
        if (x1 - x0 < 0.3) continue;
        if (id === 'griya') {
          // Balkon kaca dengan pegangan gelap dan kotak tanaman di ujungnya
          b.box((x0 + x1) / 2, 4.08, 1.27, x1 - x0, 0.06, 0.08, k.post).box((x0 + x1) / 2, 3.24, 1.27, x1 - x0 - 0.1, 0.78, 0.02, '#b9dadd');
          for (let x = x0 + 0.05; x <= x1; x += (x1 - x0 - 0.1) / Math.max(1, Math.round((x1 - x0) / 1.4))) b.box(x, 3.18, 1.27, 0.05, 0.92, 0.05, k.post);
          const w = Math.min(2.2, x1 - x0 - 0.3), mid = (x0 + x1) / 2;
          b.use('plaster').box(mid, 3.18, 1.05, w, 0.3, 0.28, k.base).use('foliage');
          for (let n = 0; n * 0.19 < w - 0.2; n++) b.add(new THREE.IcosahedronGeometry(0.17, 0).translate(mid - w / 2 + 0.16 + n * 0.19, 3.56 + (n % 2) * 0.06, 1.05 + (n % 3) * 0.03), ['#4a8534', '#6aa845', '#b8456f', '#3a702b'][n % 4]);
          b.use('metal');
        } else {
          for (const y of [3.5, 3.8, 4.1]) b.box((x0 + x1) / 2, y, 1.27, x1 - x0, 0.05, 0.05, k.base);
          for (let x = x0 + 0.1; x < x1; x += 0.42) b.box(x, 3.18, 1.27, 0.04, 0.95, 0.04, k.base);
        }
      }
      b.use('plaster').box(stairX + 0.45, 2.98, 1.8, 0.95, 0.2, 0.95, '#dcdcd4');
      for (let n = 0; n < 15; n++) b.box(stairX + 1.05 + n * 0.225, 2.78 - n * 0.2, 1.8, 0.26, 0.16, 0.9, '#c8c6bd');
      const run = Math.hypot(3.2, 2.86), tilt = -Math.atan2(2.86, 3.2);
      b.use('metal').box(stairX + 2.55, 1.35, 2.23, run, 0.16, 0.06, k.base, { rz: tilt }).box(stairX + 2.55, 2.4, 2.23, run, 0.05, 0.05, k.base, { rz: tilt });
      for (let n = 0; n < 8; n++) b.box(stairX + 1.1 + n * 0.44, 2.95 - n * 0.393, 2.23, 0.035, 0.95, 0.035, k.base);
      // Lampu kecil di plafon selasar
      if (id === 'griya') { b.use('glow'); for (let i = 0; i < rooms; i++) for (const y of [2.95, 6.0]) b.add(new THREE.SphereGeometry(0.06, 8, 6).translate(cx(i, rooms) + 0.7, y, 0.75), '#ffffff'); b.use('metal'); }
      b.box(stairX + 0.02, 3.18, 1.8, 0.05, 0.95, 0.95, k.base).box(stairX + 0.45, 4.1, 2.25, 0.95, 0.05, 0.05, k.base);
    }
  }, id === 'griya');
}

/** Penutup atap, dua tahap. */
function roof(mats: Mats, id: DesignId, rooms: number): THREE.Group[] {
  const L = rooms * ROOM;
  if (id === 'petak' || id === 'lama') return [-1, 1].map((h) => pack(mats, (b) => {
    pitched(b, L, FLOOR, h as 1 | -1, id === 'lama' ? '#a5583c' : '#b1492d');
    if (h > 0) {
      b.use('tile').box(0, FLOOR + 1.46, -2.1, L + 0.8, 0.14, 0.3, '#9c3f27').use('plaster');
      for (const s of [-1, 1]) {
        const t = new THREE.BufferGeometry(), x = s * (L / 2 - 0.02), p = [[x, FLOOR, -5.02], [x, FLOOR, 0.05], [x, FLOOR + 1.35, -2.1]];
        t.setAttribute('position', new THREE.Float32BufferAttribute((s > 0 ? [p[1], p[0], p[2]] : [p[0], p[1], p[2]]).flat(), 3)); t.computeVertexNormals();
        b.add(t, LOOK[id].wall[0]);
      }
    }
  }));
  if (id === 'modern') return [pack(mats, (b) => b.use('plaster').box(0, FLOOR, -DEEP / 2 + 0.05, L + 0.3, 0.22, DEEP + 0.35, '#d9d6cf')), pack(mats, (b) => {
    b.use('plaster').box(0, FLOOR - 0.3, 0.95, L + 0.3, 0.16, 1.9, '#3c424a').box(0, FLOOR + 0.22, 0.12, L + 0.3, 0.45, 0.16, '#3c424a').box(0, FLOOR + 0.22, -DEEP - 0.02, L + 0.3, 0.45, 0.16, '#3c424a');
    for (const s of [-1, 1]) b.box(s * (L / 2 + 0.07), FLOOR + 0.22, -DEEP / 2 + 0.05, 0.16, 0.45, DEEP + 0.3, '#3c424a');
    b.add(new THREE.CylinderGeometry(0.42, 0.45, 0.95, 12).translate(-L / 2 + 0.9, FLOOR + 0.72, -4.1), '#e27a2c');
  })];
  if (id === 'griya') return [pack(mats, (b) => b.use('plaster').box(0, 6.12, -1.75, L + 0.3, 0.24, 6.7, '#e2ddd2'), true), pack(mats, (b) => {
    // Dak beton dengan lis gelap, taman atap, dan pemanas air tenaga surya
    b.use('plaster').box(0, 6.34, 1.52, L + 0.34, 0.42, 0.16, '#3a3c3f').box(0, 6.34, -DEEP - 0.02, L + 0.34, 0.42, 0.16, '#3a3c3f');
    for (const s of [-1, 1]) b.box(s * (L / 2 + 0.09), 6.34, -1.75, 0.16, 0.42, 6.6, '#3a3c3f');
    b.box(0, 6.36, 0.95, L - 0.6, 0.34, 0.5, '#6b5a48').use('foliage');
    for (let n = 0; n * 0.3 < L - 0.9; n++) b.add(new THREE.IcosahedronGeometry(0.24, 0).scale(1, 0.9 + (n % 3) * 0.25, 1).translate(-L / 2 + 0.5 + n * 0.3, 6.84 + (n % 2) * 0.07, 0.95), ['#4a8534', '#639f43', '#3a702b', '#7fae4a'][n % 4]);
    b.use('metal').box(L / 2 - 2.2, 6.75, -2.6, 2.1, 0.07, 1.3, '#22303d', { rx: 0.32 }).add(new THREE.CylinderGeometry(0.21, 0.21, 2.1, 12).rotateZ(Math.PI / 2).translate(L / 2 - 2.2, 7.12, -3.3), '#c9ced1');
    b.use('plaster').add(new THREE.CylinderGeometry(0.42, 0.45, 0.95, 12).translate(-L / 2 + 0.9, 6.84, -4.1), '#4a5560');
  }, true)];
  const slope = 0.13;
  return [0, 1].map((h) => pack(mats, (b) => {
    b.use('metal').box(-L / 4 + (h * L) / 2, 6.45, -1.85, L / 2 + 0.3, 0.09, 7.1, '#8fa3ad', { rx: slope });
    if (h) b.use('plaster').box(0, 6.1, 0.0, L, 0.32, 0.1, LOOK.susun.base).box(0, 6.1, -DEEP, L, 0.75, 0.1, LOOK.susun.wall[0]).add(new THREE.CylinderGeometry(0.42, 0.45, 0.95, 12).translate(L / 2 - 0.9, 7.35, -4.1), '#2467b3');
  }));
}

/** Semua tahap pembangunan. Dengan `was`, bangunan lama tetap berdiri dan dihuni selama direnovasi. */
export function construction(mats: Mats, id: DesignId, rooms: number, was?: DesignId): Part[] {
  const L = rooms * ROOM, floors = floorsOf(id), had = was ? floorsOf(was) : 0, out: Part[] = [], END = 9;
  const add = (from: number, to: number, fill: (b: Builder) => void, turn?: number) => { const object = pack(mats, fill); if (turn) object.rotation.y = turn; out.push({ from, to, object }); };
  const lines = (b: Builder, y: number, h: number, w: number, color: string) => {
    b.box(0, y, 0, L + w, h, w, color).box(0, y, -DEEP, L + w, h, w, color);
    for (let i = 0; i <= rooms; i++) b.box(-L / 2 + i * ROOM, y, -DEEP / 2, w, h, DEEP, color);
  };
  if (was) {
    // Atap lama baru dibuka saat penggantinya siap, dan celahnya ditutup terpal.
    const open = floors > had ? [0.3, 0.38] : [0.57, 0.66], y = roofBase(had);
    for (let i = 0; i < rooms; i++) out.push({ from: 0, to: 0.8 + (i * 0.1) / rooms, object: plaster(mats, was, rooms, i) });
    out.push({ from: 0, to: 0.92, object: trim(mats, was, rooms) });
    for (const object of roof(mats, was, rooms)) out.push({ from: 0, to: open[0], object });
    add(open[0], open[1], (b) => b.use('plain').box(0, y + 0.06, -DEEP / 2 + 0.3, L + 0.5, 0.05, DEEP + 1.3, '#2f79c0', { rx: 0.03 }));
    add(0.08, 0.95, (b) => { b.use('plain'); for (let i = 0; i < 7; i++) b.box(-L / 2 + 0.5 + (i * (L - 1)) / 6, 0.95, 2.02, 0.05, 0.12, 0.012, i % 2 ? '#f2efe8' : '#d8a52a'); b.box(0, 1.02, 2.02, L - 0.6, 0.012, 0.012, '#d8a52a'); });
  }
  // Pondasi: galian, batu kali, lalu lantai cor
  if (!was) add(0, 0.13, (b) => {
    b.use('soil'); lines(b, 0.05, 0.03, 0.6, '#5f4630');
    for (let i = 0; i < 9; i++) b.add(new THREE.IcosahedronGeometry(0.4 + (i % 3) * 0.12, 1).scale(1, 0.45, 1).translate(-L / 2 + 0.6 + (i * (L - 1)) / 8, 0.08, 0.95 + (i % 2) * 0.3), '#7b5c3e');
    b.use('plain');
    for (const x of [-L / 2 - 0.3, L / 2 + 0.3]) for (const z of [0.4, -DEEP - 0.3]) b.box(x, 0, z, 0.06, 0.6, 0.06, '#8a6a48');
    b.box(0, 0.5, 0.4, L + 0.6, 0.012, 0.012, '#f3f0e6').box(0, 0.5, -DEEP - 0.3, L + 0.6, 0.012, 0.012, '#f3f0e6');
  });
  if (!was) add(0.06, END, (b) => {
    b.use('plaster');
    const stone = (x: number, z: number, n: number) => b.add(new THREE.IcosahedronGeometry(0.17 + (n % 4) * 0.02, 0).rotateY(n).scale(1.1, 0.7, 1.1).translate(x, 0.12, z), ['#8b8780', '#77736c', '#9a958c'][n % 3]);
    let n = 0;
    for (const z of [0, -DEEP]) for (let x = -L / 2; x <= L / 2; x += 0.32) stone(x, z, n++);
    for (let i = 0; i <= rooms; i++) for (let z = -DEEP + 0.3; z < 0; z += 0.32) stone(-L / 2 + i * ROOM, z, n++);
  });
  out.push({ from: was ? 0 : 0.13, to: END, object: floor(mats, rooms) });

  // Dinding bata per setengah meter. Lubang pintu dan jendela dibiarkan terbuka.
  const [wx, ww] = windowOf(id), courses = 6 * floors, base0 = 6 * had, step = (0.55 - 0.18) / Math.max(6, courses - base0);
  for (let c = base0; c < courses; c++) {
    const f = Math.floor(c / 6), base = f * 3.06 + 0.02;
    add(0.18 + (c - base0) * step + (was ? 0.15 : 0), END, (b) => {
      b.use('plain');
      if (c === 6) b.use('plaster').box(0, 2.98, -DEEP / 2 + 0.6, L + 0.1, 0.12, DEEP + 1.35, '#b7b3a8').use('plain');
      for (let r = 0; r < 2; r++) {
        const y = base + (c % 6) * 0.5 + r * 0.25, shift = ((c * 2 + r) % 2) * 0.25;
        const brick = (x: number, z: number, along: boolean, k: number) => b.box(x, y, z, along ? 0.47 : 0.16, 0.225, along ? 0.16 : 0.47, BRICK[(k * 7 + c * 3 + r) % 5]);
        let k = 0;
        for (let x = -L / 2 + 0.25 - shift; x <= L / 2 - 0.2; x += 0.5) {
          const local = ((x + L / 2) % ROOM + ROOM) % ROOM - ROOM / 2, h = y - f * 3.06;
          const open = (Math.abs(local) < 0.6 && h < 2.1) || (Math.abs(local - wx) < ww / 2 + 0.15 && h > 0.85 && h < 1.95);
          if (!open) brick(Math.max(x, -L / 2 + 0.24), -0.08, true, k);
          brick(Math.max(x, -L / 2 + 0.24), -DEEP + 0.08, true, ++k);
        }
        for (let i = 0; i <= rooms; i++) for (let z = -DEEP + 0.4 + shift; z < -0.2; z += 0.5) brick(-L / 2 + i * ROOM + (i === 0 ? 0.08 : i === rooms ? -0.08 : 0), z, false, ++k);
      }
      // Kolom beton sedikit lebih tinggi dari bata
      for (let i = 0; i <= rooms; i++) for (const z of [-0.08, -DEEP + 0.08]) b.use('plaster').box(-L / 2 + i * ROOM, base + (c % 6) * 0.5, z, 0.22, 0.5, 0.22, '#a5a198');
      if (c % 6 < 5) for (let i = 0; i <= rooms; i++) b.use('plain').box(-L / 2 + i * ROOM, base + (c % 6) * 0.5 + 0.5, -0.08, 0.03, 0.18, 0.03, '#6d5a4c');
    });
  }
  // Steger bambu di depan
  for (let f = 0; f < floors; f++) add(was ? 0.1 + f * 0.24 : 0.18 + (f * 6 + 3) * step, 0.9 - f * 0.05, (b) => {
    const y = f * 3.06, z = 1.0;
    b.use('wood');
    for (let x = -L / 2 + 0.2; x <= L / 2; x += (L - 0.4) / (rooms * 2)) for (const dz of [0, 0.75]) b.add(new THREE.CylinderGeometry(0.04, 0.045, 3.1, 6).translate(x, y + 1.55, z + dz), '#c2a05a');
    for (const h of [1.45, 2.7]) for (const dz of [0, 0.75]) b.add(new THREE.CylinderGeometry(0.035, 0.035, L, 6).rotateZ(Math.PI / 2).translate(0, y + h, z + dz), '#b8954f');
    b.box(0, y + 1.5, z + 0.37, L - 0.3, 0.05, 0.7, '#a98350');
  });

  // Atap: rangka lalu penutup
  const top = roofBase(floors);
  add(0.57, 0.93, (b) => {
    b.use('wood');
    if (id === 'petak') for (let x = -L / 2 + 0.1; x <= L / 2; x += 0.95) { const a = Math.atan2(1.5, 3.4), len = Math.hypot(3.4, 1.5); for (const h of [-1, 1]) b.box(x, FLOOR + 0.66, -2.1 + h * 1.7, 0.08, 0.1, len, '#b58450', { rx: h * a }); }
    else for (let x = -L / 2 + 0.1; x <= L / 2; x += 0.8) b.box(x, top - 0.02, -DEEP / 2 + 0.4, 0.08, 0.14, DEEP + 1.2, '#b58450', { rx: id === 'susun' ? 0.1 : 0 });
    if (id === 'petak') for (const d of [-3.1, -1.7, 1.7, 3.1]) b.box(0, FLOOR + 1.5 - Math.abs(d) * 0.44, -2.1 + d, L + 0.5, 0.06, 0.08, '#c69a63');
    else for (const z of [-4.6, -2.4, -0.4]) b.box(0, top + 0.12, z, L + 0.2, 0.06, 0.08, '#c69a63');
  });
  roof(mats, id, rooms).forEach((object, i) => out.push({ from: 0.65 + i * 0.07, to: END, object }));
  // Finishing: diplester dan dicat kamar demi kamar
  for (let i = 0; i < rooms; i++) out.push({ from: 0.8 + (i * 0.1) / rooms, to: END, object: plaster(mats, id, rooms, i) });
  out.push({ from: 0.92, to: END, object: trim(mats, id, rooms) });
  return out;
}

/** Tembok untuk tabrakan, dalam koordinat muka bangunan: [x, z, lebar, dalam, tinggi]. */
export function solids(id: DesignId, rooms: number, done: boolean): [number, number, number, number, number][] {
  const L = rooms * ROOM, list: [number, number, number, number, number][] = [[0, -DEEP / 2, L + 0.1, DEEP + 0.1, twoFloors(id) ? 6.2 : 3]];
  if (!done) return list;
  if (id === 'lama') { for (let i = 0; i <= rooms; i++) { const x = -L / 2 + i * ROOM; list.push([x, 0.25, 0.16, 0.5, 3], [x, 1.65, 0.3, 0.3, 1]); } list.push([-5.4, 0.25, 0.28, 0.28, 0.5], [3.1, 0.29, 0.66, 0.28, 0.6]); }
  else if (twoFloors(id)) list.push([L / 2 - 2.2, 1.8, 4.3, 0.95, 3]);
  else for (let i = 0; i <= rooms; i++) if (id === 'petak' || i === 0 || i === rooms) list.push([-L / 2 + i * ROOM, 1.55, 0.16, 0.16, 2.4]);
  return list;
}
export const toWorld = (f: { fx: number; fz: number; ry: number }, [x, z, w, d, h]: [number, number, number, number, number]): Collider => {
  const s = Math.sin(f.ry), c = Math.cos(f.ry), px = f.fx + s * z + c * x, pz = f.fz + c * z - s * x, side = Math.abs(s) > 0.5;
  const hw = (side ? d : w) / 2, hd = (side ? w : d) / 2;
  return { x0: px - hw, x1: px + hw, z0: pz - hd, z1: pz + hd, h };
};
