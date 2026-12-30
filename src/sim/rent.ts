import economy from '../data/economy.json';
import facilities from '../data/facilities.json';
import { LOCATIONS } from './expansion';
import type { Door, FacilityId } from './types';

/** Harga bulanan = (luas x tarif per m2) + total nilai fasilitas. */
export function fairMonthly(area: number, owned: readonly FacilityId[], rate = economy.ratePerM2): number {
  return area * rate + owned.reduce((sum, id) => sum + facilities[id].rent, 0);
}

export const isFurniture = (f: FacilityId) => facilities[f].kind === 'perabot';
export const furnitureOf = (door: Door) => door.facilities.filter(isFurniture);
/** Perabot yang membuat kamar disebut lengkap. */
export const FULL_SET = economy.fullSet as FacilityId[];
export const isFull = (door: Door) => FULL_SET.every((f) => door.facilities.includes(f));
/** Tambahan harga kalau disewa bersama perabot. Isi lengkap lebih mahal lagi. */
export const surcharge = (door: Door) => furnitureOf(door).reduce((sum, f) => sum + facilities[f].rent, 0) + (isFull(door) ? economy.fullSetBonus : 0);

/** Harga wajar kosongan, dengan tarif sesuai lokasinya. */
export const fairOf = (door: Door) => fairMonthly(door.area, door.facilities.filter((f) => !isFurniture(f)), LOCATIONS[door.loc].rate);

/** Total sewa = harga bulanan x tenor, tanpa diskon. */
export function leaseTotal(monthly: number, tenor: number): number {
  if (!economy.tenors.includes(tenor)) throw new Error(`Tenor tidak dikenal: ${tenor}`);
  return monthly * tenor;
}

export function roundPrice(value: number): number {
  return Math.round(value / 5000) * 5000;
}

/** Harga pasang kosongan, atau dengan tambahan perabot. */
export function askingPrice(door: Door, furnished = false): number {
  return roundPrice(fairOf(door) * door.priceFactor) + (furnished ? surcharge(door) : 0);
}

/** Peluang kabur per malam = (100 - kejujuran) x 0,01% x bulan menunggak, mulai hari ke-31. */
export function escapeChance(honesty: number, monthsBehind: number, daysLate: number): number {
  return daysLate < 31 ? 0 : (100 - honesty) * 0.0001 * monthsBehind;
}
