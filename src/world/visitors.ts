import * as THREE from 'three';
import tenantData from '../data/tenants.json';
import { isWoman, thoughts } from '../sim/interview';
import * as sim from '../sim/sim';
import type { Applicant, GameState } from '../sim/types';
import { person, type Collider } from './build';
import { TENANTS, handToChin, makeCharacter, plantFeet, type Character, type ClipName, type Look } from './character';
import { lampLit } from './doors';
import { applicantMood } from './mood';
import { U } from './materials';
import { IN_X, at, doorSpots, twoFloors } from './layout';
import { via } from './nav';
import { pushOut, type Step } from './player';
import { snapshot } from './room';

type P = { x: number; z: number };
interface Body {
  id: number; name: string; ch: Character; pos: THREE.Vector3; facing: number; speed: number;
  /** Titik yang dilihat di kamar, lalu -1 kalau sudah selesai. */
  spot: number; wait: number; bubble: string; bubbleFor: number;
  leaving: 'pulang' | 'masuk' | null; doorId: number; stuck: number; detour: number; tries: number; calls: number; /** Tahap terakhir yang terlihat, untuk kalimat pamitnya. */ was: Applicant['stage']; calm: number; phase: number; stride: number;
}
export interface Label { id: number; name: string; text: string; kind: 'pikir' | 'cari' | 'nama' | 'proyek' | 'sapa'; x: number; y: number; z: number }

const SHIRTS = { male: ['#4a6a8e', '#a8713f', '#5f5470', '#4a7268', '#8f4238', '#59636e'], female: ['#a26377', '#6b8a7b', '#ad8542', '#75638a', '#54758f', '#9a5147'] };
export function lookOf(a: { tenant: Applicant['tenant'] }): Look {
  const p = a.tenant.profile!, kind = isWoman(a.tenant) ? 'female' : 'male';
  return { ...TENANTS[kind][p.look], shirt: SHIRTS[kind][+p.serial % SHIRTS[kind].length] };
}

/** Calon penyewa: datang dari gerbang, melihat kamar, lalu menunggu juragan di depan kamar. */
export class Visitors {
  bodies: Body[] = [];
  /** Calon baru saja selesai melihat kamar. */
  onViewed?: (id: number) => void;
  onStep?: Step;
  /** Calon mengucapkan sesuatu di luar wawancara. */
  onSay?: (id: number, text: string, at: { x: number; z: number }) => void;

  constructor(private scene: THREE.Scene, private colliders: Collider[], private height: (z: number, x?: number) => number) {}

  private spawn(a: Applicant): Body {
    const ch = makeCharacter(lookOf(a));
    lampLit(ch, 1);
    this.scene.add(ch.root);
    const b: Body = {
      id: a.id, name: a.tenant.name, ch, pos: new THREE.Vector3(IN_X + (a.id % 3 - 1) * 0.5, 0, 22.8), facing: Math.PI, speed: 0, spot: 0, wait: 0,
      bubble: '', bubbleFor: 0, leaving: null, doorId: a.doorId, stuck: 0, detour: 0, tries: 0, calls: 0, was: a.stage, calm: 0, phase: 0, stride: 0,
    };
    this.bodies.push(b);
    if (a.app && a.stage === 'lihat') this.say(b, `Permisi, saya ${a.tenant.name} yang janjian di Kontrak.in.`, 4);
    return b;
  }
  private drop(b: Body) {
    this.scene.remove(b.ch.root);
    const mats = new Set<THREE.Material>();
    b.ch.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); mats.add(m.material as THREE.Material); } });
    mats.forEach((m) => m.dispose());
    b.ch.skeleton.dispose();
    this.bodies = this.bodies.filter((x) => x !== b);
  }
  clear() { for (const b of [...this.bodies]) this.drop(b); }
  body(id: number) { return this.bodies.find((b) => b.id === id && !b.leaving); }

  /** Berjalan ke satu titik. Mengembalikan true kalau sudah sampai. */
  private walk(b: Body, goal: P, dt: number, reach = 0.25, pace = 1.75): boolean {
    const left = Math.hypot(goal.x - b.pos.x, goal.z - b.pos.z);
    if (left < reach) { b.speed = THREE.MathUtils.damp(b.speed, 0, 10, dt); return true; }
    const to = via(b.pos, goal), far = left > 9 ? 1.35 : 1;
    let dir = Math.atan2(to.x - b.pos.x, to.z - b.pos.z);
    // Tiap kali masih tersangkut, putarannya lebih lebar dan berganti sisi.
    if (b.detour > 0) { b.detour -= dt; dir += b.tries % 2 ? 1.35 : -1.35; }
    b.speed = THREE.MathUtils.damp(b.speed, pace * far, 6, dt);
    const x = b.pos.x, z = b.pos.z;
    b.pos.x += Math.sin(dir) * b.speed * dt; b.pos.z += Math.cos(dir) * b.speed * dt;
    pushOut(b.pos, this.player, 0.3); pushOut(b.pos, this.colliders, 0.3);
    // Tersangkut di pojok: geser ke samping sebentar.
    b.stuck = Math.hypot(b.pos.x - x, b.pos.z - z) < b.speed * dt * 0.4 ? b.stuck + dt : 0;
    if (b.stuck > 0.4) { b.stuck = 0; b.tries++; b.detour = 0.6 + Math.min(4, b.tries) * 0.45; }
    if (b.tries && b.detour <= 0 && (b.calm += dt) > 6) b.tries = b.calm = 0;
    this.turn(b, dir, dt);
    return false;
  }
  private player: Collider[] = [];
  private turn(b: Body, to: number, dt: number) { b.facing += Math.atan2(Math.sin(to - b.facing), Math.cos(to - b.facing)) * Math.min(1, dt * 9); }
  private face(b: Body, p: P, dt: number) { this.turn(b, Math.atan2(p.x - b.pos.x, p.z - b.pos.z), dt); }
  private say(b: Body, text: string, time = 3) { b.bubble = text; b.bubbleFor = time; b.ch.face.say(text); this.onSay?.(b.id, text, b.pos); }

  /** `talking` adalah calon yang sedang diajak bicara, `clip` gerakannya saat itu. */
  update(dt: number, s: GameState, player: P, talking: number, clip: ClipName) {
    for (const a of s.applicants) if (sim.isAround(s, a) && !this.bodies.some((b) => b.id === a.id)) this.spawn(a);
    let queue = 0;
    this.player = [person(player.x, player.z)];
    for (const b of [...this.bodies]) {
      const a = s.applicants.find((x) => x.id === b.id);
      const spot = doorSpots.find((d) => d.id === b.doorId);
      let still: ClipName = 'diam';
      if ((!a || !sim.isAround(s, a)) && !b.leaving) {
        b.leaving = !a && spot && sim.getDoor(s, b.doorId).lease?.tenant.name === b.name ? 'masuk' : 'pulang';
        if (!a && b.leaving === 'pulang') this.say(b, b.was === 'cari' ? 'Ya sudah, juragannya tidak ada. Saya pulang saja.' : b.was === 'lihat' ? 'Harganya belum cocok buat saya. Permisi.' : 'Baik, {juragan}. Terima kasih waktunya.', 4.5);
      }
      if (a) b.was = a.stage;
      if (b.leaving === 'masuk' && spot) {
        b.wait += dt;
        if (this.walk(b, at(spot, 0, spot.y ? 2.6 : 0.6), dt, 0.35) || b.wait > 25) { this.drop(b); continue; }
      } else if (b.leaving) {
        // Keluar gerbang lalu menyusuri trotoar sampai jauh.
        const out = b.pos.z > 21.5 && b.pos.z < 24;
        if (this.walk(b, out ? { x: -40, z: 22.7 } : { x: IN_X, z: 22.7 }, dt, 0.6) && out || b.pos.x < -36) { this.drop(b); continue; }
      } else if (a && a.stage === 'lihat' && spot) {
        // Di bangunan dua lantai mereka melihat dari depan tangga.
        const near = twoFloors(spot.style) ? 3 : 1.7, look = [[0, 2.8, 0], [spot.w / 2 - 0.75, near, spot.w / 2 - 0.55], [-0.4, 3.6, 0]].map(([side, out, to]) => ({ ...at(spot, side, out), at: at(spot, to, 0) }));
        const g = look[b.spot];
        if (b.wait > 0) {
          still = 'lihat'; this.face(b, g.at, dt);
          b.speed = 0; b.wait -= dt;
          if (b.wait <= 0 && ++b.spot >= look.length) { this.onViewed?.(b.id); b.spot = 0; }
        } else if (this.walk(b, g, dt)) { b.wait = 2.6; this.say(b, thoughts(a, sim.getDoor(s, b.doorId))[b.spot], 2.8); }
      } else if (a && b.id === talking) {
        // Berdiri berhadapan dengan jarak mengobrol.
        const d = Math.max(0.01, Math.hypot(b.pos.x - player.x, b.pos.z - player.z)), k = 1 - Math.exp(-5 * dt);
        b.pos.x += (player.x + ((b.pos.x - player.x) / d) * 1.35 - b.pos.x) * k; b.pos.z += (player.z + ((b.pos.z - player.z) / d) * 1.35 - b.pos.z) * k;
        b.speed = 0; still = clip; this.face(b, player, dt);
      } else if (a && a.stage === 'cari') {
        // Menunggu di depan kamar, tidak membuntuti. Kalau juragan tidak datang, dia pamit dan pulang.
        const place = spot ? at(spot, 1.1 + (queue % 2) * 0.9, (twoFloors(spot.style) ? 3.2 : 2) + Math.floor(queue / 2)) : { x: -7 + queue * 1.1, z: 16.6 };
        queue++;
        const there = b.calls > 0 || b.tries > 3 || this.walk(b, place, dt, 0.35);
        if (there) {
          const near = Math.hypot(b.pos.x - player.x, b.pos.z - player.z) < 9, left = ((a.waitUntil ?? 0) - s.day - s.hour / 24) * 24;
          b.speed = THREE.MathUtils.damp(b.speed, 0, 10, dt);
          if (near) this.face(b, player, dt);
          if (b.bubbleFor <= 0 && (b.phase += dt) > 0.4) {
            this.say(b, left < 0.8 ? 'Sebentar lagi saya pulang ya, {juragan}.' : left < 2 ? 'Juragannya ke mana ya?' : b.calls % 2 ? '{juragan}, boleh bicara sebentar?' : 'Permisi, {juragan}! Saya tertarik kamarnya.', 3.5);
            b.calls++; b.phase = 0.4 - 7;
          }
        }
      } else { b.speed = THREE.MathUtils.damp(b.speed, 0, 10, dt); if (Math.hypot(b.pos.x - player.x, b.pos.z - player.z) < 5) this.face(b, player, dt); }

      // Jangan berdiri bertumpuk saat antre.
      if (b.id !== talking) for (const o of this.bodies) {
        const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z, d = Math.hypot(dx, dz);
        if (o !== b && d < 0.95) { const k = Math.min(1, dt * 3) * (0.95 - d); b.pos.x += (d > 0.01 ? dx / d : 1) * k + (dz / Math.max(d, 0.1)) * k * 0.8; b.pos.z += (d > 0.01 ? dz / d : 0) * k - (dx / Math.max(d, 0.1)) * k * 0.8; }
      }

      b.bubbleFor -= dt;
      b.pos.y = THREE.MathUtils.damp(b.pos.y, this.height(b.pos.z, b.pos.x), 14, dt);
      if (b.speed > 0.35) { b.ch.play('jalan'); b.ch.speed(b.speed / 1.9); } else b.ch.play(still, 0.3);
      b.ch.update(dt);
      if (b.speed > 0.35) {
        const before = Math.floor(b.stride); b.stride = b.stride + dt * (b.speed / 1.9) * 2;
        if (Math.floor(b.stride) !== before) this.onStep?.(b.pos.x + Math.sin(b.facing) * 0.25, b.pos.y, b.pos.z + Math.cos(b.facing) * 0.25, Math.sin(b.facing), Math.cos(b.facing), 1);
      }
      b.ch.root.position.copy(b.pos); b.ch.root.rotation.y = b.facing;
      const [mood, power] = a ? applicantMood(a) : (['senyum', 0.7] as const);
      b.ch.face.show(b.leaving === 'pulang' && a?.refused ? 'kecewa' : mood, power);
      plantFeet(b.ch, this.height, 0, dt); handToChin(b.ch);
    }
  }

  /** Nama hanya muncul saat dekat, supaya layar tetap lega. */
  labels(s: GameState, player: P): Label[] {
    return this.bodies.flatMap((b) => {
      if (b.leaving) return b.bubbleFor > 0 ? [{ id: b.id, name: b.name, kind: 'pikir' as const, text: b.bubble, x: b.pos.x, y: b.pos.y + 2.05, z: b.pos.z }] : [];
      const a = s.applicants.find((x) => x.id === b.id);
      if (!a || (b.bubbleFor <= 0 && a.stage !== 'cari' && Math.hypot(b.pos.x - player.x, b.pos.z - player.z) > 6)) return [];
      const kind = b.bubbleFor > 0 ? 'pikir' as const : a.stage === 'cari' ? 'cari' as const : 'nama' as const;
      return [{ id: b.id, name: b.name, kind, text: b.bubbleFor > 0 ? b.bubble : '', x: b.pos.x, y: b.pos.y + 2.05, z: b.pos.z }];
    });
  }
}

export const jobName = (a: Applicant) => tenantData.types[a.tenant.type].name;

/** Foto KTP: karakternya sendiri, dirender sekali dari depan. */
export function portrait(renderer: THREE.WebGLRenderer, look: Look): string {
  const w = 180, h = 220, ch = makeCharacter(look), stage = new THREE.Scene();
  stage.background = new THREE.Color('#b8382f');
  stage.add(ch.root, new THREE.HemisphereLight('#ffffff', '#c9b9a5', 1.7));
  lampLit(ch);
  // Lampu studio: utama, pengisi, dan tepi. Lampu kampung dimatikan sebentar supaya fotonya tidak kekuningan.
  const lights = [U.uKeyLight, U.uFillLight, U.uRimLight], was = lights.map((l) => l.value.clone()), lamps = U.uLampCount.value, view = U.uView.value;
  U.uKeyLight.value.setScalar(1.9); U.uFillLight.value.setScalar(0.6); U.uRimLight.value.setScalar(1.4); U.uLampCount.value = 0; U.uView.value = 0;
  const k = look.scale ?? 1, cam = new THREE.PerspectiveCamera(20, w / h, 0.1, 10);
  cam.position.set(0, 1.56 * k, 2.15); cam.lookAt(0, 1.5 * k, 0);
  const url = snapshot(renderer, stage, cam, w, h);
  lights.forEach((l, i) => l.value.copy(was[i])); U.uLampCount.value = lamps; U.uView.value = view;
  ch.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
  return url;
}
