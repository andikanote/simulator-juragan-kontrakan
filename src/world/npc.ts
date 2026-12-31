import * as THREE from 'three';
import type { Agent, Life } from './life';
import type { P } from './nav';
import type { People } from './people';

// Pemeriksa NPC untuk pengembang: buka alamat dengan ?debug lalu tekan I. Shift+I mengganti orang yang diperiksa.
const AREA = '#e0b52f', PATH = '#58c4ff', LOOK = '#ff6bb0', SPOT = '#6bff9a', BUSY = '#ff5c4d', FREE = '#8fa1a8', ZONE = '#c08bff';
export class Inspector {
  private on = false; private pick = -1; private box = document.createElement('pre'); private lines; private pos; private col; private n = 0; private c = new THREE.Color();
  /** Jejak posisi untuk mengenali orang yang bergerak terus tanpa berpindah tempat. */
  private trail = new Map<number, { x: number; z: number; far: number; t: number; loop: boolean }>();
  constructor(scene: THREE.Scene, private life: Life, private eye: () => P) {
    this.box.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:60;margin:0;padding:10px 12px;max-width:min(430px,calc(100vw - 24px));max-height:70vh;overflow:auto;font:12px/1.45 ui-monospace,monospace;color:#eaf2f0;background:rgba(14,20,24,.86);border-radius:8px;white-space:pre-wrap;pointer-events:none;display:none';
    document.body.append(this.box);
    const g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(9000 * 3), 3); this.col = new THREE.BufferAttribute(new Float32Array(9000 * 3), 3); g.setAttribute('position', this.pos); g.setAttribute('color', this.col);
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.9 })); this.lines.frustumCulled = false; this.lines.renderOrder = 20; this.lines.visible = false; scene.add(this.lines);
  }
  toggle(next: boolean) { if (next && this.on) { const list = this.life.agents.filter((a) => a.shown); this.pick = list[(list.findIndex((a) => a.id === this.pick) + 1) % Math.max(1, list.length)]?.id ?? -1; return; } this.on = !this.on; this.pick = -1; this.lines.visible = this.on; this.box.style.display = this.on ? 'block' : 'none'; }
  private line(a: P, b: P, color: string, ya = 0.12, yb = ya) { if (this.n + 2 > 9000) return; this.c.set(color); for (const [p, y] of [[a, ya], [b, yb]] as const) { this.pos.setXYZ(this.n, p.x, y, p.z); this.col.setXYZ(this.n++, this.c.r, this.c.g, this.c.b); } }
  private ring(p: P, r: number, color: string, y = 0.12) { for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, b = ((i + 1) / 12) * 6.283; this.line({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r }, { x: p.x + Math.cos(b) * r, z: p.z + Math.sin(b) * r }, color, y); } }
  private rect(x0: number, x1: number, z0: number, z1: number, color: string) { const p = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }]; p.forEach((a, i) => this.line(a, p[(i + 1) % 4], color)); }
  /** Orang yang terus berjalan tapi 25 detik kemudian masih di sekitar tempat yang sama. */
  private loops(a: Agent, dt: number) { const t = this.trail.get(a.id) ?? { x: a.x, z: a.z, far: 0, t: 0, loop: false }; t.t += dt; t.far += a.moved; if (t.t > 25) { t.loop = !a.child && t.far > 18 && Math.hypot(a.x - t.x, a.z - t.z) < 3; Object.assign(t, { x: a.x, z: a.z, far: 0, t: 0 }); } this.trail.set(a.id, t); return t.loop; }
  private last = 0;
  update(_cam: THREE.Camera, people: People) {
    if (!this.on) return;
    const { life } = this, me = this.eye(), t = performance.now() / 1000, dt = Math.min(0.2, t - this.last); this.last = t; this.n = 0;
    const shown = life.agents.filter((a) => a.shown), a = shown.find((x) => x.id === this.pick) ?? [...shown].sort((p, q) => Math.hypot(p.x - me.x, p.z - me.z) - Math.hypot(q.x - me.x, q.z - me.z))[0];
    for (const s of life.smart) if (Math.hypot(s.x - me.x, s.z - me.z) < 18) this.ring(s, s.kind === 'tanaman' ? 0.2 : s.radius * 0.6, s.by.size ? BUSY : FREE);
    for (const z of life.areas) this.rect(z.x0, z.x1, z.z0, z.z1, AREA);
    const f = life.smart.find((s) => s.kind === 'lapangan'); if (f) this.ring(f, f.radius, ZONE);
    for (const k of shown) { this.ring(k, 0.22, PATH); let from: P = k; for (const p of k.path) { this.line(from, p, PATH); from = p; } if (k.spot) this.ring(k.spot, 0.15, SPOT); if (k.look) this.line(k, k.look, LOOK, 1.4 * k.scale, 0.3); if (k.act === 'siram') { const s = Math.sin(k.rot), c = Math.cos(k.rot), p = people.spout; this.ring({ x: k.x + (p.x * c + p.z * s) * k.scale, z: k.z + (-p.x * s + p.z * c) * k.scale }, 0.05, SPOT, p.y * k.scale); } }
    this.lines.geometry.setDrawRange(0, this.n); this.pos.needsUpdate = this.col.needsUpdate = true;
    const trouble = [...life.problems(), ...shown.filter((x) => this.loops(x, dt)).map((x) => `${x.name}: berputar di tempat yang sama`)], deg = (r: number) => Math.round((((r * 180) / Math.PI) % 360 + 360) % 360);
    const info = a ? [`#${a.id} ${a.name}, ${a.job}`, `Kegiatan   ${a.activity || '-'} · ${a.step || '-'}`, `Tujuan     ${a.goal || '-'}`, `Sasaran    ${a.target?.id ?? '-'}`, `Gerakan    ${a.act} ${Math.round((a.phase % 1) * 100)}%`, `Kemajuan   ${Math.round(a.progress * 100)}% · ${a.clock.toFixed(0)}/${a.limit || '-'} dtk`, `Selesai    ${a.until || '-'}`, `Jalur      ${a.path.length} titik · berdiri di ${a.spot ? `${a.spot.x.toFixed(1)}, ${a.spot.z.toFixed(1)}` : '-'}`, `Hadap      ${deg(a.rot)}°`, `Alat       ${[a.tool, a.left].filter(Boolean).join(' + ') || '-'}`, `IK tangan  ${a.act === 'siram' ? 'gembor' : a.act === 'sapu' || a.act === 'serok' ? 'dua tangan di gagang' : '-'}`, `Tenaga     ${Math.round(a.energy * 100)}% · air ${Math.round(a.water * 100)}%`, `Jeda       ${[...a.cool].filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ') || '-'}`, `Gagal      ${a.fail || '-'}`] : ['Tidak ada warga berkegiatan'];
    this.box.textContent = [...info, '', `Main       ${life.play.game || life.play.phase} ${life.play.game === 'bola' ? life.play.score.join('-') : ''}`, `Bersih     ${life.areas.map((_, i) => Math.round(life.clean(i) * 100)).join(' ')}`, `Haus       ${life.plants.filter((p) => life.thirsty(p)).length}/${life.plants.length} tanaman`, ...(trouble.length ? ['', 'Masalah', ...trouble.slice(0, 8)] : [])].join('\n');
  }
}
