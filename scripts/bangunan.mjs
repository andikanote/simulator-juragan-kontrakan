// Meringankan model bangunan untuk game: segitiga dikurangi, arah depan -z, dan tekstur WebP kecil yang diulang.
// Jalankan: node scripts/bangunan.mjs musala small_mosque_hero_4k.glb folder-tekstur public/musala.glb
//           node scripts/bangunan.mjs rumah cluster_house_hero_1k.glb folder-tekstur public/rumah.glb
// Folder tekstur berisi <nama>_warna.webp dan <nama>_normal.webp untuk tiap nama di LOOK, serta utama_orm.webp.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as M } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

const [kind, src, tex, out] = process.argv.slice(2);
await M.ready;
/**
 * scale: ukuran di game dibanding model aslinya.
 * look: tekstur, kekasaran, kadar logam, dan pergeseran terbesar (meter) tiap bahan. Peta kekasaran aslinya kosong, jadi angkanya ditulis di sini.
 * leaves: dari sekian lembar daun hanya satu yang dipakai, lalu dibesarkan sekian kali.
 */
const { scale: SCALE, look: LOOK, leaves = {} } = {
  musala: { scale: 0.82, look: {
    concrete: ['beton', 0.92, 0], floor_tiles: ['ubin', 0.5, 0], wall_white: ['plester', 0.85, 0], wall_b: ['plester', 0.6, 0],
    dome_green: ['cat', 0.36, 0.1], small_mosque_main: ['utama', 1, 1], frame_white: ['cat', 0.5, 0],
  } },
  rumah: { scale: 0.95, look: {
    steel_dark: ['cat', 0.45, 0.4, 0.004], paint_white: ['plester', 0.75, 0], hedge: ['rumput', 0.95, 0], cladding_grey: ['cat', 0.6, 0], paving_grey: ['paving', 0.88, 0], grass_pitch: ['rumput', 0.95, 0],
    tiles_grey: ['genteng', 0.8, 0], cluster_house_main: ['utama', 1, 1], wall_cream: ['plester', 0.85, 0], stone_dark: ['batu', 0.85, 0], wood_warm_boards: ['papan', 0.6, 0], leaf_hedge: ['daun', 0.7, 0], leaf_lawn: ['helai', 0.8, 0],
  }, leaves: { leaf_hedge: [5, 1.8], leaf_lawn: [6, 1.7] } },
}[kind];
const file = readFileSync(src), n = file.readUInt32LE(12), doc = JSON.parse(file.subarray(20, 20 + n)), bin = file.subarray(28 + n);
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, KIND = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
function read(i) {
  const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], T = KIND[a.componentType], size = SIZE[a.type], from = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  if (v.byteStride && v.byteStride !== size * T.BYTES_PER_ELEMENT) throw new Error('Data berselang belum didukung.');
  return new T(bin.buffer.slice(from, from + a.count * size * T.BYTES_PER_ELEMENT));
}
const chunks = [], views = [], accessors = [], images = [], textures = [], materials = [], primitives = [];
let length = 0, before = 0, after = 0;
const push = (data, extra = {}) => { const b = Buffer.from(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength), pad = (4 - (b.length % 4)) % 4; views.push({ buffer: 0, byteOffset: length, byteLength: b.length, ...extra }); chunks.push(b, Buffer.alloc(pad)); length += b.length + pad; return views.length - 1; };
const acc = (o) => accessors.push(o) - 1;
const image = (name) => { let i = images.findIndex((m) => m.name === name); if (i < 0) { i = images.push({ name, mimeType: 'image/webp', bufferView: push(readFileSync(`${tex}/${name}.webp`)) }) - 1; textures.push({ sampler: 0, extensions: { EXT_texture_webp: { source: i } } }); } return i; };
const far = 12;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** Arah utama sebuah permukaan: 0 sampai 5 untuk ±x, ±y, ±z. */
const facing = (q) => { const a = q.map(Math.abs), k = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2; return k * 2 + (q[k] < 0 ? 1 : 0); };

/** Bahan polos bertekstur ulang. Titik yang menempel disatukan dulu supaya sudut tumpul kecil bisa hilang, lalu normal dan letak teksturnya disusun lagi. */
function rebuild(g, slack = 0.012) {
  const spot = new Map(), first = [], id = new Uint32Array(g.pos.length / 3), P = (v) => [g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]], shades = [];
  for (let v = 0; v < id.length; v++) { const k = P(v).map((x) => Math.round(x * 2e4)).join(); if (!spot.has(k)) { spot.set(k, first.length); first.push(v); shades.push([]); } id[v] = spot.get(k); shades[id[v]].push([[g.nor[v * 3], g.nor[v * 3 + 1], g.nor[v * 3 + 2]], g.col[v * 4] >> 8]); }
  // Letak tekstur tiap arah permukaan mengikuti segitiga terbesar di model aslinya.
  const maps = Array.from({ length: 6 }, () => ({ area: 0 }));
  for (let i = 0; i < g.idx.length; i += 3) {
    const v = [...g.idx.subarray(i, i + 3)], [a, b, c] = v.map(P), e1 = sub(b, a), e2 = sub(c, a), q = cross(e1, e2), area = Math.hypot(...q), m = maps[facing(q)];
    if (area <= m.area) continue;
    const uv = v.map((x) => [g.uv[x * 2], g.uv[x * 2 + 1]]), nn = dot(q, q), r1 = cross(e2, q).map((x) => x / nn), r2 = cross(q, e1).map((x) => x / nn);
    maps[facing(q)] = { area, f: [0, 1].map((k) => { const d1 = uv[1][k] - uv[0][k], d2 = uv[2][k] - uv[0][k], grad = [0, 1, 2].map((x) => r1[x] * d1 + r2[x] * d2); return { grad, at: uv[0][k] - dot(grad, a) }; }) };
  }
  const pos = new Float32Array(first.flatMap(P)), shade = new Float32Array(shades.map((s) => s.reduce((t, [, c]) => t + c, 0) / s.length / 255));
  // 12 mm pergeseran di bangunan selebar 7 sampai 11 meter tidak terlihat dari jalan.
  const idx = M.simplifyWithAttributes(g.idx.map((v) => id[v]), pos, 3, shade, 1, [0.03], null, 0, slack, ['ErrorAbsolute', 'Prune'])[0];
  const faces = [], around = first.map(() => []);
  for (let i = 0; i < idx.length; i += 3) { const v = [...idx.subarray(i, i + 3)], [a, b, c] = v.map((x) => P(first[x])), q = cross(sub(b, a), sub(c, a)); if (Math.hypot(...q) < 1e-9) continue; faces.push({ v, q, u: unit(q) }); for (const x of v) around[x].push(faces.length - 1); }
  const o = { pos: [], nor: [], uv: [], col: [], idx: [] }, seen = new Map();
  for (const f of faces) for (const v of f.v) {
    // Permukaan yang beda arahnya di bawah 35 derajat dibuat menyambung halus, seperti kubahnya.
    const normal = unit(around[v].reduce((t, k) => (dot(faces[k].u, f.u) > 0.82 ? t.map((x, i) => x + faces[k].q[i]) : t), [0, 0, 0])), way = maps[facing(f.u)], p = P(first[v]);
    const uv = way.f ? way.f.map((m) => dot(m.grad, p) + m.at) : [0, 0], like = shades[v].filter(([m]) => dot(m, f.u) > 0.7), list = like.length ? like : shades[v], c = Math.round(list.reduce((t, [, x]) => t + x, 0) / list.length);
    const key = [v, facing(f.u), ...normal.map((x) => Math.round(x * 60)), c].join();
    if (!seen.has(key)) { seen.set(key, seen.size); o.pos.push(...p); o.nor.push(...normal); o.uv.push(...uv); o.col.push(c * 257, c * 257, c * 257, 65535); }
    o.idx.push(seen.get(key));
  }
  return { pos: o.pos, nor: o.nor, uv: o.uv, col: o.col, idx: new Uint32Array(o.idx) };
}

/** Daun berupa lembaran lepas. Yang dipakai hanya sebagian, dibesarkan dari titik tengahnya supaya tetap rimbun. */
function thinLeaves(g, [every, grow]) {
  const count = g.pos.length / 3, up = Array.from({ length: count }, (_, i) => i), top = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; }, cards = new Map(), idx = [], pos = Float32Array.from(g.pos);
  for (let i = 0; i < g.idx.length; i += 3) { up[top(g.idx[i + 1])] = top(g.idx[i]); up[top(g.idx[i + 2])] = top(g.idx[i]); }
  for (let i = 0; i < g.idx.length; i += 3) { const k = top(g.idx[i]); if (!cards.has(k)) cards.set(k, []); cards.get(k).push(g.idx[i], g.idx[i + 1], g.idx[i + 2]); }
  [...cards.values()].forEach((list, n) => {
    if (n % every) return;
    const ids = [...new Set(list)], mid = [0, 1, 2].map((k) => ids.reduce((t, v) => t + g.pos[v * 3 + k], 0) / ids.length);
    for (const v of ids) for (let k = 0; k < 3; k++) pos[v * 3 + k] = mid[k] + (g.pos[v * 3 + k] - mid[k]) * grow;
    idx.push(...list);
  });
  return { ...g, pos, idx: new Uint32Array(idx) };
}
/** Satukan semua bagian yang bahannya sama. Benda di kedua model ini tidak digeser atau diputar. */
const groups = new Map();
if (doc.nodes.some((x) => x.matrix || x.translation || x.rotation || x.scale)) throw new Error('Benda yang digeser belum didukung.');
for (const p of doc.nodes.flatMap((x) => (x.mesh === undefined ? [] : doc.meshes[x.mesh].primitives))) {
  const g = groups.get(p.material) ?? groups.set(p.material, { pos: [], nor: [], uv: [], col: [], idx: [] }).get(p.material), base = g.pos.length / 3, at = p.attributes, pos = read(at.POSITION);
  for (const [k, list] of [['pos', pos], ['nor', read(at.NORMAL)], ['uv', read(at.TEXCOORD_0)], ['col', at.COLOR_0 === undefined ? new Uint16Array((pos.length / 3) * 4).fill(65535) : read(at.COLOR_0)]]) for (const v of list) g[k].push(v);
  for (const v of read(p.indices)) g.idx.push(v + base);
}

for (const [index, g] of groups) {
  const from = doc.materials[index];
  let { pos, nor, uv, col } = g, keep = new Uint32Array(g.idx);
  before += keep.length / 3;
  if (leaves[from.name]) ({ pos, idx: keep } = thinLeaves({ pos, idx: keep }, leaves[from.name]));
  else if (from.name.endsWith('_main')) {
    pos = new Float32Array(pos);
    const count = pos.length / 3, at = new Float32Array(count * 5);
    for (let i = 0; i < count; i++) {
      // Di model aslinya cat hijau bawah menutupi kaki pintu. Pintunya dimajukan sedikit.
      if (kind === 'musala' && pos[i * 3 + 2] > 3.9 && Math.abs(pos[i * 3]) < 0.87 && pos[i * 3 + 1] < 3.3) pos[i * 3 + 2] += 0.045;
      at.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 5);
    }
    keep = M.simplifyWithAttributes(keep, pos, 3, at, 5, [0.04, 0.04, 0.04, 0.05, 0.05], null, 0, 0.012, ['ErrorAbsolute', 'Prune'])[0];
  } else ({ pos, nor, uv, col, idx: keep } = rebuild({ pos, nor, uv, col, idx: keep }, LOOK[from.name][3]));
  const map = new Map();
  for (const v of keep) if (!map.has(v)) map.set(v, map.size);
  const ids = [...map.keys()], m = ids.length, P = new Int16Array(m * 4), N = new Int8Array(m * 4), T = new Uint16Array(m * 2), C = new Uint8Array(m * 4), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const range = [0, 1].map((k) => ids.reduce(([a, b], v) => [Math.min(a, uv[v * 2 + k]), Math.max(b, uv[v * 2 + k])], [1e9, -1e9]));
  ids.forEach((v, i) => {
    [-pos[v * 3], pos[v * 3 + 1], -pos[v * 3 + 2]].forEach((x, k) => { const q = Math.round((x * SCALE / far) * 32767); P[i * 4 + k] = q; lo[k] = Math.min(lo[k], q); hi[k] = Math.max(hi[k], q); });
    N.set([-nor[v * 3], nor[v * 3 + 1], -nor[v * 3 + 2]].map((x) => Math.round(x * 127)), i * 4);
    T.set([0, 1].map((k) => Math.round(((uv[v * 2 + k] - range[k][0]) / (range[k][1] - range[k][0] || 1)) * 65535)), i * 2);
    C.set([0, 1, 2, 3].map((k) => col[v * 4 + k] >> 8), i * 4);
  });
  const [name, rough, metal] = LOOK[from.name], KHR_texture_transform = { offset: range.map((r) => r[0]), scale: range.map((r) => r[1] - r[0] || 1) }, use = (k) => ({ index: image(`${name}_${k}`), extensions: { KHR_texture_transform } }), pbr = from.pbrMetallicRoughness, big = m > 65535;
  materials.push({ name: from.name, ...(leaves[from.name] ? { alphaMode: 'MASK', alphaCutoff: 0.5, doubleSided: true } : {}), normalTexture: use('normal'), pbrMetallicRoughness: { ...(pbr.baseColorFactor ? { baseColorFactor: pbr.baseColorFactor } : {}), baseColorTexture: use('warna'), roughnessFactor: rough, metallicFactor: metal, ...(name === 'utama' ? { metallicRoughnessTexture: use('orm') } : {}) } });
  primitives.push({ material: materials.length - 1, attributes: {
    POSITION: acc({ bufferView: push(P, { target: 34962, byteStride: 8 }), componentType: 5122, normalized: true, count: m, type: 'VEC3', min: lo, max: hi }),
    NORMAL: acc({ bufferView: push(N, { target: 34962, byteStride: 4 }), componentType: 5120, normalized: true, count: m, type: 'VEC3' }),
    TEXCOORD_0: acc({ bufferView: push(T, { target: 34962 }), componentType: 5123, normalized: true, count: m, type: 'VEC2' }),
    COLOR_0: acc({ bufferView: push(C, { target: 34962 }), componentType: 5121, normalized: true, count: m, type: 'VEC4' }),
  }, indices: acc({ bufferView: push(big ? new Uint32Array(keep.map((v) => map.get(v))) : new Uint16Array([...keep].map((v) => map.get(v))), { target: 34963 }), componentType: big ? 5125 : 5123, count: keep.length, type: 'SCALAR' }) });
  after += keep.length / 3;
  console.log(from.name, keep.length / 3, 'segitiga,', m, 'titik');
}
const used = ['EXT_texture_webp', 'KHR_mesh_quantization', 'KHR_texture_transform'];
let json = Buffer.from(JSON.stringify({ asset: { version: '2.0', generator: 'scripts/bangunan.mjs', copyright: doc.asset.copyright }, extensionsUsed: used, extensionsRequired: used, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: kind, mesh: 0, scale: [far, far, far] }], meshes: [{ primitives }], accessors, materials, textures, images, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }], bufferViews: views, buffers: [{ byteLength: length }] }));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
const head = Buffer.alloc(20), mid = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + length, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
mid.writeUInt32LE(length, 0); mid.writeUInt32LE(0x004e4942, 4);
writeFileSync(out, Buffer.concat([head, json, mid, ...chunks]));
console.log(`${before} -> ${after} segitiga,`, out, Math.round((28 + json.length + length) / 1024), 'KB');
