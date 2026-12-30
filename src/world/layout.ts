// Denah Kampung Melati mengikuti concept art: deret pintu di kiri Gang Utama,
// halaman bersama di tengah, area ekspansi di kiri belakang dan kanan, jalan raya di depan.
export const ROW = { back: -18, front: -13, top: 14 };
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
export const evidenceAt = (d: DoorSpot) => at(d, d.w / 2 - 0.5, d.style === 'susun' ? 2.7 : 2.4);

/** Bertambah saat kontrakan baru selesai dibangun. */
export const doorSpots: DoorSpot[] = [1, 2, 3].map((id) => ({ id, name: `K-0${id}`, fx: ROW.front, fz: ROW.top - ROOM_WIDTH * (id - 0.5), ry: Math.PI / 2, w: ROOM_WIDTH, y: 0, style: 'lama' }));

/** Lahan ekspansi, urutannya sama dengan designs.json. */
export interface Plot extends Front { x: number; z: number; w: number; d: number; /** Titik truk berhenti. */ road: [number, number][] }
const left = (z: number): Plot => ({ x: -15, z, w: 8, d: 8, fx: -13.6, fz: z, ry: Math.PI / 2, road: [[-8.9, z + 1]] });
const right = (z: number, d: number): Plot => ({ x: 14.7, z, w: 8.6, d, fx: 13, fz: z, ry: -Math.PI / 2, road: [[-8.7, -11.6], [8.9, -11.6], [9.2, z - 1]] });
export const PLOTS: Plot[] = [left(-4.2), left(-12.8), { x: 6, z: 15.4, w: 13, d: 7.2, fx: 6, fz: 14, ry: Math.PI, road: [[-8.2, 12.2], [-2.6, 12.2]] }, right(7.5, 8), right(-1.5, 8), right(-11, 9)];
export const UPPER = 3.06;
export const roomSide = (i: number, rooms: number) => (i - (rooms - 1) / 2) * ROOM_WIDTH;
export function spotsOn(plot: number, design: DesignId, rooms: number, doors: { id: number; name: string }[]): DoorSpot[] {
  const p = PLOTS[plot];
  return doors.map(({ id, name }, i) => { const c = at(p, roomSide(i % rooms, rooms), 0); return { id, name, fx: c.x, fz: c.z, ry: p.ry, w: ROOM_WIDTH, y: i >= rooms ? UPPER : 0, style: design }; });
}

/** Lantai yang lebih tinggi dari tanah: teras. */
export const terraces: { x0: number; x1: number; z0: number; z1: number }[] = [{ x0: ROW.front, x1: -11.15, z0: ROW.top - 3 * ROOM_WIDTH, z1: ROW.top }];
export const STREET = { z0: 24, z1: 33 };
/** Selokan terbuka di kaki tembok depan. Di gerbang, warung, dan tiap beberapa meter ada pelat penutup. */
export const DRAIN = { z0: 20.36, z1: 20.78, y: -0.09 };
export const drainCovered = (x: number) => Math.abs(x + 7.6) < 2.9 || (x > -19 && x < -12.6) || (x > 1.4 && x < 5) || ((x % 7) + 7) % 7 < 1.1;
/** Tinggi tanah yang diinjak, sama dengan geometri di kampung.ts supaya kaki tidak tenggelam atau melayang. */
export function height(z: number, x = 99): number {
  if (z > 24.03 && z < 32.97) return Math.abs(x + 7.6) < 1.7 && ((z - 24.3) % 1.1 + 1.1) % 1.1 < 0.6 ? -0.048 : -0.06;
  if (Math.abs(z - 23.9) < 0.125 || Math.abs(z - 33.1) < 0.125) return 0.05;
  if (z > 20.3) return z > DRAIN.z0 && z < DRAIN.z1 && Math.abs(x) < 60 ? (drainCovered(x) ? 0.045 : DRAIN.y) : 0.02;
  if (terraces.some((t) => x > t.x0 && x < t.x1 && z > t.z0 && z < t.z1)) return 0.14;
  if (Math.abs(x) < 20 && PLOTS.some((p) => Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2)) return 0.05;
  if (Math.abs(x - 1) < 5.3 && Math.abs(z + 2.5) < 6.75) return 0.03;
  return Math.abs(x - 1) < 4.5 && Math.abs(z - 8.4) < 2.3 ? 0.025 : Math.abs(x + 7.6) < 2.5 || Math.abs(x - 8) < 1.3 ? 0.02 : 0;
}
export const HOME = { x: -7.5, z: 35.4 };
export const START = { x: -6.4, z: 13.4 };
export const GATE_X = -7.6;
export const BOUNDS = { x0: -39, x1: 39, z0: -19.6, z1: 36.2 };
