// Denah Kontrakan Kampung Melati, sirkulasi satu arah: masuk di kiri, memutar di belakang, keluar di kanan.
// Blok A di kiri menghadap timur, Blok B di kanan menghadap barat, di antaranya taman dan parkir motor.
// Pos ronda di depan kiri, parkir mobil di sisi kanan, jalan raya di selatan (z positif).
export const LOT = { x0: -24, x1: 20.8, z0: -28.6, z1: 20 };
/** Tengah jalur masuk dan jalur keluar, serta setengah lebarnya. */
export const IN_X = -11, OUT_X = 11, LANE = 2.4;
/** Tengah jalur di belakang bangunan. */
export const BACK_Z = -24.1;
/** Zebra cross ke rumah juragan. */
export const ZEBRA_X = -6.6;
export const ROW = { back: -21, front: -16, top: 14 };
/** Muka Blok B, menghadap barat. */
const B_FRONT = 2.6;
import type { DesignId } from '../sim/types';

/** Semua kamar sama besar: lebar 4 m, dalam 5 m, jadi 20 m² seperti di doors.json. */
const ROOM_WIDTH = 4;
export type Style = 'lama' | DesignId;
/** Titik di muka bangunan. `ry` arah hadapnya, `y` tinggi lantainya. */
export interface Front { fx: number; fz: number; ry: number }
export interface DoorSpot extends Front { id: number; name: string; w: number; y: number; style: Style }
/** Dari muka bangunan ke dunia: `side` ke samping, `out` ke depan. */
export const at = (f: Front, side: number, out: number) => ({
  x: f.fx + Math.sin(f.ry) * out + Math.cos(f.ry) * side, z: f.fz + Math.cos(f.ry) * out - Math.sin(f.ry) * side,
});
/** Tempat berdiri untuk mengetuk. Pintu lantai atas dipanggil dari bawah. */
export const knockAt = (d: DoorSpot) => at(d, 0, d.y ? 3.1 : 1.1);
export const evidenceAt = (d: DoorSpot) => at(d, d.w / 2 - 0.5, twoFloors(d.style) ? 2.7 : 2.4);

/** Bertambah saat kontrakan baru selesai dibangun. */
export const doorSpots: DoorSpot[] = [1, 2, 3].map((id) => ({ id, name: `A-0${id}`, fx: ROW.front, fz: ROW.top - ROOM_WIDTH * (id - 0.5), ry: Math.PI / 2, w: ROOM_WIDTH, y: 0, style: 'lama' }));

/** Lahan ekspansi, urutannya sama dengan designs.json. */
export interface Plot extends Front { x: number; z: number; w: number; d: number; /** Titik truk berhenti. */ road: [number, number][] }
const blokA = (z: number, d: number): Plot => ({ x: -17.55, z, w: 7.3, d, fx: ROW.front, fz: z, ry: Math.PI / 2, road: [[IN_X + 0.6, z + 1]] });
const blokB = (z: number, stop: number): Plot => ({ x: 4.15, z, w: 7.3, d: 8, fx: B_FRONT, fz: z, ry: -Math.PI / 2, road: [[IN_X + 0.6, stop]] });
/** Bersama deret lama, tiap blok berisi delapan kamar dengan celah satu meter antar bangunan. */
export const PLOTS: Plot[] = [blokA(-3, 8), blokB(-17, -16), blokA(-14, 12), blokB(10, 13), blokB(1, -5), blokB(-8, -9), blokA(8, 12)];
/** Bangunan yang punya selasar atas dan tangga di depan. */
export const twoFloors = (style: Style) => style === 'susun' || style === 'griya';
export const UPPER = 3.06;
export const roomSide = (i: number, rooms: number) => (i - (rooms - 1) / 2) * ROOM_WIDTH;
export function spotsOn(plot: number, design: DesignId, rooms: number, doors: { id: number; name: string }[]): DoorSpot[] {
  const p = PLOTS[plot];
  return doors.map(({ id, name }, i) => { const c = at(p, roomSide(i % rooms, rooms), 0); return { id, name, fx: c.x, fz: c.z, ry: p.ry, w: ROOM_WIDTH, y: i >= rooms ? UPPER : 0, style: design }; });
}

/** Lantai yang lebih tinggi dari tanah: teras. */
export const terraces: { x0: number; x1: number; z0: number; z1: number }[] = [{ x0: ROW.front, x1: ROW.front + 1.85, z0: ROW.top - 3 * ROOM_WIDTH, z1: ROW.top }];
export interface Bed { x0: number; x1: number; z0: number; z1: number; h: number }
/** Taman di dalam tembok, terakhir pulau taman dengan pohon peneduh. */
export const ISLAND: Bed = { x0: -8, x1: -5.4, z0: -3, z1: 8, h: 0.16 };
export const BEDS: Bed[] = [
  { x0: -23.8, x1: -21.2, z0: -26.8, z1: 19.8, h: 0.06 }, { x0: -23.8, x1: 20.6, z0: -28.4, z1: -26.8, h: 0.06 }, { x0: 19.5, x1: 20.6, z0: -26.8, z1: 19.8, h: 0.06 },
  { x0: -7.7, x1: 7.7, z0: 17.8, z1: 19.8, h: 0.06 }, { x0: 13.7, x1: 19.5, z0: 9.3, z1: 19.8, h: 0.06 }, { x0: 13.7, x1: 19.5, z0: -21.6, z1: -13.6, h: 0.06 },
  { x0: 7.8, x1: 8.4, z0: -21, z1: 14, h: 0.06 }, { x0: 2.6, x1: 8.4, z0: 14.5, z1: 15.1, h: 0.06 }, ISLAND,
];
/** Bak tanaman di luar tembok depan. */
export const PLANTERS: Bed[] = [{ x0: -24, x1: -21.3, z0: 20.25, z1: 21.5, h: 0.25 }, { x0: -15.8, x1: -14.3, z0: 20.25, z1: 21.5, h: 0.25 }, { x0: -7.7, x1: 7.7, z0: 20.25, z1: 21.5, h: 0.25 }, { x0: 14.3, x1: 20.9, z0: 20.25, z1: 21.5, h: 0.25 }];
/** Pos ronda, parkir motor, dan parkir mobil. */
export const POS = { x: -18.5, z: 17.6 };
export const BIKES = { x: -3.2, z0: -0.9, step: 1.4, n: 8 };
export const CARS = { x: 16.4, z0: -13.1, step: 3, n: 7 };
/** Tiang bendera di taman depan, tepat di sumbu papan nama dan jauh dari pohon serta kabel. */
export const FLAG = { x: 0, z: 18.75 };
/** Tempat sampah: dekat pagar tanaman, di samping warung, dan di depan Rumah Juragan. */
export const BINS = [{ x: 2.2, z: 14.8 }, { x: 26.9, z: 21.85 }, { x: -2.75, z: 36.65 }];
/** Rak sapu, pengki, dan gembor. `face` arah orang yang memakainya. */
export const RACKS = [{ x: -16.7, z: 14.2, face: Math.PI }, { x: 26.2, z: 21.45, face: Math.PI }, { x: -0.6, z: 36.65, face: 0 }];
/** Keran air di samping deret lama. */
export const TAP = { x: -15.7, z: 14.2 };
/** Bangku panjang tiga orang: di tepi lapangan dan di depan taman. */
export const BENCHES = [{ x: -4.8, z: -19.3, rot: 0 }, { x: -4.6, z: 17.2, rot: Math.PI }];
/** Lapangan bermain di antara jalur masuk dan lajur kaki Blok B, di luar jalur kendaraan. */
export const FIELD = { x0: -7.8, x1: -2.2, z0: -17.8, z1: -5.4 };
export const WARUNG_X = 30, GORENGAN_X = 36.5;
export const STREET = { z0: 24, z1: 33 };
/** Tiang listrik di trotoar depan, dan kabel di antaranya: geser dari tiang dan seberapa kendur. */
export const POLES = Array.from({ length: 9 }, (_, i) => ({ x: -72.3 + i * 19, z: 23.4 }));
export const WIRES: [number, number][] = [[-0.7, 0.5], [-0.4, 0.95], [-0.15, 0.62], [0, 0.8], [0.3, 1.05], [0.7, 0.35]];
const wireY = (sag: number, t: number) => 6.4 - sag * 4 * t * (1 - t);
/** Titik di atas kabel dari tiang ke-`i` ke tiang berikutnya, `t` 0-1. Kabelnya digambar enam ruas lurus. */
export function wireAt(i: number, [dz, sag]: [number, number], t: number) { const k = Math.min(5, Math.floor(t * 6)), f = t * 6 - k, a = wireY(sag, k / 6), b = wireY(sag, (k + 1) / 6); return { x: POLES[i].x + t * 19, y: a + (b - a) * f + 0.04, z: POLES[i].z + dz }; }
/** Selokan terbuka di tepi trotoar. Di gerbang, pos ronda, warung, dan tiap beberapa meter ada pelat penutup. */
export const DRAIN = { z0: 20.36, z1: 20.78, y: -0.09 };
const driveway = (x: number) => Math.min(Math.abs(x - IN_X), Math.abs(x - OUT_X)) < LANE + 0.2;
export const drainCovered = (x: number) => (x > LOT.x0 && x < LOT.x1 + 0.2) || Math.abs(x - WARUNG_X) < 3.2 || Math.abs(x - GORENGAN_X) < 1.8 || ((x % 7) + 7) % 7 < 1.1;
/** Tinggi tanah yang diinjak, sama dengan geometri di kampung.ts supaya kaki tidak tenggelam atau melayang. */
export function height(z: number, x = 99): number {
  if (z > 24.03 && z < 32.97) return Math.abs(x - ZEBRA_X) < 1.7 && ((z - 24.3) % 1.1 + 1.1) % 1.1 < 0.6 ? -0.048 : -0.06;
  if (Math.abs(z - 23.9) < 0.125 || Math.abs(z - 33.1) < 0.125) return z < 30 && driveway(x) ? 0.01 : 0.05;
  if (z > 36.3 && Math.abs(x - MASJID.x) < 3.93) { if (z > 37.53 && Math.abs(x - MASJID.x) < 3.53) return MASJID.floor; if (z > 37.03) return 0.21; if (Math.abs(x - MASJID.x) < 1.3) return z > 36.88 ? 0.11 : 0.08; }
  if (z > GARASI.z0 && z < GARASI.z1 && x > GARASI.x0 && x < GARASI.x1) return 0.07;
  if (z > YARD.z0 && x > YARD.x0 && x < YARD.x1) return 0.076;
  if (z > 20.3) return z > DRAIN.z0 && z < DRAIN.z1 && Math.abs(x) < 60 ? (drainCovered(x) ? 0.045 : DRAIN.y) : 0.02;
  if (terraces.some((t) => x > t.x0 && x < t.x1 && z > t.z0 && z < t.z1)) return 0.14;
  if (PLOTS.some((p) => Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2)) return 0.05;
  return BEDS.find((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)?.h ?? 0;
}
/** Halaman Rumah Juragan, dari pelat selokan sampai dinding depannya. Satu-satunya tempat di seberang jalan yang bisa dimasuki melewati trotoar. */
export const YARD = { x0: -10.4, x1: -3.8, z0: 36.3, z1: 41.5 };
/** Musala: titik tengah bangunan, ruang salat di dalam dinding, dan lebar lubang pintunya. Lantainya 0,41 m dari tanah. */
export const MASJID = { x: -16.5, z: 42.2, in: 3.12, front: 38.86, door: 0.66, floor: 0.41 };
/** Parkiran mobil juragan di samping rumahnya. */
export const GARASI = { x0: 0.25, x1: 3.55, z0: 36.3, z1: 42.7 };
/** Di trotoar depan Rumah Juragan. */
export const HOME = { x: -7.5, z: 35.4 };
export const START = { x: -7.2, z: 14.4 };
export const BOUNDS = { x0: -39, x1: 39, z0: -28.2, z1: 36.2 };
