import * as THREE from 'three';
import type { Character } from './character';

// IK dua tulang untuk lengan dan kaki semua karakter.
type Side = 'L' | 'R';
const SIDES = ['L', 'R'] as const, V = () => new THREE.Vector3(), pos = (o: THREE.Object3D) => V().setFromMatrixPosition(o.matrixWorld);
/** Putar satu sendi di ruang dunia. */
function turn(o: THREE.Object3D, q: THREE.Quaternion) {
  const parent = o.parent!.getWorldQuaternion(new THREE.Quaternion()), back = parent.clone().invert();
  o.quaternion.premultiply(back.multiply(q).multiply(parent)); o.updateMatrixWorld(true);
}
export interface Limits { /** Sudut dalam siku atau lutut, dalam radian. */ min: number; max: number }
export const ELBOW: Limits = { min: 0.42, max: 3.05 }, KNEE: Limits = { min: 0.6, max: 3.09 };

/**
 * Sendi tengah ditekuk sampai panjangnya pas, lalu seluruh rantai diarahkan ke sasaran.
 * `pole` arah yang harus dituju sendi tengah: lutut ke depan, siku ke belakang bawah.
 */
export function twoBone(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, o: { weight?: number; pole?: THREE.Vector3; limits?: Limits } = {}) {
  const from = pos(end), goal = from.clone().lerp(target, o.weight ?? 1), a = pos(upper), b = pos(lower), up = a.clone().sub(b), down = from.clone().sub(b), l1 = up.length(), l2 = down.length(), lim = o.limits ?? ELBOW;
  const span = (angle: number) => Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos(angle)), reach = THREE.MathUtils.clamp(goal.distanceTo(a), span(lim.min), span(lim.max));
  const axis = up.clone().cross(down), straight = up.angleTo(down);
  // Rantai yang hampir lurus belum punya arah tekuk, jadi diambil dari pole.
  if (straight > Math.PI - 0.06 && o.pole) axis.copy(up).cross(o.pole).negate();
  if (axis.lengthSq() < 1e-9) axis.set(1, 0, 0).applyQuaternion(upper.getWorldQuaternion(new THREE.Quaternion()));
  axis.normalize();
  const want = Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - reach * reach) / (2 * l1 * l2), -1, 1));
  turn(lower, new THREE.Quaternion().setFromAxisAngle(axis, want - straight));
  turn(upper, new THREE.Quaternion().setFromUnitVectors(pos(end).sub(a).normalize(), goal.clone().sub(a).normalize()));
  if (!o.pole) return;
  // Sendi tengah yang menghadap ke arah salah diputar balik mengelilingi garis bahu ke tangan atau pinggul ke kaki.
  const line = pos(end).sub(a).normalize(), flat = (v: THREE.Vector3) => v.addScaledVector(line, -v.dot(line)), mid = flat(pos(lower).sub(a)), pole = flat(o.pole.clone());
  if (mid.lengthSq() < 1e-6 || pole.lengthSq() < 1e-6) return;
  const off = Math.atan2(line.dot(mid.clone().cross(pole)), mid.dot(pole)), room = 1.05;
  if (Math.abs(off) > room) turn(upper, new THREE.Quaternion().setFromAxisAngle(line, off - Math.sign(off) * room));
}

/** Bawa telapak tangan ke satu titik di dunia. */
export function reachHand(ch: Character, side: Side, target: THREE.Vector3, weight = 1) {
  const bone = (n: string) => ch.keep(`${n}_${side}`), upper = bone('lengan_atas'), lower = bone('lengan_bawah'), hand = bone('tangan'), palm = new THREE.Vector3(0, -0.08, 0.008);
  ch.root.updateMatrixWorld(true);
  const start = pos(hand), goal = V(), face = ch.root.getWorldQuaternion(new THREE.Quaternion()), pole = new THREE.Vector3(side === 'L' ? 0.5 : -0.5, -0.8, -0.6).applyQuaternion(face);
  // Telapak ikut berputar saat lengannya bergerak, jadi dihitung beberapa kali sampai pas.
  for (let i = 0; i < 5; i++) { goal.copy(target).sub(palm.clone().applyMatrix4(hand.matrixWorld)).add(pos(hand)); twoBone(upper, lower, hand, start.clone().lerp(goal, weight), { pole }); }
}
const chin = new THREE.Vector3(-0.012, 0, 0.2);
/** Saat berpikir, ujung tangan kanan menyentuh dagu walau kepalanya menoleh. */
export function handToChin(ch: Character) {
  const k = ch.weight('lihat');
  if (k < 0.02) return;
  ch.root.updateMatrixWorld(true);
  reachHand(ch, 'R', chin.clone().applyMatrix4(ch.skeleton.getBoneByName('head')!.matrixWorld), k);
}
const holds = new WeakMap<Character, { k: number; at: THREE.Vector3 }>();
/** Tangan kanan menyentuh benda di dekatnya, masuk dan lepas pelan. Benda yang terlalu jauh dibiarkan. */
export function touch(ch: Character, target: THREE.Vector3 | null, dt: number) {
  const h = holds.get(ch) ?? { k: 0, at: V() }; holds.set(ch, h);
  ch.root.updateMatrixWorld(true);
  const near = !!target && target.distanceTo(pos(ch.skeleton.getBoneByName('lengan_atas_R')!)) < 0.63;
  if (near) h.at.copy(target!);
  h.k = THREE.MathUtils.damp(h.k, near ? 1 : 0, 9, dt);
  if (h.k > 0.01) reachHand(ch, 'R', h.at, h.k);
}

const HEEL = new THREE.Vector3(0, -0.089, -0.06), TOE = new THREE.Vector3(0, -0.089, 0.15);
interface Foot { g: number; tilt: number; off: THREE.Vector3; lock: THREE.Vector3; on: boolean }
const steps = new WeakMap<Character, Foot[]>();
export type Ground = (z: number, x: number) => number;

/**
 * Tapakkan kaki. Badan digeser supaya kaki tumpuan tepat di tanah, kaki yang lain ditekuk kalau lantainya lebih tinggi,
 * telapak mengikuti kemiringan, dan kaki yang sedang menapak ditahan di tempatnya supaya tidak meluncur.
 * Tanpa `dt` hasilnya langsung, dipakai saat memanggang gerakan warga.
 */
export function plantFeet(ch: Character, ground: Ground, air = 0, dt = 0) {
  const { root } = ch;
  root.updateMatrixWorld(true);
  const mem = steps.get(ch) ?? SIDES.map(() => ({ g: NaN, tilt: 0, off: V(), lock: V(), on: false })); steps.set(ch, mem);
  const feet = SIDES.map((s, i) => {
    const m = ch.skeleton.getBoneByName(`kaki_${s}`)!.matrixWorld, heel = HEEL.clone().applyMatrix4(m), toe = TOE.clone().applyMatrix4(m), gh = ground(heel.z, heel.x), gt = ground(toe.z, toe.x), slope = Math.abs(gt - gh) < 0.09;
    // Di tepi undakan kaki memakai lantai yang lebih tinggi, supaya tidak menembus.
    const raw = slope ? (gh + gt) / 2 : Math.max(gh, gt), f = mem[i], soft = dt > 0 && Math.abs(raw - f.g) < 0.5;
    f.g = soft ? THREE.MathUtils.damp(f.g, raw, 22, dt) : raw;
    const tilt = slope ? THREE.MathUtils.clamp(Math.atan2(gt - gh, 0.21), -0.4, 0.4) : 0;
    f.tilt = soft ? THREE.MathUtils.damp(f.tilt, tilt, 14, dt) : tilt;
    return { s, f, y: Math.min(heel.y, toe.y), at: heel.add(toe).multiplyScalar(0.5) };
  });
  const [l, r] = feet, level = Math.abs(l.y - r.y) < 0.03, stance = level ? (l.f.g - l.y < r.f.g - r.y ? 0 : 1) : l.y < r.y ? 0 : 1;
  const shift = THREE.MathUtils.clamp(feet[stance].f.g - feet[stance].y, -0.16 + air, 0.3);
  root.position.y += shift; root.updateMatrixWorld(true);
  feet.forEach(({ s, f, y, at }, i) => {
    let up = i === stance ? 0 : f.g - y - shift;
    if (up <= 0.004 || up >= 0.3) up = 0;
    if (dt > 0) {
      const down = !air && y + shift + up - f.g < 0.02, want = V();
      if (down) {
        if (!f.on) { f.lock.copy(at).add(f.off); f.on = true; }
        want.subVectors(f.lock, at).setY(0);
        // Melar terlalu jauh berarti kakinya memang harus ikut pindah.
        if (want.length() > 0.5) { f.on = false; want.set(0, 0, 0); f.off.set(0, 0, 0); } else want.clampLength(0, 0.09);
      } else f.on = false;
      f.off.lerp(want, 1 - Math.exp(-(down ? 40 : 11) * dt));
    }
    if (up || f.off.lengthSq() > 4e-6 || Math.abs(f.tilt) > 0.01) leg(ch, s, f.off.clone().setY(up), f.tilt);
  });
}
function leg(ch: Character, side: Side, by: THREE.Vector3, tilt: number) {
  const bone = (n: string) => ch.keep(`${n}_${side}`), thigh = bone('paha'), shin = bone('betis'), foot = bone('kaki'), face = ch.root.getWorldQuaternion(new THREE.Quaternion());
  const was = foot.getWorldQuaternion(new THREE.Quaternion());
  twoBone(thigh, shin, foot, pos(foot).add(by), { pole: new THREE.Vector3(0, 0, 1).applyQuaternion(face), limits: KNEE });
  // Telapak kembali ke arah semula, ditambah kemiringan lantai.
  const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0).applyQuaternion(face), -tilt);
  foot.quaternion.copy(shin.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(lean.multiply(was)));
  foot.updateMatrixWorld(true);
}
