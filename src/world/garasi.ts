import * as THREE from 'three';
import type { Builder, SignOpts } from './build';
import { GARASI } from './layout';
import { enhance } from './materials';
import { carGeo } from './crowd';

// Parkiran mobil juragan di samping rumah: lantai beton, kanopi baja ringan, dan mobilnya sendiri.
const MID = (GARASI.x0 + GARASI.x1) / 2, /** Hidungnya menghadap jalan. */ CAR_Z = 40.1;
export function garage(b: Builder, put: (lines: string[], o: SignOpts, x: number, y: number, z: number, ry?: number) => void, bulb: (x: number, y: number, z: number, power: number, r?: number) => void) {
  const { x0, x1, z0, z1 } = GARASI, wide = x1 - x0, steel = '#3b4048';
  // Lantai beton dengan nat, pelat di atas selokan, dan tanjakan kecil di bibir trotoar.
  b.use('concrete').box(MID, 0, (z0 + z1) / 2, wide, 0.07, z1 - z0, '#a29d93').box(MID, -0.02, 33.28, wide, 0.075, 0.34, '#98928a', { rx: 0.16 });
  for (const z of [38.4, 40.5]) b.box(MID, 0.066, z, wide, 0.006, 0.025, '#6d6961');
  b.use('plain'); for (const s of [-1, 1]) b.box(MID + s * (wide / 2 - 0.2), 0.068, 40, 0.07, 0.006, 4.9, '#e7e2d3'); b.box(MID, 0.068, 42.42, wide - 0.4, 0.006, 0.07, '#e7e2d3').box(MID, 0.07, 42.2, 1.7, 0.11, 0.16, '#d6b13a');
  // Bekas oli di tempat mesin biasa berhenti.
  b.use('concrete').add(new THREE.CircleGeometry(0.22, 12).rotateX(-Math.PI / 2).scale(1.3, 1, 1).translate(MID + 0.1, 0.0735, 38.9), '#6f6a61');
  // Kanopi miring dengan empat tiang, gording, dan talang.
  b.use('metal');
  for (const x of [x0 + 0.07, x1 - 0.07]) for (const z of [37.35, 42.5]) b.solid(x, 0.07, z, 0.09, z < 40 ? 2.62 : 2.42, 0.09, steel);
  for (const x of [x0 + 0.07, x1 - 0.07]) b.box(x, 2.56, 39.93, 0.07, 0.1, 5.3, steel, { rx: 0.039 });
  for (let k = 0; k < 5; k++) b.box(MID, 2.69 - k * 0.05, 37.35 + k * 1.29, wide, 0.05, 0.06, steel);
  for (let k = 0; k < 14; k++) b.box(x0 - 0.1 + ((k + 0.5) * (wide + 0.2)) / 14, 2.69, 39.93, (wide + 0.2) / 14 - 0.02, k % 2 ? 0.03 : 0.045, 5.7, k % 2 ? '#56616d' : '#4b5560', { rx: 0.039 });
  b.box(MID, 2.68, 37.06, wide + 0.24, 0.13, 0.05, '#2f343a');
  b.colliders.push({ x0, x1, z0: 37.05, z1: 42.8, y0: 2.5, h: 2.9 }, { x0: MID - 0.86, x1: MID + 0.86, z0: CAR_Z - 1.97, z1: CAR_Z + 1.97, h: 1.65 });
  // Tembok belakang rendah, pot, selang, dan ember cuci mobil.
  b.use('plaster').box(MID, 0, GARASI.z1 + 0.12, wide + 0.2, 1.3, 0.14, '#d8cdb4').use('concrete').box(MID, 1.3, GARASI.z1 + 0.12, wide + 0.28, 0.07, 0.22, '#8d877c').use('plain');
  for (let k = 0; k < 4; k++) b.add(new THREE.TorusGeometry(0.17, 0.018, 5, 18).translate(x1 - 0.5, 0.95, GARASI.z1 + 0.03 - k * 0.03), '#3c8a55');
  b.add(new THREE.CylinderGeometry(0.15, 0.12, 0.25, 12).translate(x0 + 0.42, 0.2, 42.3), '#2f6fb0');
  put(['Parkir Juragan'], { w: 1.5, h: 0.3, bg: '#1f4f8a', border: '#fff' }, MID, 2.66, 37.02, Math.PI);
  bulb(MID, 2.42, 40, 1.8, 0.07);
}
/** Mobil juragan yang diparkir, menghadap jalan. */
export function ownerCar(scene: THREE.Scene) {
  const g = carGeo(), paintOf = new THREE.Color('#1f3a52'), col = g.attributes.color;
  // Bagian putih di bentuk dasarnya adalah bodi, jadi hanya itu yang dicat.
  for (let i = 0; i < col.count; i++) if (col.getX(i) > 0.97 && col.getY(i) > 0.97 && col.getZ(i) > 0.97) col.setXYZ(i, paintOf.r, paintOf.g, paintOf.b);
  const m = new THREE.Mesh(g, enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.15 })));
  m.position.set(MID, 0.07, CAR_Z); m.rotation.y = Math.PI / 2; m.castShadow = m.receiveShadow = true; m.name = 'mobil juragan'; scene.add(m);
}
