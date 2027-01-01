import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Builder, boxGeo, paint, sign, type Collider } from './build';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MASJID } from './layout';
import { enhance } from './materials';

// Musala dari model 3D karya PandhuWibowo (CC BY 4.0), diringankan oleh scripts/bangunan.mjs.
/** Titik tengah bangunannya. Pas di antara Rumah Juragan dan rumah sebelahnya, pintunya menghadap jalan. */
export const MOSQUE = { x: MASJID.x, z: MASJID.z };

/** Kaca di model ini satu tekstur dengan pintu, kusen, dan pengeras suara, jadi dikenali dari warnanya: gelap kebiruan di musala, dan jauh lebih biru daripada merah di rumah. */
const DARK = 'step(c.r, c.b) * (1.0 - smoothstep(0.03, 0.06, max(c.r, max(c.g, c.b))))';
export const BLUE = 'smoothstep(1.2, 1.5, c.b / max(c.r, 0.002))';
function lit<T extends THREE.Material>(mat: T, pane: string): T {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 c = diffuseColor.rgb; totalEmissiveRadiance += uLampColor * ${pane} * smoothstep(0.3, 0.6, uNight) * 0.55; }`);
  };
  mat.customProgramCacheKey = () => `${key}kaca${pane}`;
  return mat;
}

/** Muat model musala. Kalau gagal, hasilnya null dan kampung memakai musala bentuk lama. */
export const loadMosque = () => loadBuilding('musala', 'small_mosque_main', DARK, MOSQUE, true);
/** Lubang pintu: daun pintu di modelnya menyatu dengan dinding, jadi bagian itu tidak digambar. Bentuknya lengkung, sama dengan kusennya. */
const HOLE = { w: MASJID.door, y: 2.08, rise: 0.5 };
function carve(mat: THREE.Material) {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey(), n = (v: number) => v.toFixed(3);
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { vec3 q = vWPos - vec3(${n(MASJID.x)}, 0.0, ${n(MASJID.front)}); float up = max(0.0, q.y - ${n(HOLE.y)}) / ${n(HOLE.rise)};
        if (abs(q.z) < 0.34 && q.y > ${n(MASJID.floor + 0.004)} && up < 1.0 && abs(q.x) < ${n(HOLE.w)} * sqrt(1.0 - up * up)) discard; }`);
  };
  mat.customProgramCacheKey = () => `${key}pintu`; mat.userData.hole = true;
}

/** `glass` nama bahan yang memuat kaca jendela dan `pane` cara mengenali kacanya, supaya menyala saat malam. */
export async function loadBuilding(file: string, glass: string, pane: string, at: { x: number; z: number }, door = false): Promise<THREE.Object3D | null> {
  try {
    const root = (await new GLTFLoader().loadAsync(`/${file}.glb`)).scene;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      if (m.map) m.map.anisotropy = 4;
      enhance(m, { matte: m.alphaTest > 0 }); if (m.name === glass) lit(m, pane); if (door) carve(m);
      mesh.castShadow = mesh.receiveShadow = true;
    });
    root.position.set(at.x, 0, at.z);
    root.updateMatrixWorld(true); root.traverse((o) => { o.matrixAutoUpdate = false; });
    return root;
  } catch (e) { console.warn(`Model ${file} gagal dimuat, memakai bentuk lama.`, e); return null; }
}

/** Dinding musala untuk tabrakan. Tembok depannya terputus di pintu. */
export function mosqueWalls(): Collider[] {
  const { x, z, in: r, front, door } = MASJID, wall = (x0: number, x1: number, z0: number, z1: number, h = 4.5): Collider => ({ x0, x1, z0, z1, h });
  return [
    wall(x - r - 0.6, x - r, front - 0.1, z + r + 0.5), wall(x + r, x + r + 0.6, front - 0.1, z + r + 0.5), wall(x - r, x + r, z + r, z + r + 0.5), wall(x - r, x - door - 0.02, front - 0.1, front + 0.1), wall(x + door + 0.02, x + r, front - 0.1, front + 0.1),
    { ...wall(x - r, x + r, front, z + r), y0: 3.55 }, { ...wall(x - 2.9, x + 2.9, z - 4.7, front), y0: 2.85 },
    // Tiang serambi, dan undakan yang hanya bisa dinaiki dari tengah.
    ...[-1.89, 1.89].map((d) => ({ x0: x + d - 0.18, x1: x + d + 0.18, z0: 37.64, z1: 38, h: 2.8, body: true })), { ...wall(x - 4.1, x - 1.32, 36.4, 37.06, 0.4), body: true }, { ...wall(x + 1.32, x + 4.1, 36.4, 37.06, 0.4), body: true }, wall(x - 4.3, x - 3.55, 37.06, front, 0.9), wall(x + 3.55, x + 4.3, 37.06, front, 0.9),
  ];
}
/** Daun pintu yang bisa dibuka, karpet bergaris saf, mihrab, mimbar, dan rak mushaf. */
export class MosqueRoom {
  private leaves: THREE.Mesh[] = []; private angle = 0; private shut: Collider;
  constructor(scene: THREE.Scene, private colliders: Collider[], bulb: (x: number, y: number, z: number, power: number) => void, mats: Record<'plain' | 'wood' | 'cloth', THREE.Material>) {
    const { x, z, in: r, front, door, floor: f } = MASJID;
    this.shut = { x0: x - door, x1: x + door, z0: front - 0.05, z1: front + 0.05, h: 2.6 };
    // Daunnya bergerak, jadi tidak ikut dicatat sebagai benda diam.
    const swing = mats.plain.clone(); swing.onBeforeCompile = mats.plain.onBeforeCompile; swing.customProgramCacheKey = mats.plain.customProgramCacheKey; swing.userData = { ...mats.plain.userData, hole: true };
    for (const s of [-1, 1]) {
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(door, 0); shape.lineTo(door, HOLE.y - f + HOLE.rise); for (let i = 1; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; shape.lineTo(door - Math.sin(a) * door, HOLE.y - f + Math.cos(a) * HOLE.rise); } shape.lineTo(0, 0);
      const parts = [paint(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025), '#6f4327'), ...[0.16, 1.02].flatMap((y) => [-1, 1].map((e) => boxGeo(door / 2, y, e * 0.03, door - 0.2, y < 0.5 ? 0.68 : 0.74, 0.015, '#835432'))), ...[-1, 1].map((e) => boxGeo(door - 0.07, 1, e * 0.045, 0.03, 0.2, 0.04, '#c9a54a'))].map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; });
      const leaf = new THREE.Mesh(mergeGeometries(parts)!, swing); leaf.scale.x = -s; leaf.position.set(x + s * door, f, front + 0.06); leaf.castShadow = leaf.receiveShadow = true; scene.add(leaf); this.leaves.push(leaf);
    }
    const b = new Builder(), green = '#2f6a4d';
    b.box(x, f, z, r * 2 - 0.1, 0.012, r * 2 - 0.1, green);
    // Garis saf di belakang tumit tiap baris, menghadap barat.
    for (const row of [-0.9, 0.35, 1.6, 2.85]) b.box(x + row + 0.19, f + 0.012, z + 0.1, 0.05, 0.004, r * 2 - 0.5, '#d9c27a');
    for (let k = -4; k <= 4; k++) for (const row of [-0.9, 0.35, 1.6, 2.85]) b.box(x + row - 0.42, f + 0.012, z + 0.15 + k * 0.68, 0.96, 0.002, 0.04, '#3d7d5d');
    // Mihrab di dinding barat dengan lengkung hijau, sajadah imam, mimbar kecil, dan mikrofon.
    const wx = x - r + 0.02, arch = (w: number, h: number, c: string, out: number) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w * 0.6); s.quadraticCurveTo(w / 2, h - w * 0.15, 0, h); s.quadraticCurveTo(-w / 2, h - w * 0.15, -w / 2, h - w * 0.6); b.add(new THREE.ExtrudeGeometry(s, { depth: out, bevelEnabled: false }).rotateY(Math.PI / 2).translate(wx, f, z), c); };
    arch(2, 2.42, '#e3dcc6', 0.05); arch(1.74, 2.24, '#2f6a4d', 0.07); arch(1.5, 2.07, '#123f34', 0.09);
    b.box(x - 2.4, f + 0.012, z, 1.25, 0.008, 0.72, '#8c2f36').box(x - 2.4, f + 0.02, z, 1.1, 0.002, 0.56, '#b8894a');
    b.box(x - r + 0.32, f, z + 1.75, 0.5, 1.05, 0.62, '#7a4a2a').box(x - r + 0.34, f + 1.05, z + 1.75, 0.56, 0.05, 0.7, '#8f5a35').box(x - 2.75, f, z - 0.62, 0.025, 1.45, 0.025, '#2b2c2f').box(x - 2.72, f + 1.45, z - 0.56, 0.05, 0.05, 0.12, '#1b1c1e');
    // Rak mushaf, tempat mukena, kipas dinding, dan jam.
    b.box(x + r - 0.18, f, z + 2.5, 0.3, 1.25, 1.1, '#8f5a35'); for (let k = 0; k < 9; k++) b.box(x + r - 0.36, f + 0.16 + Math.floor(k / 5) * 0.5, z + 2.08 + (k % 5) * 0.2, 0.06, 0.3, 0.14, ['#2f6a4d', '#8c2f36', '#264b7a'][k % 3]);
    b.box(x - r + 0.03, 2.95, z, 0.03, 0.34, 1.9, '#123f34');
    for (const e of [-1, 1]) b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 14).rotateZ(Math.PI / 2).translate(x + e * (r - 0.12), 2.75, z - 1.6), '#d5d8d6');
    const room = b.mesh(mats.plain); room.receiveShadow = true; scene.add(room);
    const plate = sign(['Musala Al-Ikhlas'], { w: 1.8, h: 0.28, bg: '#123f34', fg: '#ecd795' }); plate.position.set(x - r + 0.06, 3.12, z); plate.rotation.y = Math.PI / 2; scene.add(plate);
    bulb(x - 1.2, 3.34, z, 2.3); bulb(x + 1.7, 3.34, z + 0.6, 1.9);
  }
  /** Pintunya dibuka dari menjelang Subuh sampai selesai Isya, dan selama masih ada orang di dalam. */
  update(dt: number, open: boolean): boolean {
    const was = this.angle; this.angle = THREE.MathUtils.damp(was, open ? 1.75 : 0, 3, dt); if (Math.abs(this.angle - (open ? 1.75 : 0)) < 0.01) this.angle = open ? 1.75 : 0;
    this.leaves.forEach((l, i) => { l.rotation.y = this.angle * (i ? 1 : -1); });
    const has = this.colliders.indexOf(this.shut); if (open && has >= 0) this.colliders.splice(has, 1); else if (!open && has < 0 && this.angle < 0.3) this.colliders.push(this.shut);
    return this.angle !== was;
  }
}
