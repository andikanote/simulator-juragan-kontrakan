import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PAK_JUNED, animate, makeCharacter, type Character } from './character';
import { lampLit } from './doors';
import { EYE, Face, LID, LIPS, SHAPES, move, nameShapes } from './face';
import { enhance } from './materials';

// Pak Juned dari model 3D bertekstur. Rangkanya dipasang oleh scripts/rig-juned.py dengan nama tulang yang sama,
// jadi semua gerakan, IK, dan ekspresi memakai kode yang sama dengan karakter lain.
/** Letak mata dan mulut di model, dalam meter pada pose patungnya. */
const FACE = { mouth: 1.4856, eyes: [[0.048, 1.5775], [-0.052, 1.5775]], head: 1.44, skin: '#bd8059' };
/** Kepala model ini lebih besar, jadi gerak wajahnya dikuatkan supaya tetap terbaca. Rahang lebih kecil karena bibirnya menyatu. */
const GAIN = 1.7, JAW = 1.15;
const FIT = (EYE[1] - LIPS) / (FACE.eyes[0][1] - FACE.mouth);

/** Pisahkan wajah dari badan, supaya blendshape hanya dihitung di titik yang memang bergerak. */
function split(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = p.count, shift = SHAPES.map(() => new Float32Array(n * 3)), moves = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const y = p.getY(i);
    if (y < 1.4 || y > 1.69 || p.getZ(i) < 0.02) continue;
    // Bidang gerak wajah ditulis untuk wajah lama, jadi titiknya dipetakan dulu ke ukuran wajah itu.
    SHAPES.forEach((s, k) => move(s, 'kulit', p.getX(i) * (EYE[0] / 0.05), LIPS + (y - FACE.mouth) * FIT, p.getZ(i)).forEach((v, a) => { if (Math.abs(v) > 2e-5) { shift[k][i * 3 + a] = (v / FIT) * (s === 'jawOpen' ? JAW : GAIN); moves[i] = 1; } }));
  }
  const idx = g.index!, pick = (want: boolean) => {
    const map = new Map<number, number>(), index: number[] = [];
    for (let t = 0; t < idx.count; t += 3) {
      const tri = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
      if (tri.some((v) => moves[v]) !== want) continue;
      for (const v of tri) { if (!map.has(v)) map.set(v, map.size); index.push(map.get(v)!); }
    }
    const from = [...map.keys()], out = new THREE.BufferGeometry().setIndex(index);
    const take = (a: ArrayLike<number>, size: number, Type: typeof Float32Array | typeof Uint16Array) => { const r = new Type(from.length * size); from.forEach((v, i) => { for (let c = 0; c < size; c++) r[i * size + c] = a[v * size + c]; }); return new THREE.BufferAttribute(r, size); };
    for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, take(a.array, a.itemSize, name === 'skinIndex' ? Uint16Array : Float32Array));
    if (want) { out.morphTargetsRelative = true; out.morphAttributes.position = shift.map((s) => take(s, 3, Float32Array)); nameShapes(out, SHAPES); }
    return out;
  };
  return { wajah: pick(true), badan: pick(false) };
}

/** Kelopak yang turun menutupi mata saat berkedip, mengikuti permukaan mata di modelnya. `shut` 0 terbuka, 1 tertutup. */
function eyelid(face: THREE.Mesh, cx: number, cy: number, mat: THREE.Material) {
  const n = 12, m = 6, GRID = 14, pos = new Float32Array((n + 1) * (m + 1) * 3), idx: number[] = [], g = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(pos, 3);
  // Kedalaman permukaan mata disimpan sekali dalam kisi kecil.
  const ray = new THREE.Raycaster(), from = new THREE.Vector3(), back = new THREE.Vector3(0, 0, -1), depth: number[] = [];
  for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) {
    ray.set(from.set(cx + LID.rx * ((i / GRID) * 2 - 1), cy + LID.ry * ((j / GRID) * 2 - 1), 1), back);
    depth.push(ray.intersectObject(face, false)[0]?.point.z ?? 0.1);
  }
  const deep = (a: number, b: number) => {
    const u = THREE.MathUtils.clamp((a + 1) / 2, 0, 0.9999) * GRID, v = THREE.MathUtils.clamp((b + 1) / 2, 0, 0.9999) * GRID, i = Math.floor(u), j = Math.floor(v), d = (x: number, y: number) => depth[y * (GRID + 1) + x];
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(d(i, j), d(i + 1, j), u - i), THREE.MathUtils.lerp(d(i, j + 1), d(i + 1, j + 1), u - i), v - j);
  };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const p = j * (n + 1) + i; idx.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2); }
  g.setAttribute('position', at); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, mat);
  mesh.position.set(cx, cy - FACE.head, 0); mesh.receiveShadow = true; mesh.visible = false;
  let last = 0;
  return { mesh, set(shut: number) {
    mesh.visible = shut > 0.06;
    if (!mesh.visible || Math.abs(shut - last) < 0.01) return;
    last = shut;
    const low = 0.9 + (LID.shut - 0.12 - 0.9) * shut;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const a = (i / n) * 2 - 1, h = Math.sqrt(Math.max(0, 1 - a * a)), b = h * (1 + (low - 1) * (j / m));
      at.setXYZ(j * (n + 1) + i, LID.rx * a, LID.ry * b, deep(a, b) + 0.0025 * h);
    }
    at.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  } };
}

export async function loadJuned(url = '/pak-juned.glb'): Promise<Character> {
  try {
    const gltf = await new GLTFLoader().loadAsync(url);
    return fromModel(gltf.scene);
  } catch (e) {
    // Tanpa berkas modelnya, permainan tetap jalan dengan Pak Juned yang lama.
    console.warn('Model Pak Juned gagal dimuat, memakai bentuk lama.', e);
    const old = makeCharacter(PAK_JUNED, true);
    lampLit(old, 0);
    return old;
  }
}

export function fromModel(scene: THREE.Object3D): Character {
  let source: THREE.SkinnedMesh | undefined;
  scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) source = o as THREE.SkinnedMesh; });
  if (!source) throw new Error('Model tidak punya rangka.');
  const { skeleton } = source, root = new THREE.Group(), face = new Face(0.37), mat = enhance(source.material as THREE.MeshStandardMaterial, { model: true });
  if (mat.map) mat.map.anisotropy = 4;
  // Bagian dalam lengan baju ikut digambar, supaya ujungnya tidak terlihat bolong saat lengan terangkat.
  mat.side = THREE.DoubleSide;
  root.add(skeleton.bones[0]);
  const parts = split(source.geometry);
  source.geometry.dispose();
  for (const name of ['wajah', 'badan'] as const) {
    const mesh = new THREE.SkinnedMesh(parts[name], mat);
    mesh.name = name; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh); mesh.bind(skeleton, new THREE.Matrix4());
    if (name === 'wajah') mesh.morphTargetInfluences = face.out;
  }
  const lidMat = enhance(new THREE.MeshStandardMaterial({ color: FACE.skin, roughness: 0.6 }), { model: true });
  const plain = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', parts.wajah.attributes.position).setIndex(parts.wajah.index));
  const head = skeleton.getBoneByName('head')!, lids = FACE.eyes.map(([x, y], i) => {
    const lid = eyelid(plain, x, y, lidMat);
    lid.mesh.name = `kelopak_${i ? 'R' : 'L'}`;
    head.add(lid.mesh);
    return lid;
  });
  const ch = animate(root, skeleton, face), update = ch.update;
  ch.update = (dt, alive) => { update(dt, alive); lids.forEach((l, i) => l.set(face.out[i])); };
  return ch;
}
