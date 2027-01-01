import * as THREE from 'three';
import type { Pose } from './character';

// Gerakan salat. Tiap pose ditulis sebagai letak pinggul, kemiringan badan, dan letak telapak. Kakinya dihitung, jadi tumit dan lutut selalu pas di lantai.
interface Key { /** Tinggi pinggul dan geserannya dari mata kaki. */ h: number; z: number; /** Kemiringan pinggul, dada, dan kepala. */ hip: number; chest: number; head: number; /** Mata kaki dan arah telapak kaki. */ foot: [number, number]; /** Telapak kanan dan kiri: samping, tinggi, depan. */ r: V3; l: V3; yaw?: number }
type V3 = [number, number, number];
const SIDE: V3 = [0.25, 0.74, 0.05], both = (x: number, y: number, z: number): { r: V3; l: V3 } => ({ r: [-x, y, z], l: [x, y, z] });
const BERDIRI: Key = { h: 0.86, z: 0, hip: 0, chest: 0.02, head: 0.06, foot: [0.09, 0], ...both(...SIDE) };
const TAKBIR: Key = { ...BERDIRI, head: 0.05, ...both(0.19, 1.43, 0.1) };
const SEDEKAP: Key = { ...BERDIRI, head: 0.26, r: [-0.02, 1.1, 0.19], l: [0.045, 1.06, 0.165] };
const RUKUK: Key = { h: 0.84, z: -0.13, hip: 1.32, chest: 0.14, head: -0.08, foot: [0.09, 0], ...both(0.11, 0.5, 0.07) };
const IKTIDAL: Key = { ...BERDIRI, head: 0.16 };
/** Lutut sudah di lantai, badan masih tegak. */
const BERLUTUT: Key = { h: 0.46, z: 0.34, hip: 0.5, chest: 0.16, head: 0.1, foot: [0.13, 1.5], ...both(0.14, 0.44, 0.5) };
const SUJUD: Key = { h: 0.47, z: 0.33, hip: 1.86, chest: 0.3, head: -0.2, foot: [0.13, 1.5], ...both(0.2, 0.045, 0.74) };
const DUDUK: Key = { h: 0.25, z: 0.09, hip: 0.06, chest: 0.08, head: 0.26, foot: [0.08, 2.5], ...both(0.115, 0.27, 0.35) };
const TELUNJUK: Key = { ...DUDUK, r: [-0.115, 0.285, 0.37] };

interface Step { at: number; key: Key }
/** Nama klip, lamanya dalam frame (24 per detik, paling banyak 255 karena dikemas satu bita di shader), dan pose kuncinya. Yang berulang berakhir di pose awalnya. */
const CLIPS: Record<string, { frames: number; steps: Step[]; sway?: number }> = {
  takbir: { frames: 72, steps: [{ at: 0, key: BERDIRI }, { at: 20, key: TAKBIR }, { at: 42, key: TAKBIR }, { at: 66, key: SEDEKAP }, { at: 72, key: SEDEKAP }] },
  /** Muazin: kedua tangan di telinga selama adzan. */
  azan: { frames: 72, steps: [{ at: 0, key: TAKBIR }, { at: 72, key: TAKBIR }], sway: 0.02 },
  sedekap: { frames: 72, steps: [{ at: 0, key: SEDEKAP }, { at: 72, key: SEDEKAP }], sway: 0.008 },
  rukuk: { frames: 240, steps: [{ at: 0, key: SEDEKAP }, { at: 22, key: RUKUK }, { at: 58, key: RUKUK }, { at: 78, key: IKTIDAL }, { at: 94, key: IKTIDAL }, { at: 110, key: BERLUTUT }, { at: 125, key: SUJUD }, { at: 160, key: SUJUD }, { at: 178, key: DUDUK }, { at: 196, key: DUDUK }, { at: 212, key: SUJUD }, { at: 240, key: SUJUD }] },
  bangkit: { frames: 42, steps: [{ at: 0, key: SUJUD }, { at: 15, key: BERLUTUT }, { at: 34, key: SEDEKAP }, { at: 42, key: SEDEKAP }] },
  tahiyat: { frames: 26, steps: [{ at: 0, key: SUJUD }, { at: 22, key: DUDUK }, { at: 26, key: DUDUK }] },
  tasyahud: { frames: 72, steps: [{ at: 0, key: DUDUK }, { at: 20, key: TELUNJUK }, { at: 52, key: TELUNJUK }, { at: 72, key: DUDUK }], sway: 0.008 },
  salam: { frames: 108, steps: [{ at: 0, key: DUDUK }, { at: 20, key: { ...DUDUK, yaw: -1.15 } }, { at: 40, key: { ...DUDUK, yaw: -1.15 } }, { at: 70, key: { ...DUDUK, yaw: 1.15 } }, { at: 88, key: { ...DUDUK, yaw: 1.15 } }, { at: 108, key: DUDUK }] },
  /** Dari duduk ke berdiri. Diputar terbalik untuk duduk. */
  berdiri: { frames: 36, steps: [{ at: 0, key: DUDUK }, { at: 14, key: BERLUTUT }, { at: 32, key: BERDIRI }, { at: 36, key: BERDIRI }] },
};
export const SALAT = Object.keys(CLIPS);
const mix = THREE.MathUtils.lerp, mix3 = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** Pose di frame `f` klip `name`. */
export function keyAt(name: string, f: number): Key {
  const { frames, steps, sway = 0 } = CLIPS[name]; f = Math.min(frames, Math.max(0, f));
  let i = 0; while (i < steps.length - 2 && f >= steps[i + 1].at) i++;
  const a = steps[i], b = steps[i + 1], t = Math.min(1, Math.max(0, (f - a.at) / (b.at - a.at))), k = t * t * (3 - 2 * t), p = a.key, q = b.key, s = Math.sin((f / frames) * Math.PI * 2) * sway;
  return { h: mix(p.h, q.h, k), z: mix(p.z, q.z, k), hip: mix(p.hip, q.hip, k), chest: mix(p.chest, q.chest, k) + s, head: mix(p.head, q.head, k) - s, foot: [mix(p.foot[0], q.foot[0], k), mix(p.foot[1], q.foot[1], k)], r: mix3(p.r, q.r, k), l: mix3(p.l, q.l, k), yaw: mix(p.yaw ?? 0, q.yaw ?? 0, k) };
}
const THIGH = 0.37, SHIN = 0.381;
/** Sudut paha, betis, dan telapak kaki supaya mata kakinya tepat di tempatnya. */
function legs(k: Key): [number, number, number] {
  const vy = k.foot[0] - (k.h - 0.02 * Math.cos(k.hip)), vz = -k.z + 0.02 * Math.sin(k.hip), d = Math.min(THIGH + SHIN - 1e-3, Math.max(0.06, Math.hypot(vy, vz))), to = Math.atan2(-vz, -vy);
  const a = Math.acos(THREE.MathUtils.clamp((THIGH ** 2 + d * d - SHIN ** 2) / (2 * THIGH * d), -1, 1)), thigh = to - a, knee = Math.PI - Math.acos(THREE.MathUtils.clamp((THIGH ** 2 + SHIN ** 2 - d * d) / (2 * THIGH * SHIN), -1, 1));
  return [thigh - k.hip, knee, k.foot[1] - thigh - knee];
}
export function salatFrame(name: string, f: number): { hipY: number; pose: Pose } {
  const k = keyAt(name, f), [paha, betis, kaki] = legs(k), yaw = k.yaw ?? 0;
  return { hipY: k.h - 0.86, pose: { hip: [k.hip, 0, 0], chest: [k.chest, yaw * 0.12, 0], neck: [k.head * 0.4, yaw * 0.4, 0], head: [k.head * 0.6, yaw * 0.48, 0], paha_L: [paha, 0, 0], paha_R: [paha, 0, 0], betis_L: [betis, 0, 0], betis_R: [betis, 0, 0], kaki_L: [kaki, 0, 0], kaki_R: [kaki, 0, 0], lengan_atas_L: [-0.3, 0, 0.15], lengan_atas_R: [-0.3, 0, -0.15], lengan_bawah_L: [-0.6, 0, 0], lengan_bawah_R: [-0.6, 0, 0] } };
}
export const salatClips = () => Object.entries(CLIPS).map(([name, { frames }]) => ({ name, frames }));
