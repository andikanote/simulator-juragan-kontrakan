import * as THREE from 'three';
import { Builder, bike, sign, signTexture, type SignOpts } from './build';
import { flagPole } from './flag';
import { layerMaterials, type Layer } from './materials';
import { HOUSE, HOUSE_DOOR } from './house';
import { MOSQUE, MosqueRoom, mosqueWalls } from './mosque';
import { garage } from './garasi';
import { BACK_Z, BEDS, BENCHES, BIKES, BINS, CARS, DRAIN, GARASI, GORENGAN_X, HOME, IN_X, ISLAND, LANE, LOT, OUT_X, PLANTERS, PLOTS, POS, RACKS, TAP, WARUNG_X, WIRES, YARD, ZEBRA_X, drainCovered } from './layout';

const WALL = '#eee4d0', CAP = '#d2c8b4';
/** Deret lama milik keluarga, tiga pintu. */

export interface Kampung { colliders: Builder['colliders']; ground: THREE.Object3D[]; lamps: THREE.Vector4[]; plots: number[][]; /** Apakah ada rumah di titik ini. */ busy: (x: number, z: number) => boolean; /** Ganti nama di papan rumah juragan. */ nameHome: (name: string) => void; /** Ruang dalam musala, kosong kalau modelnya gagal dimuat. */ room: MosqueRoom | null; /** Titik di depan pintu Rumah Juragan. */ door: { x: number; z: number }; mats: Record<Layer, THREE.Material> }

/** Semua yang diam di Kampung Melati. */
/** `mosque` dan `home` model musala dan Rumah Juragan yang sudah dimuat, atau null untuk memakai bentuk lama. */
export function buildKampung(scene: THREE.Scene, mosque: THREE.Object3D | null = null, home: THREE.Object3D | null = null): Kampung {
  const b = new Builder(true);
  const homes: [number, number, number, number][] = [];
  const lamps: THREE.Vector4[] = [];
  /** Bohlam 2700K yang terlihat, sekaligus sumber cahayanya. */
  const bulb = (x: number, y: number, z: number, power: number, r = 0.09) => {
    b.use('glow').add(new THREE.SphereGeometry(r, 8, 6).translate(x, y, z), '#ffffff').use('plain');
    if (power) lamps.push(new THREE.Vector4(x, y - 0.12, z, power));
  };
  const put = (lines: string[], o: SignOpts, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => {
    const s = sign(lines, o);
    s.rotation.order = 'YXZ';
    s.rotation.set(rx, ry, rz);
    s.position.set(x, y, z);
    s.updateMatrix(); s.matrixAutoUpdate = false;
    scene.add(s);
    return s;
  };

  // Tanah, jalan, trotoar
  b.use('soil').box(0, -0.4, 0, 260, 0.27, 260, '#9b8a6c');
  const midX = (LOT.x0 + LOT.x1) / 2, midZ = (LOT.z0 + LOT.z1) / 2, wideX = LOT.x1 - LOT.x0, deepZ = LOT.z1 - LOT.z0;
  b.use('paving').box(midX, -0.12, midZ, wideX, 0.12, deepZ, '#62646b');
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
  grounds(b, put);
  b.use('plain');
  for (let x = -99; x < 100; x += 2) {
    // Bibir trotoar turun di depan kedua gerbang.
    for (const z of [23.9, 33.1]) { const low = z < 30 && Math.min(Math.abs(x - IN_X), Math.abs(x - OUT_X)) < LANE + 0.7; b.box(x, -0.12, z, 1.96, low ? 0.13 : 0.17, 0.25, low ? '#8f8a80' : x % 4 === 1 || x % 4 === -3 ? '#d6d1c3' : '#3c3c3e'); }
    if (x % 6 === 3 || x % 6 === -3) b.use('asphalt').box(x, -0.055, 28.5, 2.4, 0.006, 0.12, '#cfcabb').use('plain');
  }
  b.use('asphalt');
  for (let z = 24.6; z < 33; z += 1.1) b.box(ZEBRA_X, -0.055, z, 3.4, 0.012, 0.6, '#cbc6b8');
  // Tambalan aspal: bekas galian pipa dan lubang yang ditutup seadanya
  ([[-15, 26.2, 2.2, 1.3, 0.05], [3.5, 30.8, 3.4, 1.1, -0.04], [17, 27.4, 1.6, 2, 0.1], [-27, 31.2, 2.8, 1.2, 0], [27, 29.6, 5, 0.7, 0.02], [-2, 27.6, 1.1, 0.9, 0.3], [40, 26, 3, 1.4, 0], [-42, 28, 2, 2.4, 0.06], [9.6, 25.6, 1.2, 0.8, -0.2]] as const).forEach(([x, z, w, d, ry], i) => b.box(x, -0.0595, z, w, 0.004, d, ['#3a3b3f', '#46464a', '#74726e'][i % 3], { ry }));
  b.use('metal');
  // Tutup got dan selokan di tepi jalan
  for (const [x, z] of [[-20, 25.4], [12, 31.6], [31, 26], [-38, 30.5]]) b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 14).translate(x, -0.05, z), '#3c3b3a');
  // Kisi besi tempat air jalan masuk got: bingkai beton, lubang gelap, lalu jeruji yang warnanya tidak seragam karena karat. Di depan gerbang tidak ada, supaya tidak tertimpa marka.
  for (let i = -10; i <= 10; i++) for (const z of [23.58, 33.42]) {
    const x = i * 6.4 + 1.2;
    if (z < 30 && Math.min(Math.abs(x - IN_X), Math.abs(x - OUT_X)) < LANE + 1.4) continue;
    b.use('concrete'); for (const s of [-1, 1]) b.box(x, 0.015, z + s * 0.155, 0.92, 0.022, 0.05, '#9a948a').box(x + s * 0.435, 0.015, z, 0.05, 0.022, 0.26, '#9a948a');
    b.use('plain').box(x, 0.015, z, 0.82, 0.011, 0.26, '#0b0c0d');
    for (const s of [-1, 1]) b.box(x, 0.02, z + s * 0.118, 0.82, 0.014, 0.024, '#4a4643');
    for (let k = 0; k < 12; k++) b.box(x - 0.385 + k * 0.07, 0.02, z, 0.026, 0.016, 0.22, ['#4b4a49', '#524e4a', '#56483f', '#464749', '#5c473a'][(k * 7 + i * i * 3) % 5]);
  }
  b.use('metal');

  // Tembok keliling dan gapura
  b.use('plaster');
  const wall = (x0: number, x1: number, z0: number, z1: number, h = 2.3) => { b.solid((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, h, z1 - z0, WALL); b.box((x0 + x1) / 2, h, (z0 + z1) / 2, x1 - x0 + 0.12, 0.12, z1 - z0 + 0.12, CAP); };
  const { x0: X0, x1: X1, z0: Z0 } = LOT, half = LANE + 0.4;
  wall(X0 - 0.2, X0 + 0.2, Z0, 20); wall(X1 - 0.2, X1 + 0.2, Z0, 20); wall(X0, X1, Z0 - 0.2, Z0 + 0.2);
  // Tembok depan terputus di pos ronda dan di kedua gerbang.
  for (const [a, c] of [[X0, POS.x - 2.7], [POS.x + 2.7, IN_X - half], [IN_X + half, OUT_X - half], [OUT_X + half, X1]]) wall(a, c, 19.85, 20.15, 1.7);
  gates(b, put, bulb);
  /** Lampu dinding: rumah lampu kecil dengan bohlam. */
  const sconce = (x: number, z: number, nx: number, nz: number, power: number) => { b.use('metal').box(x + nx * 0.08, 1.95, z + nz * 0.08, 0.2, 0.05, 0.2, '#3b3a38').box(x + nx * 0.08, 1.6, z + nz * 0.08, 0.16, 0.04, 0.16, '#3b3a38'); bulb(x + nx * 0.1, 1.79, z + nz * 0.1, power, 0.075); };
  for (let i = 0; i < 8; i++) sconce(X0 + 3 + i * 5.6, Z0 + 0.25, 0, 1, i % 2 ? 1.7 : 0);
  for (let i = 0; i < 7; i++) { sconce(X0 + 0.25, 15.5 - i * 6.4, 1, 0, i % 2 ? 1.6 : 0); sconce(X1 - 0.25, 15.5 - i * 6.4, -1, 0, i % 2 ? 1.6 : 0); }
  // Lampu di bawah kanopi, di pulau taman, dan di ujung lajur Blok B
  for (const z of [1.9, 7.5]) bulb(BIKES.x + 1.3, 2.18, z, 1.7, 0.07);
  bulb(CARS.x + 1.6, 2.5, CARS.z0 + 6, 1.6, 0.07);
  for (const [x, z, power] of [[-7.4, 6.4, 0], [-5.9, 6.6, 0.9], [-7.3, -1.2, 0], [-5.9, -0.4, 0]]) { b.use('metal').box(x, ISLAND.h, z, 0.05, 0.22, 0.05, '#3b3a38'); bulb(x, ISLAND.h + 0.28, z, power, 0.055); }
  b.use('metal').box(-1.75, 0, -13, 0.1, 3.4, 0.1, '#3b3a38').box(-1.45, 3.36, -13, 0.7, 0.06, 0.08, '#3b3a38').guard(-1.75, -13, 0.2, 0.2, 3.4); bulb(-1.2, 3.28, -13, 2.4);
  // Papan nama di tembok tengah, disorot dua lampu dari bak tanaman.
  b.use('plain').box(0, 0.35, 20.2, 5.6, 1.75, 0.16, '#e9dfc9').box(0, 2.1, 20.2, 5.8, 0.1, 0.24, CAP);
  put(['KONTRAKAN', 'KAMPUNG MELATI', 'RT 04 / RW 08'], { w: 5.2, h: 1.6, fg: '#33251a' }, 0, 1.24, 20.29);
  for (const x of [-1.7, 1.7]) { b.use('metal').box(x, 0.25, 21.1, 0.16, 0.12, 0.16, '#3b3a38'); bulb(x, 0.42, 21.05, x < 0 ? 1.5 : 1.5, 0.06); }
  put(['Tamu menginap 1x24 jam', 'harap lapor Pak RT'], { w: 1.7, h: 0.72, bg: '#e6e1d3', fg: '#7d211a', border: '#7d211a' }, -5.5, 1.1, 19.83, Math.PI);
  put(['Jagalah kebersihan'], { w: 2.6, h: 0.5, fg: '#2e5a40' }, 4, 1.1, 19.83, Math.PI);
  flagPole(b);

  // Deret tiga pintu ada di sites.ts, karena bisa dinaikkan jadi bangunan lain.
  // Toren di belakang deret
  b.use('plain');
  b.add(new THREE.CylinderGeometry(0.55, 0.55, 1.2, 12).translate(-22.4, 3.9, 8), '#e27a2c').box(-22.4, 0, 8, 1.1, 3.3, 1.1, '#7b7670').guard(-22.4, 8, 1.1, 1.1, 4.5);

  const cyl = (x: number, y: number, z: number, r0: number, r1: number, h: number, c: string, n = 12) => b.add(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y + h / 2, z), c);
  // Area ekspansi. Patok, papan, dan bangunannya ada di sites.ts.
  for (const { x, z: pz, w, d } of PLOTS) b.use('soil').box(x, 0, pz, w, 0.05, d, '#a98559');

  posRonda(b, put, bulb);
  // Tempat sampah terbuka, merapat ke tepi supaya pelatarannya lapang. Isinya digambar di lifefx.ts.
  for (const { x, z } of BINS) { cyl(x, 0, z, 0.3, 0.25, 0.72, '#3b5d43'); b.add(new THREE.TorusGeometry(0.3, 0.025, 6, 18).rotateX(Math.PI / 2).translate(x, 0.73, z), '#2c4733'); b.guard(x, z, 0.6, 0.6); }
  // Rak alat kebersihan: dua tiang dan palang. Alatnya hilang dari rak saat dipinjam.
  for (const { x, z } of RACKS) b.use('wood').box(x - 0.42, 0, z, 0.05, 1.25, 0.05, '#6d472c').box(x + 0.42, 0, z, 0.05, 1.25, 0.05, '#6d472c').box(x, 1.12, z, 0.92, 0.06, 0.06, '#8a5a34').box(x, 0.1, z, 0.92, 0.04, 0.24, '#8a5a34').guard(x, z, 0.92, 0.24);
  // Keran di tiang tembok kecil dengan lantai semen
  b.use('ceramic').box(TAP.x, 0, TAP.z, 0.3, 1, 0.16, '#c9d3d1').use('concrete').box(TAP.x, 0, TAP.z + 0.32, 0.6, 0.05, 0.5, '#8d877b').use('metal').box(TAP.x, 0.82, TAP.z + 0.14, 0.035, 0.035, 0.16, '#b98a34').box(TAP.x, 0.76, TAP.z + 0.2, 0.035, 0.07, 0.035, '#b98a34').box(TAP.x, 0.87, TAP.z + 0.13, 0.1, 0.02, 0.025, '#a83f34').guard(TAP.x, TAP.z, 0.3, 0.2);
  for (const { x, z } of BENCHES) { b.use('wood').box(x, 0.36, z, 2.1, 0.06, 0.36, '#9c6b3f'); for (const s of [-0.85, 0.85]) b.box(x + s, 0, z, 0.08, 0.36, 0.3, '#6d472c'); b.guard(x, z, 2.1, 0.3, 0.42); }
  b.use('plain');
  // Polisi tidur di jalur masuk dan keluar
  b.use('concrete'); for (const x of [IN_X, OUT_X]) for (const [w, y] of [[0.5, 0.02], [0.34, 0.035], [0.18, 0.05]]) b.box(x, 0, 15.4, LANE * 2, y, w, '#8d877b'); b.use('plain');

  // Warung Bu Sari
  b.use('wood').solid(WARUNG_X, 0, 21.4, 5, 1, 1.8, '#c98b4b').solid(WARUNG_X, 1, 20.8, 5, 1.7, 0.7, '#c9b083').use('plain');
  for (let r = 0; r < 3; r++) { b.box(WARUNG_X, 1.3 + r * 0.42, 21.25, 4.6, 0.04, 0.3, '#8a5a34'); for (let i = 0; i < 17; i++) b.box(WARUNG_X - 2.15 + i * 0.27, 1.34 + r * 0.42, 21.27, 0.17, 0.2 + ((i * 5 + r) % 4) * 0.03, 0.14, ['#a83f34', '#c99a3a', '#467a4c', '#35628f', '#d8d2c2', '#6f4478'][(i * 5 + r * 2) % 6]); }
  // Rentengan kopi dan jajanan menggantung
  for (let i = 0; i < 11; i++) b.use('cloth').box(WARUNG_X - 2.1 + i * 0.42, 1.95, 22.55, 0.2, 0.62, 0.02, ['#c8372d', '#e9b13a', '#5a3a24', '#3b7f4c'][i % 4]);
  bulb(WARUNG_X - 1.2, 2.5, 22, 2.6); bulb(WARUNG_X + 1.2, 2.5, 22, 0);
  for (let i = 0; i < 10; i++) b.box(WARUNG_X - 2.2 + i * 0.49, 1, 21.9, 0.36, 0.28 + (i % 3) * 0.12, 0.36, ['#d9483b', '#f0b93a', '#4d8f55', '#3d76b5'][i % 4]);
  for (const x of [WARUNG_X - 2.4, WARUNG_X + 2.4]) b.box(x, 1, 22.2, 0.1, 1.7, 0.1, '#6d472c');
  for (let i = 0; i < 10; i++) b.use('cloth').box(WARUNG_X - 2.25 + i * 0.5, 2.65, 21.9, 0.5, 0.07, 2.2, i % 2 ? '#ddd6c7' : '#a2362e', { rx: 0.16 });
  put(['Warung Bu Sari'], { w: 4, h: 0.8, bg: '#dcb95c', fg: '#8f231c', border: '#8f231c' }, WARUNG_X, 3.2, 22.5);
  b.use('plain').solid(WARUNG_X + 4.3, 0, 22, 0.35, 0.42, 0.35, '#2f8a78').solid(WARUNG_X + 3.6, 0, 22.3, 0.35, 0.42, 0.35, '#c8433a');

  // Gerobak gorengan di depan tembok
  b.solid(GORENGAN_X, 0.45, 21.7, 1.7, 0.6, 0.8, '#3f7a63').box(GORENGAN_X, 1.05, 21.7, 1.8, 0.05, 0.9, '#b9bdbd').box(GORENGAN_X, 1.1, 21.62, 1.2, 0.42, 0.5, '#93aab0').box(GORENGAN_X, 1.98, 21.7, 2, 0.07, 1.15, '#3f7a63');
  for (const dx of [-0.8, 0.8]) for (const e of [-0.36, 0.36]) b.box(GORENGAN_X + dx, 1.1, 21.7 + e, 0.04, 0.9, 0.04, '#5f4630');
  for (const e of [-0.42, 0.42]) b.add(new THREE.TorusGeometry(0.27, 0.035, 6, 16).translate(GORENGAN_X - 0.3, 0.3, 21.7 + e), '#1b1c1d');
  cyl(GORENGAN_X + 0.5, 1.1, 21.72, 0.26, 0.15, 0.13, '#2c2e30', 14); for (let i = 0; i < 9; i++) b.add(new THREE.IcosahedronGeometry(0.06, 0).translate(GORENGAN_X - 0.45 + (i % 5) * 0.2, 1.16 + (i > 4 ? 0.06 : 0), 21.85), '#a8702e');
  put(['Gorengan Anget'], { w: 1.6, h: 0.42, bg: '#dcb95c', fg: '#8f231c' }, GORENGAN_X, 0.78, 22.12);
  bulb(GORENGAN_X, 1.84, 21.75, 1.6, 0.07);

  // Rumah Pak Juned di seberang jalan
  if (home) {
    scene.add(home);
    // Pelat selokan selebar halaman, tembok samping, dan lampu di atas pintu.
    b.use('concrete').box(HOUSE.x, 0, 36.64, YARD.x1 - YARD.x0, 0.08, 0.7, '#948e84');
    for (const x of [YARD.x0 - 0.1, YARD.x1 + 0.1]) b.use('plaster').box(x, 0, 39.3, 0.14, 1.35, 4.6, '#d8cdb4').use('concrete').box(x, 1.35, 39.3, 0.22, 0.07, 4.68, '#8d877c');
    // Dinding dalam di balik jendela: di samping kusen modelnya ada celah yang tembus ke belakang.
    b.use('plain').box(HOUSE.x, 0.1, 41.98, 6.4, 5.9, 0.04, '#3b3a37').box(HOUSE.x + 1.35, 3.2, 41.3, 3.4, 2.8, 0.04, '#3b3a37');
    bulb(HOUSE_DOOR.x, 2.86, 41.25, 2.4);
    garage(b, put, bulb);
  } else {
    b.use('plaster').solid(-7.5, 0, 40.5, 9, 3.2, 7, '#b5c7b8').gable(-7.5, 3.2, 40.5, 10.4, 8, 1.8, '#a5583c');
    b.use('ceramic').box(-7.5, 0, 36.97, 9.02, 0.8, 0.04, '#8f6a55').use('wood').box(-7.5, 2.95, 36.4, 9.4, 0.12, 1.3, '#8a5a34');
    bulb(-6.3, 2.6, 36.5, 2.4);
    b.use('wood');
    b.box(-7.5, 0, 36.96, 1.2, 2.2, 0.08, '#5b3821').box(-10, 0.95, 36.97, 1.5, 1.2, 0.06, '#5b3821').box(-5, 0.95, 36.97, 1.5, 1.2, 0.06, '#5b3821').use('window').box(-10, 1.05, 36.95, 1.3, 1, 0.06, '#3f6d86').box(-5, 1.05, 36.95, 1.3, 1, 0.06, '#3f6d86').use('plain');
  }
  const plate: SignOpts = { w: 2.8, h: home ? 0.46 : 0.6, bg: '#1f4f8a', border: '#fff' };
  const homeSign = home ? put(['Rumah Juragan'], plate, HOUSE.x + 1.2, 3.36, 40.86, Math.PI) : put(['Rumah Juragan'], plate, -7.5, 2.7, 36.9, Math.PI);
  const nameHome = (name: string) => { const m = homeSign.material as THREE.MeshLambertMaterial; m.map?.dispose(); m.map = signTexture([`Rumah ${name}`], plate); };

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
  for (let i = 0; i < 8; i++) {
    for (const [side, off] of [[-1, 29], [-1, 38], [1, 29.5], [1, 38]] as const) house(side * off, 15.5 - i * 7.2, 7.6, 6.3, 3 + ((i * 3 + off) % 4) * 0.8);
  }
  for (let i = 0; i < 7; i++) for (const hz of [-33.6, -42.6]) house(-19.5 + i * 6.6, hz, 5.8, 7.4, 3.2 + ((i + hz) & 3) * 0.7);
  for (let i = -11; i < 12; i++) {
    const x = i * 8.6;
    if (i !== -2 && Math.abs(x + 7.5) > 8.5) { house(x, 41, 7.4, 7.4, 3 + (Math.abs(i) % 4) * 0.9);
      // Pagar besi dan teras kecil, atau rolling door setengah tertutup
      if (Math.abs(x) < 46 && ![1, 2, 3, -3, -4].includes(i)) { b.use('metal'); for (let k = 0; k <= 16; k++) b.box(x - 1.1 + k * 0.28, 0.12, 36.98, 0.025, 1.25, 0.025, ['#3f5a4c', '#4a4d52', '#6d4a34'][n % 3]); for (const y of [0.2, 1.3]) b.box(x + 1.1, y, 36.98, 4.5, 0.04, 0.03, ['#3f5a4c', '#4a4d52', '#6d4a34'][n % 3]); } b.use('wood').box(x - 2.6, 0, 37.26, 1.1, 2.1, 0.06, '#6a432a'); }
    if (Math.abs(x) > 44) { house(x, 16.2, 7.4, 7, 3 + (Math.abs(i) % 3)); b.use('wood').box(x, 0, 19.74, 1.1, 2.1, 0.06, '#6a432a'); }
  }
  if (mosque) {
    scene.add(mosque);
    const { x, z } = MOSQUE;
    // Pelat penyeberangan selokan di depan tangga, papan nama di atas serambi, dan lampunya.
    b.use('concrete').box(x, 0, 36.62, 2.6, 0.08, 0.62, '#948e84').use('plain');
    put(['Musala Al-Ikhlas', 'Kampung Melati'], { w: 3.4, h: 0.72, bg: '#2f6248', border: '#d8c27a' }, x, 3.42, z - 4.62, Math.PI);
    bulb(x, 2.55, z - 4.05, 2.4);
  } else musala(b, put, bulb);
  homes.push([-17.2, 41, 5, 5], home ? [HOUSE.x, 43.5, 4.2, 7.2] : [-7.5, 40.5, 6, 5]);
  // Kampung padat sampai ke kaki gedung
  for (let r = 0; r < 6; r++) for (let i = -13; i <= 13; i++) house(i * 7.7 + (r % 2) * 3, -51.6 - r * 8, 6.6, 6.6, 2.8 + ((i * i + r * 3) % 5) * 0.75);
  for (let r = 0; r < 6; r++) for (let i = 0; i < 7; i++) for (const s of [-1, 1]) house(s * (47.5 + r * 8.5), 7 - i * 7.3, 7, 6.3, 2.8 + ((i + r * 2) % 4) * 0.8);
  for (let r = 0; r < 2; r++) for (let i = -9; i <= 9; i++) if (home && !r && i === -1) n++; /* lahannya dipakai Rumah Juragan */ else house(i * 8.6 + 3, 50 + r * 8.6, 7.2, 7, 3 + ((i + r + 20) % 4) * 0.9);
  // Kios di seberang jalan: rolling door, terpal, dan papan nama
  [['Fotokopi Barokah', '#23507f'], ['Bengkel Pak Kumis', '#8a2a22'], ['Laundry Kiloan', '#2c6446'], ['Pulsa & Token', '#7d4c16'], ['Pangkas Rapi', '#4f3d6c']].forEach(([name, c], i) => {
    const x = [8.6, 17.2, 25.8, -25.8, -34.4][i];
    b.use('metal').box(x, 0, 37.2, 3.4, 2.4, 0.08, '#b9bfc2').use('cloth');
    for (let k = 0; k < 8; k++) b.box(x - 1.75 + k * 0.5, 2.55, 36.4, 0.5, 0.05, 1.8, k % 2 ? '#ddd6c7' : c, { rx: -0.16 });
    b.use('plain').box(x - 1.95, 0, 36.9, 0.5, 1.6, 0.05, '#cfcabd').box(x - 1.95, 0.9, 36.87, 0.42, 0.55, 0.01, c);
    if (i === 1) { for (let k = 0; k < 4; k++) b.add(new THREE.TorusGeometry(0.24, 0.08, 7, 16).rotateX(Math.PI / 2).translate(x + 2.05, 0.1 + k * 0.16, 36.6), '#1d1d1f'); bike(b, x + 0.6, 36.1, '#3a4652'); b.guard(x + 2.05, 36.6, 0.6, 0.6).guard(x + 0.6, 36.1, 0.44, 1.76); }
    if (i === 3) { b.use('metal').box(x + 1.1, 0, 36.6, 0.9, 0.95, 0.5, '#8fa1a8').guard(x + 1.1, 36.6, 0.9, 0.5).use('plain'); }
    put([name], { w: 3.4, h: 0.62, bg: c, border: '#fff' }, x, 3.15, 37.12, Math.PI);
  });
  // Atap pos ronda dan kedua kanopi parkir
  b.colliders.push({ x0: POS.x - 2.7, x1: POS.x + 2.7, z0: POS.z - 2.45, z1: POS.z + 2.45, y0: 2.3, h: 3.2 }, { x0: BIKES.x - 1.4, x1: BIKES.x + 1.9, z0: BIKES.z0 - 0.3, z1: BIKES.z0 + BIKES.n * BIKES.step + 0.3, y0: 2.2, h: 2.6 }, { x0: CARS.x, x1: CARS.x + 3.1, z0: CARS.z0 - 0.3, z1: CARS.z0 + 5 * CARS.step + 0.3, y0: 2.4, h: 2.9 });
  // Rumah seberang jalan dan belakang gang, terpal kios, serta terpal warung: kamera tidak boleh menembusnya.
  if (home) b.colliders.push(
    ...(mosque ? [{ x0: -80, x1: MOSQUE.x - 4.2, z0: 37.1, z1: 46, h: 6 }, ...mosqueWalls(), { x0: MOSQUE.x + 4.2, x1: YARD.x0, z0: 37.1, z1: 46, h: 6 }] : [{ x0: -80, x1: YARD.x0, z0: 37.1, z1: 46, h: 6 }]),
    { x0: YARD.x1, x1: GARASI.x0 - 0.1, z0: 37.1, z1: 46, h: 1.4 }, { x0: GARASI.x1 + 0.1, x1: 4.8, z0: 37.1, z1: 46, h: 1.4 }, { x0: GARASI.x0 - 0.1, x1: GARASI.x1 + 0.1, z0: GARASI.z1, z1: 46, h: 1.4 }, { x0: 4.8, x1: 80, z0: 37.1, z1: 46, h: 6 },
    { x0: YARD.x0, x1: YARD.x1, z0: 41.66, z1: 50, h: 8 }, { x0: YARD.x0, x1: YARD.x1, z0: 40.88, z1: 41.66, y0: 2.95, h: 6.4 },
    // Kanopi mobil, dua tiangnya, dan pagar tanaman
    { x0: HOUSE.x - 3.35, x1: HOUSE.x - 0.45, z0: 37.3, z1: 41.66, y0: 2.6, h: 3.2 }, ...[0.58, 3.42].map((x) => ({ x0: HOUSE.x - x * 0.95 - 0.07, x1: HOUSE.x - x * 0.95 + 0.07, z0: 37.33, z1: 37.47, h: 2.8 })), { x0: HOUSE.x + 2.85, x1: YARD.x1, z0: 37.1, z1: 40.3, h: 0.8 });
  else b.colliders.push({ x0: -80, x1: 80, z0: 37.1, z1: 46, h: 6 });
  b.colliders.push({ x0: -80, x1: 80, z0: -60, z1: -29.4, h: 6 }, { x0: WARUNG_X - 3, x1: WARUNG_X + 3, z0: 20, z1: 23.6, y0: 2.35, h: 3.6 });
  for (const x of [8.6, 17.2, 25.8, -25.8, -34.4]) b.colliders.push({ x0: x - 2, x1: x + 2, z0: 35.4, z1: 37.2, y0: 2.25, h: 2.9 });
  b.colliders.push({ x0: -80, x1: -24.4, z0: -60, z1: 19.2, h: 4 }, { x0: 21.1, x1: 80, z0: -60, z1: 19.2, h: 4 });
  b.use('water').box(22.75, -0.1, -5, 2.7, 0.05, 48, '#46645f').use('concrete').box(21.35, 0, -5, 0.25, 0.5, 48, '#a9a39a').box(24.1, 0, -5, 0.25, 0.5, 48, '#a9a39a');
  b.use('plain');
  for (let x = -76; x <= 76; x += 19) {
    if (Math.abs(x + 5) < 56) { b.box(x + 3.7, 5.3, 24.1, 0.07, 0.07, 1.6, '#4b4038').box(x + 3.7, 5.2, 24.9, 0.34, 0.1, 0.6, '#3a3836'); bulb(x + 3.7, 5.16, 24.9, 5, 0.15); }
    // Trafo dan gulungan kabel kusut
    b.box(x + 3.7, 4.4, 23.05, 0.5, 0.7, 0.4, '#7c8488');
    for (let k = 0; k < 5; k++) b.add(new THREE.TorusGeometry(0.22 + k * 0.05, 0.016, 4, 12).rotateY(k * 0.5).translate(x + 3.8, 5.7 - k * 0.07, 23.5), '#26221f');
    b.solid(x + 3.7, 0, 23.4, 0.28, 7, 0.28, '#4b4038').box(x + 3.7, 6.2, 23.4, 0.14, 0.14, 1.8, '#4b4038');
    for (const [dz, sag] of WIRES) {
      for (let k = 0; k < 6; k++) {
        const y = (t: number) => 6.4 - sag * 4 * t * (1 - t);
        const t0 = k / 6, t1 = (k + 1) / 6;
        b.box(x + 3.7 + (t0 + t1) * 9.5, (y(t0) + y(t1)) / 2, 23.4 + dz, 3.2, 0.04, 0.04, '#26221f', { rz: Math.atan2(y(t1) - y(t0), 3.17) });
      }
    }
  }
  // Papan jalan dan peringatan khas gang
  const post = (x: number, z: number, h: number, c = '#8f9498') => b.guard(x, z, 0.08, 0.08, h).use('plain').box(x, 0, z, 0.06, h, 0.06, c);
  post(15.6, 22.1, 2.75); for (const s of [0, 1]) put(['Gg. Melati III'], { w: 1.3, h: 0.32, bg: '#1d4f86', border: '#fff' }, 15.6, 2.6, 22.1 + (s ? -0.04 : 0.04), s * Math.PI);
  // Di trotoar dekat jalan, terbaca oleh pengendara dari kedua sisi.
  post(-22.6, 23.5, 2.45); b.guard(-22.6, 23.5, 1.3, 0.12, 2.5); for (const s of [0, 1]) put(['Pelan-pelan', 'Banyak anak-anak'], { w: 1.3, h: 0.7, bg: '#e0b52f', fg: '#1d1d1d', border: '#1d1d1d' }, -22.6, 2.08, 23.5 + (s ? -0.04 : 0.04), s * Math.PI);
  put(['Sedot WC 24 jam', '0812 0000 0000'], { w: 0.62, h: 0.5, bg: '#d8d3c4', fg: '#23446b' }, -34.8, 1.7, 23.24, Math.PI);
  // Kaki langit Jakarta
  b.use('tower');
  for (let i = 0; i < 34; i++) {
    const x = -160 + i * 9.6;
    const h = 20 + ((i * 37) % 34);
    b.box(x, 0, -108 - ((i * 13) % 26), 7 + (i % 3) * 1.6, h, 7, ['#9fb4c4', '#aebdc8', '#8fa7ba'][i % 3]);
  }
  b.use('plain').box(38, 0, -100, 2.2, 40, 2.2, '#dfe3e2').box(38, 36, -100, 5, 1, 5, '#dfe3e2').add(new THREE.ConeGeometry(1.5, 4, 8).translate(38, 43, -100), '#e8b33c');

  put(['← Jl. Kampung Melati →'], { w: 9, h: 1.3 }, 6, -0.03, 28.5, 0, -Math.PI / 2);
  const busy = (x: number, z: number) => homes.some(([hx, hz, w, d]) => Math.abs(x - hx) < w && Math.abs(z - hz) < d);
  const mats = layerMaterials(), room = mosque ? new MosqueRoom(scene, b.colliders, bulb, mats) : null, meshes = b.meshes(mats);
  for (const m of meshes.values()) scene.add(m);
  return { colliders: b.colliders, ground: (['asphalt', 'paving', 'water'] as Layer[]).map((l) => meshes.get(l)!), lamps, plots: PLOTS.map((p) => [p.x, p.z, p.w, p.d]), busy, nameHome, room, door: home ? HOUSE_DOOR : { x: HOME.x, z: HOME.z + 0.6 }, mats };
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

type Put = (lines: string[], o: SignOpts, x: number, y: number, z: number, ry?: number, rx?: number, rz?: number) => void;
type Bulb = (x: number, y: number, z: number, power: number, r?: number) => void;

/** Garis patah dengan sudut membulat, dipotong tiap `step` meter. */
function trace(points: [number, number][], radius: number, step: number): { x: number; z: number; ry: number; len: number }[] {
  const line: [number, number][] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, p, c] = [points[i - 1], points[i], points[i + 1]], toward = (q: [number, number]) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(radius, d / 2) / d; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
    const s = toward(a), e = toward(c);
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; line.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]); }
  }
  line.push(points.at(-1)!);
  const out: { x: number; z: number; ry: number; len: number }[] = [];
  let from = line[0], left = step;
  for (let i = 1; i < line.length; i++) {
    let [x, z] = line[i - 1]; const [tx, tz] = line[i];
    for (;;) {
      const d = Math.hypot(tx - x, tz - z);
      if (d < left) { left -= d; break; }
      x += ((tx - x) / d) * left; z += ((tz - z) / d) * left; left = step;
      out.push({ x: (from[0] + x) / 2, z: (from[1] + z) / 2, ry: Math.atan2(x - from[0], z - from[1]), len: Math.hypot(x - from[0], z - from[1]) });
      from = [x, z];
    }
  }
  return out;
}

/** Taman, bibir jalur kuning hitam, garis jalur, panah, dan petak parkir. */
function grounds(b: Builder, put: Put) {
  b.use('soil');
  for (const { x0, x1, z0, z1, h } of BEDS) if (h < 0.1) b.box((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, h, z1 - z0, '#7b8a4c');
  // Pulau taman berujung bulat
  const { x0, x1, z0, z1, h } = ISLAND, r = (x1 - x0) / 2, ix = (x0 + x1) / 2, isle = new THREE.Shape();
  isle.absarc(0, (z1 - z0) / 2 - r, r, 0, Math.PI, false); isle.absarc(0, -(z1 - z0) / 2 + r, r, Math.PI, Math.PI * 2, false);
  b.add(new THREE.ExtrudeGeometry(isle, { depth: h, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(ix, 0, (z0 + z1) / 2), '#7b8a4c');
  for (const p of PLANTERS) { const w = p.x1 - p.x0, d = p.z1 - p.z0, x = (p.x0 + p.x1) / 2, z = (p.z0 + p.z1) / 2; b.use('concrete').box(x, 0, z, w, p.h - 0.05, d, '#b7af9f').use('soil').box(x, p.h - 0.05, z, w - 0.24, 0.05, d - 0.24, '#7b8a4c').guard(x, z, w, d, p.h); }
  // Lajur kaki di depan teras Blok B dan alas pos ronda, warnanya lebih terang
  b.use('paving').box(-0.4, 0, -3.5, 2, 0.012, 35, '#a39c90').box(POS.x, 0, POS.z, 5, 0.02, 4.6, '#b8a88f');

  b.use('concrete');
  const curb = (points: [number, number][], radius: number) => trace(points, radius, 0.7).forEach((q, i) => b.box(q.x, 0, q.z, 0.16, 0.09, q.len + 0.02, i % 2 ? '#2b2b2d' : '#e3b22c', { ry: q.ry }));
  const L = LANE + 0.12, back = BACK_Z - LANE - 0.1, front = BACK_Z + LANE + 0.1;
  curb([[IN_X - L, 19.2], [IN_X - L, back], [OUT_X + L, back], [OUT_X + L, -13.4]], 4.6); curb([[OUT_X + L, 9.2], [OUT_X + L, 19.2]], 1);
  curb([[OUT_X - L, 19.2], [OUT_X - L, front], [2.2, front]], 2.2); curb([[IN_X + L + 0.5, 17.6], [OUT_X - L - 0.4, 17.6]], 0.3);
  curb([[ix, z1 + 0.06], [x0 - 0.06, z1 + 0.06], [x0 - 0.06, z0 - 0.06], [x1 + 0.06, z0 - 0.06], [x1 + 0.06, z1 + 0.06], [ix, z1 + 0.06]], r);

  // Garis putih dan panah satu arah
  b.use('plain');
  const paint = (points: [number, number][], radius: number, dash: boolean, color = '#ece8dc') => trace(points, radius, dash ? 0.75 : 0.8).forEach((q, i) => { if (!dash || i % 2 === 0) b.box(q.x, 0, q.z, 0.1, 0.014, q.len + 0.01, color, { ry: q.ry }); });
  const l = LANE - 0.12;
  paint([[IN_X - l, 19.4], [IN_X - l, BACK_Z - l], [OUT_X + l, BACK_Z - l], [OUT_X + l, 19.4]], 4.4, false);
  paint([[IN_X + l, 19.4], [IN_X + l, BACK_Z + l], [1.6, BACK_Z + l]], 2, true); paint([[OUT_X - l, 19.4], [OUT_X - l, BACK_Z + l], [2, BACK_Z + l]], 2, false);
  const arrow = (x: number, z: number, ry: number) => { const s = new THREE.Shape([[-0.11, -1], [0.11, -1], [0.11, 0.25], [0.4, 0.25], [0, 1], [-0.4, 0.25], [-0.11, 0.25]].map(([px, py]) => new THREE.Vector2(px, py))); b.add(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(ry).translate(x, 0.016, z), '#f3f0e6'); };
  for (const z of [11, 1, -9]) arrow(IN_X, z, 0);
  for (const x of [-5, 4]) arrow(x, BACK_Z, -Math.PI / 2);
  for (const z of [-11, -1, 9]) arrow(OUT_X, z, Math.PI);
  // Kotak kuning bersilang dan tulisan di mulut gerbang
  b.use('plain');
  for (const x of [IN_X, OUT_X]) for (const s of [-1, 1]) {
    const cx = x + s * (LANE - 0.5), y = 0.02;
    for (const e of [-0.4, 0.4]) b.box(cx + e, y, 22.4, 0.07, 0.014, 2.6, '#e3b22c');
    for (let k = 0; k <= 3; k++) b.box(cx, y, 21.1 + k * 0.867, 0.8, 0.014, 0.07, '#e3b22c');
    for (let k = 0; k < 3; k++) for (const t of [-1, 1]) b.box(cx, y, 21.53 + k * 0.867, 0.06, 0.013, 1.15, '#e3b22c', { ry: t * 0.75 });
  }
  put(['↑', 'MASUK'], { w: 1.7, h: 1.6, bg: '#1f7a3c', border: '#fff' }, IN_X, 0.05, 22.4, 0, -Math.PI / 2); put(['↓', 'KELUAR'], { w: 1.7, h: 1.6, bg: '#b3261f', border: '#fff' }, OUT_X, 0.05, 22.4, 0, -Math.PI / 2);

  // Parkir motor: petak, kanopi, dan papan
  const bz = BIKES.z0 + (BIKES.n * BIKES.step) / 2, bl = BIKES.n * BIKES.step;
  for (let i = 0; i <= BIKES.n; i++) b.box(BIKES.x, 0, BIKES.z0 + i * BIKES.step, 2.5, 0.014, 0.08, '#ece8dc');
  b.box(BIKES.x - 1.25, 0, bz, 0.08, 0.014, bl, '#ece8dc');
  b.use('metal');
  for (let i = 0; i <= 4; i++) b.box(BIKES.x - 1.3, 0, BIKES.z0 + (i * bl) / 4, 0.12, 2.2, 0.12, '#5b5f60').box(BIKES.x + 0.25, 2.24, BIKES.z0 + (i * bl) / 4, 3.1, 0.08, 0.08, '#5b5f60', { rz: 0.09 }).box(BIKES.x - 0.95, 1.78, BIKES.z0 + (i * bl) / 4, 0.95, 0.06, 0.06, '#5b5f60', { rz: 0.65 }).guard(BIKES.x - 1.3, BIKES.z0 + (i * bl) / 4, 0.14, 0.14, 2.3);
  b.use('plain').box(BIKES.x + 0.25, 2.32, bz, 3.3, 0.05, bl + 0.6, '#8d949d', { rz: 0.09 });
  for (let i = 0; i <= 7; i++) b.box(BIKES.x + 0.25, 2.36, BIKES.z0 - 0.3 + (i * (bl + 0.6)) / 7, 3.3, 0.04, 0.05, '#6d747c', { rz: 0.09 });
  // Parkir mobil
  const cl = CARS.n * CARS.step, roof = 5 * CARS.step, cz = CARS.z0 + roof / 2;
  b.use('plain'); for (let i = 0; i <= CARS.n; i++) b.box(CARS.x, 0, CARS.z0 + i * CARS.step, 5.4, 0.014, 0.1, '#e3b22c');
  b.box(CARS.x + 2.7, 0, CARS.z0 + cl / 2, 0.1, 0.014, cl, '#e3b22c').use('concrete');
  for (let i = 0; i < CARS.n; i++) b.box(CARS.x + 2.35, 0, CARS.z0 + (i + 0.5) * CARS.step, 0.16, 0.1, 1.6, '#c9c4b8');
  b.use('metal');
  for (let i = 0; i <= 3; i++) b.box(CARS.x + 2.9, 0, CARS.z0 + (i * roof) / 3, 0.13, 2.7, 0.13, '#5b5f60').box(CARS.x + 1.55, 2.6, CARS.z0 + (i * roof) / 3, 2.9, 0.09, 0.09, '#5b5f60', { rz: 0.07 }).guard(CARS.x + 2.9, CARS.z0 + (i * roof) / 3, 0.16, 0.16, 2.6);
  b.use('plain').box(CARS.x + 1.55, 2.7, cz, 3.1, 0.05, roof + 0.6, '#8d949d', { rz: 0.07 });
  for (let i = 0; i <= 8; i++) b.box(CARS.x + 1.55, 2.74, CARS.z0 - 0.3 + (i * (roof + 0.6)) / 8, 3.1, 0.04, 0.05, '#6d747c', { rz: 0.07 });
  const board = (kind: string, x: number, z: number) => { b.use('metal').box(x, 0, z, 0.09, 1.5, 0.09, '#6b6f72').guard(x, z, 1.5, 0.14, 2.6); for (const s of [0, 1]) put(['P', kind, 'penyewa'], { w: 1.5, h: 1.35, bg: '#1f4f9a', border: '#fff' }, x, 1.95, z + (s ? -0.055 : 0.055), s * Math.PI); };
  board('Parkir motor', -2.4, 11.4); board('Parkir mobil', 15.6, 8.6);
  b.use('plain');
}

/** Pilar dan lentera di mulut jalan masuk dan keluar. Tidak ada daun pintu, hanya palang parkir di lot.ts. */
function gates(b: Builder, put: Put, bulb: Bulb) {
  for (const x of [IN_X, OUT_X]) {
    for (const s of [-1, 1]) {
      const px = x + s * (LANE + 0.4);
      b.use('plaster').solid(px, 0, 20, 0.8, 2.35, 0.8, '#d9cfba').use('concrete').box(px, 2.35, 20, 1, 0.14, 1, CAP).box(px, 2.49, 20, 0.7, 0.12, 0.7, '#cfc6b3');
      b.use('metal').box(px, 1.95, 20.48, 0.24, 0.05, 0.2, '#2b2a29').box(px, 1.5, 20.48, 0.2, 0.05, 0.18, '#2b2a29'); bulb(px, 1.75, 20.5, s < 0 ? 2 : 0, 0.09);
    }
  }
  // Papan arah di sisi gerbang, terbaca dari jalan
  for (const [x, text, bg] of [[IN_X + LANE + 1.3, '↑', '#1f7a3c'], [OUT_X - LANE - 1.3, '↓', '#b3261f']] as const) { b.use('metal').box(x, 0.2, 21, 0.07, 1.1, 0.07, '#6b6f72'); for (const s of [0, 1]) put([text, bg === '#1f7a3c' ? 'MASUK' : 'KELUAR'], { w: 0.95, h: 0.95, bg, border: '#fff' }, x, 1.6, 21 + (s ? -0.045 : 0.045), s * Math.PI); }
}

/** Pos ronda: saung kayu lama, dipindahkan ke depan. */
function posRonda(b: Builder, put: Put, bulb: Bulb) {
  const { x, z } = POS;
  b.use('wood');
  for (const sx of [-2.1, 2.1]) for (const sz of [-1.85, 1.85]) b.solid(x + sx, 0, z + sz, 0.2, 2.4, 0.2, '#6d472c');
  b.gable(x, 2.4, z, 5.4, 4.9, 0.9, '#a8553a'); b.use('tile').box(x, 3.24, z, 0.36, 0.12, 4.95, '#8c4a34');
  b.use('wood').solid(x, 0.42, z, 2.2, 0.12, 0.9, '#9c6b3f').box(x, 0, z, 1.8, 0.42, 0.2, '#83583a');
  for (const dz of [-1, 1]) b.solid(x, 0.28, z + dz, 2.2, 0.1, 0.35, '#9c6b3f').box(x, 0, z + dz, 1.8, 0.28, 0.15, '#83583a');
  // Teko kopi di tengah meja. Gelasnya digambar di lifefx.ts karena bisa diangkat.
  b.use('metal').add(new THREE.CylinderGeometry(0.06, 0.085, 0.17, 12).translate(x + 0.02, 0.625, z), '#5f7f8c').add(new THREE.CylinderGeometry(0.02, 0.055, 0.04, 10).translate(x + 0.02, 0.73, z), '#4c6873').box(x + 0.12, 0.64, z, 0.09, 0.025, 0.025, '#5f7f8c').box(x - 0.09, 0.63, z, 0.025, 0.1, 0.025, '#2b2a29'); b.use('wood');
  // Dinding rendah di belakang, kentongan, dan papan nama
  b.solid(x, 0.05, z - 1.95, 4, 0.85, 0.08, '#8a5a35').box(x, 0.9, z - 1.95, 4.1, 0.07, 0.16, '#6d472c');
  b.box(x + 1.7, 2.1, z + 1.85, 0.03, 0.35, 0.03, '#3a2c20').add(new THREE.CylinderGeometry(0.09, 0.09, 0.6, 10).translate(x + 1.7, 1.8, z + 1.85), '#8f6a3c').box(x + 1.7, 1.62, z + 1.94, 0.03, 0.36, 0.02, '#1f1610');
  b.box(x, 2.12, z + 2.2, 2.7, 0.76, 0.07, '#4a2f1c'); put(['POS RONDA', 'RT 04 / RW 08'], { w: 2.6, h: 0.7, fg: '#f6e7c4' }, x, 2.5, z + 2.25);
  bulb(x, 2.25, z, 2.6);
}
