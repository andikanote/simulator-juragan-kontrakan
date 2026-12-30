import * as THREE from 'three';
import type { DesignId } from '../sim/types';
import { Builder, type Collider } from './build';
import { windowOf } from './doors';
import type { Layer } from './materials';

// Tiga desain kontrakan, dari galian pondasi sampai jadi. Koordinat muka bangunan: x ke samping, z ke depan, tembok depan di z = 0.
const ROOM = 4, DEEP = 5, FLOOR = 3;
/** Bagian yang terlihat selama kemajuan ada di antara `from` dan `to`. */
export interface Part { from: number; to: number; object: THREE.Object3D }
type Mats = Record<Layer, THREE.Material>;

const LOOK: Record<DesignId, { wall: string[]; base: string; post: string }> = {
  petak: { wall: ['#f0ddb6', '#d3e0c3'], base: '#8f5b45', post: '#6d472c' },
  modern: { wall: ['#f3f0ea'], base: '#3c424a', post: '#2c3036' },
  susun: { wall: ['#d6e4ec', '#f4eedd'], base: '#2f5f8a', post: '#f4f2ec' },
};
const BRICK = ['#b5573a', '#a84f35', '#c26545', '#9c4a33', '#b86044'];

function pack(mats: Mats, fill: (b: Builder) => void): THREE.Group {
  const b = new Builder(), g = new THREE.Group();
  fill(b);
  for (const m of b.meshes(mats).values()) g.add(m);
  return g;
}
const cx = (i: number, rooms: number) => (i - (rooms - 1) / 2) * ROOM;

/** Atap pelana dengan bubungan sejajar deret. `half` memilih satu sisi supaya bisa dipasang bertahap. */
function pitched(b: Builder, L: number, y: number, half: 1 | -1) {
  const rise = 1.5, run = 3.4, mid = -2.1, len = Math.hypot(run, rise), a = Math.atan2(rise, run);
  b.use('tile').box(0, y + rise / 2 - 0.07, mid + (half * run) / 2, L + 0.8, 0.14, len + 0.12, '#b1492d', { rx: half * a });
}
const roofBase = (floors: number) => (floors === 2 ? 6.12 : FLOOR);

/** Bangunan jadi, tanpa pintu dan jendela karena itu ada di doors.ts. */
export function finished(mats: Mats, id: DesignId, rooms: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < rooms; i++) g.add(plaster(mats, id, rooms, i));
  g.add(trim(mats, id, rooms));
  for (const r of roof(mats, id, rooms)) g.add(r);
  return g;
}

function plaster(mats: Mats, id: DesignId, rooms: number, i: number) {
  const k = LOOK[id], floors = id === 'susun' ? 2 : 1, x = cx(i, rooms);
  return pack(mats, (b) => {
    b.use('plaster');
    for (let f = 0; f < floors; f++) b.box(x, f * 3.06, -DEEP / 2, ROOM + 0.02, FLOOR + (f ? 0.06 : 0), DEEP + 0.04, k.wall[(i + f) % k.wall.length]);
    b.box(x, 0.14, 0.03, ROOM + 0.02, 0.5, 0.04, k.base);
    if (id === 'modern') b.box(x + ROOM / 2 - 0.09, 0.14, 0.05, 0.18, 2.86, 0.1, k.base);
  });
}

function trim(mats: Mats, id: DesignId, rooms: number) {
  const L = rooms * ROOM, k = LOOK[id];
  return pack(mats, (b) => {
    if (id === 'petak') {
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
        for (const y of [3.5, 3.8, 4.1]) b.box((x0 + x1) / 2, y, 1.27, x1 - x0, 0.05, 0.05, k.base);
        for (let x = x0 + 0.1; x < x1; x += 0.42) b.box(x, 3.18, 1.27, 0.04, 0.95, 0.04, k.base);
      }
      b.use('plaster').box(stairX + 0.45, 2.98, 1.8, 0.95, 0.2, 0.95, '#dcdcd4');
      for (let n = 0; n < 15; n++) b.box(stairX + 1.05 + n * 0.225, 2.78 - n * 0.2, 1.8, 0.26, 0.16, 0.9, '#c8c6bd');
      const run = Math.hypot(3.2, 2.86), tilt = -Math.atan2(2.86, 3.2);
      b.use('metal').box(stairX + 2.55, 1.35, 2.23, run, 0.16, 0.06, k.base, { rz: tilt }).box(stairX + 2.55, 2.4, 2.23, run, 0.05, 0.05, k.base, { rz: tilt });
      for (let n = 0; n < 8; n++) b.box(stairX + 1.1 + n * 0.44, 2.95 - n * 0.393, 2.23, 0.035, 0.95, 0.035, k.base);
      b.box(stairX + 0.02, 3.18, 1.8, 0.05, 0.95, 0.95, k.base).box(stairX + 0.45, 4.1, 2.25, 0.95, 0.05, 0.05, k.base);
    }
  });
}

/** Penutup atap, dua tahap. */
function roof(mats: Mats, id: DesignId, rooms: number): THREE.Group[] {
  const L = rooms * ROOM;
  if (id === 'petak') return [-1, 1].map((h) => pack(mats, (b) => {
    pitched(b, L, FLOOR, h as 1 | -1);
    if (h > 0) {
      b.use('tile').box(0, FLOOR + 1.46, -2.1, L + 0.8, 0.14, 0.3, '#9c3f27').use('plaster');
      for (const s of [-1, 1]) {
        const t = new THREE.BufferGeometry(), x = s * (L / 2 - 0.02), p = [[x, FLOOR, -5.02], [x, FLOOR, 0.05], [x, FLOOR + 1.35, -2.1]];
        t.setAttribute('position', new THREE.Float32BufferAttribute((s > 0 ? [p[1], p[0], p[2]] : [p[0], p[1], p[2]]).flat(), 3)); t.computeVertexNormals();
        b.add(t, LOOK.petak.wall[0]);
      }
    }
  }));
  if (id === 'modern') return [pack(mats, (b) => b.use('plaster').box(0, FLOOR, -DEEP / 2 + 0.05, L + 0.3, 0.22, DEEP + 0.35, '#d9d6cf')), pack(mats, (b) => {
    b.use('plaster').box(0, FLOOR - 0.3, 0.95, L + 0.3, 0.16, 1.9, '#3c424a').box(0, FLOOR + 0.22, 0.12, L + 0.3, 0.45, 0.16, '#3c424a').box(0, FLOOR + 0.22, -DEEP - 0.02, L + 0.3, 0.45, 0.16, '#3c424a');
    for (const s of [-1, 1]) b.box(s * (L / 2 + 0.07), FLOOR + 0.22, -DEEP / 2 + 0.05, 0.16, 0.45, DEEP + 0.3, '#3c424a');
    b.add(new THREE.CylinderGeometry(0.42, 0.45, 0.95, 12).translate(-L / 2 + 0.9, FLOOR + 0.72, -4.1), '#e27a2c');
  })];
  const slope = 0.13;
  return [0, 1].map((h) => pack(mats, (b) => {
    b.use('metal').box(-L / 4 + (h * L) / 2, 6.45, -1.85, L / 2 + 0.3, 0.09, 7.1, '#8fa3ad', { rx: slope });
    if (h) b.use('plaster').box(0, 6.1, 0.0, L, 0.32, 0.1, LOOK.susun.base).box(0, 6.1, -DEEP, L, 0.75, 0.1, LOOK.susun.wall[0]).add(new THREE.CylinderGeometry(0.42, 0.45, 0.95, 12).translate(L / 2 - 0.9, 7.35, -4.1), '#2467b3');
  }));
}

/** Semua tahap pembangunan. */
export function construction(mats: Mats, id: DesignId, rooms: number): Part[] {
  const L = rooms * ROOM, floors = id === 'susun' ? 2 : 1, out: Part[] = [], END = 9;
  const add = (from: number, to: number, fill: (b: Builder) => void, turn?: number) => { const object = pack(mats, fill); if (turn) object.rotation.y = turn; out.push({ from, to, object }); };
  const lines = (b: Builder, y: number, h: number, w: number, color: string) => {
    b.box(0, y, 0, L + w, h, w, color).box(0, y, -DEEP, L + w, h, w, color);
    for (let i = 0; i <= rooms; i++) b.box(-L / 2 + i * ROOM, y, -DEEP / 2, w, h, DEEP, color);
  };
  // Pondasi: galian, batu kali, lalu lantai cor
  add(0, 0.13, (b) => {
    b.use('soil'); lines(b, 0.05, 0.03, 0.6, '#5f4630');
    for (let i = 0; i < 9; i++) b.add(new THREE.IcosahedronGeometry(0.4 + (i % 3) * 0.12, 1).scale(1, 0.45, 1).translate(-L / 2 + 0.6 + (i * (L - 1)) / 8, 0.08, 0.95 + (i % 2) * 0.3), '#7b5c3e');
    b.use('plain');
    for (const x of [-L / 2 - 0.3, L / 2 + 0.3]) for (const z of [0.4, -DEEP - 0.3]) b.box(x, 0, z, 0.06, 0.6, 0.06, '#8a6a48');
    b.box(0, 0.5, 0.4, L + 0.6, 0.012, 0.012, '#f3f0e6').box(0, 0.5, -DEEP - 0.3, L + 0.6, 0.012, 0.012, '#f3f0e6');
  });
  add(0.06, END, (b) => {
    b.use('plaster');
    const stone = (x: number, z: number, n: number) => b.add(new THREE.IcosahedronGeometry(0.17 + (n % 4) * 0.02, 0).rotateY(n).scale(1.1, 0.7, 1.1).translate(x, 0.12, z), ['#8b8780', '#77736c', '#9a958c'][n % 3]);
    let n = 0;
    for (const z of [0, -DEEP]) for (let x = -L / 2; x <= L / 2; x += 0.32) stone(x, z, n++);
    for (let i = 0; i <= rooms; i++) for (let z = -DEEP + 0.3; z < 0; z += 0.32) stone(-L / 2 + i * ROOM, z, n++);
  });
  add(0.13, END, (b) => b.use('paving').box(0, 0.02, -DEEP / 2, L + 0.1, 0.12, DEEP + 0.1, '#a9a59c').box(0, 0, 0.98, L, 0.14, 1.9, '#b9b2a4'));

  // Dinding bata per setengah meter. Lubang pintu dan jendela dibiarkan terbuka.
  const [wx, ww] = windowOf(id), courses = 6 * floors, step = (0.55 - 0.18) / courses;
  for (let c = 0; c < courses; c++) {
    const f = Math.floor(c / 6), base = f * 3.06 + 0.02;
    add(0.18 + c * step, END, (b) => {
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
  for (let f = 0; f < floors; f++) add(0.18 + (f * 6 + 3) * step, 0.9 - f * 0.05, (b) => {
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
  const L = rooms * ROOM, list: [number, number, number, number, number][] = [[0, -DEEP / 2, L + 0.1, DEEP + 0.1, id === 'susun' ? 6.2 : 3]];
  if (!done) return list;
  if (id === 'susun') list.push([L / 2 - 2.2, 1.8, 4.3, 0.95, 3]);
  else for (let i = 0; i <= rooms; i++) if (id === 'petak' || i === 0 || i === rooms) list.push([-L / 2 + i * ROOM, 1.55, 0.16, 0.16, 2.4]);
  return list;
}
export const toWorld = (f: { fx: number; fz: number; ry: number }, [x, z, w, d, h]: [number, number, number, number, number]): Collider => {
  const s = Math.sin(f.ry), c = Math.cos(f.ry), px = f.fx + s * z + c * x, pz = f.fz + c * z - s * x, side = Math.abs(s) > 0.5;
  const hw = (side ? d : w) / 2, hd = (side ? w : d) / 2;
  return { x0: px - hw, x1: px + hw, z0: pz - hd, z1: pz + hd, h };
};
