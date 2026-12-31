import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxGeo, paint } from './build';
import { FIELD, RACKS, TAP } from './layout';
import type { Fx, Life } from './life';
import { enhance } from './materials';
import { canShape, panShape } from './people';
import { GOAL, HOPS, MID, RING } from './play';

// Akibat kegiatan warga yang terlihat: air, debu, tanah basah, daun kering, tumpukan sampah, dan alat bermain.
const DROPS = 220, DUST = 48, STAINS = 260;
interface Bit { on: boolean; air: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; floor: number; age: number; life: number; size: number; splash: boolean }
type Height = (z: number, x?: number) => number;

/** Bentuk sampah: daun kering, ranting, kertas, bungkus plastik, dan debu tanah yang menggumpal. */
function litterShapes(): THREE.BufferGeometry[] {
  const leaf = new THREE.CircleGeometry(0.075, 6).scale(0.55, 1, 1).rotateX(-Math.PI / 2), p = leaf.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, 0.012 + Math.abs(p.getX(i)) * 0.35 + p.getZ(i) ** 2 * 2);
  leaf.computeVertexNormals();
  const paper = new THREE.IcosahedronGeometry(0.045, 0).scale(1, 0.7, 1.15).translate(0, 0.03, 0);
  const wrap = mergeGeometries([boxGeo(0, 0.012, 0, 0.1, 0.014, 0.075, '#ffffff', { ry: 0.2 }), boxGeo(0.055, 0.02, 0, 0.02, 0.006, 0.085, '#e9e2c8', { rz: 0.5, ry: 0.2 }), boxGeo(0, 0.021, 0, 0.05, 0.004, 0.04, '#f0c33c', { ry: 0.2 })])!;
  const twig = mergeGeometries([boxGeo(0, 0.012, 0, 0.012, 0.012, 0.2, '#ffffff'), boxGeo(0.03, 0.014, 0.02, 0.008, 0.008, 0.08, '#ffffff', { ry: 0.8 })])!;
  return [paint(leaf, '#ffffff'), twig, paint(paper, '#ffffff'), wrap, paint(new THREE.CircleGeometry(0.07, 7).scale(1, 0.6, 1).rotateX(-Math.PI / 2).translate(0, 0.012, 0), '#ffffff')];
}
const TINTS = [['#8a5a2b', '#a8742f', '#6f4a26', '#b98b3a'], ['#5f4630', '#6d523a'], ['#e4dfd0', '#d9d2bd'], ['#c8372d', '#2f7fb8', '#3b8f55'], ['#a8875c', '#957548']];

export class LifeView {
  private litter; private bits: Bit[] = []; private water; private dust; private stains; private alpha; private ball; private marbles; private gear: THREE.Mesh[] = []; private chalk; private stone; private bags; private pans; private cans; private brooms; private cups; private goals;
  private o = new THREE.Object3D(); private c = new THREE.Color(); private dir = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, private life: Life) {
    const mat = enhance(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { tint: true, key: 'alat' });
    const inst = (g: THREE.BufferGeometry, n: number, m: THREE.Material = mat, shadow = true) => { const x = new THREE.InstancedMesh(g, m, n); x.frustumCulled = false; x.castShadow = shadow; x.receiveShadow = true; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); x.setColorAt(0, this.c.set('#ffffff')); x.count = 0; scene.add(x); return x; };
    this.litter = litterShapes().map((g) => inst(g, life.litter.length));
    for (let i = 0; i < DROPS + DUST; i++) this.bits.push({ on: false, air: i < DROPS, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, floor: 0, age: 0, life: 1, size: 0.01, splash: false });
    this.water = inst(new THREE.IcosahedronGeometry(1, 0), DROPS, new THREE.MeshStandardMaterial({ color: '#cfe6ee', roughness: 0.12, metalness: 0, transparent: true, opacity: 0.72, depthWrite: false }), false);
    this.dust = inst(new THREE.IcosahedronGeometry(1, 1), DUST, new THREE.MeshLambertMaterial({ color: '#c8b190', transparent: true, opacity: 0.16, depthWrite: false }), false);
    // Noda tanah basah dan debu: lingkaran lembut di atas tanah, pekatnya per benda.
    const disc = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2); this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(STAINS), 1).setUsage(THREE.DynamicDrawUsage); disc.setAttribute('pekat', this.alpha);
    const soft = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    soft.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float pekat; varying float vPekat; varying vec2 vDisc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPekat = pekat; vDisc = position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPekat; varying vec2 vDisc;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vPekat * (1.0 - smoothstep(0.35, 1.0, length(vDisc) + 0.12 * sin(atan(vDisc.y, vDisc.x) * 5.0)));'); };
    this.stains = inst(disc, STAINS, soft, false); this.stains.renderOrder = 1;
    // Bola plastik putih dengan bercak hitam
    const ball = new THREE.IcosahedronGeometry(0.11, 2), n = ball.attributes.position.count, col = new Float32Array(n * 3), v = new THREE.Vector3(), spots = [...Array(12).keys()].map((i) => new THREE.Vector3().fromBufferAttribute(new THREE.IcosahedronGeometry(1, 0).attributes.position, i * 5).normalize());
    for (let i = 0; i < n; i += 3) { v.set(0, 0, 0); for (let k = 0; k < 3; k++) v.add(new THREE.Vector3().fromBufferAttribute(ball.attributes.position, i + k)); v.normalize(); const dark = spots.some((s) => s.dot(v) > 0.93); for (let k = 0; k < 3; k++) col.fill(dark ? 0.06 : 0.86, (i + k) * 3, (i + k) * 3 + 3); }
    ball.setAttribute('color', new THREE.BufferAttribute(col, 3)); ball.deleteAttribute('uv');
    this.ball = inst(ball, 1); this.marbles = inst(paint(new THREE.IcosahedronGeometry(0.036, 1), '#ffffff'), 8);
    ['#2f7fb8', '#c8372d', '#3b8f55', '#e0b52f', '#6f4478', '#2f8a78', '#d8743a', '#f4f4f0'].forEach((c, i) => this.marbles.setColorAt(i, this.c.set(c)));
    this.stone = inst(paint(new THREE.CylinderGeometry(0.05, 0.055, 0.02, 7), '#9a5a3c'), 1);
    this.bags = inst(paint(new THREE.IcosahedronGeometry(1, 1), '#1f2124'), life.bins.length * 3);
    this.pans = inst(mergeGeometries(panShape())!, RACKS.length + 5); this.cans = inst(mergeGeometries(canShape())!, RACKS.length + 1);
    this.brooms = inst(mergeGeometries([paint(new THREE.CylinderGeometry(0.012, 0.012, 1.15, 6).translate(0, 0.72, 0), '#9a7245'), paint(new THREE.CylinderGeometry(0.035, 0.11, 0.34, 9).translate(0, 0.17, 0), '#8b7443')])!, RACKS.length * 2);
    // Gawang dari dua pasang sandal, seperti di gang
    const sandal = (x: number, z: number, c: string) => [0, 0.12].flatMap((d) => [boxGeo(x + d, 0.015, z, 0.085, 0.03, 0.22, c), boxGeo(x + d, 0.04, z + 0.04, 0.09, 0.02, 0.03, '#23272e')]);
    this.goals = new THREE.Mesh(mergeGeometries([FIELD.z0, FIELD.z1].flatMap((z, i) => [-1, 1].flatMap((s) => sandal(MID + s * GOAL - 0.06, z, i ? '#2f7fb8' : '#c8372d'))))!, mat); scene.add(this.goals);
    this.chalk = { engklek: this.hop(), kelereng: new THREE.Mesh(new THREE.RingGeometry(RING.r - 0.012, RING.r + 0.012, 40).rotateX(-Math.PI / 2).translate(RING.x, 0.016, RING.z)) };
    for (const m of Object.values(this.chalk)) { m.material = new THREE.MeshLambertMaterial({ color: '#f1efe6', transparent: true, opacity: 0.75, depthWrite: false }); m.receiveShadow = true; scene.add(m); }
    this.cups = inst(mergeGeometries([paint(new THREE.CylinderGeometry(0.034, 0.028, 0.09, 12).translate(0, 0.045, 0), '#d8dfe0'), paint(new THREE.CylinderGeometry(0.03, 0.03, 0.004, 12).translate(0, 0.089, 0), '#3a2214')])!, life.cups.length); life.cups.forEach((_, i) => this.cups.setColorAt(i, this.c.set('#ffffff'))); this.cups.count = life.cups.length;
    this.gear.push(this.goals);
  }
  /** Kotak engklek dari garis kapur. Kotak ganda dua kali lebih lebar, dan ujungnya setengah lingkaran. */
  private hop() {
    const g: THREE.BufferGeometry[] = [], line = (x: number, z: number, w: number, d: number) => g.push(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0.016, z));
    for (const h of HOPS) { const w = h.pair ? 0.88 : 0.46; line(h.x, h.z + 0.22, w, 0.025); line(h.x, h.z - 0.22, w, 0.025); for (const s of h.pair ? [-1, 0, 1] : [-1, 1]) line(h.x + (s * w) / 2, h.z, 0.025, 0.44); }
    const end = HOPS[HOPS.length - 1]; g.push(new THREE.RingGeometry(0.43, 0.455, 20, 1, 0, Math.PI).rotateX(-Math.PI / 2).translate(end.x, 0.016, end.z - 0.22));
    return new THREE.Mesh(mergeGeometries(g)!);
  }
  private spawn(air: boolean, x: number, y: number, z: number, vx: number, vy: number, vz: number, floor: number, life: number, size: number, splash: boolean) {
    const b = this.bits.find((k) => k.air === air && !k.on); if (!b) return;
    Object.assign(b, { on: true, x, y, z, vx, vy, vz, floor, life, size, splash, age: 0 });
  }
  /** Kecepatan awal dihitung supaya lintasannya tepat jatuh di tanah tanaman. */
  private emit(f: Fx) {
    if (f.kind === 'debu') return this.spawn(false, f.x, f.y, f.z, (f.tx - f.x) * 1.2, 0.22, (f.tz - f.z) * 1.2, 0, 0.9, 0.06, false);
    if (f.kind === 'buang') { for (let i = 0; i < 2; i++) this.spawn(false, f.x + (Math.random() - 0.5) * 0.15, f.y, f.z + (Math.random() - 0.5) * 0.15, (f.tx - f.x) * 2, -0.5, (f.tz - f.z) * 2, 0, 0.5, 0.045, false); return; }
    const down = 0.25, t = (-down + Math.sqrt(down * down + 2 * 9.8 * Math.max(0.05, f.y - f.ty))) / 9.8;
    this.spawn(true, f.x, f.y, f.z, (f.tx - f.x) / t, -down, (f.tz - f.z) / t, f.ty, 1.2, 0.0085 + Math.random() * 0.004, true);
  }
  get flying() { return this.bits.filter((b) => b.on && b.air).length; }

  update(dt: number, eye: THREE.Vector3, detail: number, height: Height) {
    // Gelas kopi tetap di meja. Yang sedang diminum digambar di tangan orangnya.
    this.life.cups.forEach((k, i) => { this.o.position.set(k.x, k.y + height(k.z, k.x), k.z); this.o.rotation.set(0, 0, 0); this.o.scale.setScalar(k.held ? 0 : 1); this.o.updateMatrix(); this.cups.setMatrixAt(i, this.o.matrix); }); this.cups.instanceMatrix.needsUpdate = true;
    const { life, o, c } = this, near = (x: number, z: number, r: number) => (x - eye.x) ** 2 + (z - eye.z) ** 2 < r * r, reach = 16 + detail * 22;
    for (const f of life.fx) if (near(f.x, f.z, reach)) this.emit(f);
    let w = 0, d = 0;
    for (const b of this.bits) {
      if (!b.on) continue;
      b.age += dt;
      if (b.air) {
        b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.y < b.floor) { b.on = false; if (b.splash && Math.random() < 0.4) for (let k = 0; k < 2; k++) this.spawn(true, b.x, b.floor + 0.01, b.z, (Math.random() - 0.5) * 0.7, 0.4 + Math.random() * 0.5, (Math.random() - 0.5) * 0.7, b.floor, 0.4, 0.005, false); continue; }
        if (b.age > b.life) { b.on = false; continue; }
        o.position.set(b.x, b.y, b.z); o.quaternion.setFromUnitVectors(this.up, this.dir.set(b.vx, b.vy, b.vz).normalize()); o.scale.set(b.size, b.size * (b.splash ? 3.2 : 1.3), b.size); o.updateMatrix(); this.water.setMatrixAt(w++, o.matrix);
      } else {
        if (b.age > b.life) { b.on = false; continue; }
        const k = b.age / b.life; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        o.position.set(b.x, b.y, b.z); o.quaternion.identity(); o.scale.setScalar(b.size * (0.5 + k * 2.2) * Math.min(1, (1 - k) * 3)); o.updateMatrix(); this.dust.setMatrixAt(d++, o.matrix);
      }
    }
    const show = (m: THREE.InstancedMesh, n: number, color = false) => { m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; if (color) m.instanceColor!.needsUpdate = true; } };
    show(this.water, w); show(this.dust, d);
    // Sampah, dengan warna yang tetap untuk tiap helainya
    const counts = this.litter.map(() => 0);
    life.litter.forEach((l, i) => {
      if (!l.on || !near(l.x, l.z, 24 + detail * 20)) return;
      const m = this.litter[l.kind], n = counts[l.kind]++; o.position.set(l.x, height(l.z, l.x) + l.y, l.z); o.rotation.set(l.y > 0 ? Math.sin(l.y * 6) * 0.8 : 0, l.rot, 0); o.scale.setScalar(l.size); o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.setColorAt(n, c.set(TINTS[l.kind][i % TINTS[l.kind].length]));
    });
    this.litter.forEach((m, i) => show(m, counts[i], true));
    // Tanah basah di bawah tanaman dan debu di area kotor
    let s = 0; o.rotation.set(0, 0, 0);
    const stain = (x: number, y: number, z: number, r: number, a: number, color: string, rot = 0) => { if (s >= STAINS || a < 0.02) return; o.position.set(x, y, z); o.rotation.y = rot; o.scale.set(r, 1, r); o.updateMatrix(); this.stains.setMatrixAt(s, o.matrix); this.stains.setColorAt(s, c.set(color)); this.alpha.setX(s++, a); };
    for (const p of life.plants) { if (!near(p.x, p.z, 30)) continue; const pot = p.species.startsWith('pot'); stain(p.x, p.y + (pot ? 0.35 * p.size : 0.012), p.z, pot ? 0.19 * p.size : p.stem + 0.32, Math.max(0, (p.moist - 0.25) / 0.75) * 0.8, '#20150c', p.x); }
    for (const [i, a] of life.areas.entries()) if (near(a.x, a.z, 40)) for (let k = 0; k < 7; k++) { const u = (Math.sin(i * 7.1 + k * 3.7) + 1) / 2, v = (Math.cos(i * 3.3 + k * 5.9) + 1) / 2, x = a.x0 + (a.x1 - a.x0) * u, z = a.z0 + (a.z1 - a.z0) * v; stain(x, height(z, x) + 0.012, z, Math.min(1.1, 0.35 + (a.x1 - a.x0) * 0.15), a.dust * 0.42, '#a88a60', k); }
    show(this.stains, s, true); this.alpha.needsUpdate = s > 0;
    this.toys(height); this.tools(height);
  }
  private toys(height: Height) {
    const { play } = this.life, { o } = this, b = play.ball;
    o.scale.setScalar(1);
    if (b.on) { this.dir.set(b.vz, 0, -b.vx); if (this.dir.lengthSq() > 0.01) this.ballSpin.premultiply(new THREE.Quaternion().setFromAxisAngle(this.dir.normalize(), b.spin - this.spun)); this.spun = b.spin; o.position.set(b.x, b.y, b.z); o.quaternion.copy(this.ballSpin); o.updateMatrix(); this.ball.setMatrixAt(0, o.matrix); }
    o.rotation.set(0, 0, 0);
    this.ball.count = b.on ? 1 : 0; this.ball.instanceMatrix.needsUpdate = b.on; this.goals.visible = play.game === 'bola';
    this.chalk.engklek.visible = true; this.chalk.kelereng.visible = play.game === 'kelereng';
    play.marbles.forEach((m, i) => { o.position.set(m.x, 0.036, m.z); o.scale.setScalar(m.on ? 1 : 0); o.updateMatrix(); this.marbles.setMatrixAt(i, o.matrix); }); this.marbles.count = play.game === 'kelereng' ? 8 : 0; this.marbles.instanceMatrix.needsUpdate = true; o.scale.setScalar(1);
    if (play.stone) { o.position.set(play.stone.x + 0.1, height(play.stone.z, play.stone.x) + 0.025, play.stone.z); o.updateMatrix(); this.stone.setMatrixAt(0, o.matrix); this.stone.instanceMatrix.needsUpdate = true; } this.stone.count = play.stone ? 1 : 0;
  }
  private ballSpin = new THREE.Quaternion(); private spun = 0;
  /** Alat di rak berkurang saat dipinjam, pengki tergeletak saat menyapu, dan tong makin penuh. */
  private tools(height: Height) {
    const { life, o, c } = this, out = (tool: string, rack: number) => life.agents.some((a) => a.shown && a.tool === tool && a.rack === rack); let p = 0, b = 0, k = 0, g = 0;
    const put = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1, color = '#ffffff') => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(color)); };
    RACKS.forEach((r, i) => {
      const s = r.face === 0 ? -1 : 1, away = out('sapu', i);
      put(this.brooms, b++, r.x - 0.28, 0.14, r.z + 0.06 * s, 0.08 * -s); if (!away) { put(this.brooms, b++, r.x - 0.06, 0.14, r.z + 0.06 * s, 0.08 * -s); put(this.pans, p++, r.x + 0.24, 0.72, r.z + 0.07 * s, s > 0 ? -1.5 : 1.5, 0, s > 0 ? 0 : Math.PI); }
      if (!out('gembor', i) && !(i === 0 && life.filling)) put(this.cans, k++, r.x + 0.24, 0.42, r.z + 0.05 * s, 0, s > 0 ? 1.2 : -1.2, 0, 1);
    });
    if (life.filling) put(this.cans, k++, TAP.x, 0.33, TAP.z + 0.26, 0, 0.9, 0, 1);
    for (const q of life.pans.values()) put(this.pans, p++, q.x, height(q.z, q.x), q.z, 0, q.rot);
    life.bins.forEach((bin) => { const f = bin.fill; if (f < 0.05) return; put(this.bags, g++, bin.x, 0.42 + f * 0.3, bin.z, 0, 0, 0, 0.23); if (f > 0.6) put(this.bags, g++, bin.x + 0.06, 0.6 + f * 0.24, bin.z - 0.04, 0.4, 1, 0, 0.19); });
    for (const [m, n] of [[this.brooms, b], [this.pans, p], [this.cans, k], [this.bags, g]] as const) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  }
}
