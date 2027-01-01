import * as THREE from 'three';
import type { Collider } from './build';
import { plantFeet, touch, type Character, type ClipName } from './character';
import { BOUNDS, GARASI, MASJID, START, YARD } from './layout';
import { newStamina, tickStamina } from '../sim/stamina';

const RADIUS = 0.35;
export type Step = (x: number, y: number, z: number, dx: number, dz: number, power: number) => void;

export type View = 'biasa' | 'isometrik' | 'sinematik';
export const VIEWS: View[] = ['biasa', 'isometrik', 'sinematik'];
const FOV: Record<View, number> = { biasa: 55, isometrik: 24, sinematik: 36 };
/** Tempat di seberang jalan yang bisa dimasuki melewati trotoar. */
const ROOMS = [YARD, GARASI, { x0: MASJID.x - 3.55, x1: MASJID.x + 3.55, z1: MASJID.z + MASJID.in }];

/** Pak Juned dan kameranya. */
export class Player {
  readonly pos = new THREE.Vector3(START.x, 0, START.z);
  yaw = 0; pitch = 0.32; dist = 6.5;
  view: View = 'biasa';
  private orbit = 0; private far = 0; private lift = 0;
  private keys = new Set<string>();
  private idle = 0; private dragging = false;
  private facing = Math.PI;
  private speed = 0;
  readonly stamina = newStamina();
  private look = new THREE.Vector3();
  private shadow: THREE.Mesh;
  /** Gerakan saat mengobrol, mengalahkan gerakan biasa. */
  acting: ClipName | null = null;
  /** Benda yang sedang disentuh tangan kanan, misalnya daun pintu. */
  reach: THREE.Vector3 | null = null;
  /** Orang, kendaraan, dan hewan di sekitar pemain. Diperbarui tiap gambar. */
  movers: Collider[] = [];
  private stage = 0;
  /** Dipanggil setiap telapak kaki menyentuh tanah. */
  onStep?: Step;
  private feet;

  constructor(readonly figure: Character, scene: THREE.Scene, canvas: HTMLElement, private colliders: Collider[], private height: (z: number, x?: number) => number) {
    this.feet = figure.skeleton.bones.filter((b) => b.name.startsWith('kaki_')).map((bone) => ({ bone, low: Infinity, up: false, y: 0 }));
    scene.add(this.figure.root);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.16, depthWrite: false }));
    scene.add(this.shadow);
    addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.metaKey) this.keys.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); this.dragging = true; });
    for (const n of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(n, () => { this.dragging = false; });
    canvas.addEventListener('pointermove', (e) => {
      if (!canvas.hasPointerCapture(e.pointerId)) return;
      this.yaw -= e.movementX * 0.005;
      this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * 0.004, -0.05, 1.2);
    });
    canvas.addEventListener('wheel', (e) => { this.dist = THREE.MathUtils.clamp(this.dist + Math.sign(e.deltaY) * 0.7, 3, 14); }, { passive: true });
  }

  get moving() { return this.speed > 0.05 || this.dragging; }

  setView(v: View) {
    this.view = v; this.far = this.lift = 0;
    if (v === 'sinematik') { this.dist = Math.min(this.dist, 5.5); this.pitch = Math.min(this.pitch, 0.16); } else this.pitch = Math.max(this.pitch, 0.2);
  }
  teleport(x: number, z: number, yaw: number) {
    this.pos.set(x, 0, z); this.yaw = yaw; this.facing = yaw + Math.PI; this.look.set(0, 0, 0);
  }

  update(dt: number, enabled: boolean) {
    const k = (...codes: string[]) => (enabled && codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
    const r = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
    const moving = f !== 0 || r !== 0;
    const run = tickStamina(this.stamina, dt, moving, k('ShiftLeft', 'ShiftRight') === 1);
    this.speed = THREE.MathUtils.damp(this.speed, moving ? (run ? 7.2 : this.stamina.tired ? 2.6 : 3.6) : 0, 12, dt);
    if (moving) {
      const target = this.yaw + Math.PI + Math.atan2(-r, f);
      this.facing += Math.atan2(Math.sin(target - this.facing), Math.cos(target - this.facing)) * Math.min(1, dt * 12);
      // Dibagi langkah pendek supaya benda tipis pun tidak terlompati saat berlari.
      const far = this.speed * dt, n = Math.max(1, Math.ceil(far / 0.1));
      for (let i = 0; i < n; i++) this.move((Math.sin(target) * far) / n, (Math.cos(target) * far) / n);
    }
    this.pos.y = THREE.MathUtils.damp(this.pos.y, this.height(this.pos.z, this.pos.x), 15, dt);
    const a = this.figure;
    this.idle = moving ? 0 : this.idle + dt;
    if (this.acting) { a.play(this.acting, 0.3); this.idle = 0; }
    else if (this.speed > 4.6) { a.play('lari'); a.speed(this.speed / 4.6); }
    else if (this.speed > 0.4) { a.play('jalan'); a.speed(this.speed / 1.9); }
    // Kalau dibiarkan diam, Pak Juned memainkan 120 frame ekspresinya sekali.
    else if (this.idle > 8 && this.idle < 12.8) a.play('ekspresi_120', 0.3);
    else { a.play('diam', 0.3); if (this.idle >= 12.8) this.idle = -8; }
    a.update(dt);
    this.figure.root.position.copy(this.pos);
    this.figure.root.rotation.y = this.facing;
    plantFeet(a, this.height, this.speed > 4.6 ? 0.12 : 0, dt); touch(a, this.reach, dt);
    if (this.speed > 0.4) this.footsteps();
    this.shadow.position.set(this.pos.x, this.pos.y + 0.05, this.pos.z);
  }

  private footsteps() {
    const p = new THREE.Vector3(), run = this.speed > 4.6;
    this.figure.root.updateMatrixWorld(true);
    for (const f of this.feet) {
      f.bone.getWorldPosition(p);
      const y = p.y - this.pos.y;
      // Kaki dianggap menapak saat berhenti turun setelah sempat terangkat.
      if (f.up && y >= f.y - 0.001 && y < f.low + 0.05) { f.up = false; this.onStep?.(p.x, this.pos.y, p.z, Math.sin(this.facing), Math.cos(this.facing), run ? 2 : 1.15); }
      f.low = Math.min(f.low, y);
      if (y > f.low + 0.06) f.up = true;
      f.y = y;
    }
  }

  /** Satu langkah pendek. Kalau celahnya terlalu sempit, langkahnya dibatalkan. */
  private move(dx: number, dz: number) {
    const p = this.pos, x = p.x, z = p.z, stuck = () => overlaps(p, this.colliders, RADIUS - 0.02) || overlaps(p, this.movers, RADIUS - 0.02), was = stuck();
    p.x += dx; p.z += dz;
    for (let i = 0; i < 3; i++) {
      pushOut(p, this.movers, RADIUS); pushOut(p, this.colliders, RADIUS);
      // Dari halaman rumah, parkiran, dan musala, keluarnya hanya lewat depan.
      const over = z > BOUNDS.z1, room = ROOMS.find((r) => (over ? x > r.x0 - 0.3 && x < r.x1 + 0.3 : p.x > r.x0 + RADIUS && p.x < r.x1 - RADIUS));
      p.x = over && room ? THREE.MathUtils.clamp(p.x, room.x0 + RADIUS, room.x1 - RADIUS) : THREE.MathUtils.clamp(p.x, BOUNDS.x0, BOUNDS.x1);
      p.z = THREE.MathUtils.clamp(p.z, BOUNDS.z0, room ? room.z1 : BOUNDS.z1);
    }
    if (!was && stuck()) { p.x = x; p.z = z; }
  }

  faceTo(x: number, z: number, dt: number) {
    const to = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.facing += Math.atan2(Math.sin(to - this.facing), Math.cos(to - this.facing)) * Math.min(1, dt * 8);
  }

  /** Kamera adegan ngobrol: dari samping bahu Pak Juned, keduanya di kiri layar supaya berkas di kanan tidak menutupi. */
  twoShot(cam: THREE.PerspectiveCamera, other: THREE.Vector3, dt: number) {
    this.lens(cam, FOV.biasa, dt);
    const mid = new THREE.Vector3((this.pos.x + other.x) / 2, this.pos.y + 1.3, (this.pos.z + other.z) / 2);
    const along = Math.atan2(other.x - this.pos.x, other.z - this.pos.z), wide = cam.aspect < 1.2 ? 4 : 3.3;
    const shot = (side: number) => {
      const a = along + side * (Math.PI / 2 + 0.42), dir = new THREE.Vector3(Math.sin(a), 0.1, Math.cos(a)).normalize();
      let free = wide;
      for (const c of this.colliders) { if (c.body || (c.x1 - c.x0 < 0.5 && c.z1 - c.z0 < 0.5)) continue; const hit = slab(mid, dir, c); if (hit > 0 && hit < free) free = Math.max(0.8, hit - 0.3); }
      return { dir, free };
    };
    // Pilih sisi yang lebih lega sekali saja, supaya kamera tidak melompat.
    if (!this.stage) this.stage = shot(1).free >= shot(-1).free ? 1 : -1;
    const { dir, free } = shot(this.stage), right = new THREE.Vector3(dir.z, 0, -dir.x);
    const k = 1 - Math.exp(-5 * dt), to = mid.clone().addScaledVector(dir, free), aim = mid.clone().addScaledVector(right, cam.aspect < 1.2 ? 0.55 : 0.8);
    aim.y -= 0.42;
    cam.position.lerp(to, k);
    this.look.lerp(aim, k);
    cam.lookAt(this.look);
  }
  endShot() { this.stage = 0; }

  private lens(cam: THREE.PerspectiveCamera, fov: number, dt: number) {
    if (Math.abs(cam.fov - fov) < 0.02) return;
    cam.fov = THREE.MathUtils.damp(cam.fov, fov, 7, dt); cam.updateProjectionMatrix();
  }
  /** Dari atas dengan lensa sempit. Kalau tertutup atap, kamera naik sampai Pak Juned terlihat. */
  private fromAbove(cam: THREE.PerspectiveCamera, dt: number) {
    const target = new THREE.Vector3(this.pos.x, this.pos.y + 1, this.pos.z), dir = new THREE.Vector3();
    if (this.look.lengthSq() === 0) this.look.copy(target);
    this.look.lerp(target, 1 - Math.exp(-8 * dt));
    const aim = (p: number) => dir.set(Math.sin(this.yaw) * Math.cos(p), Math.sin(p), Math.cos(this.yaw) * Math.cos(p));
    let p = Math.max(0.62, Math.min(1.15, this.pitch + 0.36));
    for (; p < 1.4; p += 0.08) { aim(p); if (!this.colliders.some((c) => !c.body && !(c.x1 - c.x0 < 0.5 && c.z1 - c.z0 < 0.5) && slab(this.look, dir, { ...c, h: c.h + 0.6 }) > 0)) break; }
    this.lift = this.lift ? THREE.MathUtils.damp(this.lift, p, 5, dt) : p;
    cam.position.copy(this.look).addScaledVector(aim(this.lift), this.dist * 3.2);
    cam.lookAt(this.look);
  }

  /** Kamera mendekat kalau ada tembok di antara dia dan Pak Juned. */
  camera(cam: THREE.PerspectiveCamera, dt: number) {
    this.lens(cam, FOV[this.view], dt);
    if (this.view === 'isometrik') return this.fromAbove(cam, dt);
    // Kamera sinematik berputar pelan sendiri selama tidak digeser.
    if (this.view === 'sinematik' && !this.dragging) { this.orbit = THREE.MathUtils.damp(this.orbit, 0.055, 1, dt); this.yaw += this.orbit * dt; } else this.orbit = 0;
    const target = new THREE.Vector3(this.pos.x, this.pos.y + 1.6, this.pos.z);
    if (this.look.lengthSq() === 0) this.look.copy(target);
    this.look.lerp(target, 1 - Math.exp(-18 * dt));
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    let t = this.dist;
    for (const c of this.colliders) {
      if (c.body || (c.x1 - c.x0 < 0.5 && c.z1 - c.z0 < 0.5)) continue;
      // Puncak tembok diberi jarak supaya kamera tidak menempel di atasnya.
      const hit = slab(this.look, dir, c.h > 1.8 ? { ...c, h: c.h + 0.55 } : c);
      if (hit > 0 && hit < t) t = Math.max(1.2, hit - 0.25);
    }
    // Mendekat seketika supaya tidak menembus tembok, menjauh lagi pelan-pelan.
    this.far = !this.far || t < this.far ? t : THREE.MathUtils.damp(this.far, t, 6, dt);
    cam.position.copy(this.look).addScaledVector(dir, this.far);
    cam.position.y = Math.max(0.4, cam.position.y);
    cam.lookAt(this.look);
  }
}

export function overlaps(p: { x: number; z: number }, colliders: Collider[], radius: number) {
  return colliders.some((c) => !c.y0 && Math.hypot(p.x - THREE.MathUtils.clamp(p.x, c.x0, c.x1), p.z - THREE.MathUtils.clamp(p.z, c.z0, c.z1)) < radius);
}
/** Dorong keluar dari tembok dan benda padat. */
export function pushOut(p: { x: number; z: number }, colliders: Collider[], radius: number) {
  for (const c of colliders) {
    if (c.y0) continue;
    const nx = THREE.MathUtils.clamp(p.x, c.x0, c.x1), nz = THREE.MathUtils.clamp(p.z, c.z0, c.z1);
    const dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      p.x = nx + (dx / d) * radius; p.z = nz + (dz / d) * radius;
    } else {
      const out = [p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z], m = Math.min(...out);
      if (m === out[0]) p.x = c.x0 - radius; else if (m === out[1]) p.x = c.x1 + radius;
      else if (m === out[2]) p.z = c.z0 - radius; else p.z = c.z1 + radius;
    }
  }
}

export function slab(o: THREE.Vector3, d: THREE.Vector3, c: Collider): number {
  let lo = 0, hi = Infinity;
  for (const [p, v, a, b] of [[o.x, d.x, c.x0, c.x1], [o.y, d.y, c.y0 ?? -1, c.h], [o.z, d.z, c.z0, c.z1]]) {
    if (Math.abs(v) < 1e-6) { if (p < a || p > b) return -1; continue; }
    const t0 = (a - p) / v, t1 = (b - p) / v;
    lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
  }
  return lo <= hi ? lo : -1;
}
