import * as THREE from 'three';
import * as sim from '../sim/sim';
import type { FacilityId, GameState } from '../sim/types';
import { Builder, parkedBikeProps, sign, signTexture, swap, type Collider } from './build';
import { toWorld } from './buildings';
import type { Character } from './character';
import { at, doorSpots, twoFloors, type DoorSpot, type Style } from './layout';
import { LAMP_2700K, enhance } from './materials';

interface View {
  id: number; root: THREE.Group; glass: THREE.MeshLambertMaterial; bulb: THREE.MeshBasicMaterial; lamp: THREE.Vector4;
  damage: THREE.Group; dirt: THREE.Group; props: Record<string, THREE.Object3D>; items: [FacilityId, THREE.Object3D][]; tag: THREE.Sprite; tagText: string; spot: DoorSpot; solid: Collider[]; solidFor: string;
}
const DOOR: Record<Style, { door: string; frame: string; knob: string }> = {
  lama: { door: '#7a4326', frame: '#5f3a22', knob: '#e0b84c' }, petak: { door: '#3f6b57', frame: '#f1ead9', knob: '#e0b84c' },
  modern: { door: '#8a5a35', frame: '#262a30', knob: '#d5d8da' }, susun: { door: '#2b5a86', frame: '#f4f2ec', knob: '#e8e4d8' },
  griya: { door: '#5a3620', frame: '#2a2c2f', knob: '#d9b869' },
};
const PAINTS = ['#e9b9a0', '#b9d3c0', '#f0d79a', '#bccfe2', '#dcc3dd'];
/** Jendela tiap gaya: [tengah, lebar]. */
export const windowOf = (style: Style, w = 4): [number, number] => (style === 'modern' || style === 'griya' ? [1.2, 1.15] : [w / 2 - 0.55, 0.7]);

/** Kondisi pintu terlihat langsung di model: lampu, atap bocor, sampah, dan barang yang sudah dibeli. */
export class DoorViews {
  private views: View[] = [];
  readonly labels: THREE.Object3D[] = [];
  private tags = new Map<string, THREE.CanvasTexture>();
  private mat = enhance(new THREE.MeshLambertMaterial({ vertexColors: true }));
  get lamps() { return this.views.map((v) => v.lamp); }

  constructor(private scene: THREE.Scene, private colliders: Collider[]) { this.sync(); }

  /** Bangku, ember, sampah, dan barang bukti di depan kamar ikut menahan badan selama terlihat. Yang di lantai atas tidak terjangkau. */
  private harden(v: View) {
    const d = v.spot, shown = Object.keys(v.props).find((k) => v.props[k].visible) ?? '', key = `${v.damage.visible}${v.dirt.visible}${shown}`;
    if (d.y || v.solidFor === key) return;
    v.solidFor = key;
    const tight = twoFloors(d.style), px = d.w / 2 - 0.5, pz = tight ? 0.8 : 2.4, list: [number, number, number, number, number][] = [[-(d.w / 2 - 0.55), tight ? 0.4 : 1.3, 0.5, 0.5, 1]];
    if (v.damage.visible) list.push([-0.2, tight ? 0.4 : 1.5, 0.4, 0.4, 0.6]);
    if (v.dirt.visible) list.push(...([[0.7, 0, 0.5], [0.4, 0.5, 0.4], [-0.8, 0.1, 0.45]] as const).map(([x, z, s]) => [x, tight ? 0.45 + z * 0.7 : 1.1 + z, s, s, 0.5] as [number, number, number, number, number]));
    if (shown) list.push([px, pz, ...({ motor: [1.76, 0.44, 1.2], kardus: [1.2, 0.35, 0.85], obat: [0.6, 0.6, 0.7] }[shown] as [number, number, number])]);
    v.solid = swap(this.colliders, v.solid, list.map((s) => ({ ...toWorld(d, s), body: true })));
  }

  /** Samakan dengan daftar pintu, yang bertambah kalau ada bangunan baru. */
  sync() {
    for (const v of this.views.filter((x) => !doorSpots.some((d) => d.id === x.id && d.style === x.spot.style))) {
      v.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
      this.scene.remove(v.root); swap(this.colliders, v.solid, []);
      this.labels.splice(this.labels.indexOf(v.tag), 1);
      this.views.splice(this.views.indexOf(v), 1);
    }
    for (const d of doorSpots) if (!this.views.some((v) => v.id === d.id)) this.views.push(this.make(d));
  }

  /** Semua ukuran memakai koordinat muka bangunan: x ke samping, z ke depan. */
  private make(d: DoorSpot): View {
    const { mat } = this, look = DOOR[d.style], tight = twoFloors(d.style), [wx, ww] = windowOf(d.style, d.w), pitched = d.style === 'lama' || d.style === 'petak';
    const g = new THREE.Group();
    g.position.set(d.fx, d.y, d.fz); g.rotation.y = d.ry;
    this.scene.add(g);
    const b = new Builder(), bench = tight ? 0.4 : 1.3;
    b.box(0, 0.14, 0.03, 0.95, 2.1, 0.08, look.door).box(-0.32, 1.1, 0.08, 0.08, 0.08, 0.08, look.knob);
    if (d.style !== 'lama') b.box(0, 2.24, 0.03, 1.12, 0.09, 0.12, look.frame).box(-0.52, 0.14, 0.03, 0.09, 2.1, 0.12, look.frame).box(0.52, 0.14, 0.03, 0.09, 2.1, 0.12, look.frame);
    b.box(wx, 0.95, 0.03, ww, 1.05, 0.06, look.frame);
    b.box(-(d.w / 2 - 0.55), 0.14, bench, 0.5, 0.42, 0.5, '#9c6b3f').box(-(d.w / 2 - 0.55), 0.5, bench - 0.25, 0.5, 0.5, 0.06, '#9c6b3f');
    if (d.style !== 'lama') b.box(0.78, 1.75, 0.04, 0.2, 0.3, 0.08, '#d9dde0');
    g.add(b.mesh(mat));
    const glass = new THREE.MeshLambertMaterial({ color: '#3c5563', emissive: LAMP_2700K, emissiveIntensity: 0 });
    const pane = new THREE.Mesh(new THREE.BoxGeometry(ww - 0.18, 0.85, 0.05), glass);
    pane.position.set(wx, 1.48, 0.06);
    const plate = sign([d.name], { w: 0.95, h: 0.42, bg: '#1f4f8a', border: '#ffffff', size: 1 });
    plate.position.set(0, d.style === 'lama' ? 2.55 : 2.6, 0.09);
    const bulb = new THREE.MeshBasicMaterial({ color: '#555' });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), bulb);
    lamp.position.set(-0.75, 2.3, 0.4);
    const l = at(d, -0.6, 0.7), light = new THREE.Vector4(l.x, d.y + 2.25, l.z, 0);
    g.add(pane, plate, lamp);

    const group = (fill: (x: Builder) => void) => {
      const x = new Builder(); fill(x);
      const r = new THREE.Group(); r.add(x.mesh(mat)); g.add(r); r.visible = false;
      return r;
    };
    const wet = tight ? 0.7 : 1.8;
    const damage = group((x) => {
      if (pitched) x.box(0, 3.78, -0.4, 1.5, 0.08, 1.7, '#26262b', { rx: 0.42 }).box(-0.2, 3.92, -0.25, 0.8, 0.06, 1.5, '#2f79c0', { rx: 0.42, ry: 0.2 });
      x.box(0, 0.15, wet, 1.4, 0.02, tight ? 0.8 : 1.1, '#6ba4bd').box(-0.2, 0.14, wet - 0.3, 0.4, 0.4, 0.4, '#c74a3a');
    });
    const dirt = group((x) => {
      for (const [dx, dz, s, c] of [[0, -0.7, 0.5, '#2e3338'], [0.5, -0.4, 0.4, '#3a4046'], [0.1, 0.8, 0.45, '#b98a55'], [0.6, 0.9, 0.2, '#ded6c4'], [0.7, 0.2, 0.15, '#c74a3a']] as const) x.box(-dz, 0.14, tight ? 0.45 + dx * 0.7 : 1.1 + dx, s, s * 0.8, s, c, { ry: dx * 2 });
    });
    const prop = (fill: (x: Builder) => void, turn = 0) => { const r = group(fill); r.position.set(d.w / 2 - 0.5, tight ? 0.14 : 0, tight ? 0.8 : 2.4); r.rotation.y = turn; return r; };
    const props = {
      motor: prop((x) => parkedBikeProps(x, 0, 0), Math.PI / 2),
      kardus: prop((x) => x.box(0, 0, 0, 1.2, 0.85, 0.35, '#c0915a').box(0, 0.3, 0.18, 0.7, 0.35, 0.01, '#2a2f36')),
      obat: prop((x) => x.box(0, 0, 0, 0.6, 0.45, 0.6, '#9c6b3f').box(0, 0.45, 0, 0.22, 0.28, 0.3, '#f4f4f0').box(0, 0.5, 0.155, 0.05, 0.16, 0.01, '#cc3b33').box(0, 0.555, 0.155, 0.16, 0.05, 0.01, '#cc3b33')),
    };
    const tile = tight ? 1.15 : 1.75;
    const items: View['items'] = [
      ['dinding', group((x) => x.box(0, 0.7, 0.012, d.w - 0.36, 2.28, 0.022, PAINTS[d.id % PAINTS.length]))],
      ['keramik', group((x) => { x.box(0, 0.141, tile / 2 + 0.02, d.w - 0.2, 0.012, tile, '#ece6da'); for (let i = 1; i < 8; i++) x.box(-d.w / 2 + 0.1 + i * ((d.w - 0.2) / 8), 0.153, tile / 2 + 0.02, 0.015, 0.002, tile, '#b9b1a2'); for (let k = 1; k < tile / 0.475; k++) x.box(0, 0.153, k * 0.475, d.w - 0.2, 0.002, 0.015, '#b9b1a2'); })],
      ['ac', group((x) => { x.box(-1.35, 2.2, 0.22, 0.78, 0.52, 0.3, '#eef0ef').add(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 14).rotateX(Math.PI / 2).translate(-1.45, 2.46, 0.38), '#4a5258').box(-1.08, 2.28, 0.375, 0.14, 0.36, 0.01, '#c9cfd1'); })],
    ];
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false }));
    tag.scale.set(1.5, 0.43, 1); tag.position.set(0, tight ? (d.y ? 3.35 : 2.75) : 3.7, tight ? 1.7 : 1.4); tag.renderOrder = 5;
    g.add(tag);
    // Dari dekat papannya mengecil, supaya ukurannya di layar tidak menutupi rumah.
    const spot = new THREE.Vector3();
    tag.onBeforeRender = (_r, _s, cam) => { const k = Math.min(1, spot.setFromMatrixPosition(tag.matrixWorld).distanceTo(cam.position) / 13); tag.scale.set(1.5 * k, 0.43 * k, 1); tag.updateMatrixWorld(); };
    this.labels.push(tag);
    return { id: d.id, root: g, glass, bulb, lamp: light, damage, dirt, props, items, tag, tagText: '-', spot: d, solid: [], solidFor: '-' };
  }

  private setTag(v: View, text: string, bg: string) {
    if (v.tagText === text) return;
    v.tagText = text;
    v.tag.visible = !!text;
    if (!text) return;
    const key = text + bg;
    if (!this.tags.has(key)) this.tags.set(key, signTexture([text], { w: 2.1, h: 0.6, bg, border: '#fff', size: 0.95, radius: 40 }));
    v.tag.material.map = this.tags.get(key)!;
    v.tag.material.needsUpdate = true;
  }

  update(s: GameState, dark: number) {
    for (const v of this.views) {
      const door = s.doors.find((d) => d.id === v.id);
      if (!door) continue;
      const lit = !!door.lease && dark > 0.3 && sim.isHome(s, door);
      v.glass.emissiveIntensity = lit ? 1.9 : 0;
      if (lit) v.bulb.color.copy(LAMP_2700K).multiplyScalar(9); else v.bulb.color.set('#6b675f').multiplyScalar(1 - 0.93 * Math.min(1, dark * 1.5));
      v.lamp.w = lit ? 2.8 * dark : 0;
      v.damage.visible = !!door.damage;
      v.dirt.visible = door.dirty;
      for (const [f, o] of v.items) o.visible = door.facilities.includes(f);
      const ar = door.lease?.arrears;
      const late = door.lease ? sim.daysLate(s, door.lease) : 0;
      const prop = ar && late >= 31 ? sim.excuseOf(door.lease!).prop : '';
      for (const k in v.props) v.props[k].visible = k === prop;
      this.harden(v);
      if (door.damage) this.setTag(v, 'Rusak', '#b86a12');
      else if (door.dirty) this.setTag(v, 'Perlu dibersihkan', '#6b5a48');
      else if (ar) this.setTag(v, `Nunggak ${late} hari`, '#a8261f');
      else if (door.lease?.renewal) this.setTag(v, 'Mau perpanjang', '#1f4f8a');
      else this.setTag(v, door.lease ? '' : 'Kosong', '#2b3442');
    }
  }
}

/** Karakter ikut terkena cahaya lampu kampung. Material dipakai bersama satu karakter, jadi cukup sekali. */
export function lampLit(ch: Character, self = 98) {
  const done = new Set<THREE.Material>();
  ch.root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m && !done.has(m) && m.name === 'warna') { enhance(m, { person: true, self }); done.add(m); }
  });
}
