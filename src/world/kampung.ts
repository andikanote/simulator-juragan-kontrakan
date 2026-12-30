import * as THREE from 'three';
import { Builder, bike, sign, type SignOpts } from './build';
import { layerMaterials, type Layer } from './materials';
import { DRAIN, GATE_X, PLOTS, ROW, doorSpots, drainCovered } from './layout';

const WALL = '#a9a39a';
/** Deret lama milik keluarga, tiga pintu. */
const ROWS = doorSpots.map((d) => ({ z: d.fz, w: d.w }));

export interface Kampung { colliders: Builder['colliders']; ground: THREE.Object3D[]; lamps: THREE.Vector4[]; plots: number[][]; /** Apakah ada rumah di titik ini. */ busy: (x: number, z: number) => boolean; mats: Record<Layer, THREE.Material> }

/** Semua yang diam di Kampung Melati. */
export function buildKampung(scene: THREE.Scene): Kampung {
  const b = new Builder(true);
  const homes: [number, number, number, number][] = [];
  const lamps: THREE.Vector4[] = [];
  /** Bohlam 2700K yang terlihat, sekaligus sumber cahayanya. */
  const bulb = (x: number, y: number, z: number, power: number, r = 0.09) => {
    b.use('glow').add(new THREE.SphereGeometry(r, 8, 6).translate(x, y, z), '#ffffff').use('plain');
    lamps.push(new THREE.Vector4(x, y - 0.12, z, power));
  };
  const put = (lines: string[], o: SignOpts, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => {
    const s = sign(lines, o);
    s.rotation.order = 'YXZ';
    s.rotation.set(rx, ry, rz);
    s.position.set(x, y, z);
    s.updateMatrix(); s.matrixAutoUpdate = false;
    scene.add(s);
  };

  // Tanah, jalan, trotoar
  b.use('soil').box(0, -0.4, 0, 260, 0.27, 260, '#9b8a6c');
  b.use('paving').box(0, -0.12, 0, 40, 0.12, 40, '#a7a196');
  b.use('asphalt').box(0, -0.12, 28.5, 200, 0.06, 9, '#5d5e63');
  b.use('paving');
  b.box(0, -0.12, 20.18, 200, 0.14, 0.36, '#a89c8a').box(0, -0.12, 22.39, 200, 0.14, 3.22, '#ada08e').box(0, -0.12, 35, 200, 0.14, 4, '#a39c91');
  // Selokan: air keruh, bibir beton, dan pelat penutup yang tidak semuanya lurus.
  const dz = (DRAIN.z0 + DRAIN.z1) / 2;
  b.use('water').box(0, -0.115, dz, 200, 0.02, 0.44, '#2b2f26').box(0, 0.021, 36.62, 200, 0.006, 0.3, '#2b2f26').use('concrete');
  for (const z of [DRAIN.z0 - 0.03, DRAIN.z1 + 0.03]) b.box(0, -0.12, z, 200, 0.155, 0.09, '#8d877c');
  for (const z of [36.42, 36.82]) b.box(0, 0, z, 200, 0.07, 0.09, '#8d877c');
  for (let x = -60; x < 60; x += 0.56) if (drainCovered(x + 0.28)) b.box(x + 0.28, 0.035, dz, 0.53, 0.012, 0.52, ['#948e84', '#857f75', '#a19a8d'][Math.abs(Math.round(x * 3)) % 3], { ry: Math.sin(x * 9) * 0.03 });
  for (let x = -58; x < 60; x += 3.3) b.box(x, 0.035, 36.62, 0.6, 0.05, 0.48, '#8c867b');
  b.use('paving').box(GATE_X, 0, 0, 5, 0.02, 39, '#a39b8d').box(8, 0, -3, 2.6, 0.02, 32, '#a39b8d').box(0.5, 0, -11.5, 17, 0.02, 3, '#a39b8d').box(1, 0, -2.5, 10.6, 0.03, 13.5, '#b39a80');
  b.use('plain');
  for (let x = -99; x < 100; x += 2) {
    for (const z of [23.9, 33.1]) b.box(x, -0.12, z, 1.96, 0.17, 0.25, x % 4 === 1 || x % 4 === -3 ? '#bdb7a8' : '#3c3c3e');
    if (x % 6 === 3 || x % 6 === -3) b.use('asphalt').box(x, -0.055, 28.5, 2.4, 0.006, 0.12, '#cfcabb').use('plain');
  }
  b.use('asphalt');
  for (let z = 24.6; z < 33; z += 1.1) b.box(GATE_X, -0.055, z, 3.4, 0.012, 0.6, '#cbc6b8');
  // Tambalan aspal: bekas galian pipa dan lubang yang ditutup seadanya
  ([[-15, 26.2, 2.2, 1.3, 0.05], [3.5, 30.8, 3.4, 1.1, -0.04], [17, 27.4, 1.6, 2, 0.1], [-27, 31.2, 2.8, 1.2, 0], [27, 29.6, 5, 0.7, 0.02], [-2, 27.6, 1.1, 0.9, 0.3], [40, 26, 3, 1.4, 0], [-42, 28, 2, 2.4, 0.06], [9.6, 25.6, 1.2, 0.8, -0.2]] as const).forEach(([x, z, w, d, ry], i) => b.box(x, -0.0595, z, w, 0.004, d, ['#3a3b3f', '#46464a', '#74726e'][i % 3], { ry }));
  b.use('metal');
  // Tutup got dan selokan di tepi jalan
  for (const [x, z] of [[-20, 25.4], [12, 31.6], [31, 26], [-38, 30.5]]) b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 14).translate(x, -0.05, z), '#3c3b3a');
  for (let x = -96; x < 98; x += 3.2) for (const z of [23.55, 33.45]) b.box(x, 0.021, z, 0.9, 0.006, 0.28, '#55524c');

  // Tembok keliling dan gapura
  b.use('concrete');
  const wall = (x: number, z: number, w: number, d: number) => { b.solid(x, 0, z, w, 2.3, d, WALL); b.box(x, 2.3, z, w + 0.12, 0.12, d + 0.12, '#8f8a82'); };
  wall(-15.1, 20, 10, 0.4); wall(7.4, 20, 25, 0.4); wall(-20, 0, 0.4, 40); wall(20, 0, 0.4, 40); wall(0, -20, 40, 0.4);
  b.use('plaster');
  for (const x of [GATE_X - 2.6, GATE_X + 2.6]) {
    b.colliders.push({ x0: x - 0.4, x1: x + 0.4, z0: 19.6, z1: 20.4, h: 4.7 });
    b.box(x, 0, 20, 0.8, 1.4, 0.8, '#93322a').box(x, 1.4, 20, 0.8, 1.3, 0.8, '#dcd5c5').box(x, 2.7, 20, 0.8, 1, 0.8, '#93322a').box(x, 3.7, 20, 1, 0.18, 1, '#dcd5c5');
  }
  b.box(GATE_X, 3.5, 20, 5.4, 1.35, 0.35, '#e2dccd').box(GATE_X, 4.85, 20, 5.7, 0.2, 0.55, '#93322a');
  put(['Kampung Melati', 'RT 06 / RW 08, Jakarta Timur'], { w: 5, h: 1.25, fg: '#3b2417' }, GATE_X, 4.17, 20.2);
  put(['Kampung Melati', 'Hati-hati di jalan'], { w: 5, h: 1.25, fg: '#3b2417' }, GATE_X, 4.17, 19.8, Math.PI);

  b.use('plain');
  for (const k of [-1, 1]) for (let i = 0; i < 6; i++) b.box(GATE_X + k * 2.15, 0.1, 20.25 + i * 0.28, 0.05, 1.7, 0.05, '#2c2c30');
  bulb(GATE_X, 3.35, 20.35, 2.2);
  // Mural dan bendera di tembok depan
  put(['Jakarta Timur ♥'], { w: 3.4, h: 0.9, fg: '#2f4a68' }, 6, 1.35, 20.23);
  put(['Dilarang buang sampah di sini'], { w: 3.2, h: 0.5, bg: '#efe6d0', fg: '#a8261f' }, 13.5, 1.4, 20.23);
  for (const x of [-17, 1, 10, 18]) { b.box(x, 2.3, 20.1, 0.05, 1.9, 0.05, '#d9d4c6').use('cloth').box(x + 0.42, 3.75, 20.1, 0.8, 0.27, 0.02, '#c8281f').box(x + 0.42, 3.48, 20.1, 0.8, 0.27, 0.02, '#f4f1ea').use('plain'); }

  // Deret tiga pintu. Pintu, jendela, dan lampunya dinamis di doors.ts.
  const zEnd = ROW.top - ROWS.reduce((a, d) => a + d.w, 0);
  const cz = (ROW.top + zEnd) / 2;
  const len = ROW.top - zEnd;
  b.use('plaster').solid((ROW.back + ROW.front) / 2, 0, cz, 5, 3, len, '#dccfae');
  b.use('ceramic').box(ROW.front + 0.02, 0.14, cz, 0.04, 0.8, len, '#a9785c').box(-12.1, 0, cz, 1.9, 0.14, len, '#c9b79c').use('concrete').box(-11.13, 0, cz, 0.06, 0.142, len, '#8f887c').use('plaster');
  for (let i = 0; i < 4; i++) b.use('wood').box(-12.35, 2.86, zEnd + 0.4 + i * (len - 0.8) / 3, 1.7, 0.12, 0.12, '#6d472c');
  b.use('plaster');
  b.gable(-15.1, 3, cz, 6.8, len + 0.8, 1.5, '#a5583c');
  b.use('tile').box(-15.1, 4.44, cz, 0.42, 0.13, len + 0.85, '#8c4a34').use('metal').box(-11.72, 2.9, cz, 0.13, 0.1, len + 0.8, '#9ba1a2').use('plaster');
  let z = ROW.top;
  for (const d of [...ROWS, null]) {
    b.box(-12.75, 0.14, z, 0.5, 2.86, 0.16, '#c3b495');
    b.box(-11.35, 0.14, z, 0.3, 0.75, 0.3, '#bdb5a5').box(-11.35, 0.89, z, 0.36, 0.06, 0.36, '#a19a8c');
    if (d) z -= d.w;
  }

  // Meteran listrik, pipa, dan toren di samping deret
  b.use('plain');
  ROWS.forEach((d) => b.box(ROW.front + 0.07, 1.75, d.z - 0.78, 0.12, 0.32, 0.24, '#d9dde0').box(ROW.front + 0.14, 1.93, d.z - 0.78, 0.02, 0.1, 0.16, '#2c3a33').box(ROW.front + 0.05, 2.07, d.z - 0.78, 0.04, 0.9, 0.04, '#8c9094'));
  b.add(new THREE.CylinderGeometry(0.55, 0.55, 1.2, 12).translate(-17, 3.9, zEnd - 0.9), '#e27a2c').box(-17, 0, zEnd - 0.9, 1.1, 3.3, 1.1, '#7b7670');

  // Sandal, sapu lidi, ember, galon, dan tabung gas di sepanjang teras
  const cyl = (x: number, y: number, z: number, r0: number, r1: number, h: number, c: string, n = 12) => b.add(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y + h / 2, z), c);
  ROWS.forEach((d, i) => {
    for (const [dx, dz2, ry] of [[0.55, 0.35, 0.2], [0.62, 0.52, 0.5]]) b.box(ROW.front + dx, 0.143, d.z - dz2, 0.24, 0.025, 0.09, ['#2f4a68', '#7a3b2c', '#3d3d3d'][i], { ry });
    b.box(ROW.front + 0.12, 0.3, d.z + 1.72, 0.03, 1.1, 0.03, '#8a5a34', { rx: 0.08 }).add(new THREE.ConeGeometry(0.1, 0.4, 7).translate(ROW.front + 0.14, 0.34, d.z + 1.76), '#a58a55');
  });
  cyl(-12.75, 0.14, 13.4, 0.15, 0.13, 0.27, '#3f7fa3'); cyl(-12.7, 0.14, 4.7, 0.135, 0.135, 0.34, '#9fc0cf'); cyl(-12.72, 0.48, 4.7, 0.04, 0.06, 0.08, '#4d8fb0'); cyl(-12.72, 0.14, 5.1, 0.14, 0.14, 0.26, '#5d8f4a'); cyl(-12.72, 0.4, 5.1, 0.05, 0.05, 0.08, '#8d9296');

  // Area ekspansi. Patok, papan, dan bangunannya ada di sites.ts.
  for (const { x, z: pz, w, d } of PLOTS) b.use('soil').box(x, 0, pz, w, 0.05, d, '#a98559');

  b.use('wood');
  // Halaman bersama: saung, pohon, jemuran, parkir
  for (const [x, pz] of [[-2.8, -7.5], [1.4, -7.5], [-2.8, -3.8], [1.4, -3.8]]) b.solid(x, 0, pz, 0.2, 2.4, 0.2, '#6d472c');
  b.gable(-0.7, 2.4, -5.6, 5.4, 4.9, 0.9, '#a8553a');
  bulb(-0.7, 2.25, -5.6, 2.4);
  b.use('wood');
  b.solid(-0.7, 0.42, -5.6, 2.2, 0.12, 0.9, '#9c6b3f').box(-0.7, 0, -5.6, 1.8, 0.42, 0.2, '#83583a');
  for (const pz of [-6.6, -4.6]) b.solid(-0.7, 0.28, pz, 2.2, 0.1, 0.35, '#9c6b3f').box(-0.7, 0, pz, 1.8, 0.28, 0.15, '#83583a');
  b.use('concrete').solid(3.9, 0, -3.4, 2, 0.5, 2, '#a7a193').use('soil').box(3.9, 0.5, -3.4, 1.7, 0.02, 1.7, '#5a4430');
  b.use('plain').box(3, 0, 1.6, 0.08, 1.7, 0.08, '#555').box(5.8, 0, 1.6, 0.08, 1.7, 0.08, '#555').box(4.4, 1.66, 1.6, 2.8, 0.03, 0.03, '#777');
  ['#a8483f', '#3f6288', '#dcd6c8', '#b98a3c', '#4f7455'].forEach((c, i) => b.use('cloth').box(3.35 + i * 0.52, 0.82 + (i % 2) * 0.1, 1.6, 0.44, 0.82 - (i % 2) * 0.1, 0.015, c).box(3.35 + i * 0.52, 1.52, 1.6, i % 3 ? 0.44 : 0.66, 0.16, 0.017, c));
  b.use('paving').box(1, 0, 8.4, 9, 0.025, 4.6, '#8f8b84').use('plain');
  for (const x of [-3.5, -1.2, 1.1, 3.4, 5.5]) b.box(x, 0.025, 8.4, 0.08, 0.01, 4.4, '#f3eee1');
  put(['P', 'Parkir motor'], { w: 1.6, h: 1.2, bg: '#1f5fa8' }, 5.4, 1.9, 10.8); b.box(5.4, 0, 10.75, 0.08, 1.4, 0.08, '#666');
  parkedBike(b, -2.4, 8.2, '#a8322c'); parkedBike(b, -0.1, 8.4, '#26303d');

  // Barang sehari-hari di halaman bersama
  cyl(6.9, 0, -9.7, 0.3, 0.25, 0.75, '#3b5d43'); b.box(6.9, 0.75, -9.7, 0.6, 0.05, 0.6, '#2c4733'); cyl(-3.9, 0, 0.3, 0.27, 0.22, 0.32, '#8d3f36'); cyl(5.9, 0.02, 2.3, 0.3, 0.24, 0.2, '#7d9fae');
  b.box(-10.4, 0, 9.6, 0.5, 0.3, 0.36, '#9a6b3c').box(-10.42, 0.3, 9.6, 0.42, 0.24, 0.32, '#b08c5c');
  // Polisi tidur di gang
  b.use('concrete'); for (const [w, y] of [[0.5, 0.02], [0.34, 0.035], [0.18, 0.05]]) b.box(GATE_X, 0, 16.6, 3.6, y, w, '#8d877b'); b.use('plain');

  // Sudut utilitas
  b.use('plaster').solid(-0.5, 0, -17.6, 5, 2.7, 3.4, '#c9c2ae').use('metal').box(-0.5, 2.7, -17.6, 5.5, 0.14, 4, '#9aa4a9').use('wood').box(-1.6, 0, -15.88, 0.9, 2, 0.06, '#7a4b2b').box(0.8, 0, -15.88, 0.9, 2, 0.06, '#7a4b2b');
  bulb(-0.5, 2.55, -15.6, 1.8);
  for (const [x, pz] of [[4, -18.6], [6, -18.6], [4, -16.6], [6, -16.6]]) b.solid(x, 0, pz, 0.25, 3.6, 0.25, '#8f8a82');
  b.box(5, 3.6, -17.6, 2.6, 0.2, 2.6, '#8f8a82').add(new THREE.CylinderGeometry(1.05, 1.1, 2, 14).translate(5, 4.8, -17.6), '#2467b3').add(new THREE.CylinderGeometry(0.4, 1, 0.35, 14).translate(5, 5.95, -17.6), '#1d5597');
  // Lampu gang di sudut deretan kamar dan di bawah saung, supaya halaman tidak gelap gulita.
  b.box(-9.85, 0, -4.4, 0.09, 4.2, 0.09, '#5b5f60').box(-9.5, 4.15, -4.4, 0.75, 0.06, 0.06, '#5b5f60'); bulb(-9.15, 4.02, -4.4, 3, 0.12);
  bulb(-0.7, 2.5, -5.6, 1.6, 0.08);
  put(['Sudut Utilitas'], { w: 2.4, h: 0.6, bg: '#efe6d0', fg: '#3b2417' }, -0.5, 2.35, -15.85);

  // Warung Bu Sari
  b.use('wood').solid(-16, 0, 21.4, 5, 1, 1.8, '#c98b4b').solid(-16, 1, 20.8, 5, 1.7, 0.7, '#c9b083').use('plain');
  for (let r = 0; r < 3; r++) { b.box(-16, 1.3 + r * 0.42, 21.25, 4.6, 0.04, 0.3, '#8a5a34'); for (let i = 0; i < 17; i++) b.box(-18.15 + i * 0.27, 1.34 + r * 0.42, 21.27, 0.17, 0.2 + ((i * 5 + r) % 4) * 0.03, 0.14, ['#a83f34', '#c99a3a', '#467a4c', '#35628f', '#d8d2c2', '#6f4478'][(i * 5 + r * 2) % 6]); }
  // Rentengan kopi dan jajanan menggantung
  for (let i = 0; i < 11; i++) b.use('cloth').box(-18.1 + i * 0.42, 1.95, 22.55, 0.2, 0.62, 0.02, ['#c8372d', '#e9b13a', '#5a3a24', '#3b7f4c'][i % 4]);
  bulb(-17.2, 2.5, 22, 2.6); bulb(-14.8, 2.5, 22, 0.01);
  lamps.pop();
  for (let i = 0; i < 10; i++) b.box(-18.2 + i * 0.49, 1, 21.9, 0.36, 0.28 + (i % 3) * 0.12, 0.36, ['#d9483b', '#f0b93a', '#4d8f55', '#3d76b5'][i % 4]);
  for (const x of [-18.4, -13.6]) b.box(x, 1, 22.2, 0.1, 1.7, 0.1, '#6d472c');
  for (let i = 0; i < 10; i++) b.use('cloth').box(-18.25 + i * 0.5, 2.65, 21.9, 0.5, 0.07, 2.2, i % 2 ? '#ddd6c7' : '#a2362e', { rx: 0.16 });
  put(['Warung Bu Sari'], { w: 4, h: 0.8, bg: '#dcb95c', fg: '#8f231c', border: '#8f231c' }, -16, 3.2, 22.5);
  b.use('plain').solid(-11.7, 0, 22, 0.35, 0.42, 0.35, '#2f8a78').solid(-12.4, 0, 22.3, 0.35, 0.42, 0.35, '#c8433a');

  // Gerobak gorengan di depan tembok
  b.solid(2.9, 0.45, 21.7, 1.7, 0.6, 0.8, '#3f7a63').box(2.9, 1.05, 21.7, 1.8, 0.05, 0.9, '#b9bdbd').box(2.9, 1.1, 21.62, 1.2, 0.42, 0.5, '#93aab0').box(2.9, 1.98, 21.7, 2, 0.07, 1.15, '#3f7a63');
  for (const dx of [-0.8, 0.8]) for (const e of [-0.36, 0.36]) b.box(2.9 + dx, 1.1, 21.7 + e, 0.04, 0.9, 0.04, '#5f4630');
  for (const e of [-0.42, 0.42]) b.add(new THREE.TorusGeometry(0.27, 0.035, 6, 16).translate(2.6, 0.3, 21.7 + e), '#1b1c1d');
  cyl(3.4, 1.1, 21.72, 0.26, 0.15, 0.13, '#2c2e30', 14); for (let i = 0; i < 9; i++) b.add(new THREE.IcosahedronGeometry(0.06, 0).translate(2.45 + (i % 5) * 0.2, 1.16 + (i > 4 ? 0.06 : 0), 21.85), '#a8702e');
  put(['Gorengan Anget'], { w: 1.6, h: 0.42, bg: '#dcb95c', fg: '#8f231c' }, 2.9, 0.78, 22.12);
  bulb(2.9, 1.84, 21.75, 1.6, 0.07);

  // Rumah Pak Juned di seberang jalan
  b.use('plaster').solid(-7.5, 0, 40.5, 9, 3.2, 7, '#b5c7b8').gable(-7.5, 3.2, 40.5, 10.4, 8, 1.8, '#a5583c');
  b.use('ceramic').box(-7.5, 0, 36.97, 9.02, 0.8, 0.04, '#8f6a55').use('wood').box(-7.5, 2.95, 36.4, 9.4, 0.12, 1.3, '#8a5a34');
  bulb(-6.3, 2.6, 36.5, 2.4);
  b.use('wood');
  b.box(-7.5, 0, 36.96, 1.2, 2.2, 0.08, '#5b3821').box(-10, 0.95, 36.97, 1.5, 1.2, 0.06, '#5b3821').box(-5, 0.95, 36.97, 1.5, 1.2, 0.06, '#5b3821').use('window').box(-10, 1.05, 36.95, 1.3, 1, 0.06, '#3f6d86').box(-5, 1.05, 36.95, 1.3, 1, 0.06, '#3f6d86').use('plain');
  put(['Rumah Pak Juned'], { w: 2.8, h: 0.6, bg: '#1f4f8a', border: '#fff' }, -7.5, 2.7, 36.9, Math.PI);

  // Tetangga, tiang listrik, dan kabel
  const walls = ['#d2c19c', '#a9bcb0', '#cba384', '#a8b6c0', '#d9ccae', '#bf8d76', '#c9c5bc', '#8fb0a8', '#d8d4c8', '#b7a98c'];
  let n = 0;
  const near = (x: number, z: number) => Math.abs(x) < 46 && z > -32 && z < 48;
  const house = (x: number, hz: number, w: number, d: number, h: number) => {
    n++;
    homes.push([x, hz, w / 2 + 0.9, d / 2 + 0.9]);
    const color = walls[(n * 5) % walls.length], tin = n % 3 === 0, flat = n % 5 === 4, raw = n % 7 === 3;
    // Sebagian rumah tetangga dindingnya masih bata, belum sempat diplester.
    b.use(raw ? 'brick' : 'plaster').box(x, 0, hz, w, h, d, raw ? '#a8694f' : color);
    if (raw && near(x, hz)) { b.use('concrete'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(x + sx * (w / 2 - 0.1), 0, hz + sz * (d / 2 - 0.1), 0.26, h, 0.26, '#8f897e'); b.box(x, h / 2, hz, w + 0.04, 0.2, d + 0.04, '#8f897e'); }
    const roof: Layer = tin ? 'metal' : 'tile';
    if (flat) {
      // Atap dak: pagar, toren oranye, dan jemuran
      b.box(x, h, hz, w + 0.3, 0.18, d + 0.3, '#a49c90');
      b.use('plain');
      for (const s of [-1, 1]) { b.box(x, h + 0.75, hz + s * (d / 2), w, 0.05, 0.05, '#6c6f73'); for (let i = 0; i <= 6; i++) b.box(x - w / 2 + (i * w) / 6, h + 0.18, hz + s * (d / 2), 0.04, 0.6, 0.04, '#6c6f73'); }
      b.add(new THREE.CylinderGeometry(0.6, 0.6, 1.3, 10).translate(x - w / 4, h + 0.9, hz), n % 2 ? '#c4692f' : '#2f5f94');
      b.box(x + 0.2, h + 0.18, hz - 1, 0.05, 1.6, 0.05, '#777').box(x + 2.6, h + 0.18, hz - 1, 0.05, 1.6, 0.05, '#777').use('cloth');
      for (let i = 0; i < 5; i++) b.box(x + 0.5 + i * 0.45, h + 0.95, hz - 1, 0.36, 0.7, 0.02, ['#a8483f', '#3f6288', '#dcd6c8', '#b98a3c', '#4f7455'][(i + n) % 5]);
    } else b.gable(x, h, hz, w + 1, d + 0.7, 1.1 + (n % 3) * 0.35, tin ? ['#a7b0b4', '#b98f78', '#8fa39a'][n % 3] : ['#a5583c', '#b06f4c', '#8b4b38'][n % 3], roof, color);
    if (!flat) b.use(roof).box(x, h + 1.02 + (n % 3) * 0.35, hz, 0.36, 0.12, d + 0.75, tin ? '#8d9497' : '#7f4632');
    if (!near(x, hz)) return;
    b.use(n % 4 === 2 ? 'ceramic' : 'concrete').box(x, 0, hz, w + 0.06, n % 4 === 2 ? 1 : 0.5, d + 0.06, n % 4 === 2 ? ['#8f6a55', '#8fa3a0', '#b7a98e'][n % 3] : '#8d8378');
    const floors = Math.max(1, Math.round(h / 3));
    for (let f = 0; f < floors; f++) for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const span = sx ? d : w, base = f * 2.9;
      if (base + 2.2 > h) continue;
      for (const k of span > 6.5 ? [-0.3, 0.3] : [0.05]) {
        const px = x + (sx * w) / 2 + (sx ? 0 : k * w), pz = hz + (sz * d) / 2 + (sz ? 0 : k * d);
        const slab = (y: number, len: number, hh: number, out: number, c: string, off = 0) => b.box(px + (sx ? sx * off : 0), base + y, pz + (sz ? sz * off : 0), sx ? out : len, hh, sx ? len : out, c);
        b.use('wood'); slab(0.98, 1.3, 1.2, 0.08, n % 2 ? '#6b4327' : '#e6e0d2');
        b.use('window'); slab(1.07, 1.1, 1.02, 0.1, '#5a7d8e');
        b.use('plain'); slab(1.57, 1.1, 0.04, 0.13, '#5b3a22');
        b.use('metal'); slab(2.3, 1.7, 0.06, 0.7, ['#a9543a', '#7d8a90', '#4f7f6b'][n % 3], 0.3);
        if ((n + f) % 3 === 0 && k > 0) { b.use('plain'); slab(0.35, 0.8, 0.5, 0.34, '#e8e8e4', 0.2); slab(0.42, 0.36, 0.36, 0.02, '#55595c', 0.38); }
      }
    }
    b.use('plain').box(x + w / 4, h + 0.6, hz + d / 4, 0.04, 2, 0.04, '#777').box(x + w / 4, h + 2.4, hz + d / 4, 0.9, 0.03, 0.03, '#777').box(x + w / 4, h + 2.1, hz + d / 4, 0.6, 0.03, 0.03, '#777');
    if (n % 4 === 1) b.add(new THREE.SphereGeometry(0.42, 8, 4, 0, Math.PI * 2, 0, 1.1).rotateX(1.1).translate(x - w / 3, h + 0.5, hz + d / 2 + 0.2), '#c9cdd0');
  };
  for (let i = 0; i < 7; i++) {
    for (const [side, off] of [[-1, 25], [-1, 34], [1, 29.5], [1, 38]] as const) house(side * off, 15.5 - i * 7.2, 7.6, 6.3, 3 + ((i * 3 + off) % 4) * 0.8);
  }
  for (let i = 0; i < 7; i++) for (const hz of [-25, -34]) house(-19.5 + i * 6.6, hz, 5.8, 7.4, 3.2 + ((i + hz) & 3) * 0.7);
  for (let i = -11; i < 12; i++) {
    const x = i * 8.6;
    if (i !== -2 && Math.abs(x + 7.5) > 8.5) { house(x, 41, 7.4, 7.4, 3 + (Math.abs(i) % 4) * 0.9);
      // Pagar besi dan teras kecil, atau rolling door setengah tertutup
      if (Math.abs(x) < 46 && ![1, 2, 3, -3, -4].includes(i)) { b.use('metal'); for (let k = 0; k <= 16; k++) b.box(x - 1.1 + k * 0.28, 0.12, 36.98, 0.025, 1.25, 0.025, ['#3f5a4c', '#4a4d52', '#6d4a34'][n % 3]); for (const y of [0.2, 1.3]) b.box(x + 1.1, y, 36.98, 4.5, 0.04, 0.03, ['#3f5a4c', '#4a4d52', '#6d4a34'][n % 3]); } b.use('wood').box(x - 2.6, 0, 37.26, 1.1, 2.1, 0.06, '#6a432a'); }
    if (Math.abs(x) > 44) { house(x, 16.2, 7.4, 7, 3 + (Math.abs(i) % 3)); b.use('wood').box(x, 0, 19.74, 1.1, 2.1, 0.06, '#6a432a'); }
  }
  musala(b, put, bulb);
  homes.push([-17.2, 41, 5, 5], [-7.5, 40.5, 6, 5]);
  // Kampung padat sampai ke kaki gedung
  for (let r = 0; r < 6; r++) for (let i = -13; i <= 13; i++) house(i * 7.7 + (r % 2) * 3, -43 - r * 8, 6.6, 6.6, 2.8 + ((i * i + r * 3) % 5) * 0.75);
  for (let r = 0; r < 6; r++) for (let i = 0; i < 7; i++) for (const s of [-1, 1]) house(s * (47.5 + r * 8.5), 7 - i * 7.3, 7, 6.3, 2.8 + ((i + r * 2) % 4) * 0.8);
  for (let r = 0; r < 2; r++) for (let i = -9; i <= 9; i++) house(i * 8.6 + 3, 50 + r * 8.6, 7.2, 7, 3 + ((i + r + 20) % 4) * 0.9);
  // Kios di seberang jalan: rolling door, terpal, dan papan nama
  [['Fotokopi Barokah', '#23507f'], ['Bengkel Pak Kumis', '#8a2a22'], ['Laundry Kiloan', '#2c6446'], ['Pulsa & Token', '#7d4c16'], ['Pangkas Rapi', '#4f3d6c']].forEach(([name, c], i) => {
    const x = [8.6, 17.2, 25.8, -25.8, -34.4][i];
    b.use('metal').box(x, 0, 37.2, 3.4, 2.4, 0.08, '#b9bfc2').use('cloth');
    for (let k = 0; k < 8; k++) b.box(x - 1.75 + k * 0.5, 2.55, 36.4, 0.5, 0.05, 1.8, k % 2 ? '#ddd6c7' : c, { rx: -0.16 });
    b.use('plain').box(x - 1.95, 0, 36.9, 0.5, 1.6, 0.05, '#cfcabd').box(x - 1.95, 0.9, 36.87, 0.42, 0.55, 0.01, c);
    if (i === 1) { for (let k = 0; k < 4; k++) b.add(new THREE.TorusGeometry(0.24, 0.08, 7, 16).rotateX(Math.PI / 2).translate(x + 2.05, 0.1 + k * 0.16, 36.6), '#1d1d1f'); bike(b, x + 0.6, 36.1, '#3a4652'); }
    if (i === 3) { b.use('metal').box(x + 1.1, 0, 36.6, 0.9, 0.95, 0.5, '#8fa1a8').use('plain'); }
    put([name], { w: 3.4, h: 0.62, bg: c, border: '#fff' }, x, 3.15, 37.12, Math.PI);
  });
  // Atap saung
  b.colliders.push({ x0: -3.4, x1: 2, z0: -8, z1: -3.2, y0: 2.3, h: 3.2 });
  // Rumah seberang jalan dan belakang gang, terpal kios, serta terpal warung: kamera tidak boleh menembusnya.
  b.colliders.push({ x0: -80, x1: 80, z0: 37.1, z1: 46, h: 6 }, { x0: -80, x1: 80, z0: -60, z1: -21, h: 6 }, { x0: -19, x1: -13, z0: 20, z1: 23.6, y0: 2.35, h: 3.6 });
  for (const x of [8.6, 17.2, 25.8, -25.8, -34.4]) b.colliders.push({ x0: x - 2, x1: x + 2, z0: 35.4, z1: 37.2, y0: 2.25, h: 2.9 });
  b.colliders.push({ x0: -80, x1: -20, z0: -60, z1: 19.2, h: 4 }, { x0: 20, x1: 80, z0: -60, z1: 19.2, h: 4 });
  b.use('water').box(22.6, -0.1, -4, 3, 0.05, 46, '#46645f').use('plaster').use('concrete').box(21.2, 0, -4, 0.25, 0.5, 46, WALL).box(24.1, 0, -4, 0.25, 0.5, 46, WALL);
  b.use('plain');
  for (let x = -76; x <= 76; x += 19) {
    if (Math.abs(x + 5) < 56) { b.box(x + 5, 5.3, 24.1, 0.07, 0.07, 1.6, '#4b4038').box(x + 5, 5.2, 24.9, 0.34, 0.1, 0.6, '#3a3836'); bulb(x + 5, 5.16, 24.9, 5, 0.15); }
    // Trafo dan gulungan kabel kusut
    b.box(x + 5, 4.4, 23.05, 0.5, 0.7, 0.4, '#7c8488');
    for (let k = 0; k < 5; k++) b.add(new THREE.TorusGeometry(0.22 + k * 0.05, 0.016, 4, 12).rotateY(k * 0.5).translate(x + 5.1, 5.7 - k * 0.07, 23.5), '#26221f');
    b.solid(x + 5, 0, 23.4, 0.28, 7, 0.28, '#4b4038').box(x + 5, 6.2, 23.4, 0.14, 0.14, 1.8, '#4b4038');
    for (const [dz, sag] of [[-0.7, 0.5], [-0.4, 0.95], [-0.15, 0.62], [0, 0.8], [0.3, 1.05], [0.7, 0.35]]) {
      for (let k = 0; k < 6; k++) {
        const y = (t: number) => 6.4 - sag * 4 * t * (1 - t);
        const t0 = k / 6, t1 = (k + 1) / 6;
        b.box(x + 5 + (t0 + t1) * 9.5, (y(t0) + y(t1)) / 2, 23.4 + dz, 3.2, 0.04, 0.04, '#26221f', { rz: Math.atan2(y(t1) - y(t0), 3.17) });
      }
    }
  }
  // Papan jalan dan peringatan khas gang
  const post = (x: number, z: number, h: number, c = '#8f9498') => b.use('plain').box(x, 0, z, 0.06, h, 0.06, c);
  post(GATE_X + 3.6, 22.3, 2.75); for (const s of [0, 1]) put(['Gg. Melati III'], { w: 1.3, h: 0.32, bg: '#1d4f86', border: '#fff' }, GATE_X + 3.6, 2.6, 22.3 + (s ? -0.04 : 0.04), s * Math.PI);
  post(-13.4, 19.3, 2.1); put(['Pelan-pelan', 'Banyak anak-anak'], { w: 1.15, h: 0.62, bg: '#e0b52f', fg: '#1d1d1d', border: '#1d1d1d' }, -13.4, 1.85, 19.34, Math.PI);
  put(['Tamu menginap 1x24 jam', 'harap lapor Pak RT'], { w: 1.7, h: 0.72, bg: '#e6e1d3', fg: '#7d211a', border: '#7d211a' }, -11.8, 1.5, 19.79, Math.PI);
  put(['Jagalah kebersihan'], { w: 2.6, h: 0.5, fg: '#2e5a40' }, 17, 1.4, 20.23); put(['Sedot WC 24 jam', '0812 0000 0000'], { w: 0.62, h: 0.5, bg: '#d8d3c4', fg: '#23446b' }, -33.5, 1.7, 23.24, Math.PI);
  // Got kecil dan pipa di sepanjang deret tetangga, karung, dan puing di sudut
  b.use('plain'); for (const [x, z, s] of [[-19.2, -15.6, 1], [18.9, -15, 0.9], [19, 15.9, 0.8]]) for (let i = 0; i < 4; i++) b.add(new THREE.SphereGeometry(0.3 * s, 8, 6).scale(1.15, 0.62, 0.85).translate(x + (i % 2) * 0.4, 0.17 + Math.floor(i / 2) * 0.28, z + (i % 2) * 0.35), ['#b9b09a', '#a59c86', '#c4bca8'][i % 3]);
  b.use('brick'); for (let i = 0; i < 22; i++) b.box(13.2 + (i % 6) * 0.24, Math.floor(i / 6) * 0.11, -19.2 + (Math.floor(i / 6) % 2) * 0.05, 0.22, 0.1, 0.44, '#a8694f');

  // Kaki langit Jakarta
  b.use('tower');
  for (let i = 0; i < 34; i++) {
    const x = -160 + i * 9.6;
    const h = 20 + ((i * 37) % 34);
    b.box(x, 0, -108 - ((i * 13) % 26), 7 + (i % 3) * 1.6, h, 7, ['#9fb4c4', '#aebdc8', '#8fa7ba'][i % 3]);
  }
  b.use('plain').box(38, 0, -100, 2.2, 40, 2.2, '#dfe3e2').box(38, 36, -100, 5, 1, 5, '#dfe3e2').add(new THREE.ConeGeometry(1.5, 4, 8).translate(38, 43, -100), '#e8b33c');

  put(['← Jl. Kampung Melati →'], { w: 9, h: 1.3 }, 6, -0.03, 28.5, 0, -Math.PI / 2);
  put(['Gang Utama'], { w: 4.5, h: 1, fg: '#6a645a' }, GATE_X, 0.04, 1, 0, -Math.PI / 2, Math.PI / 2);
  put(['Gang 3'], { w: 2.6, h: 0.8, fg: '#6a645a' }, 8, 0.04, -4, 0, -Math.PI / 2, Math.PI / 2);

  const busy = (x: number, z: number) => homes.some(([hx, hz, w, d]) => Math.abs(x - hx) < w && Math.abs(z - hz) < d);
  const mats = layerMaterials(), meshes = b.meshes(mats);
  for (const m of meshes.values()) scene.add(m);
  return { colliders: b.colliders, ground: (['asphalt', 'paving', 'water'] as Layer[]).map((l) => meshes.get(l)!), lamps, plots: PLOTS.map((p) => [p.x, p.z, p.w, p.d]), busy, mats };
}

/** Musala kecil di seberang jalan: serambi, kubah, dan pengeras suara. */
function musala(b: Builder, put: (lines: string[], o: SignOpts, x: number, y: number, z: number, ry?: number) => void, bulb: (x: number, y: number, z: number, power: number, r?: number) => void) {
  const x = -17.2, front = 37.3, green = '#3f7a5c', white = '#dcd9cc';
  b.use('plaster').box(x, 0, 41.2, 7.4, 3.9, 6.6, white).box(x, 3.9, 41.2, 7.9, 0.28, 7.1, green).box(x, 4.18, 41.2, 7.6, 0.4, 6.8, white);
  b.use('ceramic').box(x, 0, front + 0.05, 7.4, 0.16, 1.3, '#c7ccbf').box(x, 0.16, front + 0.57, 7.42, 1, 0.05, '#6f9a83');
  // Serambi dengan tiang dan lengkung
  b.use('plaster'); for (let i = 0; i < 4; i++) b.box(x - 3.45 + i * 2.3, 0.16, front - 0.45, 0.26, 2.7, 0.26, white);
  b.box(x, 2.86, front, 7.6, 0.2, 1.5, green);
  const arch = (cx: number, cz: number, w: number, y: number, h: number, layer: Layer, c: string, out: number) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.quadraticCurveTo(w / 2, h - w * 0.12, 0, h); s.quadraticCurveTo(-w / 2, h - w * 0.12, -w / 2, h - w / 2); b.use(layer).add(new THREE.ExtrudeGeometry(s, { depth: out, bevelEnabled: false }).rotateY(Math.PI).translate(cx, y, cz), c); };
  for (const dx of [-2.3, 2.3]) { arch(x + dx, 37.92, 1.25, 0.95, 1.65, 'wood', green, 0.05); arch(x + dx, 37.88, 1, 1.05, 1.42, 'window', '#54737a', 0.04); }
  arch(x, 37.92, 1.6, 0.16, 2.4, 'wood', '#6b4a30', 0.06);
  // Kubah dan bulan sabit
  b.use('plain').add(new THREE.CylinderGeometry(1.25, 1.35, 0.5, 20).translate(x, 4.8, 41), white).add(new THREE.LatheGeometry([[1.28, 0], [1.42, 0.3], [1.36, 0.75], [1.0, 1.25], [0.45, 1.65], [0.1, 1.95], [0.001, 2.05]].map(([r, y]) => new THREE.Vector2(r, y)), 24).translate(x, 5.05, 41), green);
  b.box(x, 7.05, 41, 0.05, 0.6, 0.05, '#c9ab57').add(new THREE.TorusGeometry(0.17, 0.035, 6, 16, 4.4).rotateZ(0.6).translate(x, 7.8, 41), '#c9ab57');
  b.box(x + 3.2, 4.5, 38.4, 0.07, 2.6, 0.07, '#8f9498');
  for (const r of [0.5, 2.6]) b.add(new THREE.CylinderGeometry(0.05, 0.24, 0.42, 12, 1, true).rotateX(Math.PI / 2).rotateY(r).translate(x + 3.2 + Math.sin(r) * 0.2, 6.95, 38.4 + Math.cos(r) * 0.2), '#a9adad');
  put(['Musala Al-Ikhlas', 'Kampung Melati'], { w: 3.4, h: 0.72, bg: '#2f6248', border: '#d8c27a' }, x, 3.45, 37.86, Math.PI);
  bulb(x, 2.7, 37.2, 2.2);
}
export function parkedBike(b: Builder, x: number, z: number, color: string) { return bike(b, x, z, color); }
