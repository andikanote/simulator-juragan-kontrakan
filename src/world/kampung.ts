import * as THREE from 'three';
import { Builder, sign, type SignOpts } from './build';
import { layerMaterials, type Layer } from './materials';
import { GATE_X, PLOTS, ROW, doorSpots } from './layout';

const WALL = '#a9a39a';
/** Deret lama milik keluarga, tiga pintu. */
const ROWS = doorSpots.map((d) => ({ z: d.fz, w: d.w }));

export interface Kampung { colliders: Builder['colliders']; ground: THREE.Object3D[]; lamps: THREE.Vector4[]; plots: number[][]; mats: Record<Layer, THREE.Material> }

/** Semua yang diam di Kampung Melati. */
export function buildKampung(scene: THREE.Scene): Kampung {
  const b = new Builder();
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
  for (const z of [22, 35]) b.box(0, -0.12, z, 200, 0.14, 4, z < 30 ? '#b8a894' : '#a9a297');
  b.box(GATE_X, 0, 0, 5, 0.02, 39, '#bdb4a4').box(8, 0, -3, 2.6, 0.02, 32, '#bdb4a4').box(0.5, 0, -11.5, 17, 0.02, 3, '#bdb4a4').box(1, 0, -2.5, 10.6, 0.03, 13.5, '#c99f7c');
  b.use('plain');
  for (let x = -99; x < 100; x += 2) {
    for (const z of [23.9, 33.1]) b.box(x, -0.12, z, 1.96, 0.17, 0.25, x % 4 === 1 || x % 4 === -3 ? '#d9d4c6' : '#33343a');
    if (x % 6 === 3 || x % 6 === -3) b.use('asphalt').box(x, -0.055, 28.5, 2.4, 0.006, 0.14, '#fffbe8').use('plain');
  }
  b.use('asphalt');
  for (let z = 24.6; z < 33; z += 1.1) b.box(GATE_X, -0.055, z, 3.4, 0.007, 0.6, '#fffbe8');
  b.use('plain');
  // Tutup got, tambalan aspal, dan selokan di tepi jalan
  for (const [x, z] of [[-20, 25.4], [12, 31.6], [31, 26], [-38, 30.5]]) b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 14).translate(x, -0.05, z), '#3c3b3a');
  for (let x = -96; x < 98; x += 3.2) for (const z of [23.55, 33.45]) b.box(x, 0.021, z, 0.9, 0.006, 0.28, '#55524c');

  // Tembok keliling dan gapura
  b.use('plaster');
  const wall = (x: number, z: number, w: number, d: number) => { b.solid(x, 0, z, w, 2.3, d, WALL); b.box(x, 2.3, z, w + 0.12, 0.12, d + 0.12, '#8f8a82'); };
  wall(-15.1, 20, 10, 0.4); wall(7.4, 20, 25, 0.4); wall(-20, 0, 0.4, 40); wall(20, 0, 0.4, 40); wall(0, -20, 40, 0.4);
  for (const x of [GATE_X - 2.6, GATE_X + 2.6]) {
    b.colliders.push({ x0: x - 0.4, x1: x + 0.4, z0: 19.6, z1: 20.4, h: 4.7 });
    b.box(x, 0, 20, 0.8, 1.4, 0.8, '#b8352c').box(x, 1.4, 20, 0.8, 1.3, 0.8, '#f1ece0').box(x, 2.7, 20, 0.8, 1, 0.8, '#b8352c').box(x, 3.7, 20, 1, 0.18, 1, '#f1ece0');
  }
  b.box(GATE_X, 3.5, 20, 5.4, 1.35, 0.35, '#f1ece0').box(GATE_X, 4.85, 20, 5.7, 0.2, 0.55, '#b8352c');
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
  b.use('plaster').solid((ROW.back + ROW.front) / 2, 0, cz, 5, 3, len, '#ecdcb8');
  b.box(ROW.front + 0.02, 0.14, cz, 0.04, 0.55, len, '#8f5b45');
  b.use('paving').box(-12.1, 0, cz, 1.9, 0.14, len, '#cbb9a3').use('plaster');
  for (let i = 0; i < 4; i++) b.use('wood').box(-12.35, 2.86, zEnd + 0.4 + i * (len - 0.8) / 3, 1.7, 0.12, 0.12, '#6d472c');
  b.use('plaster');
  b.gable(-15.1, 3, cz, 6.8, len + 0.8, 1.5, '#b1492d');
  let z = ROW.top;
  for (const d of [...ROWS, null]) {
    b.box(-12.75, 0.14, z, 0.5, 2.86, 0.16, '#cdbd9f');
    b.box(-11.35, 0.14, z, 0.35, 0.8, 0.35, '#cfc8ba');
    if (d) z -= d.w;
  }

  // Meteran listrik, pipa, dan toren di samping deret
  b.use('plain');
  ROWS.forEach((d) => b.box(ROW.front + 0.07, 1.75, d.z - 0.78, 0.12, 0.32, 0.24, '#d9dde0').box(ROW.front + 0.14, 1.93, d.z - 0.78, 0.02, 0.1, 0.16, '#2c3a33').box(ROW.front + 0.05, 2.07, d.z - 0.78, 0.04, 0.9, 0.04, '#8c9094'));
  b.add(new THREE.CylinderGeometry(0.55, 0.55, 1.2, 12).translate(-17, 3.9, zEnd - 0.9), '#e27a2c').box(-17, 0, zEnd - 0.9, 1.1, 3.3, 1.1, '#7b7670');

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
  b.use('plaster').solid(3.9, 0, -3.4, 2, 0.5, 2, '#b8b2a5').tree(3.9, -3.4, 1.5, 0.3);
  b.use('plain').box(3, 0, 1.6, 0.08, 1.7, 0.08, '#555').box(5.8, 0, 1.6, 0.08, 1.7, 0.08, '#555').box(4.4, 1.66, 1.6, 2.8, 0.03, 0.03, '#777');
  ['#d85c5c', '#4d7fb8', '#f0e9da', '#e3a63c', '#5c8f5f'].forEach((c, i) => b.use('cloth').box(3.35 + i * 0.52, 0.9, 1.6, 0.42, 0.75, 0.02, c));
  b.use('paving').box(1, 0, 8.4, 9, 0.025, 4.6, '#8f8b84').use('plain');
  for (const x of [-3.5, -1.2, 1.1, 3.4, 5.5]) b.box(x, 0.025, 8.4, 0.08, 0.01, 4.4, '#f3eee1');
  put(['P', 'Parkir motor'], { w: 1.6, h: 1.2, bg: '#1f5fa8' }, 5.4, 1.9, 10.8); b.box(5.4, 0, 10.75, 0.08, 1.4, 0.08, '#666');
  parkedBike(b, -2.4, 8.2, '#a8322c'); parkedBike(b, -0.1, 8.4, '#26303d');

  // Sudut utilitas
  b.use('plaster').solid(-0.5, 0, -17.6, 5, 2.7, 3.4, '#d9ccb2').use('metal').box(-0.5, 2.7, -17.6, 5.5, 0.14, 4, '#9aa4a9').use('wood').box(-1.6, 0, -15.88, 0.9, 2, 0.06, '#7a4b2b').box(0.8, 0, -15.88, 0.9, 2, 0.06, '#7a4b2b');
  bulb(-0.5, 2.55, -15.6, 1.8);
  for (const [x, pz] of [[4, -18.6], [6, -18.6], [4, -16.6], [6, -16.6]]) b.solid(x, 0, pz, 0.25, 3.6, 0.25, '#8f8a82');
  b.box(5, 3.6, -17.6, 2.6, 0.2, 2.6, '#8f8a82').add(new THREE.CylinderGeometry(1.05, 1.1, 2, 14).translate(5, 4.8, -17.6), '#2467b3').add(new THREE.CylinderGeometry(0.4, 1, 0.35, 14).translate(5, 5.95, -17.6), '#1d5597');
  put(['Sudut Utilitas'], { w: 2.4, h: 0.6, bg: '#efe6d0', fg: '#3b2417' }, -0.5, 2.35, -15.85);

  // Warung Bu Sari
  b.use('wood').solid(-16, 0, 21.4, 5, 1, 1.8, '#c98b4b').solid(-16, 1, 20.8, 5, 1.7, 0.7, '#e2c58c').use('plain');
  for (let r = 0; r < 3; r++) { b.box(-16, 1.3 + r * 0.42, 21.25, 4.6, 0.04, 0.3, '#8a5a34'); for (let i = 0; i < 17; i++) b.box(-18.15 + i * 0.27, 1.34 + r * 0.42, 21.27, 0.17, 0.2 + ((i * 5 + r) % 4) * 0.03, 0.14, ['#d9483b', '#f0b93a', '#4d8f55', '#3d76b5', '#e8e2d2', '#8a4a9a'][(i * 5 + r * 2) % 6]); }
  // Rentengan kopi dan jajanan menggantung
  for (let i = 0; i < 11; i++) b.use('cloth').box(-18.1 + i * 0.42, 1.95, 22.55, 0.2, 0.62, 0.02, ['#c8372d', '#e9b13a', '#5a3a24', '#3b7f4c'][i % 4]);
  bulb(-17.2, 2.5, 22, 2.6); bulb(-14.8, 2.5, 22, 0.01);
  lamps.pop();
  for (let i = 0; i < 10; i++) b.box(-18.2 + i * 0.49, 1, 21.9, 0.36, 0.28 + (i % 3) * 0.12, 0.36, ['#d9483b', '#f0b93a', '#4d8f55', '#3d76b5'][i % 4]);
  for (const x of [-18.4, -13.6]) b.box(x, 1, 22.2, 0.1, 1.7, 0.1, '#6d472c');
  for (let i = 0; i < 10; i++) b.use('cloth').box(-18.25 + i * 0.5, 2.65, 21.9, 0.5, 0.07, 2.2, i % 2 ? '#f3ede0' : '#cf3f35', { rx: 0.16 });
  put(['Warung Bu Sari'], { w: 4, h: 0.8, bg: '#f4d06a', fg: '#a8261f', border: '#a8261f' }, -16, 3.2, 22.5);
  b.use('plain').solid(-11.7, 0, 22, 0.35, 0.42, 0.35, '#2f8a78').solid(-12.4, 0, 22.3, 0.35, 0.42, 0.35, '#c8433a');

  // Rumah Pak Juned di seberang jalan
  b.use('plaster').solid(-7.5, 0, 40.5, 9, 3.2, 7, '#c3dacb').gable(-7.5, 3.2, 40.5, 10.4, 8, 1.8, '#b1492d');
  b.box(-7.5, 0, 36.97, 9.02, 0.6, 0.04, '#8f5b45').use('wood').box(-7.5, 2.95, 36.4, 9.4, 0.12, 1.3, '#8a5a34');
  bulb(-6.3, 2.6, 36.5, 2.4);
  b.use('wood');
  b.box(-7.5, 0, 36.96, 1.2, 2.2, 0.08, '#5b3821').box(-10, 0.95, 36.97, 1.5, 1.2, 0.06, '#5b3821').box(-5, 0.95, 36.97, 1.5, 1.2, 0.06, '#5b3821').use('window').box(-10, 1.05, 36.95, 1.3, 1, 0.06, '#3f6d86').box(-5, 1.05, 36.95, 1.3, 1, 0.06, '#3f6d86').use('plain');
  put(['Rumah Pak Juned'], { w: 2.8, h: 0.6, bg: '#1f4f8a', border: '#fff' }, -7.5, 2.7, 36.9, Math.PI);
  b.plant(-9, 36.6).plant(-6, 36.6);

  // Tetangga, tiang listrik, dan kabel
  const walls = ['#e3cfa4', '#bcd0c4', '#e2b594', '#b9c8d4', '#ead9b5', '#d99f86', '#cfc3e0', '#9fc4bd'];
  let n = 0;
  const near = (x: number, z: number) => Math.abs(x) < 46 && z > -32 && z < 48;
  const house = (x: number, hz: number, w: number, d: number, h: number) => {
    n++;
    const color = walls[(n * 5) % walls.length], tin = n % 3 === 0, flat = n % 5 === 4;
    b.use('plaster').box(x, 0, hz, w, h, d, color);
    const roof: Layer = tin ? 'metal' : 'tile';
    if (flat) {
      // Atap dak: pagar, toren oranye, dan jemuran
      b.box(x, h, hz, w + 0.3, 0.18, d + 0.3, '#a49c90');
      b.use('plain');
      for (const s of [-1, 1]) { b.box(x, h + 0.75, hz + s * (d / 2), w, 0.05, 0.05, '#6c6f73'); for (let i = 0; i <= 6; i++) b.box(x - w / 2 + (i * w) / 6, h + 0.18, hz + s * (d / 2), 0.04, 0.6, 0.04, '#6c6f73'); }
      b.add(new THREE.CylinderGeometry(0.6, 0.6, 1.3, 10).translate(x - w / 4, h + 0.9, hz), n % 2 ? '#e27a2c' : '#2c6db5');
      b.box(x + 0.2, h + 0.18, hz - 1, 0.05, 1.6, 0.05, '#777').box(x + 2.6, h + 0.18, hz - 1, 0.05, 1.6, 0.05, '#777').use('cloth');
      for (let i = 0; i < 5; i++) b.box(x + 0.5 + i * 0.45, h + 0.95, hz - 1, 0.36, 0.7, 0.02, ['#d85c5c', '#4d7fb8', '#f0e9da', '#e3a63c', '#5c8f5f'][(i + n) % 5]);
    } else b.gable(x, h, hz, w + 1, d + 0.7, 1.1 + (n % 3) * 0.35, tin ? ['#a7b0b4', '#b98f78', '#8fa39a'][n % 3] : ['#b8502f', '#c56a40', '#9c4630'][n % 3], roof, color);
    if (!near(x, hz)) return;
    b.use('plaster').box(x, 0, hz, w + 0.06, 0.5, d + 0.06, '#8d8378');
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
    if (Math.abs(x + 7.5) > 8.5) { house(x, 41, 7.4, 7.4, 3 + (Math.abs(i) % 4) * 0.9); b.use('wood').box(x - 2.6, 0, 37.26, 1.1, 2.1, 0.06, '#6a432a'); }
    if (Math.abs(x) > 44) { house(x, 16.2, 7.4, 7, 3 + (Math.abs(i) % 3)); b.use('wood').box(x, 0, 19.74, 1.1, 2.1, 0.06, '#6a432a'); }
  }
  // Kampung padat sampai ke kaki gedung
  for (let r = 0; r < 6; r++) for (let i = -13; i <= 13; i++) house(i * 7.7 + (r % 2) * 3, -43 - r * 8, 6.6, 6.6, 2.8 + ((i * i + r * 3) % 5) * 0.75);
  for (let r = 0; r < 6; r++) for (let i = 0; i < 7; i++) for (const s of [-1, 1]) house(s * (47.5 + r * 8.5), 7 - i * 7.3, 7, 6.3, 2.8 + ((i + r * 2) % 4) * 0.8);
  for (let r = 0; r < 2; r++) for (let i = -9; i <= 9; i++) house(i * 8.6 + 3, 50 + r * 8.6, 7.2, 7, 3 + ((i + r + 20) % 4) * 0.9);
  // Kios di seberang jalan: rolling door, terpal, dan papan nama
  [['Fotokopi Barokah', '#1f5fa8'], ['Bengkel Pak Kumis', '#a8261f'], ['Laundry Kiloan', '#25734a'], ['Pulsa & Token', '#8f500a'], ['Pangkas Rapi', '#5b3f86']].forEach(([name, c], i) => {
    const x = [8.6, 17.2, 25.8, -25.8, -34.4][i];
    b.use('metal').box(x, 0, 37.2, 3.4, 2.4, 0.08, '#b9bfc2').use('cloth');
    for (let k = 0; k < 8; k++) b.box(x - 1.75 + k * 0.5, 2.55, 36.4, 0.5, 0.05, 1.8, k % 2 ? '#f3ede0' : c, { rx: -0.16 });
    put([name], { w: 3.4, h: 0.62, bg: c, border: '#fff' }, x, 3.15, 37.12, Math.PI);
  });
  // Atap saung
  b.colliders.push({ x0: -3.4, x1: 2, z0: -8, z1: -3.2, y0: 2.3, h: 3.2 });
  // Rumah seberang jalan dan belakang gang, terpal kios, serta terpal warung: kamera tidak boleh menembusnya.
  b.colliders.push({ x0: -80, x1: 80, z0: 37.1, z1: 46, h: 6 }, { x0: -80, x1: 80, z0: -60, z1: -21, h: 6 }, { x0: -19, x1: -13, z0: 20, z1: 23.6, y0: 2.35, h: 3.6 });
  for (const x of [8.6, 17.2, 25.8, -25.8, -34.4]) b.colliders.push({ x0: x - 2, x1: x + 2, z0: 35.4, z1: 37.2, y0: 2.25, h: 2.9 });
  b.colliders.push({ x0: -80, x1: -20, z0: -60, z1: 19.2, h: 4 }, { x0: 20, x1: 80, z0: -60, z1: 19.2, h: 4 });
  b.use('water').box(22.6, -0.1, -4, 3, 0.05, 46, '#46645f').use('plaster').box(21.2, 0, -4, 0.25, 0.5, 46, WALL).box(24.1, 0, -4, 0.25, 0.5, 46, WALL);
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
  for (const [x, tz, s] of [[-18.6, 17.4, 1], [18, 18.2, 0.8], [-18.4, -18, 1.1], [18.4, -18.2, 1], [14.4, 13.2, 0.6], [30, 21, 0.9], [-30, 21, 0.9], [-24, 35.8, 0.8], [18, 35.8, 0.8]]) b.tree(x, tz, s);
  for (const [x, pz] of [[-10.6, 2], [-10.6, 14.8], [-4.4, -8.6], [-4.4, 3.4], [6, -8], [-3.6, 11.2], [-10.8, 18.8], [-4.4, 18.8]]) b.plant(x, pz);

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

  const mats = layerMaterials(), meshes = b.meshes(mats);
  for (const m of meshes.values()) scene.add(m);
  return { colliders: b.colliders, ground: (['asphalt', 'paving', 'water'] as Layer[]).map((l) => meshes.get(l)!), lamps, plots: PLOTS.map((p) => [p.x, p.z, p.w, p.d]), mats };
}

export function parkedBike(b: Builder, x: number, z: number, color: string) {
  for (const dz of [-0.55, 0.55]) b.add(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 10).rotateZ(Math.PI / 2).translate(x, 0.28, z + dz), '#1d1d20');
  b.box(x, 0.35, z - 0.15, 0.26, 0.4, 0.95, color).box(x, 0.75, z - 0.25, 0.28, 0.1, 0.7, '#202226').box(x, 0.45, z + 0.45, 0.22, 0.55, 0.18, color).box(x, 0.98, z + 0.45, 0.6, 0.05, 0.06, '#202226');
}
