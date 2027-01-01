import { FIRST_YEAR } from './calendar';

// Jadwal salat Jakarta (WIB) dihitung dari posisi matahari dengan sudut yang dipakai Kemenag: Subuh 20 derajat, Isya 18 derajat, Ashar saat bayangan sepanjang bendanya.
export type Waktu = 'Subuh' | 'Dzuhur' | 'Ashar' | 'Maghrib' | 'Isya';
export interface Jadwal { name: Waktu; /** Jam desimal. */ hour: number; rakaat: number }
const LAT = -6.2, LON = 106.85, ZONE = 7, RAD = Math.PI / 180, /** Waktu pengaman 2 menit seperti di jadwal resmi. */ SAFE = 2 / 60;
const RAKAAT: Record<Waktu, number> = { Subuh: 2, Dzuhur: 4, Ashar: 4, Maghrib: 3, Isya: 4 };

/** Lima waktu salat di hari permainan ke-`day`. */
export function jadwal(day: number): Jadwal[] {
  // Hari sejak 1 Januari 2000 siang, lalu deklinasi dan perata waktu matahari.
  const d = Date.UTC(FIRST_YEAR, 0, 1) / 864e5 + Math.floor(day) - 1 - 10957, g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d, l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = (23.439 - 3.6e-7 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD / 15, decl = Math.asin(Math.sin(e) * Math.sin(l)), eqt = q / 15 - ra, noon = 12 + ZONE - LON / 15 - (((eqt + 12) % 24 + 24) % 24 - 12);
  /** Selisih jam dari tengah hari saat matahari setinggi `alt` derajat. */
  const arc = (alt: number) => Math.acos((Math.sin(alt * RAD) - Math.sin(LAT * RAD) * Math.sin(decl)) / (Math.cos(LAT * RAD) * Math.cos(decl))) / RAD / 15;
  const ashar = Math.atan(1 / (1 + Math.tan(Math.abs(LAT * RAD - decl)))) / RAD;
  const at: Record<Waktu, number> = { Subuh: noon - arc(-20), Dzuhur: noon + 1 / 60, Ashar: noon + arc(ashar), Maghrib: noon + arc(-0.833), Isya: noon + arc(-18) };
  return (Object.keys(at) as Waktu[]).map((name) => ({ name, hour: at[name] + SAFE, rakaat: RAKAAT[name] }));
}
/** Waktu salat berikutnya. Lewat Isya, hasilnya Subuh besok dengan jam di atas 24. */
export function berikutnya(day: number, hour: number): Jadwal {
  const next = jadwal(day).find((j) => j.hour > hour); if (next) return next;
  const subuh = jadwal(day + 1)[0]; return { ...subuh, hour: subuh.hour + 24 };
}
export const jamText = (hour: number) => { const m = Math.round(hour * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}.${String(m % 60).padStart(2, '0')}`; };
