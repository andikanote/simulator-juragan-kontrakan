import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint } from './build';
import { POLES, WIRES, wireAt } from './layout';
import { enhance } from './materials';
import type { P } from './nav';

// Burung kampung: burung gereja yang mencari makan di halaman dan bertengger di kabel, merpati di palang tiang, dan sesekali rombongan yang melintas.
interface Spot { x: number; y: number; z: number; ground?: boolean }
type Mode = 'hinggap' | 'terbang' | 'pergi';
interface Bird { big: boolean; mode: Mode; x: number; y: number; z: number; rot: number; tilt: number; from: Spot; to: Spot; t: number; long: number; arc: number; rest: number; flap: number; hop: number; call: number; coat: THREE.Color; shown: boolean; at: number }
const SPARROWS = 13, DOVES = 4, FLOCK = 9, N = SPARROWS + DOVES + FLOCK;
/** Tempat mencari makan di halaman kontrakan, di luar jalur kendaraan. */
const YARDS = [{ x0: -6.6, x1: 0.2, z0: 12.9, z1: 15.8 }, { x0: -7.2, x1: -2.8, z0: -15.5, z1: -5.8 }, { x0: -1, x1: 1.8, z0: -1, z1: 9 }, { x0: -13.6, x1: -12.9, z0: -6, z1: 2 }];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function shape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, c: string, wing = 0) => { const p = paint(g, c), n = p.attributes.position.count; p.setAttribute('wing', new THREE.BufferAttribute(new Float32Array(n).fill(wing), 1)); parts.push(p); };
  const ball = (x: number, y: number, z: number, a: number, b: number, c: number) => new THREE.SphereGeometry(1, 9, 7).scale(a, b, c).translate(x, y, z), W = '#ffffff';
  add(ball(0, 0.055, 0, 0.032, 0.034, 0.06), W); add(ball(0, 0.046, 0.012, 0.027, 0.028, 0.046), '#e8dfcf'); add(ball(0, 0.094, 0.05, 0.022, 0.022, 0.024), W);
  add(new THREE.ConeGeometry(0.007, 0.022, 5).rotateX(Math.PI / 2).translate(0, 0.091, 0.08), '#57452f'); for (const s of [-1, 1]) add(ball(s * 0.018, 0.099, 0.06, 0.003, 0.004, 0.004), '#111111');
  add(new THREE.BoxGeometry(0.03, 0.006, 0.075).rotateX(0.2).translate(0, 0.053, -0.085), '#8a7c6c');
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.002, 0.002, 0.03, 4).translate(s * 0.011, 0.014, 0.004), '#7c5a40'); const g = new THREE.SphereGeometry(1, 8, 5).scale(0.075, 0.006, 0.036).translate(s * 0.09, 0.07, -0.004); add(g, '#a8998a', s); }
  return mergeGeometries(parts)!;
}

export class Burung {
  private mesh; private beat; private birds: Bird[] = []; private o = new THREE.Object3D(); private taken = new Map<Bird, string>(); private tour = 12; private sky = { t: 1, long: 1, a: new THREE.Vector3(), b: new THREE.Vector3() };
  /** Suara satu burung di tempatnya. */
  onCall: (x: number, z: number, big: boolean, loud: number) => void = () => {};
  constructor(scene: THREE.Scene, private free: (x: number, z: number, r: number) => boolean, private height: (z: number, x?: number) => number, private random: () => number = Math.random) {
    const g = shape(); this.beat = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('beat', this.beat);
    // Sayap terlipat merapat ke badan saat hinggap, dan mengepak saat terbang.
    const vertex = (s: string) => s.replace('#include <common>', '#include <common>\n attribute float wing; attribute vec2 beat;').replace('#include <begin_vertex>', `#include <begin_vertex>
      if (wing != 0.0) { float open = beat.y, side = abs(position.x) - 0.018; vec3 shut = vec3(wing * (0.03 + (position.z + 0.004) * 0.12), 0.062 - abs(position.z) * 0.2, -0.018 - side * 0.55 + position.z * 0.25);
        float a = sin(beat.x) * 0.95 + 0.12; vec3 wide = vec3(wing * (0.018 + cos(a) * side), 0.07 + sin(a) * side, position.z - side * 0.22); transformed = mix(shut, wide, open); }`);
    this.mesh = new THREE.InstancedMesh(g, enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { tint: true, vertex, key: 'burung' }), N);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.name = 'burung'; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < N; i++) {
      const big = i >= SPARROWS && i < SPARROWS + DOVES, coat = new THREE.Color(big ? ['#8b9098', '#a59a92', '#6f757f', '#c3bfb8'][i % 4] : ['#8d6a48', '#7c5c40', '#9a7856', '#6f5540'][i % 4]), home = { x: 0, y: -50, z: 0 };
      this.birds.push({ big, mode: 'pergi', ...home, rot: 0, tilt: 0, from: home, to: home, t: 0, long: 1, arc: 0, rest: random() * 6, flap: random() * 6, hop: 0, call: 2 + random() * 8, coat, shown: false, at: 0 }); this.mesh.setColorAt(i, coat);
    }
    scene.add(this.mesh);
  }
  /** Burung yang sedang terlihat, untuk pemeriksa dan pengujian. */
  get list() { return this.birds.filter((b) => b.shown); }
  private spot(b: Bird, player: P): Spot {
    const { random: r } = this;
    for (let k = 0; k < 14; k++) {
      const pick = r(); let s: Spot, key: string;
      if (!b.big && pick < 0.42) { const y = YARDS[Math.floor(r() * YARDS.length)], x = y.x0 + r() * (y.x1 - y.x0), z = y.z0 + r() * (y.z1 - y.z0); if (!this.free(x, z, 0.25)) continue; s = { x, z, y: this.height(z, x), ground: true }; key = `${x.toFixed(1)},${z.toFixed(1)}`; }
      else if (pick < (b.big ? 0.55 : 0.5)) { const p = POLES[Math.floor(r() * POLES.length)], d = -0.75 + Math.floor(r() * 6) * 0.3; if (Math.abs(p.x) > 42) continue; s = { x: p.x, y: 6.34, z: p.z + d }; key = `tiang${p.x}${d}`; }
      else { const i = Math.floor(r() * (POLES.length - 1)), w = WIRES[Math.floor(r() * WIRES.length)], t = (2 + Math.floor(r() * 30)) / 34; if (Math.abs(POLES[i].x + 9.5) > 36) continue; s = wireAt(i, w, t); key = `kabel${i}${w[0]}${t}`; }
      if (Math.hypot(s.x - player.x, s.z - player.z) < 4.5 && s.ground) continue;
      if ([...this.taken.values()].includes(key)) continue;
      this.taken.set(b, key); return s;
    }
    return wireAt(2, WIRES[0], 0.3 + r() * 0.4);
  }
  private fly(b: Bird, to: Spot, mode: Mode = 'terbang') { const d = Math.hypot(to.x - b.x, to.y - b.y, to.z - b.z); b.from = { x: b.x, y: b.y, z: b.z }; b.to = to; b.t = 0; b.long = Math.max(0.7, d / (b.big ? 6.5 : 7.5)); b.arc = Math.min(2.6, 0.5 + d * 0.09); b.mode = mode; }

  /** `scare` orang dan kendaraan yang bisa mengagetkan burung di tanah. */
  update(dt: number, hour: number, rain: number, player: P, scare: P[]) {
    const { random: r, o } = this, day = hour > 5.35 && hour < 18.1 && rain < 0.15, still = SPARROWS + DOVES;
    for (let i = 0; i < still; i++) {
      const b = this.birds[i];
      if (!b.shown) {
        // Datang satu per satu dari arah pepohonan, tidak muncul begitu saja di depan mata.
        b.rest -= dt; if (!day || b.rest > 0) continue;
        const a = r() * 6.28; Object.assign(b, { x: player.x + Math.cos(a) * 42, y: 11 + r() * 5, z: player.z + Math.sin(a) * 42, shown: true }); this.fly(b, this.spot(b, player));
      }
      if (b.mode === 'hinggap') {
        b.rest -= dt; const shy = b.to.ground ? 2.7 : 0, near = shy && (Math.hypot(player.x - b.x, player.z - b.z) < shy || scare.some((p) => Math.abs(p.x - b.x) < 1.5 && Math.abs(p.z - b.z) < 1.5));
        if (!day) { const a = r() * 6.28; this.taken.delete(b); this.fly(b, { x: b.x + Math.cos(a) * 45, y: 13, z: b.z + Math.sin(a) * 45 }, 'pergi'); continue; }
        if (near) {
          // Satu kaget, yang di dekatnya ikut terbang.
          for (const q of this.birds.slice(0, still)) if (q.mode === 'hinggap' && q.to.ground && Math.hypot(q.x - b.x, q.z - b.z) < 2.6) this.fly(q, this.spot(q, player));
        } else if (b.rest < 0) this.fly(b, this.spot(b, player));
        else if (b.to.ground) {
          // Melompat-lompat kecil dan mematuk.
          b.at -= dt; if (b.at < 0) { b.at = 0.5 + r() * 1.8; b.rot += (r() - 0.5) * 2; b.hop = r() < 0.6 ? 1 : 0; }
          if (b.hop > 0) { b.hop = Math.max(0, b.hop - dt * 5); const x = b.x + Math.sin(b.rot) * dt * 0.55, z = b.z + Math.cos(b.rot) * dt * 0.55; if (this.free(x, z, 0.12)) { b.x = x; b.z = z; } b.y = this.height(b.z, b.x) + Math.sin(b.hop * Math.PI) * 0.035; b.tilt = 0; } else b.tilt = b.at % 0.6 < 0.2 ? 0.75 : 0;
        } else { b.at -= dt; if (b.at < 0) { b.at = 2 + r() * 5; b.rot += r() < 0.3 ? Math.PI : (r() - 0.5) * 0.5; } b.tilt = THREE.MathUtils.damp(b.tilt, 0, 6, dt); }
        if ((b.call -= dt) < 0) { b.call = (b.big ? 16 : 9) * (0.6 + r() * 1.5) * (hour < 9 ? 0.6 : hour > 16 ? 0.85 : 1.5); this.onCall(b.x, b.z, b.big, hour < 9 ? 1 : 0.7); }
      } else {
        b.t = Math.min(1, b.t + dt / b.long); const k = b.t * b.t * (3 - 2 * b.t), was = [b.x, b.z]; b.x = b.from.x + (b.to.x - b.from.x) * k; b.z = b.from.z + (b.to.z - b.from.z) * k; const y = b.from.y + (b.to.y - b.from.y) * k + Math.sin(k * Math.PI) * b.arc; b.tilt = THREE.MathUtils.clamp((b.y - y) / Math.max(1e-3, dt) * 0.09, -0.6, 0.5); b.y = y;
        const to = Math.atan2(b.x - was[0], b.z - was[1]); if (Math.hypot(b.x - was[0], b.z - was[1]) > 1e-3) b.rot += wrap(to - b.rot) * Math.min(1, dt * 10); b.flap += dt * (b.big ? 42 : 62);
        if (b.t >= 1) { if (b.mode === 'pergi') { b.shown = false; b.y = -50; b.rest = 1 + r() * 25; } else { b.mode = 'hinggap'; b.tilt = 0; b.rest = b.to.ground ? 7 + r() * 16 : 14 + r() * 40; b.at = 0.5; if (!b.to.ground) b.rot = r() < 0.5 ? 0 : Math.PI; } }
      }
    }
    // Rombongan melintas tinggi, kira-kira semenit sekali.
    const { sky } = this;
    if (sky.t >= 1) { this.tour -= day ? dt : 0; if (this.tour < 0) { this.tour = 45 + r() * 50; const a = r() * 6.28, c = Math.cos(a), s = Math.sin(a), off = (r() - 0.5) * 30; sky.a.set(player.x - c * 75 - s * off, 15 + r() * 7, player.z - s * 75 + c * off); sky.b.set(player.x + c * 75 - s * off, 15 + r() * 9, player.z + s * 75 + c * off); sky.t = 0; sky.long = 16 + r() * 5; } }
    else sky.t = Math.min(1, sky.t + dt / sky.long);
    for (let i = still; i < N; i++) {
      const b = this.birds[i], n = i - still; b.shown = sky.t < 1; if (!b.shown) { b.y = -50; continue; }
      const turn = Math.atan2(sky.b.x - sky.a.x, sky.b.z - sky.a.z), s = Math.sin(turn), c = Math.cos(turn), row = Math.ceil(n / 2), side = (n % 2 ? 1 : -1) * row * 1.15 + Math.sin(sky.t * 20 + n * 2) * 0.35, back = row * 1.05 + Math.cos(sky.t * 17 + n) * 0.3;
      b.x = sky.a.x + (sky.b.x - sky.a.x) * sky.t + c * side - s * back; b.z = sky.a.z + (sky.b.z - sky.a.z) * sky.t - s * side - c * back; b.y = sky.a.y + (sky.b.y - sky.a.y) * sky.t + Math.sin(sky.t * 14 + n) * 0.3; b.rot = turn; b.tilt = 0; b.mode = 'terbang';
      // Mengepak beberapa kali, lalu melayang.
      b.flap += Math.sin(sky.t * 30 + n * 1.3) > -0.3 ? dt * 30 : 0;
    }
    this.birds.forEach((b, i) => {
      const fly = b.mode !== 'hinggap' ? 1 : 0, grow = b.big ? 1.75 : i >= still ? 2 : 1.15; this.beat.setXY(i, b.flap, fly);
      o.position.set(b.x, b.y, b.z); o.rotation.set(b.tilt, b.rot, 0, 'YXZ'); o.scale.setScalar(b.shown ? grow : 0); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix);
    });
    this.beat.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
