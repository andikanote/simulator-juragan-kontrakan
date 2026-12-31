// Meringankan model gerobak bakso untuk game: dua tingkat kerapatan, arah depan +z, dan tekstur WebP kecil.
// Atap dan papan namanya dipisah, supaya gerobak kedua bisa memakai atap dan papan sendiri.
// Jalankan: node scripts/gerobak.mjs bakso_cart_hero_4k.glb folder-tekstur public/gerobak.glb
// Folder tekstur berisi color.webp, normal.webp, orm.webp, dan clear.webp yang sudah dikecilkan dari tekstur aslinya.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as M } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

const [src, tex, out] = process.argv.slice(2);
await M.ready;
const file = readFileSync(src), n = file.readUInt32LE(12), doc = JSON.parse(file.subarray(20, 20 + n)), bin = file.subarray(28 + n);
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, KIND = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
function read(i) {
  const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], T = KIND[a.componentType], size = SIZE[a.type], from = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  if (v.byteStride && v.byteStride !== size * T.BYTES_PER_ELEMENT) throw new Error('Data berselang belum didukung.');
  return new T(bin.buffer.slice(from, from + a.count * size * T.BYTES_PER_ELEMENT));
}
/** Gabungkan primitif satu benda. */
function join(prims) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const p of prims) {
    const base = pos.length / 3, [a, b, c] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => read(p.attributes[k]));
    for (const v of a) pos.push(v); for (const v of b) nor.push(v); for (const v of c) uv.push(v);
    for (const v of read(p.indices)) idx.push(v + base);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}
/** Sederhanakan sambil menjaga arah permukaan dan letak tekstur. */
function thin(g, tris, error, quiet = false, keep = false) {
  const count = g.pos.length / 3, at = new Float32Array(count * 5);
  for (let i = 0; i < count; i++) at.set([g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2], g.uv[i * 2], g.uv[i * 2 + 1]], i * 5);
  const [idx, err] = M.simplifyWithAttributes(g.idx, g.pos, 3, at, 5, [0.35, 0.35, 0.35, 1, 1], null, tris * 3, error, keep ? [] : ['Prune']);
  const map = new Map(), o = { pos: [], nor: [], uv: [], idx: [] };
  for (const v of idx) {
    if (!map.has(v)) { map.set(v, map.size); o.pos.push(g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]); o.nor.push(g.nor[v * 3], g.nor[v * 3 + 1], g.nor[v * 3 + 2]); o.uv.push(g.uv[v * 2], g.uv[v * 2 + 1]); }
    o.idx.push(map.get(v));
  }
  if (!quiet) console.log(`  ${g.idx.length / 3} -> ${o.idx.length / 3} segitiga, galat ${err.toFixed(4)}`);
  return o;
}

/** Pecah menjadi benda yang tidak saling menempel, lalu sederhanakan satu per satu, supaya butir bakso yang kecil tidak ikut hilang. `slack` pergeseran terbesar dalam meter, lebih longgar untuk mi kering yang segitiganya ribuan. */
function thinEach(g, slack) {
  const count = g.pos.length / 3, spot = new Map(), at = new Int32Array(count), up = [], top = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let i = 0; i < count; i++) { const k = [0, 1, 2].map((c) => Math.round(g.pos[i * 3 + c] * 1e4)).join(); if (!spot.has(k)) { spot.set(k, up.length); up.push(up.length); } at[i] = spot.get(k); }
  for (let i = 0; i < g.idx.length; i += 3) { const a = top(at[g.idx[i]]); up[top(at[g.idx[i + 1]])] = a; up[top(at[g.idx[i + 2]])] = a; }
  const parts = new Map(), out = { pos: [], nor: [], uv: [], idx: [] };
  for (const v of g.idx) { const k = top(at[v]); if (!parts.has(k)) parts.set(k, []); parts.get(k).push(v); }
  for (const list of parts.values()) {
    const ids = [...new Set(list)], to = new Map(ids.map((v, i) => [v, i])), take = (a, n) => new Float32Array(ids.flatMap((v) => [...a.subarray(v * n, v * n + n)]));
    const p = { pos: take(g.pos, 3), nor: take(g.nor, 3), uv: take(g.uv, 2), idx: new Uint32Array(list.map((v) => to.get(v))) };
    const size = Math.max(...[0, 1, 2].map((c) => { let a = 9, b = -9; for (let i = c; i < p.pos.length; i += 3) { a = Math.min(a, p.pos[i]); b = Math.max(b, p.pos[i]); } return b - a; }));
    const limit = Math.min(0.3, (slack * (list.length > 15000 ? 2.5 : 1)) / size), some = thin(p, 0, limit, true), t = some.idx.length ? some : thin(p, 0, limit, true, true), base = out.pos.length / 3;
    for (const k of ['pos', 'nor', 'uv']) for (const v of t[k]) out[k].push(v);
    for (const v of t.idx) out.idx.push(v + base);
  }
  console.log(`  ${parts.size} benda, ${g.idx.length / 3} -> ${out.idx.length / 3} segitiga`);
  return out;
}
/** Ambil segitiga yang lolos saringan. `test` menerima ketiga titiknya. */
function pick(g, test) {
  const at = (v) => [g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]], idx = [];
  for (let i = 0; i < g.idx.length; i += 3) if (test([at(g.idx[i]), at(g.idx[i + 1]), at(g.idx[i + 2])])) idx.push(g.idx[i], g.idx[i + 1], g.idx[i + 2]);
  return { ...g, idx: new Uint32Array(idx) };
}
const low = (t) => Math.min(...t.map((p) => p[1])), high = (t) => Math.max(...t.map((p) => p[1])), all = (t, f) => t.every(f);
const roof = (t) => low(t) > 1.78 && !(high(t) - low(t) < 0.001 && high(t) > 1.845 && high(t) < 1.862);
const sign = (t) => low(t) > 1.63 && high(t) < 1.84 && (all(t, (p) => Math.abs(p[2]) > 0.3205 && Math.abs(p[2]) < 0.3235) || all(t, (p) => Math.abs(p[0]) > 0.741 && Math.abs(p[0]) < 0.743));

const chunks = [], views = [], accessors = [], meshes = [], nodes = [];
let length = 0;
const push = (data, extra = {}) => { const b = Buffer.from(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength), pad = (4 - (b.length % 4)) % 4; views.push({ buffer: 0, byteOffset: length, byteLength: b.length, ...extra }); chunks.push(b, Buffer.alloc(pad)); length += b.length + pad; return views.length - 1; };
const acc = (o) => accessors.push(o) - 1;
function add(name, g, material, at) {
  const count = g.pos.length / 3, far = g.pos.reduce((m, v) => Math.max(m, Math.abs(v)), 0), pos = new Int16Array(count * 4), nor = new Int8Array(count * 4), uv = new Uint16Array(count * 2), min = [1e6, 1e6, 1e6], max = [-1e6, -1e6, -1e6];
  for (let i = 0; i < count; i++) {
    // Di model aslinya gagang menghadap +x. Di game, depan gerobak +z.
    const p = [g.pos[i * 3 + 2], g.pos[i * 3 + 1], -g.pos[i * 3]].map((v) => Math.round((v / far) * 32767)), l = Math.hypot(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]) || 1;
    pos.set(p, i * 4); p.forEach((v, k) => { min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v); });
    nor.set([g.nor[i * 3 + 2], g.nor[i * 3 + 1], -g.nor[i * 3]].map((v) => Math.round((v / l) * 127)), i * 4);
    uv.set([g.uv[i * 2], g.uv[i * 2 + 1]].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 65535)), i * 2);
  }
  const big = count > 65535, index = big ? new Uint32Array(g.idx) : new Uint16Array(g.idx);
  meshes.push({ name, primitives: [{ material, attributes: {
    POSITION: acc({ bufferView: push(pos, { target: 34962, byteStride: 8 }), componentType: 5122, normalized: true, count, type: 'VEC3', min, max }),
    NORMAL: acc({ bufferView: push(nor, { target: 34962, byteStride: 4 }), componentType: 5120, normalized: true, count, type: 'VEC3' }),
    TEXCOORD_0: acc({ bufferView: push(uv, { target: 34962 }), componentType: 5123, normalized: true, count, type: 'VEC2' }),
  }, indices: acc({ bufferView: push(index, { target: 34963 }), componentType: big ? 5125 : 5123, count: index.length, type: 'SCALAR' }) }] });
  nodes.push({ name, mesh: meshes.length - 1, scale: [far, far, far], ...(at ? { translation: [at[2], at[1], -at[0]] } : {}) });
}

const node = (k) => doc.nodes.find((x) => x.name.startsWith(k)), prims = (k) => doc.meshes[node(k).mesh].primitives, kind = (p) => doc.materials[p.material].name.replace(/^.*_(main|clear|white|bulb)$/, '$1');
const body = prims('bodywork'), of = (...k) => join(body.filter((p) => k.includes(kind(p))));
for (const [level, wheel, error] of [['dekat', 1300, 0.03], ['jauh', 420, 0.05]]) {
  console.log(level);
  const whole = of('main', 'white');
  const rest = pick(whole, (t) => !roof(t) && !sign(t));
  add(`${level}_badan`, level === 'dekat' ? thinEach(rest, 0.006) : thin(rest, 4000, error), 0);
  add(`${level}_atap`, thin(pick(whole, roof), 200, 0.002), 0);
  add(`${level}_papan`, thin(pick(whole, sign), 8, 0), 0);
  add(`${level}_kaca`, thin(of('clear'), 48, 0), 1);
  add(`${level}_lampu`, thin(of('bulb'), level === 'dekat' ? 160 : 40, 0.2), 2);
  for (const [k, name] of [['wheel_back', 'roda_kanan'], ['wheel_front', 'roda_kiri']]) add(`${level}_${name}`, thin(join(prims(k)), wheel, error), 0, node(k).translation);
}
const images = ['color', 'normal', 'orm', 'clear'].map((k) => ({ name: k, mimeType: 'image/webp', bufferView: push(readFileSync(`${tex}/${k}.webp`)) })), bulb = doc.materials.find((m) => m.name.endsWith('_bulb'));
const gltf = {
  asset: { version: '2.0', generator: 'scripts/gerobak.mjs', copyright: doc.asset.copyright }, extensionsUsed: ['EXT_texture_webp', 'KHR_mesh_quantization', 'KHR_materials_emissive_strength'], extensionsRequired: ['EXT_texture_webp', 'KHR_mesh_quantization'],
  scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors,
  materials: [
    { name: 'badan', normalTexture: { index: 1 }, occlusionTexture: { index: 2 }, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 2 } } },
    { name: 'kaca', alphaMode: 'BLEND', pbrMetallicRoughness: { baseColorTexture: { index: 3 }, metallicFactor: 0, roughnessFactor: 0.12 } },
    { name: 'lampu', emissiveFactor: bulb.emissiveFactor, extensions: bulb.extensions, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.4 } },
  ],
  textures: images.map((_, i) => ({ sampler: 0, extensions: { EXT_texture_webp: { source: i } } })), images, samplers: [{ magFilter: 9729, minFilter: 9987 }], bufferViews: views, buffers: [{ byteLength: length }],
};
let json = Buffer.from(JSON.stringify(gltf)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
const head = Buffer.alloc(20), mid = Buffer.alloc(8);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + length, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
mid.writeUInt32LE(length, 0); mid.writeUInt32LE(0x004e4942, 4);
writeFileSync(out, Buffer.concat([head, json, mid, ...chunks]));
console.log(out, Math.round((28 + json.length + length) / 1024), 'KB');
