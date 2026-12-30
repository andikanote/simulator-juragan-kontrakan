import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder, boxGeo, paint } from './build';
import { crowdShapes } from './character';
import { GATE_X, STREET } from './layout';
import type { Splash } from './splash';
import { LAMP_2700K, U, enhance } from './materials';

// Dokumen meminta 40 orang bergerak di dekat pemain; sekarang 64, 100 sosok sederhana di kejauhan, 20 kendaraan.
export const NEAR = 64, FAR = 100, VEHICLES = 20;
const SPAN = 92;

interface Walker { path: [number, number][]; loop: 'wrap' | 'pingpong' | 'ring' | 'stand' | 'sit'; seg: number; t: number; dir: 1 | -1; speed: number; scale: number; phase: number; x: number; z: number; rot: number }
interface Far { x: number; z: number; v: number; phase: number }
interface Vehicle { kind: number; slot: number; x: number; z: number; dir: 1 | -1; v: number; max: number; len: number; active: boolean }

const SHIRTS = ['#d5533f', '#3f78b5', '#e7b23c', '#5a9560', '#f1ead9', '#8b5fa0', '#35424f', '#de8a4a', '#6fb0b5', '#c7688a'];
const PAINTS = ['#c63d32', '#f0eee8', '#39424e', '#2f6eae', '#9aa3a8', '#d9a02f'];

export const wheel = (x: number, z: number, r: number) => paint(new THREE.CylinderGeometry(r, r, 0.22, 10).rotateX(Math.PI / 2).translate(x, r, z), '#18181b');
/** Bodi kendaraan dari siluet samping, dengan tepi membulat. */
export const hull = (pts: [number, number][], width: number, bevel: number, color: string, z = 0) => {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1 });
  return paint(g.translate(0, 0, z - width / 2 + bevel), color);
};
export const wheels = (x: number, z: number, r: number) => [x, -x].flatMap((a) => [z, -z].flatMap((c) => [wheel(a, c, r), paint(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.24, 8).rotateX(Math.PI / 2).translate(a, r, c), '#a3a9ae')]));
const carGeo = () => mergeGeometries([
  hull([[-1.9, 0.42], [1.88, 0.42], [1.9, 0.78], [1.72, 0.92], [0.85, 1.02], [-1.72, 1.06], [-1.92, 0.92]], 1.68, 0.09, '#fff'),
  hull([[-1.5, 1.05], [0.78, 1.03], [0.16, 1.56], [-1.16, 1.58]], 1.46, 0.07, '#26323b'), hull([[-1.12, 1.56], [0.14, 1.54], [0.08, 1.64], [-1.05, 1.66]], 1.36, 0.05, '#fff'),
  boxGeo(-0.38, 1.3, 0.76, 0.08, 0.55, 0.04, '#fff'), boxGeo(-0.38, 1.3, -0.76, 0.08, 0.55, 0.04, '#fff'), boxGeo(1.93, 0.52, 0, 0.1, 0.16, 1.5, '#2a2c30'), boxGeo(-1.95, 0.52, 0, 0.1, 0.16, 1.5, '#2a2c30'),
  boxGeo(1.97, 0.5, 0, 0.02, 0.12, 0.5, '#e8e6d8'), boxGeo(0.72, 1.08, 0.88, 0.12, 0.12, 0.14, '#26323b'), boxGeo(0.72, 1.08, -0.88, 0.12, 0.12, 0.14, '#26323b'), ...wheels(1.2, 0.76, 0.33),
])!;
const angkotGeo = () => mergeGeometries([
  hull([[-1.85, 0.4], [1.8, 0.4], [1.86, 0.95], [1.5, 1.72], [1.3, 1.82], [-1.78, 1.86], [-1.88, 1.7]], 1.62, 0.09, '#fff'),
  boxGeo(-0.45, 1.38, 0, 2.3, 0.48, 1.66, '#26323b'), boxGeo(1.7, 1.33, 0, 0.1, 0.52, 1.38, '#26323b', { rz: 0.45 }), boxGeo(0, 0.82, 0, 3.6, 0.13, 1.65, '#e9c34a'), boxGeo(-0.5, 1.02, 0.83, 0.95, 1.2, 0.03, '#15191c'),
  boxGeo(1.3, 1.95, 0, 0.3, 0.2, 0.9, '#f4efe2'), boxGeo(1.88, 0.5, 0, 0.1, 0.18, 1.5, '#2a2c30'), ...wheels(1.15, 0.74, 0.32),
])!;
const capsule = (r: number, len: number, x: number, y: number, z: number, tilt: number, color: string) => paint(new THREE.CapsuleGeometry(r, len, 2, 6).rotateZ(tilt).translate(x, y, z), color);
const motorGeo = () => mergeGeometries([
  wheel(0.66, 0, 0.3), wheel(-0.62, 0, 0.3), hull([[-0.85, 0.72], [-0.2, 0.52], [0.25, 0.42], [0.42, 0.52], [0.3, 0.64], [-0.1, 0.78], [-0.8, 0.9]], 0.26, 0.05, '#fff'), hull([[0.36, 0.45], [0.52, 0.42], [0.6, 0.98], [0.46, 1.06]], 0.3, 0.06, '#fff'),
  boxGeo(-0.32, 0.88, 0, 0.78, 0.09, 0.24, '#1b1c1f'), boxGeo(0.46, 1.1, 0, 0.06, 0.05, 0.66, '#222'), boxGeo(-0.92, 0.66, 0, 0.05, 0.16, 0.2, '#222'),
  capsule(0.17, 0.36, -0.2, 1.2, 0, 0.12, '#46586b'), paint(new THREE.SphereGeometry(0.17, 9, 7).translate(-0.14, 1.66, 0), '#fff'), boxGeo(0, 1.64, 0, 0.08, 0.12, 0.22, '#1a2026'),
  ...[0.2, -0.2].flatMap((z) => [capsule(0.05, 0.42, 0.13, 1.23, z, 1.2, '#46586b'), capsule(0.075, 0.32, 0.03, 0.86, z * 0.7, 1.35, '#2d3440'), capsule(0.06, 0.3, 0.22, 0.6, z * 0.8, 0.15, '#2d3440')]),
])!;

/** Seberapa padat jalan pada jam tertentu, 0-1. */
export function rush(hour: number): number {
  if ((hour >= 6 && hour < 9) || (hour >= 16 && hour < 20)) return 1;
  if (hour >= 21 || hour < 4) return 0.3;
  return 0.65;
}

export class Crowd {
  /** Orang lain yang mungkin menyeberang, supaya kendaraan berhenti. */
  others: { x: number; z: number }[] = [];
  /** Truk material yang sedang di jalan. Kendaraan lain berhenti di belakangnya. */
  truck: { x: number; z: number } | null = null;
  /** Jarak ke kendaraan terdekat di depan, untuk truk material. */
  gapAhead(x: number, z: number, dir: number) { return Math.min(99, ...this.vehicles.filter((v) => v.active && Math.abs(v.z - z) < 1.5 && (v.x - x) * dir > 0).map((v) => Math.abs(v.x - x) - v.len / 2)); }
  private walkers: Walker[] = [];
  private far: Far[] = [];
  private vehicles: Vehicle[] = [];
  private body; private armL; private armR; private umbrella; private blob; private lights; private carts: THREE.Object3D[] = []; private ball; private legL; private legR; private farMesh; private kinds;
  private o = new THREE.Object3D();
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(scene: THREE.Scene) {
    const cloth = enhance(new THREE.MeshLambertMaterial({ vertexColors: true }), { tint: true });
    const metal = enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 }), { tint: true, wet: true });
    const inst = (g: THREE.BufferGeometry, n: number, mat: THREE.Material = cloth) => {
      const m = new THREE.InstancedMesh(g, mat, n);
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      return m;
    };
    const c = new THREE.Color();
    const shape = crowdShapes();
    this.body = inst(shape.body, NEAR);
    this.armL = inst(shape.arm, NEAR); this.armR = inst(shape.arm.clone(), NEAR);
    this.umbrella = inst(mergeGeometries([paint(new THREE.ConeGeometry(0.62, 0.3, 8, 1, true).translate(0.1, 2.2, 0.22), '#fff'), paint(new THREE.CylinderGeometry(0.012, 0.012, 0.95, 4).rotateX(-0.12).rotateZ(0.08).translate(0.17, 1.82, 0.3), '#333438')])!, NEAR, enhance(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { tint: true }));
    this.blob = inst(new THREE.CircleGeometry(0.36, 12).rotateX(-Math.PI / 2), NEAR, new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.26, depthWrite: false }));
    this.ball = new THREE.Mesh(paint(new THREE.IcosahedronGeometry(0.13, 1), '#f2efe6'), cloth);
    scene.add(this.ball);
    for (const [c1, c2, name] of [['#2f7fb8', '#f4d06a', 'bakso'], ['#7a4b2b', '#e8dcc0', 'kopi']] as const) {
      const b = new Builder();
      b.box(0, 0.45, 0, 0.75, 0.7, 1.3, c1).box(0, 1.15, 0, 0.8, 0.05, 1.4, '#d8d2c2').box(0, 1.2, 0.35, 0.6, 0.5, 0.5, '#a9c3cc').box(0, 2.05, 0, 1.1, 0.08, 1.7, c2).box(0, 0.62, 0.66, 0.5, 0.3, 0.02, c2);
      for (const x of [-0.35, 0.35]) for (const z of [-0.6, 0.6]) b.box(x, 1.2, z, 0.04, 0.88, 0.04, '#6d472c');
      for (const x of [-0.42, 0.42]) b.add(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 12).rotateZ(Math.PI / 2).translate(x, 0.32, 0), '#1d1d20').box(x * 0.8, 0.85, -0.95, 0.04, 0.05, 0.7, '#6d472c');
      if (name === 'bakso') b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 12).translate(0, 1.36, -0.3), '#b9c0c4');
      const g = new THREE.Group(); g.add(b.mesh(metal)); g.children[0].castShadow = false;
      scene.add(g); this.carts.push(g);
    }
    this.legL = inst(shape.leg, NEAR); this.legR = inst(shape.leg.clone(), NEAR);
    for (let i = 0; i < NEAR; i++) {
      for (const m of [this.body, this.armL, this.armR]) m.setColorAt(i, c.set(SHIRTS[(i * 7) % SHIRTS.length]));
      this.umbrella.setColorAt(i, c.set(['#d5533f', '#26303d', '#2f6eae', '#e7b23c', '#3d8a5c'][i % 5]));
      c.set(['#2f3947', '#5a4636', '#7b7f85', '#26303d'][i % 4]);
      this.legL.setColorAt(i, c); this.legR.setColorAt(i, c);
      this.walkers.push(this.makeWalker(i));
    }
    this.farMesh = inst(mergeGeometries([boxGeo(0, 0.85, 0, 0.44, 1.1, 0.28, '#fff'), boxGeo(0, 1.57, 0, 0.3, 0.34, 0.3, '#a8744f')])!, FAR);
    for (let i = 0; i < FAR; i++) {
      this.farMesh.setColorAt(i, c.set(SHIRTS[(i * 3) % SHIRTS.length]));
      const side = i % 2 ? 1 : -1;
      this.far.push({ x: side * (44 + Math.random() * 48), z: i % 4 < 2 ? 21.2 + Math.random() * 1.8 : 33.7 + Math.random() * 2, v: (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.6), phase: Math.random() * 9 });
    }

    // Sepuluh motor, enam mobil, empat angkot. Tiap arah punya lajur motor dan lajur mobil.
    const counts = [6, 4, 10];
    this.kinds = [carGeo(), angkotGeo(), motorGeo()].map((g, k) => inst(g, counts[k], metal));
    // Lampu depan dan belakang, cukup terang untuk memicu bloom dan memantul di aspal basah.
    const lens = (front: boolean, zs: number[], x: number, y: number) => zs.map((z) => paint(new THREE.SphereGeometry(0.1, 7, 5).scale(0.4, 0.8, 1).translate(x, y, z), front ? new THREE.Color(LAMP_2700K).lerp(new THREE.Color('#fff'), 0.3) : new THREE.Color('#ff1a0c')));
    this.lights = [[1.93, -1.95, 0.76, 0.55], [1.87, -1.9, 0.76, 0.6], [0.62, -0.92, 0.86, 0]].map(([f, b, y, z], k) => inst(mergeGeometries([...lens(true, z ? [z, -z] : [0], f, y), ...lens(false, z ? [z, -z] : [0], b, y)])!, counts[k], new THREE.MeshBasicMaterial({ vertexColors: true })));
    counts.forEach((n, kind) => {
      for (let i = 0; i < n; i++) {
        const dir = i % 2 ? 1 : -1;
        const z = kind === 2 ? (dir > 0 ? 24.95 : 32.05) : dir > 0 ? 26.9 : 30.1;
        const spacing = kind === 2 ? 36 : 37;
        const offset = kind === 1 ? 18 : 0;
        this.kinds[kind].setColorAt(i, c.set(kind === 1 ? '#2f86a8' : PAINTS[(i * 5 + kind) % PAINTS.length]));
        this.vehicles.push({ kind, slot: i, x: -SPAN + offset + Math.floor(i / 2) * spacing + (dir > 0 ? 0 : 9), z, dir, v: 4, max: [7, 6, 8.5][kind] * (0.9 + Math.random() * 0.2), len: kind === 2 ? 1.9 : 4, active: true });
      }
    });
  }

  private makeWalker(i: number): Walker {
    const base = { seg: 0, t: Math.random(), dir: (i % 2 ? 1 : -1) as 1 | -1, speed: 1 + Math.random() * 0.6, scale: 0.92 + Math.random() * 0.14, phase: Math.random() * 9, x: 0, z: 0, rot: 0 };
    if (i < 26) {
      const z = i % 2 ? 22.75 + Math.random() * 0.35 : 33.7 + Math.random() * 1.5;
      return { ...base, dir: i % 4 < 2 ? 1 : -1, path: [[-42, z], [42, z]], loop: 'wrap' };
    }
    if (i < 28) return { ...base, path: [[-8.4, 34.6], [-8.4, 22.6], [-8.4, 10], [-6.2, -9.5], [7.6, -11.5], [8, 11]], loop: 'pingpong' };
    if (i < 34) return { ...base, path: [[-6 - (i % 3) * 0.8, 17], [-6 - (i % 3) * 0.8, -11], [7.4 + (i % 2), -11.6], [7.4 + (i % 2), 11]], loop: 'pingpong' };
    if (i < 38) return { ...base, t: (i - 34) / 4, speed: 2.6, scale: 0.62, path: [[2.6, 0.2], [5.6, 0.2], [6, 4.6], [-3, 4.6], [-3, -1.6], [1.8, -1.6]], loop: 'ring', seg: i - 34 };
    if (i < 40) return { ...base, path: [[i === 38 ? -17 : -15, 23.1]], loop: 'stand', rot: Math.PI };
    // Penjual keliling mendorong gerobak
    if (i < 42) return { ...base, scale: 1, speed: 0.65, path: i === 40 ? [[-34, 34.4], [30, 34.4]] : [[-6.3, 16], [-6.3, -10.4], [6.8, -10.4]], loop: 'pingpong' };
    // Dua pasang ngobrol di gang, empat duduk di saung
    if (i < 46) return { ...base, path: [[[-3.6, -9.4], [-2.8, -9.4], [9.2, 5.2], [9.2, 6]][i - 42] as [number, number]], loop: 'stand', rot: [Math.PI / 2, -Math.PI / 2, 0, Math.PI][i - 42] };
    if (i < 50) return { ...base, path: [[-1.3 + ((i - 46) % 2) * 1.1, i < 48 ? -6.55 : -4.65]], loop: 'sit', rot: i < 48 ? 0 : Math.PI };
    const z = i % 2 ? 22.7 + Math.random() * 0.4 : 33.8 + Math.random() * 1.3;
    return { ...base, dir: i % 4 < 2 ? 1 : -1, path: [[-42, z], [42, z]], loop: 'wrap' };
  }

  update(dt: number, hour: number, player: { x: number; z: number }, height: (z: number) => number, rain: number, water: Splash) {
    const busy = rush(hour);
    const all = [this.body, this.armL, this.armR, this.legL, this.legR, this.umbrella, this.blob];
    const o = this.o;
    const crossing: number[] = [];
    if (player.z > STREET.z0 - 0.4 && player.z < STREET.z1 + 0.4 && Math.abs(player.x - GATE_X) < 2.4) crossing.push(player.z);

    for (const p of this.others) if (p.z > STREET.z0 + 0.3 && p.z < STREET.z1 - 0.3) crossing.push(p.z);

    const people = Math.round(NEAR * (0.35 + 0.65 * busy));
    this.walkers.forEach((w, i) => {
      // Di malam hari sebagian orang sudah masuk rumah.
      if (i * 7 % NEAR >= people) {
        for (const m of all) m.setMatrixAt(i, this.zero);
        if (i === 40 || i === 41) this.carts[i - 40].visible = false;
        return;
      }
      // Yang tidak membawa payung mempercepat langkah.
      const covered = rain > 0.25 && i % 5 < 3 && (w.loop === 'wrap' || w.loop === 'pingpong') && i !== 40 && i !== 41;
      const hurry = rain > 0.25 && !covered && w.loop === 'wrap' ? 1.7 : 1;
      this.moveWalker(w, dt * hurry);
      if (w.z > STREET.z0 && w.z < STREET.z1) crossing.push(w.z);
      const moving = w.loop !== 'stand' && w.loop !== 'sit', sit = w.loop === 'sit', cart = i === 40 || i === 41;
      const before = Math.floor(w.phase / Math.PI - 0.5);
      w.phase += dt * (moving ? w.speed * hurry * 5.2 : 1.6);
      const stride = Math.floor(w.phase / Math.PI - 0.5);
      if (moving && stride !== before) {
        // Kaki depan menapak saat ayunan paling jauh, bergantian kiri dan kanan.
        const side = stride % 2 ? 1 : -1, reach = 0.78 * Math.sin(0.55 + w.speed * 0.06) * w.scale, s = Math.sin(w.rot), cs = Math.cos(w.rot);
        water.foot(w.x + s * reach + cs * 0.1 * side, height(w.z), w.z + cs * reach - s * 0.1 * side, s, cs, (hurry > 1 || w.speed > 2 ? 1.5 : 0.9) * w.scale);
      }
      const y = height(w.z) + (sit ? -0.36 : moving ? Math.abs(Math.sin(w.phase)) * 0.05 : 0);
      const lean = hurry > 1 ? 0.14 : moving ? 0.03 : Math.sin(w.phase * 0.7) * 0.025;
      o.position.set(w.x, y, w.z); o.rotation.set(lean, w.rot + (moving ? Math.sin(w.phase) * 0.06 : Math.sin(w.phase * 0.31) * 0.18), 0, 'YXZ'); o.scale.setScalar(w.scale); o.updateMatrix();
      this.body.setMatrixAt(i, o.matrix);
      this.umbrella.setMatrixAt(i, covered ? o.matrix : this.zero);
      const limb = (m: THREE.InstancedMesh, side: number, off: number, up: number, rx: number, rz = 0) => {
        o.position.set(w.x + Math.cos(w.rot) * off * side * w.scale, y + up * w.scale, w.z - Math.sin(w.rot) * off * side * w.scale);
        o.rotation.set(rx, w.rot, rz * side, 'YXZ'); o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      };
      const a = moving ? Math.sin(w.phase) * (0.55 + w.speed * 0.06) : 0;
      limb(this.legL, -1, 0.1, 0.78, sit ? -1.45 : -a); limb(this.legR, 1, 0.1, 0.78, sit ? -1.45 : a);
      // Lengan: mengayun, mendorong gerobak, memegang payung, atau bergerak saat mengobrol.
      const talk = moving ? 0 : Math.max(0, Math.sin(w.phase * 0.9 + i)) * (0.7 + 0.4 * Math.sin(w.phase * 3.1));
      limb(this.armL, -1, 0.215, 1.32, cart ? -1.05 : sit ? -0.75 : a * 0.9 - talk * 0.5, 0.1);
      limb(this.armR, 1, 0.215, 1.32, cart ? -1.05 : covered ? -2.05 : sit ? -0.75 - talk * 0.5 : -a * 0.9 - talk, covered ? 0.02 : 0.1);
      o.position.set(w.x, height(w.z) + 0.035, w.z); o.rotation.set(0, 0, 0); o.updateMatrix();
      this.blob.setMatrixAt(i, o.matrix);
      if (cart) {
        const g = this.carts[i - 40];
        g.visible = true;
        g.position.set(w.x + Math.sin(w.rot) * 1.35, 0.02, w.z + Math.cos(w.rot) * 1.35);
        g.rotation.y += Math.atan2(Math.sin(w.rot - g.rotation.y), Math.cos(w.rot - g.rotation.y)) * Math.min(1, dt * 4);
      }
      o.rotation.order = 'XYZ';
    });

    // Bola plastik anak-anak, menggelinding di depan mereka.
    const kid = this.walkers[34];
    this.ball.position.set(kid.x + Math.sin(kid.rot) * 0.9, 0.17 + Math.abs(Math.sin(kid.phase * 0.45)) * 0.28, kid.z + Math.cos(kid.rot) * 0.9);
    this.ball.rotation.x += dt * 7;
    for (const m of this.lights) (m.material as THREE.MeshBasicMaterial).color.setScalar(0.5 + Math.max(U.uNight.value, rain * 0.6) * 5);

    o.scale.setScalar(1);
    this.far.forEach((f, i) => {
      f.x += f.v * dt;
      const ax = Math.abs(f.x);
      if (ax < 43 || ax > SPAN) f.v = Math.sign(f.x) * (ax < 43 ? 1 : -1) * Math.abs(f.v);
      f.phase += dt * 5;
      o.position.set(f.x, 0.02 + Math.abs(Math.sin(f.phase)) * 0.06, f.z); o.rotation.set(0, f.v > 0 ? Math.PI / 2 : -Math.PI / 2, 0); o.updateMatrix();
      this.farMesh.setMatrixAt(i, o.matrix);
    });

    const active = Math.round(VEHICLES * Math.min(1, 0.2 + busy * 0.85));
    const pace = (busy === 1 ? 0.55 : 1) * (1 - rain * 0.3);
    this.vehicles.forEach((v, i) => {
      const wanted = i * 7 % VEHICLES < active;
      if (!v.active) {
        if (wanted && !this.vehicles.some((u) => u !== v && u.active && u.z === v.z && Math.abs(u.x - v.x) < 9)) v.active = true;
        else { this.kinds[v.kind].setMatrixAt(v.slot, this.zero); this.lights[v.kind].setMatrixAt(v.slot, this.zero); return; }
      }
      let room = 60;
      for (const u of this.vehicles) {
        if (u === v || !u.active || u.z !== v.z) continue;
        const gap = (u.x - v.x) * v.dir;
        if (gap > 0) room = Math.min(room, gap - (u.len + v.len) / 2 - 1.2);
      }
      const toZebra = (GATE_X - v.x) * v.dir - 2.4 - v.len / 2;
      if (toZebra > -0.6 && crossing.some((z) => Math.abs(z - v.z) < 2.6)) room = Math.min(room, toZebra);
      const toPlayer = (player.x - v.x) * v.dir - v.len / 2 - 1;
      if (toPlayer > -1 && Math.abs(player.z - v.z) < 1.5) room = Math.min(room, toPlayer);
      if (this.truck && Math.abs(this.truck.z - v.z) < 1.8) { const gap = (this.truck.x - v.x) * v.dir - v.len / 2 - 3; if (gap > -4) room = Math.min(room, gap); }
      const target = Math.min(v.max * pace, Math.max(0, room * 1.1));
      v.v += THREE.MathUtils.clamp(target - v.v, -14 * dt, 3 * dt);
      const cell = Math.floor(v.x / 0.32);
      v.x += Math.max(0, v.v) * v.dir * dt;
      if (v.v > 0.8 && Math.floor(v.x / 0.32) !== cell) {
        const base = [1.2, 1.15, 0.64][v.kind];
        for (const f of [base, -base]) for (const side of v.kind === 2 ? [0] : [1, -1]) water.wheel(v.x + f, v.z + side * 0.76, v.dir, side, v.v);
      }
      if (v.x * v.dir > SPAN) { v.x = -SPAN * v.dir; v.active = false; }
      o.position.set(v.x, -0.06, v.z); o.rotation.set(0, v.dir > 0 ? 0 : Math.PI, 0); o.updateMatrix();
      this.kinds[v.kind].setMatrixAt(v.slot, o.matrix); this.lights[v.kind].setMatrixAt(v.slot, o.matrix);
    });
    for (const m of [...all, this.farMesh, ...this.kinds, ...this.lights]) m.instanceMatrix.needsUpdate = true;
  }

  private moveWalker(w: Walker, dt: number) {
    if (w.loop === 'stand' || w.loop === 'sit') { [w.x, w.z] = w.path[0]; return; }
    const n = w.path.length;
    const at = (k: number) => w.path[((k % n) + n) % n];
    let from = at(w.seg), to = at(w.seg + 1);
    w.t += (w.dir * w.speed * dt) / Math.max(0.1, Math.hypot(to[0] - from[0], to[1] - from[1]));
    if (w.t > 1 || w.t < 0) {
      const last = w.loop === 'ring' ? Infinity : n - 2;
      if (w.loop === 'wrap') w.t = w.t > 1 ? 0 : 1;
      else {
        const next = w.seg + w.dir;
        if (next < 0 && w.loop === 'ring') w.seg = n - 1, w.t = 1;
        else if (next < 0 || next > last) { w.t = THREE.MathUtils.clamp(w.t, 0, 1); w.dir = -w.dir as 1 | -1; }
        else { w.t = w.dir > 0 ? 0 : 1; w.seg = w.loop === 'ring' ? next % n : next; }
      }
      from = at(w.seg); to = at(w.seg + 1);
    }
    w.x = from[0] + (to[0] - from[0]) * w.t;
    w.z = from[1] + (to[1] - from[1]) * w.t;
    w.rot = Math.atan2((to[0] - from[0]) * w.dir, (to[1] - from[1]) * w.dir);
  }
}
