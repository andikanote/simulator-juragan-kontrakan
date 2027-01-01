import { salatClips, salatFrame } from './gerak-salat';
import { JAM, TITIR, sip } from './ketuk.ts';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { EYE, Face, LID, LIPS, SHAPES, addShapes, fromFrame, nameShapes } from './face.ts';

export { handToChin, plantFeet, reachHand, touch } from './ik.ts';

// Satu badan dasar untuk semua karakter. Depan = +z, kiri karakter = +x, satuan meter.
// Semua tulang punya rotasi nol saat diam, jadi pose cukup ditulis sebagai sudut Euler.
type Vec = [number, number, number];
const FINGERS = ['telunjuk', 'tengah', 'manis'] as const;

/** [nama, induk, posisi dunia]. Tepat 35 tulang. */
export const BONES: [string, string | null, Vec][] = [
  ['root', null, [0, 0, 0]], ['hip', 'root', [0, 0.86, 0]], ['chest', 'hip', [0, 1.06, 0]], ['neck', 'chest', [0, 1.36, 0]], ['head', 'neck', [0, 1.43, 0]],
];
for (const [s, k] of [['L', 1], ['R', -1]] as const) {
  BONES.push(
    [`bahu_${s}`, 'chest', [0.07 * k, 1.31, 0]], [`lengan_atas_${s}`, `bahu_${s}`, [0.215 * k, 1.29, 0]],
    [`lengan_bawah_${s}`, `lengan_atas_${s}`, [0.235 * k, 1.03, 0]], [`tangan_${s}`, `lengan_bawah_${s}`, [0.245 * k, 0.8, 0]],
    [`jempol_1_${s}`, `tangan_${s}`, [0.238 * k, 0.775, 0.035]], [`jempol_2_${s}`, `jempol_1_${s}`, [0.236 * k, 0.735, 0.058]],
  );
  FINGERS.forEach((f, i) => BONES.push([`${f}_1_${s}`, `tangan_${s}`, [0.247 * k, 0.715, 0.028 - i * 0.028]], [`${f}_2_${s}`, `${f}_1_${s}`, [0.247 * k, 0.675, 0.028 - i * 0.028]]));
  BONES.push([`paha_${s}`, 'hip', [0.095 * k, 0.84, 0]], [`betis_${s}`, `paha_${s}`, [0.1 * k, 0.47, 0]], [`kaki_${s}`, `betis_${s}`, [0.1 * k, 0.09, 0]]);
}
const INDEX = new Map(BONES.map(([n], i) => [n, i]));
const AT = new Map(BONES.map(([n, , p]) => [n, p]));

export interface Look {
  skin: string; shirt: string; collar: string; hair: string; bottom: string; bottom2?: string; shoes: string;
  sandal?: boolean; sarung?: boolean; peci?: boolean; kumis?: boolean; hijab?: string; long?: boolean; helm?: string; rompi?: string; belly?: number; scale?: number;
}
export const PAK_JUNED: Look = {
  skin: '#a8714d', shirt: '#3c7a52', collar: '#e4dcc8', hair: '#26201d', bottom: '#5b3a5e', bottom2: '#c29a50', shoes: '#4a3324', sandal: true, sarung: true, peci: true, kumis: true, belly: 0.05,
};
export const TENANTS: { male: Look[]; female: Look[] } = {
  male: [
    { skin: '#b0744d', shirt: '#4d7fb8', collar: '#e8eef5', hair: '#1f1a18', bottom: '#2c3543', shoes: '#e9e4da' },
    { skin: '#c48a60', shirt: '#d9853f', collar: '#f7dfb8', hair: '#2a201b', bottom: '#4b3a2c', shoes: '#2b2b30', scale: 0.96 },
  ],
  female: [
    { skin: '#c99169', shirt: '#c7688a', collar: '#f4d9e2', hair: '#241c18', bottom: '#3c4a63', shoes: '#e9e4da', hijab: '#e9dcc6', scale: 0.94 },
    { skin: '#b97f57', shirt: '#6f9f8c', collar: '#eef3ea', hair: '#231a17', bottom: '#5b4450', shoes: '#7a4b2b', long: true, scale: 0.92 },
  ],
};

/** Tukang dan pengantar material. */
export const CREW: Look[] = [
  { skin: '#a86c47', shirt: '#7d8a96', collar: '#5f6b76', hair: '#1f1a18', bottom: '#4a4034', shoes: '#3b2f27', helm: '#f2c230', rompi: '#f07f22' },
  { skin: '#b97d55', shirt: '#53708f', collar: '#415a75', hair: '#231a17', bottom: '#3b4350', shoes: '#2d2723', helm: '#f2c230', rompi: '#f07f22', kumis: true, scale: 0.97 },
  { skin: '#94603f', shirt: '#8c5a45', collar: '#6f4535', hair: '#1a1614', bottom: '#56513f', shoes: '#3b2f27', helm: '#eceae2', rompi: '#c9dd3a', scale: 1.02 },
  { skin: '#b0744d', shirt: '#2f7a68', collar: '#235c4e', hair: '#1f1a18', bottom: '#2f3947', shoes: '#4a3324', scale: 0.98 },
];

// ---------- Bentuk ----------
interface Ring { y: number; rx: number; rz: number; x?: number; z?: number }
type Weights = (x: number, y: number, z: number) => [string, number][];
type Paint = string | ((ring: number, seg: number) => string);
const c = new THREE.Color();
/** Kerapatan mesh. Diturunkan untuk warga yang jauh. */
let Q = 1;
const seg3 = (n: number) => Math.max(Q < 0.2 ? 4 : 5, Math.round(n * Q));
const ease = (v: number, a: number, b: number) => THREE.MathUtils.smoothstep(v, a, b);

/** Satu satuan UV mewakili 10 cm, supaya anyaman kain dan pori kulit sama besar di semua bagian badan. */
const UV_UNIT = 0.1;
/** `uv` banyaknya ulangan tekstur mendatar dan tegak. */
function finish(g: THREE.BufferGeometry, color: Paint, perRing = 1, uv: [number, number] = [1, 1]): THREE.BufferGeometry {
  if (!g.attributes.normal) g.computeVertexNormals();
  const out = g.index ? g.toNonIndexed() : g;
  const map = out.attributes.uv;
  for (let i = 0; i < map.count; i++) map.setXY(i, map.getX(i) * uv[0], map.getY(i) * uv[1]);
  const n = out.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const quad = Math.floor(i / 6);
    c.set(typeof color === 'string' ? color : color(Math.floor(quad / perRing), quad % perRing)).toArray(col, i * 3);
  }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
/** Tabung halus dari tumpukan elips, urut dari atas ke bawah. Ujungnya mengecil supaya tertutup. */
function loft(rings: Ring[], color: Paint, seg = 14): THREE.BufferGeometry {
  seg = seg3(seg);
  const first = rings[0], last = rings.at(-1)!;
  const all = [{ ...first, rx: 0.001, rz: 0.001 }, ...rings, { ...last, rx: 0.001, rz: 0.001 }];
  const pos: number[] = [], idx: number[] = [];
  for (const r of all) for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pos.push((r.x ?? 0) + Math.sin(a) * r.rx, r.y, (r.z ?? 0) + Math.cos(a) * r.rz);
  }
  for (let j = 0; j < all.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + ((i + 1) % seg), d = a + seg, e = b + seg;
    idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  // UV ditulis setelah segitiga dipisah, jadi sambungan di belakang tidak memutar balik tekstur.
  const out = g.toNonIndexed(), uv: number[] = [], wide = Math.max(...rings.map((r) => r.rx + r.rz)) * Math.PI, turns = Math.max(1, Math.round(wide / UV_UNIT)), down = [0];
  for (let j = 1; j < all.length; j++) down.push(down[j - 1] + Math.hypot(all[j].y - all[j - 1].y, (all[j].rx + all[j].rz - all[j - 1].rx - all[j - 1].rz) / 2) / UV_UNIT);
  for (let j = 0; j < all.length - 1; j++) for (let i = 0; i < seg; i++) for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) uv.push(((i + a) / seg) * turns, -down[j + b]);
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return finish(out, color, seg);
}
function ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: string, w = 10, h = 7, rot: Vec = [0, 0, 0]) {
  const g = new THREE.SphereGeometry(1, Math.max(4, Math.round(w * Q)), Math.max(3, Math.round(h * Q))).scale(rx, ry, rz).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))).translate(x, y, z);
  const r = (rx + ry + rz) / 3;
  return finish(g, color, 1, [Math.max(1, Math.round((r * Math.PI * 2) / UV_UNIT)), (r * Math.PI) / UV_UNIT]);
}
function curve(points: Vec[], r: number, color: string, seg = 8, sides = 4) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return finish(new THREE.TubeGeometry(path, seg, r, sides), color, 1, [path.getLength() / UV_UNIT, Math.max(0.1, (r * Math.PI * 2) / UV_UNIT)]);
}
/** Letak permukaan depan pada tinggi tertentu. */
function frontOf(rings: Ring[], y: number) {
  const i = Math.max(1, rings.findIndex((r) => r.y <= y));
  const a = rings[i - 1], b = rings[i], t = (a.y - y) / (a.y - b.y);
  return a.rz + (a.z ?? 0) + (b.rz + (b.z ?? 0) - a.rz - (a.z ?? 0)) * t;
}
const join = (...g: THREE.BufferGeometry[]) => mergeGeometries(g)!;

function weigh(g: THREE.BufferGeometry, w: Weights) {
  const p = g.attributes.position;
  const si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const list = w(p.getX(i), p.getY(i), p.getZ(i)).filter(([, v]) => v > 0.001).slice(0, 4);
    const sum = list.reduce((a, [, v]) => a + v, 0);
    list.forEach(([b, v], k) => { si[i * 4 + k] = INDEX.get(b)!; sw[i * 4 + k] = v / sum; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}
const rigid = (bone: string): Weights => () => [[bone, 1]];
const chain = (upper: string, lower: string, joint: number, soft: number): Weights => (_x, y) => {
  const t = ease(y, joint - soft, joint + soft);
  return [[upper, t], [lower, 1 - t]];
};

/** Garis tepi: permukaan yang digembungkan lalu dibalik, jadi hanya terlihat di siluet. */
function outline(g: THREE.BufferGeometry, width: number) {
  const o = g.clone(); o.morphAttributes = {}; o.morphTargetsRelative = false;
  // Titik di posisi sama harus bergeser ke arah yang sama, kalau tidak garisnya sobek.
  const p = o.attributes.position, n = o.attributes.normal;
  const sums = new Map<string, THREE.Vector3>();
  const key = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) sums.set(key(i), (sums.get(key(i)) ?? new THREE.Vector3()).add(v.fromBufferAttribute(n, i)));
  const keys = Array.from({ length: p.count }, (_, i) => key(i));
  keys.forEach((k, i) => { v.copy(sums.get(k)!).normalize().multiplyScalar(width); p.setXYZ(i, p.getX(i) + v.x, p.getY(i) + v.y, p.getZ(i) + v.z); });
  for (const name in o.attributes) {
    const a = o.attributes[name] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i += 3) for (let k = 0; k < a.itemSize; k++) {
      const t = a.getComponent(i + 1, k);
      a.setComponent(i + 1, k, a.getComponent(i + 2, k)); a.setComponent(i + 2, k, t);
    }
  }
  return o;
}

interface Part { name: string; geo: THREE.BufferGeometry; line: boolean }
/** Jenis permukaan untuk shader: 0 kulit, 1 kain, 2 rambut, 3 kulit sepatu, 4 mata dan mulut, 5 karet, 6 logam, 7 plastik. */
const kindOf = (name: string, sandal = false) => (/^(wajah|kelopak|leher|telinga|telapak|jari|pergelangan|kakikulit)/.test(name) ? 0 : /^(rambut|alis|kumis)/.test(name) ? 2 : /^(mata|mulut)/.test(name) ? 4 : name.startsWith('kaki') ? (sandal ? 5 : 3) : /^(helm|kancing)/.test(name) ? 7 : 1);
const flag = (g: THREE.BufferGeometry, name: string, v: number) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));

/** Wajah dipahat dari satu permukaan halus: rongga mata, batang hidung, tulang pipi, bibir, dan dagu. */
function sculptFace(skin: string, female: boolean): THREE.BufferGeometry {
  const prof: [number, number, number, number][] = [[1.768, 0.06, 0.07, -0.004], [1.75, 0.112, 0.12, -0.002], [1.71, 0.15, 0.156, 0], [1.66, 0.165, 0.168, 0], [1.6, 0.166, 0.168, 0], [1.55, 0.158, 0.162, 0.003], [1.505, 0.138, 0.148, 0.008], [1.47, 0.108, 0.124, 0.014], [1.445, 0.07, 0.088, 0.02]];
  const curve3 = new THREE.CatmullRomCurve3(prof.map(([y, x]) => new THREE.Vector3(x, y, 0))), curveZ = new THREE.CatmullRomCurve3(prof.map(([y, , z, o]) => new THREE.Vector3(z, y, o)));
  const n = Math.max(5, Math.round(24 * Q)), rings: Ring[] = Array.from({ length: n }, (_, i) => { const a = curve3.getPoint(i / (n - 1)), b = curveZ.getPoint(i / (n - 1)); return { y: a.y, rx: a.x, rz: b.x, z: b.z }; });
  const g = loft(rings, skin, 30), p = g.attributes.position, col = g.attributes.color, lip = new THREE.Color(skin).lerp(new THREE.Color(female ? '#a5443f' : '#7d3f35'), female ? 0.62 : 0.45), v = new THREE.Color();
  const bump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (z < 0.02) continue;
    const front = ease(z, 0.03, 0.12), ax = Math.abs(x), d = 0.036 * bump(x, y, 0, 1.562, 0.021, 0.022) + 0.021 * bump(x, y, 0, 1.6, 0.015, 0.034) + 0.013 * bump(ax, y, 0.022, 1.552, 0.012, 0.011)
      - 0.017 * bump(ax, y, 0.054, 1.61, 0.031, 0.019) + 0.007 * bump(ax, y, 0.05, 1.65, 0.044, 0.013) + 0.008 * bump(ax, y, 0.086, 1.567, 0.033, 0.024) + 0.0105 * bump(x, y, 0, 1.512, 0.034, 0.011) - 0.005 * bump(x, y, 0, 1.488, 0.03, 0.007) + 0.011 * bump(x, y, 0, 1.464, 0.03, 0.014);
    p.setZ(i, z + d * front);
    v.fromBufferAttribute(col as THREE.BufferAttribute, i);
    v.lerp(lip, ease(bump(x, y, 0, 1.512, 0.032, 0.0095) * front, 0.25, 0.6)).multiplyScalar(1 - 0.2 * front * bump(ax, y, 0.054, 1.61, 0.028, 0.017) - (female ? 0 : 0.07) * front * ease(1.53 - y, 0, 0.03));
    v.r *= 1 + 0.06 * front * bump(ax, y, 0.09, 1.565, 0.03, 0.022);
    col.setXYZ(i, v.r, v.g, v.b);
  }
  // Normal dihitung ulang setelah dipahat, lalu dihaluskan di titik yang sama. UV dipasang lagi karena sambungannya tidak boleh ikut melebur.
  const uv = g.attributes.uv, m = mergeVertices(g.deleteAttribute('normal').deleteAttribute('uv'), 1e-5); m.computeVertexNormals();
  return faceShapes(m, m.toNonIndexed().setAttribute('uv', uv));
}

/** Bentuk wajah selalu sama untuk semua karakter, jadi cukup dihitung sekali per kerapatan mesh. Normalnya ikut dihitung supaya pipi dan rahang tetap terang gelapnya benar. */
const faceCache = new Map<number, THREE.BufferGeometry['morphAttributes']>();
function faceShapes(m: THREE.BufferGeometry, g: THREE.BufferGeometry) {
  const key = g.attributes.position.count;
  if (!faceCache.has(key)) {
    addShapes(g, 'kulit');
    const shaped = addShapes(m, 'kulit'), rest = m.attributes.normal, index = m.index!;
    const normal = shaped.morphAttributes.position!.map((d, k) => {
      const t = new THREE.BufferGeometry(), p = m.attributes.position.clone() as THREE.BufferAttribute, out = new Float32Array(index.count * 3);
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + d.getX(i), p.getY(i) + d.getY(i), p.getZ(i) + d.getZ(i));
      t.setAttribute('position', p); t.setIndex(index); t.computeVertexNormals();
      const n = t.attributes.normal;
      for (let i = 0; i < index.count; i++) { const v = index.getX(i); out.set([n.getX(v) - rest.getX(v), n.getY(v) - rest.getY(v), n.getZ(v) - rest.getZ(v)], i * 3); }
      const a = new THREE.BufferAttribute(out, 3); a.name = SHAPES[k];
      return a;
    });
    faceCache.set(key, { position: g.morphAttributes.position, normal });
  }
  g.morphAttributes = { ...faceCache.get(key)! }; g.morphTargetsRelative = true;
  return g;
}

/** Blendshape korektif: skinning linear mengempiskan siku dan lutut yang ditekuk, bentuk ini mengembalikan isinya. */
export const JOINTS = ['siku_L', 'siku_R', 'lutut_L', 'lutut_R'] as const;
function addFix(g: THREE.BufferGeometry, joint: (typeof JOINTS)[number], y: number, soft: number) {
  const p = g.attributes.position;
  g.morphTargetsRelative = true;
  g.morphAttributes.position = JOINTS.map((j) => {
    const a = new Float32Array(p.count * 3);
    if (j === joint) for (let i = 0; i < p.count; i++) { const t = ease(p.getY(i), y - soft, y + soft), w = 4 * t * (1 - t); a[i * 3 + 1] = (p.getY(i) - y) * w; a[i * 3 + 2] = p.getZ(i) * w; }
    return new THREE.BufferAttribute(a, 3);
  });
  return nameShapes(g, JOINTS);
}
/** Besarnya koreksi dari sudut tekuk sendi. */
const fixAt = (half: number) => Math.min(0.75, 1 / Math.max(0.3, Math.abs(half)) - 1);

function bodyParts(l: Look): Part[] {
  const parts: Part[] = [];
  const add = (name: string, geo: THREE.BufferGeometry, w: Weights, line = true) => { flag(geo, 'kind', kindOf(name, l.sandal)); parts.push({ name, geo: weigh(geo, w), line }); };
  const belly = l.belly ?? 0;

  // Kepala
  add('wajah', sculptFace(l.skin, !!l.hijab || !!l.long), rigid('head'));
  add('leher', loft([{ y: 1.5, rx: 0.05, rz: 0.052 }, { y: 1.44, rx: 0.052, rz: 0.056 }, { y: 1.34, rx: 0.066, rz: 0.066 }], l.skin, 12), rigid('neck'), false);
  if (!l.hijab) for (const [s, k] of [['L', 1], ['R', -1]] as const) add(`telinga_${s}`, ball(0.17 * k, 1.585, -0.005, 0.022, 0.042, 0.032, l.skin, 6, 4), rigid('head'));

  if (l.hijab) {
    add('kerudung', join(
      loft([{ y: 1.8, rx: 0.07, rz: 0.08, z: -0.02 }, { y: 1.775, rx: 0.13, rz: 0.14, z: -0.02 }, { y: 1.71, rx: 0.178, rz: 0.165, z: -0.03 }, { y: 1.6, rx: 0.188, rz: 0.15, z: -0.055 }, { y: 1.5, rx: 0.172, rz: 0.145, z: -0.045 }, { y: 1.42, rx: 0.13, rz: 0.13 }], l.hijab, 18),
      loft([{ y: 1.46, rx: 0.1, rz: 0.11, z: 0.012 }, { y: 1.41, rx: 0.15, rz: 0.15, z: 0.01 }, { y: 1.33, rx: 0.205, rz: 0.16 }, { y: 1.24, rx: 0.2, rz: 0.165, z: 0.01 }], l.hijab, 16),
    ), (_x, y) => [['head', ease(y, 1.36, 1.46)], ['chest', 1 - ease(y, 1.36, 1.46)]]);
  } else {
    // Rambut keriting di belakang: gumpalan kecil mengikuti tengkuk.
    const curls: THREE.BufferGeometry[] = [];
    const rows: [number, number, number, number][] = l.peci ? [[1.63, 0.158, 9, 0.034], [1.575, 0.158, 9, 0.036], [1.52, 0.145, 7, 0.034], [1.475, 0.12, 5, 0.03]]
      : [[1.7, 0.145, 11, 0.042], [1.64, 0.162, 11, 0.04], [1.58, 0.16, 9, 0.038], [1.52, 0.146, 7, 0.036]];
    rows.forEach(([y, r, count, s], j) => {
      const n = Q < 0.2 ? 3 : Q < 0.6 ? Math.ceil(count / 2) : count;
      const spread = l.peci ? 1.25 - j * 0.12 : 1.6 - j * 0.12;
      for (let i = 0; i < n; i++) {
        const a = Math.PI + (i / (n - 1) - 0.5) * 2 * spread;
        const wob = ((i * 7 + j * 3) % 5) * 0.003;
        curls.push(finish(new THREE.IcosahedronGeometry(s * 1.12 + wob, Q < 0.9 ? 0 : 2).rotateY(i).translate(Math.sin(a) * r, y + wob, Math.cos(a) * r), l.hair, 1, [Math.max(1, Math.round(s * 70)), s * 35]));
      }
    });
    add('rambut_keriting_belakang', join(...curls), rigid('head'), false);
    if (l.peci) add('peci', loft([{ y: 1.86, rx: 0.135, rz: 0.15 }, { y: 1.85, rx: 0.15, rz: 0.165 }, { y: 1.7, rx: 0.174, rz: 0.176 }, { y: 1.688, rx: 0.172, rz: 0.174 }], '#23232b', 18), rigid('head'));
    else add('rambut_atas', join(
      loft([{ y: 1.815, rx: 0.07, rz: 0.075, z: -0.01 }, { y: 1.795, rx: 0.13, rz: 0.135, z: -0.01 }, { y: 1.74, rx: 0.168, rz: 0.165, z: -0.012 }, { y: 1.69, rx: 0.172, rz: 0.158, z: -0.022 }], l.hair, 16),
      ...[-0.09, -0.03, 0.035, 0.095].map((x, i) => ball(x, 1.755 + (i % 2) * 0.012, 0.125 - Math.abs(x) * 0.3, 0.05, 0.036, 0.045, l.hair, 7, 5)),
    ), rigid('head'));
    if (l.long) add('rambut_panjang', loft([{ y: 1.72, rx: 0.15, rz: 0.08, z: -0.09 }, { y: 1.6, rx: 0.19, rz: 0.1, z: -0.1 }, { y: 1.46, rx: 0.185, rz: 0.085, z: -0.11 }, { y: 1.32, rx: 0.15, rz: 0.055, z: -0.135 }, { y: 1.24, rx: 0.09, rz: 0.035, z: -0.145 }], l.hair, 12), (_x, y) => [['head', ease(y, 1.22, 1.44)], ['chest', 1 - ease(y, 1.22, 1.44)]]);
  }

  if (l.helm) add('helm', join(
    loft([{ y: 1.93, rx: 0.05, rz: 0.06 }, { y: 1.915, rx: 0.12, rz: 0.135 }, { y: 1.86, rx: 0.178, rz: 0.195 }, { y: 1.76, rx: 0.2, rz: 0.215 }, { y: 1.715, rx: 0.202, rz: 0.217 }], l.helm, 16),
    loft([{ y: 1.725, rx: 0.205, rz: 0.235, z: 0.02 }, { y: 1.705, rx: 0.218, rz: 0.262, z: 0.035 }], l.helm, 16), ball(0, 1.915, 0, 0.028, 0.03, 0.15, l.helm, 7, 5),
  ), rigid('head'));

  // Badan. Kemeja lengan panjang dengan kerah, kancing, dan manset.
  const shirt: Ring[] = [
    { y: 1.375, rx: 0.075, rz: 0.075 }, { y: 1.35, rx: 0.135, rz: 0.095 }, { y: 1.31, rx: 0.196, rz: 0.115 }, { y: 1.22, rx: 0.202, rz: 0.13 },
    { y: 1.1, rx: 0.19 + belly * 0.4, rz: 0.13 + belly * 0.5, z: belly * 0.35 }, { y: 1, rx: 0.186 + belly * 0.6, rz: 0.128 + belly * 0.7, z: belly * 0.5 },
    { y: 0.9, rx: 0.19 + belly * 0.4, rz: 0.13 + belly * 0.4, z: belly * 0.3 }, { y: 0.8, rx: 0.204, rz: 0.15 },
  ]; 
  add('kemeja', loft(shirt, l.shirt, 14), (_x, y) => { const t = ease(y, 0.94, 1.16); return [['chest', t], ['hip', 1 - t]]; });
  if (l.rompi) {
    const vest = [1.33, 1.22, 1.1, 1, 0.9, 0.84].map((y, i) => ({ y, rx: [0.17, 0.208, 0.2, 0.196, 0.2, 0.206][i], rz: [0.122, 0.142, 0.142, 0.14, 0.144, 0.155][i] }));
    add('rompi', loft(vest, (r) => (r === 2 ? '#f3f0dd' : l.rompi!), 14), (_x, y) => { const t = ease(y, 0.94, 1.16); return [['chest', t], ['hip', 1 - t]]; });
  }
  if (!l.hijab) {
    add('kerah', join(
      loft([{ y: 1.405, rx: 0.078, rz: 0.078 }, { y: 1.365, rx: 0.098, rz: 0.092 }], l.collar, 14),
      ...[1, -1].map((k) => ball(0.042 * k, 1.356, 0.092, 0.04, 0.017, 0.006, l.collar, 10, 6, [-0.6, 0.25 * k, 0.62 * k])),
    ), rigid('chest'));
  }
  const buttons = [1.26, 1.17, 1.08, 0.98, 0.89].map((y) => ball(0, y, frontOf(shirt, y) + 0.002, 0.011, 0.011, 0.006, l.collar, 5, 3));
  if (Q >= 0.6) add('kancing', join(...buttons), (_x, y) => { const t = ease(y, 0.94, 1.16); return [['chest', t], ['hip', 1 - t]]; }, false);

  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    const arm = `lengan_atas_${s}`, fore = `lengan_bawah_${s}`, hand = `tangan_${s}`;
    add(`lengan_${s}`, loft([
      { y: 1.355, rx: 0.04, rz: 0.045, x: 0.185 * k }, { y: 1.33, rx: 0.062, rz: 0.066, x: 0.2 * k }, { y: 1.28, rx: 0.07, rz: 0.073, x: 0.217 * k }, { y: 1.16, rx: 0.062, rz: 0.064, x: 0.228 * k },
      { y: 1.06, rx: 0.056, rz: 0.058, x: 0.234 * k }, { y: 1.0, rx: 0.055, rz: 0.057, x: 0.237 * k }, { y: 0.9, rx: 0.049, rz: 0.051, x: 0.242 * k }, { y: 0.835, rx: 0.045, rz: 0.047, x: 0.245 * k },
    ], l.shirt, 10), (x, y) => {
      const sh = ease(y, 1.3, 1.37) * 0.5, t = ease(y, 0.98, 1.08);
      return Math.abs(x) < 0.17 ? [[`bahu_${s}`, 0.6], [arm, 0.4]] : [[`bahu_${s}`, sh], [arm, t * (1 - sh)], [fore, (1 - t) * (1 - sh)]];
    });
    addFix(parts.at(-1)!.geo, `siku_${s}`, 1.03, 0.05);
    add(`manset_${s}`, loft([{ y: 0.852, rx: 0.05, rz: 0.052, x: 0.245 * k }, { y: 0.812, rx: 0.051, rz: 0.053, x: 0.245 * k }], l.collar, 10), rigid(fore));
    add(`telapak_${s}`, loft([{ y: 0.82, rx: 0.026, rz: 0.03, x: 0.245 * k }, { y: 0.78, rx: 0.027, rz: 0.046, x: 0.246 * k }, { y: 0.735, rx: 0.025, rz: 0.048, x: 0.247 * k }, { y: 0.71, rx: 0.02, rz: 0.042, x: 0.247 * k }], l.skin, 8), rigid(hand));
    const digits: THREE.BufferGeometry[] = [];
    const digit = (a: string, b: string, end: Vec, r: number) => {
      const p = AT.get(a)!, q = AT.get(b)!;
      const seg = (u: Vec, v: Vec, bone: string) => {
        const g = new THREE.CapsuleGeometry(r, Math.hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2]), 1, 5);
        const d = new THREE.Vector3(v[0] - u[0], v[1] - u[1], v[2] - u[2]).normalize();
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)).translate((u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2);
        digits.push(weigh(flag(finish(g, l.skin), 'kind', 0), rigid(bone)));
      };
      seg(p, q, a); seg(q, end, b);
    };
    // Dari jauh jari cukup satu gumpalan.
    if (Q < 0.6) digits.push(weigh(flag(ball(0.247 * k, 0.685, 0.006, 0.016, 0.045, 0.034, l.skin, 7, 6), 'kind', 0), rigid(hand)));
    else FINGERS.forEach((f, i) => { const q = AT.get(`${f}_2_${s}`)!; digit(`${f}_1_${s}`, `${f}_2_${s}`, [q[0], q[1] - [0.032, 0.036, 0.028][i], q[2]], 0.0135); });
    const j = AT.get(`jempol_2_${s}`)!;
    if (Q >= 0.6) digit(`jempol_1_${s}`, `jempol_2_${s}`, [j[0], j[1] - 0.026, j[2] + 0.01], 0.014);
    parts.push({ name: `jari_${s}`, geo: join(...digits), line: true });

    const thigh = `paha_${s}`, shin = `betis_${s}`, foot = `kaki_${s}`;
    if (!l.sarung) add(`celana_${s}`, loft([
      { y: 0.87, rx: 0.08, rz: 0.1, x: 0.085 * k }, { y: 0.76, rx: 0.092, rz: 0.108, x: 0.096 * k }, { y: 0.6, rx: 0.08, rz: 0.092, x: 0.1 * k }, { y: 0.51, rx: 0.073, rz: 0.08, x: 0.1 * k },
      { y: 0.43, rx: 0.071, rz: 0.076, x: 0.1 * k }, { y: 0.28, rx: 0.068, rz: 0.073, x: 0.1 * k }, { y: 0.12, rx: 0.066, rz: 0.07, x: 0.1 * k },
    ], l.bottom, 10), (x, y, z) => { const up = ease(y, 0.74, 0.88); return [['hip', up] as [string, number], ...chain(thigh, shin, 0.47, 0.06)(x, y, z).map(([b, w]) => [b, w * (1 - up)] as [string, number])]; });
    if (!l.sarung) addFix(parts.at(-1)!.geo, `lutut_${s}`, 0.47, 0.06);
    add(`pergelangan_kaki_${s}`, loft([{ y: 0.3, rx: 0.045, rz: 0.048, x: 0.1 * k }, { y: 0.07, rx: 0.036, rz: 0.042, x: 0.1 * k }], l.skin, 8), rigid(shin), !!l.sarung);
    if (l.sandal) {
      add(`kakikulit_${s}`, loft([{ y: 0.095, rx: 0.032, rz: 0.042, x: 0.1 * k, z: 0.0 }, { y: 0.065, rx: 0.036, rz: 0.075, x: 0.1 * k, z: 0.03 }, { y: 0.036, rx: 0.042, rz: 0.108, x: 0.102 * k, z: 0.045 }, { y: 0.02, rx: 0.042, rz: 0.11, x: 0.102 * k, z: 0.045 }], l.skin, 12), rigid(foot));
      add(`kaki_${s}`, join(loft([{ y: 0.021, rx: 0.05, rz: 0.125, x: 0.102 * k, z: 0.045 }, { y: 0.001, rx: 0.049, rz: 0.123, x: 0.102 * k, z: 0.045 }], l.shoes, 14), curve([[0.06 * k, 0.018, 0.045], [0.078 * k, 0.066, 0.075], [0.1 * k, 0.05, 0.12], [0.126 * k, 0.064, 0.075], [0.144 * k, 0.018, 0.045]], 0.008, l.shoes, 8, 5)), rigid(foot));
    } else add(`kaki_${s}`, join(
      loft([{ y: 0.095, rx: 0.038, rz: 0.05, x: 0.1 * k, z: 0.0 }, { y: 0.07, rx: 0.05, rz: 0.09, x: 0.1 * k, z: 0.03 }, { y: 0.035, rx: 0.057, rz: 0.12, x: 0.102 * k, z: 0.045 }, { y: 0.004, rx: 0.056, rz: 0.118, x: 0.102 * k, z: 0.045 }], l.shoes, 10),
    ), rigid(foot));
  }

  if (l.sarung) {
    const rings: Ring[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, y = 0.93 - t * 0.78;
      rings.push({ y, rx: 0.2 + Math.sin(t * Math.PI) * 0.012 + belly * (1 - t) * 0.3, rz: 0.148 + t * 0.012 + belly * (1 - t) * 0.4, z: belly * (1 - t) * 0.3 });
    }
    const dark = `#${new THREE.Color(l.bottom).multiplyScalar(0.6).getHexString()}`;
    add('sarung', loft(rings, (r, s) => (r % 4 === 1 && s % 5 === 2 ? '#f0dfb0' : r % 4 === 1 || s % 5 === 2 ? l.bottom2! : s >= 9 && s <= 10 ? dark : l.bottom), 20), (x, y) => {
      const left = ease(x, -0.1, 0.1), up = ease(y, 0.74, 0.92), knee = ease(y, 0.36, 0.58);
      return up > 0.98 ? [['hip', 1]] : ([['paha_L', left * knee], ['betis_L', left * (1 - knee)], ['paha_R', (1 - left) * knee], ['betis_R', (1 - left) * (1 - knee)]] as [string, number][])
        .map(([b, w]) => [b, w * (1 - up)] as [string, number]).concat(up > 0.02 ? [['hip', up]] : []).sort((a, b) => b[1] - a[1]);
    });
    add('simpul_sarung', join(ball(0.03, 0.915, 0.195, 0.06, 0.026, 0.026, l.bottom2!, 8, 5, [0, 0, 0.25]), ball(-0.035, 0.9, 0.195, 0.045, 0.024, 0.024, l.bottom, 8, 5, [0, 0, -0.35])), rigid('hip'));
  }
  return parts;
}

const GRAPHITE = '#33302d';
function pencil(l: Look): THREE.BufferGeometry[] {
  // Goresan tangan: garis kancing, lipatan siku, garis senyum.
  const b = l.belly ?? 0;
  const lines: [Vec[], Weights][] = [
    [[[0.02, 1.32, 0.118], [0.021, 1.2, 0.134], [0.021, 1.08, 0.13 + b * 0.95], [0.021, 0.96, 0.129 + b * 1.25], [0.02, 0.86, 0.14 + b * 0.35]], (_x, y) => { const t = ease(y, 0.94, 1.16); return [['chest', t], ['hip', 1 - t]]; }],
    [[[0.098, 1.56, 0.142], [0.108, 1.535, 0.13], [0.104, 1.51, 0.122]], rigid('head')],
    [[[-0.098, 1.56, 0.142], [-0.108, 1.535, 0.13], [-0.104, 1.51, 0.122]], rigid('head')],
  ];
  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    lines.push([[[0.2 * k, 1.05, 0.05], [0.236 * k, 1.036, 0.062], [0.268 * k, 1.046, 0.046]], rigid(`lengan_atas_${s}`)]);
    lines.push([[[0.212 * k, 1.012, 0.052], [0.24 * k, 1.004, 0.061], [0.262 * k, 1.012, 0.05]], rigid(`lengan_bawah_${s}`)]);
  }
  return lines.map(([p, w]) => weigh(flag(curve(p, 0.0032, GRAPHITE, 5, 3), 'kind', 1), w));
}

/** Kepala digambar besar lalu dikecilkan lewat tulangnya, supaya proporsinya wajar tanpa mengubah animasi. */
const HEAD = new THREE.Vector3(0.7, 0.8, 0.76);
/** Kelopak mata: lembaran tipis di atas bola mata yang turun saat berkedip. */
function eyelid(skin: string) {
  const make = (edge: number) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = 12, m = 5;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const a = (i / n) * 2 - 1, h = Math.sqrt(1 - a * a * 0.985), x = LID.rx * a, y = LID.ry * h * (0.98 + (edge - 0.98) * (j / m));
      pos.push(x, y, LID.rz * Math.sqrt(Math.max(0.02, 1 - (x / LID.rx) ** 2 * 0.985 - (y / LID.ry) ** 2)) + 0.0008); uv.push(i / n / 2, j / m / 4);
      if (i < n && j < m) { const p = j * (n + 1) + i; idx.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return finish(g, skin);
  };
  return [make(LID.open), make(LID.shut)] as const;
}
/** Bagian wajah yang menempel di tulang kepala. Letaknya sebelum kepala dikecilkan, semuanya punya blendshape yang sama. */
function features(look: Look): { name: string; geo: THREE.BufferGeometry; x: number; y: number; z: number }[] {
  const out: { name: string; geo: THREE.BufferGeometry; x: number; y: number; z: number }[] = [];
  const add = (name: string, x: number, y: number, z: number, ...list: [Parameters<typeof addShapes>[1], THREE.BufferGeometry, THREE.BufferGeometry?][]) => out.push({ name, x, y, z, geo: nameShapes(join(...list.map(([part, g, shut]) => addShapes(g, part, [x, y, z], shut))), SHAPES) });
  const lash = `#${new THREE.Color(look.hair).lerp(new THREE.Color('#1a1310'), 0.6).getHexString()}`, lid = `#${new THREE.Color(look.skin).multiplyScalar(0.78).getHexString()}`;
  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    add(`mata_${s}`, EYE[0] * k, EYE[1], 0.1475,
      ['mata', join(ball(0, 0, 0, 0.0245, 0.0145, 0.011, '#e9e2d8', 12, 8), ball(-0.0015 * k, 0, 0.0055, 0.0118, 0.0122, 0.0068, '#2b1a10', 10, 7), ball(-0.0015 * k + 0.004, 0.0045, 0.0118, 0.0026, 0.0026, 0.0015, '#ffffff', 5, 3))],
      ['buluAtas', curve([[-0.027, -0.002, -0.001], [-0.012, 0.0125, 0.0065], [0.01, 0.0135, 0.0065], [0.027, 0.001, -0.002]], 0.0032, lash, 8, 4)], ['buluBawah', curve([[-0.026, -0.003, -0.001], [0, -0.0145, 0.005], [0.026, -0.002, -0.002]], 0.0026, lid, 6, 4)]);
    const [open, shut] = eyelid(`#${new THREE.Color(look.skin).multiplyScalar(0.9).getHexString()}`);
    add(`kelopak_${s}`, EYE[0] * k, EYE[1], 0.1475, ['kelopak', open, shut]);
    add(`alis_${s}`, 0.054 * k, 1.65, 0.1625, ['alis', join(ball(-0.008 * k, 0.001, 0.001, 0.019, 0.0062, 0.004, look.hair, 8, 5, [0, 0, 0.16 * k]), ball(0.017 * k, 0.001, -0.004, 0.017, 0.0042, 0.0035, look.hair, 8, 5, [0, 0.3 * k, -0.2 * k])).rotateY(0.3 * k)]);
  }
  if (look.kumis) add('kumis', 0, 1.533, 0.1665, ['kumis', join(ball(0.021, 0, 0, 0.027, 0.0085, 0.009, look.hair, 9, 6, [0, 0.35, -0.24]), ball(-0.021, 0, 0, 0.027, 0.0085, 0.009, look.hair, 9, 6, [0, -0.35, 0.24]))]);
  // Mulut: dua garis bibir, rongga, dan gigi yang pipih saat tertutup lalu dibuka oleh jawOpen.
  const lip = `#${new THREE.Color(look.skin).multiplyScalar(0.3).getHexString()}`, line = (y: number): Vec[] => [[-0.031, y, -0.0055], [-0.016, y, -0.0008], [0, y, 0.0002], [0.016, y, -0.0008], [0.031, y, -0.0055]];
  add('mulut', 0, LIPS, 0.1675, ['bibirAtas', curve(line(0.0003), 0.0018, lip, 12, 4)], ['bibirBawah', curve(line(-0.0003), 0.0018, lip, 12, 4)], ['rongga', ball(0, 0, -0.002, 0.03, 0.0008, 0.0035, '#3d1713', 16, 8)], ['gigi', ball(0, 0.0002, -0.0004, 0.0185, 0.0006, 0.0028, '#e6ddd0', 12, 6)]);
  return out;
}

/** Warga dalam satu mesh, wajahnya ikut menempel di tulang kepala. Dipakai bersama banyak orang di people.ts. */
export function personGeometry(look: Look, detail: number): THREE.BufferGeometry {
  Q = detail;
  const face = detail > 0.5;
  /** Bentuk bicara dan kedip, disimpan sebagai atribut karena warga digambar sebagai instance. Senyum tipisnya langsung dipanggang. */
  const shapes = (g: THREE.BufferGeometry) => {
    const list = g.morphAttributes.position as THREE.BufferAttribute[] | undefined, own = list?.length === SHAPES.length;
    g.morphAttributes = {}; g.morphTargetsRelative = false;
    if (!face) return g;
    const p = g.attributes.position, sum = (w: Partial<Record<(typeof SHAPES)[number], number>>) => { const a = new Float32Array(p.count * 3); if (own) for (const [k, v] of Object.entries(w)) { const d = list![SHAPES.indexOf(k as (typeof SHAPES)[number])].array; for (let i = 0; i < a.length; i++) a[i] += d[i] * v; } return new THREE.BufferAttribute(a, 3); };
    g.setAttribute('talk', sum({ jawOpen: 0.6 })); g.setAttribute('wink', sum({ eyeBlinkLeft: 1, eyeBlinkRight: 1 }));
    if (own) { const s = sum({ mouthSmileLeft: 0.5, mouthSmileRight: 0.5 }).array; for (let i = 0; i < s.length; i++) p.array[i] += s[i]; }
    return g;
  };
  const slots: Record<string, number> = { kemeja: 1, lengan: 1, kerah: 1, manset: 1, celana: 2, sarung: 2, kerudung: 3 };
  // Dari kejauhan detail kecil hanya jadi titik yang berkedip, jadi dibuang.
  const tiny = detail < 0.2 ? /^(telinga|kerah|manset|pergelangan|jari|kancing|simpul)/ : /^$/;
  const all = bodyParts(look).filter((p) => !tiny.test(p.name)).map((p) => flag(shapes(p.geo), 'slot', slots[p.name.split('_')[0]] ?? 0));
  if (face) for (const f of features(look)) all.push(flag(weigh(flag(shapes(f.geo).translate(f.x, f.y, f.z), 'kind', kindOf(f.name)), rigid('head')), 'slot', 0));
  Q = 1;
  return pack(mergeVertices(join(...all), 1e-4));
}
/** WebGL hanya memberi 16 atribut. Warga memakai dua tulang per titik, jadi jenis permukaan dan slot warna menumpang di sisa bobotnya. */
export function pack(g: THREE.BufferGeometry) {
  const w = g.attributes.skinWeight, kind = g.attributes.kind, slot = g.attributes.slot;
  for (let i = 0; i < w.count; i++) w.setXYZW(i, w.getX(i), w.getY(i), kind.getX(i), slot.getX(i));
  return g.deleteAttribute('kind').deleteAttribute('slot');
}
export interface Character {
  root: THREE.Group; skeleton: THREE.Skeleton; clips: Record<ClipName, THREE.AnimationClip>;
  /** Ambil tulang untuk diubah IK. Posenya dikembalikan sebelum animasi berikutnya, karena mixer tidak menulis ulang nilai yang tidak berubah. */
  keep(name: string): THREE.Bone;
  /** Seberapa kuat satu gerakan sedang berlaku, 0 sampai 1. */
  weight(name: ClipName): number;
  /** Ekspresi, ucapan, dan kedipan. */
  face: Face;
  /** Mesh yang dihitung di statistik dan disorot satu per satu. */
  meshes(): THREE.Mesh[];
  play(name: ClipName, fade?: number): void; speed(v: number): void; /** `alive` waktu untuk wajah kalau berbeda dari waktu animasi badan. */ update(dt: number, alive?: number): void; current: ClipName;
}
export type ClipName = 'diam' | 'jalan' | 'lari' | 'ekspresi_120' | 'bicara' | 'lihat' | 'kerja' | 'aduk' | 'angkut' | 'duduk';

/** `separate` memisah mesh per bagian (Pak Juned dan ekspor). Tanpa itu badan digabung supaya ringan. */
export function makeCharacter(look: Look, separate = false, exporting = false): Character {
  const root = new THREE.Group();
  const bones = BONES.map(([name]) => { const b = new THREE.Bone(); b.name = name; return b; });
  BONES.forEach(([, parent, p], i) => {
    if (!parent) return;
    const q = AT.get(parent)!;
    bones[i].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    bones[INDEX.get(parent)!].add(bones[i]);
  });
  root.add(bones[0]);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  bones[INDEX.get('head')!].scale.copy(HEAD);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  mat.name = 'warna';
  const ink = new THREE.MeshBasicMaterial({ color: GRAPHITE });
  ink.name = 'grafit';
  const face = new Face(((look.scale ?? 1) * 7.7 + look.shirt.charCodeAt(2) * 0.137) % 1);
  const skin = (name: string, g: THREE.BufferGeometry, m: THREE.Material) => {
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    const n = g.morphAttributes.position?.length;
    if (n === SHAPES.length) mesh.morphTargetInfluences = face.out;
    else if (n) {
      const now = mesh.morphTargetInfluences = [0, 0, 0, 0], low = ['lengan_bawah_L', 'lengan_bawah_R', 'betis_L', 'betis_R'].map((b) => bones[INDEX.get(b)!]);
      // Dibaca tepat sebelum digambar, jadi sudah termasuk tekukan dari IK.
      mesh.onBeforeRender = mesh.onBeforeShadow = () => low.forEach((b, i) => { now[i] = fixAt(b.quaternion.w); });
    }
  };
  const parts = bodyParts(look);
  if (separate) for (const p of parts) skin(p.name, p.geo, mat);
  // Wajah dan bagian yang bersendi tetap mesh sendiri supaya blendshape-nya bisa digerakkan.
  else {
    const bend = (p: Part) => p.geo.morphAttributes.position?.length === JOINTS.length;
    skin('wajah', parts.find((p) => p.name === 'wajah')!.geo, mat);
    skin('sendi', nameShapes(join(...parts.filter(bend).map((p) => p.geo)), JOINTS), mat);
    skin('badan', join(...parts.filter((p) => p.name !== 'wajah' && !bend(p)).map((p) => p.geo)), mat);
  }
  // Garis grafit hanya ikut di berkas model. Di dalam game bentuknya sudah terbaca dari cahaya dan bayangan.
  if (exporting) skin('garis_grafit', join(...parts.filter((p) => p.line && (separate || !/^(jari|telapak|manset|kerah|kaki|telinga)/.test(p.name))).map((p) => outline(p.geo, p.name.startsWith('jari') ? 0.0035 : 0.006)), ...pencil(look)), ink);

  // Bagian wajah yang bergerak menempel di tulang kepala, dan memakai nilai blendshape yang sama dengan wajahnya.
  const head = bones[INDEX.get('head')!];
  const feature = (name: string, g: THREE.BufferGeometry, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(flag(g, 'kind', kindOf(name)), mat);
    m.name = name; m.receiveShadow = true; m.morphTargetInfluences = face.out;
    m.position.set(x, y - 1.43, z);
    head.add(m);
  };
  for (const f of features(look)) feature(f.name, f.geo, f.x, f.y, f.z);

  bones[0].scale.setScalar(look.scale ?? 1);
  return animate(root, skeleton, face);
}

/** Pasang semua gerakan dan wajah pada rangka 35 tulang, dari mana pun bentuk badannya. */
export function animate(root: THREE.Group, skeleton: THREE.Skeleton, face: Face): Character {
  const { bones } = skeleton;
  const clips = makeClips(), held = new Map<THREE.Bone, THREE.Quaternion>();
  const mixer = new THREE.AnimationMixer(root);
  const actions = Object.fromEntries(Object.entries(clips).map(([k, v]) => [k, mixer.clipAction(v)])) as Record<ClipName, THREE.AnimationAction>;
  const base = SHAPES.map(() => 0);
  /** Nilai wajah dari klip yang sedang berjalan, dicampur menurut bobotnya. */
  const sample = () => {
    base.fill(0);
    for (const [k, a] of Object.entries(actions)) {
      const w = a.isRunning() ? a.getEffectiveWeight() : 0, list = w > 0.001 ? CURVES.get(clips[k as ClipName]) : undefined;
      if (!list) continue;
      const t = a.time * FPS, i = Math.min(list.length - 1, Math.floor(t)), n = list[Math.min(list.length - 1, i + 1)], f = t - i;
      for (let s = 0; s < base.length; s++) base[s] += (list[i][s] + (n[s] - list[i][s]) * f) * w;
    }
  };
  const ch: Character = {
    root, skeleton, clips, face, current: 'diam',
    meshes() { const out: THREE.Mesh[] = []; root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); }); return out; },
    play(name, fade = 0.2) {
      if (name === ch.current) return;
      actions[ch.current].fadeOut(fade);
      actions[name].reset().fadeIn(fade).play();
      ch.current = name;
    },
    weight(name) { return actions[name].isRunning() ? actions[name].getEffectiveWeight() : 0; },
    speed(v) { actions[ch.current].timeScale = v; },
    keep(name) { const b = bones[INDEX.get(name)!]; if (!held.has(b)) held.set(b, b.quaternion.clone()); return b; },
    update(dt, alive = dt) { held.forEach((q, b) => b.quaternion.copy(q)); held.clear(); mixer.update(dt); sample(); face.update(Math.max(0, alive), base); },
  };
  actions.diam.play();
  ch.update(0);
  return ch;
}

// ---------- Animasi ----------
export type Pose = Record<string, Vec>;
interface Frame { pose: Pose; hipY?: number; mouth?: 'senyum' | 'datar' | 'buka'; blink?: number; brow?: number; angry?: number }
const FPS = 24;

function bake(name: string, frames: number, at: (f: number) => Frame): THREE.AnimationClip {
  const times = Array.from({ length: frames + 1 }, (_, i) => i / FPS);
  const list = times.map((_, i) => at(i));
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  const tracks: THREE.KeyframeTrack[] = BONES.map(([b]) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, list.flatMap((f) => q.setFromEuler(e.set(...(f.pose[b] ?? [0, 0, 0]), 'ZXY')).toArray())));
  tracks.push(new THREE.VectorKeyframeTrack('hip.position', times, list.flatMap((f) => [0, 0.86 + (f.hipY ?? 0), 0])));
  // Wajah disimpan sebagai kurva terpisah, dicampur dengan ekspresi dan ucapan oleh Face. Mulut dirata-rata supaya rahangnya halus.
  const soft = (i: number, m: string) => { let sum = 0; for (let d = -2; d <= 2; d++) sum += (list[(i + d + list.length) % list.length].mouth ?? 'senyum') === m ? 0.2 : 0; return sum; };
  const curves = list.map((f, i) => fromFrame(soft(i, 'senyum'), soft(i, 'buka'), f.blink ?? 0, f.brow ?? 0, f.angry ?? 0));
  const clip = new THREE.AnimationClip(name, frames / FPS, tracks);
  CURVES.set(clip, curves);
  return clip;
}
const CURVES = new WeakMap<THREE.AnimationClip, number[][]>();
/** Klip lengkap untuk berkas GLB: kurva wajah dan koreksi sendi ditulis sebagai track biasa. */
export function exportClips(ch: Character): THREE.AnimationClip[] {
  return Object.values(ch.clips).map((clip) => {
    const out = clip.clone(), list = CURVES.get(clip)!, times = list.map((_, i) => i / FPS);
    for (const m of ch.meshes()) {
      const n = m.morphTargetInfluences?.length;
      if (n === SHAPES.length) SHAPES.forEach((s, k) => { if (list.some((v) => v[k] > 0.001)) out.tracks.push(new THREE.NumberKeyframeTrack(`${m.name}.morphTargetInfluences[${s}]`, times, list.map((v) => v[k]))); });
      else if (n) JOINTS.forEach((j, k) => {
        const low = clip.tracks.find((t) => t.name === `${['lengan_bawah_L', 'lengan_bawah_R', 'betis_L', 'betis_R'][k]}.quaternion`)!;
        if (m.name === 'sendi' || m.name === `${k < 2 ? 'lengan' : 'celana'}_${j.slice(-1)}`) out.tracks.push(new THREE.NumberKeyframeTrack(`${m.name}.morphTargetInfluences[${j}]`, times, times.map((_, i) => fixAt(low.values[i * 4 + 3]))));
      });
    }
    return out;
  });
}

const curl = (side: 'L' | 'R', amount: number, index = amount): Pose => {
  const k = side === 'L' ? -1 : 1;
  const p: Pose = { [`jempol_1_${side}`]: [amount * 0.3, 0, k * amount * 0.5], [`jempol_2_${side}`]: [0, 0, k * amount * 0.4] };
  FINGERS.forEach((f, i) => { const a = i === 0 ? index : amount; p[`${f}_1_${side}`] = [0, 0, k * a]; p[`${f}_2_${side}`] = [0, 0, k * a * 1.1]; });
  return p;
};
const REST: Pose = {
  lengan_atas_L: [0.04, 0, 0.13], lengan_atas_R: [0.04, 0, -0.13], lengan_bawah_L: [-0.22, 0, -0.04], lengan_bawah_R: [-0.22, 0, 0.04], ...curl('L', 0.25), ...curl('R', 0.25),
};
const blinkAt = (f: number, ...marks: number[]) => Math.max(0, ...marks.map((m) => 1 - Math.abs(f - m) / 2.5));

function mix(a: Pose, b: Pose, t: number): Pose {
  const out: Pose = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const u = a[k] ?? [0, 0, 0], v = b[k] ?? [0, 0, 0];
    out[k] = [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t];
  }
  return out;
}

function gait(frames: number, stride: number, armSwing: number, elbow: number, lean: number) {
  return (f: number): Frame => {
    const a = (f / frames) * Math.PI * 2, s = Math.sin(a);
    // Lutut menekuk saat kaki mengayun ke depan.
    const knee = (v: number) => 0.12 + Math.max(0, Math.cos(v)) * stride * 1.5;
    return {
      hipY: -0.02 * stride * 2 + Math.abs(Math.cos(a)) * 0.05 * stride * 2, blink: 0,
      pose: {
        hip: [lean, s * 0.12, 0], chest: [lean * 0.5, -s * 0.2, 0], neck: [-lean, s * 0.08, 0],
        paha_L: [-s * stride - lean, 0, 0], paha_R: [s * stride - lean, 0, 0], betis_L: [knee(a), 0, 0], betis_R: [knee(a + Math.PI), 0, 0],
        kaki_L: [s * stride * 0.35 - 0.08, 0, 0], kaki_R: [-s * stride * 0.35 - 0.08, 0, 0],
        lengan_atas_L: [s * armSwing, 0, 0.12], lengan_atas_R: [-s * armSwing, 0, -0.12],
        lengan_bawah_L: [-elbow - Math.max(0, -s) * 0.25, 0, 0], lengan_bawah_R: [-elbow - Math.max(0, s) * 0.25, 0, 0],
        ...curl('L', 0.55), ...curl('R', 0.55),
      },
    };
  };
}

/** 120 frame: sapa, sungkan sambil garuk kepala, menunjuk tegas, kaget, kembali diam. */
const KEYS: { f: number; pose: Pose; mouth: 'senyum' | 'datar' | 'buka'; brow: number; angry: number }[] = [
  { f: 0, pose: REST, mouth: 'senyum', brow: 0, angry: 0 },
  { f: 14, pose: { ...REST, bahu_R: [0, 0, -0.15], lengan_atas_R: [-0.2, 0, -1.15], lengan_bawah_R: [0, -0.6, -1.55], tangan_R: [0, -0.9, 0], head: [0, 0, 0.1], ...curl('R', 0.05) }, mouth: 'buka', brow: 0.8, angry: 0 },
  { f: 34, pose: { ...REST, bahu_R: [0, 0, -0.15], lengan_atas_R: [-0.2, 0, -1.15], lengan_bawah_R: [0, -0.6, -1.55], tangan_R: [0, -0.9, 0], head: [0, 0, -0.06], ...curl('R', 0.05) }, mouth: 'senyum', brow: 0.5, angry: 0 },
  { f: 46, pose: { ...REST, bahu_R: [0, 0, -0.1], lengan_atas_R: [-2.1, 0, -0.35], lengan_bawah_R: [-1.95, 0, 0.25], chest: [0.08, 0, 0.05], head: [0.14, -0.22, 0.12], ...curl('R', 0.7) }, mouth: 'datar', brow: 0.7, angry: -0.8 },
  { f: 64, pose: { ...REST, bahu_R: [0, 0, -0.1], lengan_atas_R: [-2.1, 0, -0.35], lengan_bawah_R: [-1.95, 0, 0.25], chest: [0.08, 0, 0.05], head: [0.14, 0.1, 0.1], ...curl('R', 0.7) }, mouth: 'datar', brow: 0.6, angry: -0.8 },
  { f: 76, pose: { ...REST, lengan_atas_L: [-1.4, 0, 0.06], lengan_bawah_L: [-0.12, 0, 0], chest: [0.05, -0.18, 0], head: [0.04, 0.16, 0], lengan_atas_R: [0.35, 0, -0.75], lengan_bawah_R: [0, 0, 1.45], ...curl('L', 1.35, 0.03) }, mouth: 'datar', brow: -0.6, angry: 1 },
  { f: 92, pose: { ...REST, lengan_atas_L: [-1.28, 0, 0.06], lengan_bawah_L: [-0.24, 0, 0], chest: [0.05, -0.18, 0], head: [0.1, 0.14, 0], lengan_atas_R: [0.35, 0, -0.75], lengan_bawah_R: [0, 0, 1.45], ...curl('L', 1.35, 0.03) }, mouth: 'buka', brow: -0.6, angry: 1 },
  { f: 102, pose: { ...REST, chest: [-0.1, 0, 0], head: [-0.1, 0, 0], lengan_atas_L: [-0.5, 0, 0.55], lengan_atas_R: [-0.5, 0, -0.55], lengan_bawah_L: [-1.5, 0, 0], lengan_bawah_R: [-1.5, 0, 0], ...curl('L', 0.05), ...curl('R', 0.05) }, mouth: 'buka', brow: 1.4, angry: -0.2 },
  { f: 108, pose: { ...REST, chest: [-0.08, 0, 0], head: [-0.06, 0, 0], lengan_atas_L: [-0.45, 0, 0.5], lengan_atas_R: [-0.45, 0, -0.5], lengan_bawah_L: [-1.4, 0, 0], lengan_bawah_R: [-1.4, 0, 0], ...curl('L', 0.05), ...curl('R', 0.05) }, mouth: 'buka', brow: 1.2, angry: -0.2 },
  { f: 120, pose: REST, mouth: 'senyum', brow: 0, angry: 0 },
];
function expression(f: number): Frame {
  let i = 0;
  while (i < KEYS.length - 2 && f >= KEYS[i + 1].f) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = ease((f - a.f) / (b.f - a.f), 0, 1);
  const pose = mix(a.pose, b.pose, t);
  if (f > 14 && f < 34) pose.lengan_bawah_R = [0, -0.6, -1.55 + Math.sin(((f - 14) / 20) * Math.PI * 4) * 0.3];
  if (f > 46 && f < 64) { const w = Math.sin(((f - 46) / 18) * Math.PI * 6) * 0.25; for (const n of FINGERS) pose[`${n}_1_R`] = [0, 0, 0.45 + w]; }
  return { pose, mouth: t < 0.5 ? a.mouth : b.mouth, brow: a.brow + (b.brow - a.brow) * t, angry: a.angry + (b.angry - a.angry) * t, blink: blinkAt(f, 6, 40, 69, 97, 114) };
}

let clipCache: Record<ClipName, THREE.AnimationClip> | null = null;
function makeClips(): Record<ClipName, THREE.AnimationClip> {
  return (clipCache ??= {
    diam: bake('diam', 72, (f) => {
      const a = (f / 72) * Math.PI * 2, s = Math.sin(a);
      return { hipY: s * 0.003, blink: blinkAt(f, 20, 55), pose: { ...REST, chest: [s * 0.018, 0, 0], head: [-s * 0.015, Math.sin(a) * 0.1, 0], lengan_atas_L: [0.04, 0, 0.13 + s * 0.015], lengan_atas_R: [0.04, 0, -0.13 - s * 0.015] } };
    }),
    jalan: bake('jalan', 24, gait(24, 0.42, 0.45, 0.25, 0.03)),
    lari: bake('lari', 16, gait(16, 0.68, 0.85, 1.25, 0.16)),
    ekspresi_120: bake('ekspresi_120', 120, expression),
    // Mengobrol: tangan ikut menjelaskan, kepala mengangguk kecil.
    bicara: bake('bicara', 96, (f) => {
      const a = (f / 96) * Math.PI * 2, s = Math.sin(a), n = Math.sin(a * 3), lift = 0.5 + 0.5 * Math.sin(a - 0.8);
      return {
        hipY: s * 0.003, blink: blinkAt(f, 18, 52, 80), brow: 0.3 + 0.4 * n, mouth: f % 24 > 19 ? 'senyum' : f % 6 < 3 ? 'buka' : 'datar',
        pose: { ...REST, chest: [0.03, s * 0.05, 0], head: [0.03 + n * 0.05, s * 0.09, s * 0.04], lengan_atas_R: [-0.35 - lift * 0.35, 0, -0.2], lengan_bawah_R: [-0.9 - n * 0.22, 0, 0.1], lengan_atas_L: [-0.1 - (1 - lift) * 0.3, 0, 0.18], lengan_bawah_L: [-0.6 + n * 0.18, 0, -0.1], ...curl('R', 0.1 + 0.15 * lift), ...curl('L', 0.2) },
      };
    }),
    // Memalu atau memasang bata: badan condong, tangan kanan naik turun.
    kerja: bake('kerja', 28, (f) => {
      const a = (f / 28) * Math.PI * 2, up = 0.5 + 0.5 * Math.cos(a), hit = up ** 0.6;
      return { hipY: -0.05, blink: blinkAt(f, 12), mouth: 'datar', pose: { ...REST, hip: [0.12, 0, 0], chest: [0.2 - hit * 0.12, 0.1, 0], head: [0.12, -0.05, 0], paha_L: [-0.38, 0, 0.06], paha_R: [0.1, 0, -0.06], betis_L: [0.42, 0, 0], betis_R: [0.18, 0, 0], kaki_L: [-0.14, 0, 0], kaki_R: [-0.28, 0, 0], lengan_atas_R: [-0.75 - hit * 0.75, 0, -0.12], lengan_bawah_R: [-0.65 - hit * 0.95, 0, 0], lengan_atas_L: [-0.95, 0, 0.05], lengan_bawah_L: [-0.55, 0, -0.1], ...curl('R', 1.3), ...curl('L', 0.8) } };
    }),
    // Mengaduk semen dengan cangkul: kedua tangan mendorong dan menarik.
    aduk: bake('aduk', 40, (f) => {
      const a = (f / 40) * Math.PI * 2, s = Math.sin(a);
      return { hipY: -0.07, blink: blinkAt(f, 22), mouth: 'datar', pose: { ...REST, hip: [0.3 + s * 0.05, 0.12, 0], chest: [0.32 + s * 0.12, 0.05, 0], head: [-0.1, 0, 0], paha_L: [-0.7, 0, 0.1], paha_R: [-0.12, 0, -0.1], betis_L: [0.5, 0, 0], betis_R: [0.3, 0, 0], kaki_L: [-0.1, 0, 0], kaki_R: [-0.45, 0, 0], lengan_atas_R: [-0.95 - s * 0.32, 0, 0.12], lengan_bawah_R: [-0.55 + s * 0.35, 0, 0.1], lengan_atas_L: [-0.55 - s * 0.3, 0, -0.05], lengan_bawah_L: [-0.95 + s * 0.3, 0, -0.35], ...curl('R', 1.35), ...curl('L', 1.35) } };
    }),
    // Berjalan sambil memanggul barang di bahu kanan.
    angkut: bake('angkut', 26, (f) => {
      const g = gait(26, 0.34, 0.3, 0.3, 0.1)(f);
      return { ...g, mouth: 'datar', pose: { ...g.pose, head: [0, 0, 0.16], lengan_atas_R: [-1.75, 0, -0.42], lengan_bawah_R: [-1.75, 0, 0.55], ...curl('R', 0.35) } };
    }),
    duduk: bake('duduk', 72, (f) => {
      const s = Math.sin((f / 72) * Math.PI * 2);
      return { hipY: -0.4, blink: blinkAt(f, 24, 60), pose: { ...REST, chest: [s * 0.02, 0, 0], head: [0, s * 0.15, 0], paha_L: [-1.45, 0, 0.12], paha_R: [-1.45, 0, -0.12], betis_L: [1.35, 0, 0], betis_R: [1.35, 0, 0], lengan_atas_L: [-0.95, 0, 0.05], lengan_atas_R: [-0.95, 0, -0.05], lengan_bawah_L: [-0.45, 0, 0], lengan_bawah_R: [-0.45, 0, 0], ...curl('L', 1), ...curl('R', 1) } };
    }),
    // Melihat-lihat kamar: menoleh dari atap ke lantai sambil memegang dagu.
    lihat: bake('lihat', 96, (f) => {
      const a = (f / 96) * Math.PI * 2, s = Math.sin(a), up = Math.cos(a);
      return { hipY: 0, blink: blinkAt(f, 30, 70), brow: 0.5, mouth: 'datar', pose: { ...REST, chest: [-0.02, s * 0.16, 0], neck: [-up * 0.1, s * 0.18, 0], head: [-up * 0.16, s * 0.32, 0], lengan_atas_R: [-0.75, 0, 0.12], lengan_bawah_R: [-2.05, 0, 0.35], lengan_atas_L: [-0.5, 0, -0.1], lengan_bawah_L: [-1.35, 0, -0.75], ...curl('R', 0.8, 0.2) } };
    }),
  });
}

/** Kemiringan gembor 0-1 sepanjang gerakan menyiram. Air baru keluar setelah miring penuh. */
export const pourAt = (t: number) => { const k = Math.min(1, t / 0.25, (1 - t) / 0.25); return k * k * (3 - 2 * k); };
/** Gerakan tambahan khusus warga. */
export function townClips(): Record<string, THREE.AnimationClip> {
  const walk = gait(28, 0.36, 0.36, 0.22, 0.03), slow = gait(32, 0.28, 0.1, 0.2, 0.1), child = gait(16, 0.6, 0.75, 1.1, 0.12);
  const only = (name: string, n: number, f: (i: number) => Frame) => bake(name, n, f), creep = gait(30, 0.17, 0, 0, 0);
  // Badan mengikuti ujung sapu. Lengannya disetel IK di people.ts.
  const sweep = (t: number): Pose => { const s = Math.sin(t * Math.PI * 2 - Math.PI / 2); return { ...REST, hip: [0.12, s * 0.1, 0], chest: [0.24 + s * 0.05, s * 0.18, 0], head: [0.12, -s * 0.1, 0], lengan_atas_R: [-0.62, 0, 0.12], lengan_bawah_R: [-0.75, 0, 0.25], lengan_atas_L: [-0.7, 0, -0.05], lengan_bawah_L: [-1.25, 0, -0.4] }; };
  const SEAT: Pose = { ...REST, chest: [0.06, 0, 0], paha_L: [-1.45, 0, 0.12], paha_R: [-1.45, 0, -0.12], betis_L: [1.35, 0, 0], betis_R: [1.35, 0, 0], lengan_atas_L: [-0.7, 0, 0.08], lengan_bawah_L: [-0.6, 0, 0] };
  const knock = (t: number, times: number[]) => Math.max(0, ...times.map((h) => 1 - Math.abs(t - h) / 0.14));
  const SQUAT: Pose = { ...REST, hip: [0.15, 0, 0], chest: [0.3, 0, 0], paha_L: [-2, 0, 0.22], paha_R: [-2, 0, -0.22], betis_L: [2.25, 0, 0], betis_R: [2.25, 0, 0], kaki_L: [-0.4, 0, 0], kaki_R: [-0.4, 0, 0] };
  return {
    jalan: only('jalan', 28, walk), lari: only('lari', 16, child),
    dorong: only('dorong', 32, (f) => { const g = slow(f); return { ...g, pose: { ...g.pose, lengan_atas_L: [-0.75, 0, 0.1], lengan_atas_R: [-0.75, 0, -0.1], lengan_bawah_L: [-0.5, 0, 0], lengan_bawah_R: [-0.5, 0, 0] } }; }),
    payung: only('payung', 28, (f) => { const g = walk(f); return { ...g, pose: { ...g.pose, lengan_atas_R: [-0.55, 0, -0.12], lengan_bawah_R: [-1.75, 0, 0.1] } }; }),
    bawa: only('bawa', 28, (f) => { const g = walk(f), s = Math.sin((f / 28) * Math.PI * 2); return { ...g, pose: { ...g.pose, lengan_atas_R: [0.02 - s * 0.08, 0, -0.14], lengan_bawah_R: [-0.1, 0, 0] } }; }),
    diam: only('diam', 72, (f) => { const s = Math.sin((f / 72) * Math.PI * 2); return { hipY: s * 0.003, pose: { ...REST, hip: [0, 0, 0.02 * s], chest: [s * 0.018, 0.03 * s, -0.02 * s], head: [-s * 0.02, s * 0.35, 0] } }; }),
    bicara: only('bicara', 96, (f) => { const a = (f / 96) * Math.PI * 2, s = Math.sin(a), n = Math.sin(a * 3), lift = 0.5 + 0.5 * Math.sin(a - 0.8); return { hipY: s * 0.003, pose: { ...REST, chest: [0.03, s * 0.08, 0], head: [n * 0.07, s * 0.12, s * 0.05], lengan_atas_R: [-0.3 - lift * 0.4, 0, -0.2], lengan_bawah_R: [-0.7 * lift - 0.4 - n * 0.22, 0, 0.1], lengan_atas_L: [0.02, 0, 0.14] } }; }),
    duduk: only('duduk', 72, (f) => { const s = Math.sin((f / 72) * Math.PI * 2); return { hipY: -0.4, pose: { ...REST, chest: [0.06 + s * 0.02, 0, 0], head: [0, s * 0.35, 0], paha_L: [-1.45, 0, 0.12], paha_R: [-1.45, 0, -0.12], betis_L: [1.35, 0, 0], betis_R: [1.35, 0, 0], lengan_atas_L: [-0.7, 0, 0.08], lengan_atas_R: [-0.7, 0, -0.08], lengan_bawah_L: [-0.6, 0, 0], lengan_bawah_R: [-0.6, 0, 0] } }; }),
    // Menyapa tetangga: tangan kanan diangkat setinggi kepala lalu melambai.
    sapa: only('sapa', 40, (f) => { const s = Math.sin((f / 40) * Math.PI * 4); return { hipY: 0, pose: { ...REST, chest: [-0.02, 0, 0.03], head: [0.04 + s * 0.02, 0, 0.06], lengan_atas_R: [-1.5, 0, -0.75], lengan_bawah_R: [-1.25, 0, 0.25 + s * 0.38], ...curl('R', 0.04) } }; }),
    sapaduduk: only('sapaduduk', 40, (f) => { const s = Math.sin((f / 40) * Math.PI * 4); return { hipY: -0.4, pose: { ...REST, chest: [0.02, 0, 0.03], head: [0.03 + s * 0.02, 0, 0.06], paha_L: [-1.45, 0, 0.12], paha_R: [-1.45, 0, -0.12], betis_L: [1.35, 0, 0], betis_R: [1.35, 0, 0], lengan_atas_L: [-0.7, 0, 0.08], lengan_bawah_L: [-0.6, 0, 0], lengan_atas_R: [-1.5, 0, -0.75], lengan_bawah_R: [-1.25, 0, 0.25 + s * 0.38], ...curl('R', 0.04) } }; }),
    // Menyapu sambil melangkah kecil ke depan. Satu putaran satu ayunan, dan langkahnya setengah meter.
    sapu: only('sapu', 30, (f) => { const g = creep(f); return { ...g, hipY: (g.hipY ?? 0) - 0.03, pose: { ...g.pose, ...sweep(f / 30), paha_L: g.pose.paha_L, paha_R: g.pose.paha_R, betis_L: g.pose.betis_L, betis_R: g.pose.betis_R } }; }),
    // Menyiram: seperempat pertama mengangkat dan memiringkan gembor, seperempat terakhir menurunkannya. Lengannya disetel IK.
    siram: only('siram', 60, (f) => { const k = pourAt(f / 60); return { hipY: 0, pose: { ...REST, chest: [0.12 * k, 0, 0], head: [0.3 * k, 0, 0], lengan_atas_R: [0.02 - 0.7 * k, 0, -0.14], lengan_bawah_R: [-0.1 - 0.5 * k, 0, 0], lengan_atas_L: [0.05, 0, 0.16] } }; }),
    // Berdiri memegang alat di tangan kanan.
    pegang: only('pegang', 72, (f) => { const s = Math.sin((f / 72) * Math.PI * 2); return { hipY: s * 0.003, pose: { ...REST, chest: [s * 0.018, 0, 0], head: [0.02 - s * 0.02, s * 0.3, 0], lengan_atas_R: [0.02, 0, -0.14], lengan_bawah_R: [-0.1, 0, 0] } }; }),
    // Menyerok ke pengki: gerakan sapu yang sama, tapi kakinya diam.
    serok: only('serok', 30, (f) => ({ hipY: -0.05, pose: { ...sweep(f / 30), paha_L: [-0.5, 0, 0.08], paha_R: [-0.12, 0, -0.08], betis_L: [0.35, 0, 0], betis_R: [0.25, 0, 0], kaki_L: [-0.1, 0, 0], kaki_R: [-0.35, 0, 0] } })),
    // Membungkuk mengambil atau meletakkan barang dengan tangan kiri. Alat di tangan kanan tetap tegak.
    pungut: only('pungut', 24, (f) => { const k = Math.sin((f / 24) * Math.PI) ** 0.6; return { hipY: -0.13 * k, pose: { ...REST, hip: [0.45 * k, 0, 0], chest: [0.45 * k, 0, 0], head: [-0.15 * k, 0, 0], paha_L: [-0.95 * k, 0, 0.05], paha_R: [-0.95 * k, 0, -0.05], betis_L: [0.9 * k, 0, 0], betis_R: [0.9 * k, 0, 0], kaki_L: [-0.4 * k, 0, 0], kaki_R: [-0.4 * k, 0, 0], lengan_atas_R: [0.02 - 0.9 * k, 0, -0.14], lengan_bawah_R: [-0.1, 0, 0], lengan_atas_L: [-1.25 * k, 0, 0.05], lengan_bawah_L: [-0.1, 0, 0] } }; }),
    // Ronda malam. Tangannya disetel IK di people.ts.
    siaga: only('siaga', 72, (f) => { const s = Math.sin((f / 72) * Math.PI * 2); return { hipY: s * 0.003, pose: { ...REST, hip: [0, 0.03 * s, 0.02 * s], chest: [0.03 + s * 0.015, 0.05 * s, 0], head: [0.02, s * 0.5, 0], lengan_atas_L: [-0.7, 0, 0], lengan_bawah_L: [-1, 0, -0.2], lengan_atas_R: [-0.6, 0, 0], lengan_bawah_R: [-1.1, 0, 0.2] } }; }),
    patroli: only('patroli', 28, (f) => { const g = walk(f), s = Math.sin((f / 28) * Math.PI * 2); return { ...g, pose: { ...g.pose, head: [0, Math.sin((f / 28) * Math.PI * 2) * 0.12, 0], lengan_atas_L: [-0.7, 0, 0], lengan_bawah_L: [-1, 0, -0.2], lengan_atas_R: [-0.1 - s * 0.25, 0, -0.14], lengan_bawah_R: [-0.45, 0, 0] } }; }),
    kentong: only('kentong', 58, (f) => { const beat = knock(f / 24, TITIR); return { hipY: -0.012 * beat, pose: { ...REST, chest: [0.08 + beat * 0.05, 0.1 - beat * 0.12, 0], head: [0.2 + beat * 0.06, 0.12, 0], lengan_atas_L: [-0.7, 0, 0], lengan_bawah_L: [-1, 0, -0.2], lengan_atas_R: [-0.6, 0, 0], lengan_bawah_R: [-1.1, 0, 0.2] } }; }),
    pukul: only('pukul', 48, (f) => { const beat = knock(f / 24, JAM); return { hipY: 0, pose: { ...REST, chest: [-0.03 + beat * 0.08, -beat * 0.1, 0], head: [-0.12, 0, 0], lengan_atas_R: [-1.5, 0, 0], lengan_bawah_R: [-1.1, 0, 0] } }; }),
    senter: only('senter', 112, (f) => { const g = walk(f % 28), a = Math.sin((f / 112) * Math.PI * 2); return { ...g, pose: { ...g.pose, chest: [0.03, a * 0.1, 0], head: [0.05, a * 0.38, 0], lengan_atas_R: [-0.6, 0, 0], lengan_bawah_R: [-0.9, 0, 0] } }; }),
    sorot: only('sorot', 112, (f) => { const a = Math.sin((f / 112) * Math.PI * 2); return { hipY: 0, pose: { ...REST, hip: [0, a * 0.08, 0], chest: [0.02, a * 0.18, 0], head: [-0.02, a * 0.45, 0], lengan_atas_R: [-0.6, 0, 0], lengan_bawah_R: [-0.9, 0, 0] } }; }),
    ngopi: only('ngopi', 108, (f) => { const { lean, up } = sip(f / 108); return { hipY: -0.4, pose: { ...SEAT, chest: [0.06 + lean * 0.24, 0, 0], head: [-0.17 * up + lean * 0.12, 0, 0], lengan_atas_R: [-0.7, 0, 0], lengan_bawah_R: [-1.2, 0, 0] } }; }),
    obrolduduk: only('obrolduduk', 84, (f) => { const t = (f / 84) * Math.PI * 2, s = Math.sin(t * 2), c = Math.sin(t * 3 + 0.6); return { hipY: -0.4, pose: { ...SEAT, chest: [0.09 + s * 0.03, s * 0.07, 0], head: [0.04 + c * 0.07, Math.sin(t) * 0.3, 0.03 * s], lengan_atas_R: [-0.85 - s * 0.18, 0, -0.18], lengan_bawah_R: [-1.15 + c * 0.32, 0, 0.12 * s], lengan_atas_L: [-0.75 - c * 0.1, 0, 0.1], lengan_bawah_L: [-0.75 + s * 0.15, 0, 0] } }; }),
    regang: only('regang', 72, (f) => { const k = Math.sin((f / 72) * Math.PI) ** 0.7; return { hipY: 0, pose: { ...REST, chest: [-0.16 * k, 0, 0.06 * k], head: [-0.28 * k, 0, 0], lengan_atas_L: [-2.7 * k, 0, 0.25], lengan_atas_R: [-2.7 * k, 0, -0.25], lengan_bawah_L: [-0.22 - 0.5 * k, 0, 0], lengan_bawah_R: [-0.22 - 0.5 * k, 0, 0] } }; }),
    // Menuang isi pengki di tangan kiri.
    buang: only('buang', 40, (f) => { const k = Math.sin((f / 40) * Math.PI) ** 0.7; return { hipY: 0, pose: { ...REST, chest: [0.12 * k, -0.1 * k, 0], head: [0.25 * k, 0, 0], lengan_atas_R: [0.02, 0, -0.14], lengan_bawah_R: [-0.1, 0, 0], lengan_atas_L: [-1.2 * k, 0, 0.05], lengan_bawah_L: [-0.1 - 0.75 * k, 0, 0], tangan_L: [1.35 * k, 0, 0] } }; }),
    tendang: only('tendang', 14, (f) => { const t = f / 14, back = Math.max(0, 1 - Math.abs(t - 0.2) / 0.2), hit = Math.max(0, 1 - Math.abs(t - 0.5) / 0.3); return { hipY: -0.03, pose: { ...REST, hip: [-0.08 * hit, 0.25 * back - 0.25 * hit, 0], chest: [0.1, -0.3 * back + 0.3 * hit, 0], paha_R: [0.55 * back - 1.05 * hit, 0, 0], betis_R: [0.1 + 1.25 * back + 0.05 * hit, 0, 0], paha_L: [-0.12, 0, 0], betis_L: [0.25, 0, 0], kaki_L: [-0.13, 0, 0], lengan_atas_L: [-0.7 * hit + 0.4 * back, 0, 0.5], lengan_atas_R: [0.6 * hit - 0.3 * back, 0, -0.5], lengan_bawah_L: [-0.7, 0, 0], lengan_bawah_R: [-0.7, 0, 0] } }; }),
    // Menutup mata sambil menghadap tiang.
    hitung: only('hitung', 48, (f) => { const s = Math.sin((f / 48) * Math.PI * 4); return { hipY: 0, pose: { ...REST, chest: [0.12, 0, 0], head: [0.3 + s * 0.05, 0, 0], lengan_atas_L: [-1.45, 0, -0.15], lengan_atas_R: [-1.45, 0, 0.15], lengan_bawah_L: [-1.75, 0, -0.45], lengan_bawah_R: [-1.75, 0, 0.45] } }; }),
    jongkok: only('jongkok', 60, (f) => { const s = Math.sin((f / 60) * Math.PI * 2); return { hipY: -0.5, pose: { ...SQUAT, head: [-0.2, s * 0.3, 0], lengan_atas_L: [-1, 0, 0.1], lengan_atas_R: [-1, 0, -0.1], lengan_bawah_L: [-0.9, 0, -0.3], lengan_bawah_R: [-0.9, 0, 0.3] } }; }),
    // Menyentil kelereng: ditarik sampai separuh gerakan, lalu lepas.
    sentil: only('sentil', 40, (f) => { const t = f / 40, k = t < 0.5 ? Math.min(1, t * 3) : Math.max(0, 1 - (t - 0.5) * 6); return { hipY: -0.5, pose: { ...SQUAT, chest: [0.5, 0.15, 0], head: [0.05, 0, 0], lengan_atas_L: [-1, 0, 0.1], lengan_bawah_L: [-0.9, 0, -0.3], lengan_atas_R: [-1.05 + k * 0.15, 0, -0.02], lengan_bawah_R: [-0.15 - k * 0.45, 0, 0.1], tangan_R: [k * 0.4, 0, 0] } }; }),
    // Engklek: satu kaki ditekuk, tangan menjaga keseimbangan. Tinggi lompatannya diatur life.ts.
    engklek: only('engklek', 16, (f) => { const s = Math.sin((f / 16) * Math.PI); return { hipY: 0, pose: { ...REST, chest: [0.12, 0, 0], paha_R: [-0.35, 0, 0], betis_R: [1.55, 0, 0], paha_L: [-0.3 + s * 0.25, 0, 0], betis_L: [0.55 - s * 0.45, 0, 0], kaki_L: [-0.25 + s * 0.45, 0, 0], lengan_atas_L: [-0.2, 0, 0.9 + s * 0.35], lengan_atas_R: [-0.2, 0, -0.9 - s * 0.35], lengan_bawah_L: [-0.5, 0, 0], lengan_bawah_R: [-0.5, 0, 0] } }; }),
    sorak: only('sorak', 20, (f) => { const s = Math.sin((f / 20) * Math.PI * 2); return { hipY: 0, pose: { ...REST, chest: [-0.08, s * 0.08, 0], head: [-0.15, 0, 0], lengan_atas_L: [-2.6, 0, 0.35 + s * 0.12], lengan_atas_R: [-2.6, 0, -0.35 - s * 0.12], lengan_bawah_L: [-0.35, 0, 0], lengan_bawah_R: [-0.35, 0, 0] } }; }),
    minum: only('minum', 72, (f) => { const k = Math.min(1, Math.sin((f / 72) * Math.PI) * 2); return { hipY: 0, pose: { ...REST, head: [-0.22 * k, 0, 0], lengan_atas_R: [-0.5 - 0.75 * k, 0, 0.05], lengan_bawah_R: [-0.9 - 1.05 * k, 0, 0.2 * k] } }; }),
    naik: only('naik', 24, (f) => { const s = Math.sin((f / 24) * Math.PI * 2); return { hipY: -0.02, pose: { ...REST, hip: [0.08, 0, 0], chest: [0.1 + s * 0.008, 0, 0], head: [-0.1, 0, 0], paha_L: [-1.22, 0, 0.2], paha_R: [-1.22, 0, -0.2], betis_L: [1.32, 0, 0], betis_R: [1.32, 0, 0], kaki_L: [-0.12, 0, 0], kaki_R: [-0.12, 0, 0], lengan_atas_L: [-0.92, 0, 0.16], lengan_atas_R: [-0.92, 0, -0.16], lengan_bawah_L: [-0.42, 0, 0], lengan_bawah_R: [-0.42, 0, 0] } }; }),
    ...Object.fromEntries(salatClips().map(({ name, frames }) => [name, only(name, frames, (f) => salatFrame(name, f))])),
  };
}
