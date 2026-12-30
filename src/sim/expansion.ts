import economy from '../data/economy.json';
import data from '../data/locations.json';
import type { Door, FacilityId, GameState, LocationId, TenantType } from './types';

export interface Location {
  name: string; kota: string; area: string; lat: number; lon: number; rate: number; price: number; reputation: number;
  /** Lama perjalanan sekali jalan dari Kampung Melati, dalam jam. */
  travel: number; types: TenantType[]; about: string; code?: string; first?: number; doors: [number, FacilityId[]][];
}
export const LOCATIONS = data as unknown as Record<LocationId, Location>;
export const locationIds = Object.keys(LOCATIONS) as LocationId[];
export type PayWay = 'lunas' | 'cicil';

export const owns = (s: GameState, id: LocationId) => s.doors.some((d) => d.loc === id);
export const ownedIds = (s: GameState) => locationIds.filter((id) => owns(s, id));

/** Bayar lunas, atau uang muka lalu cicilan tetap tiap akhir bulan. */
export function terms(id: LocationId) {
  const { price } = LOCATIONS[id], { down, months, markup } = economy.installment, dp = price * down;
  const monthly = Math.ceil(((price - dp) * (1 + markup)) / months / 5000) * 5000;
  return { price, down: dp, months, monthly, total: dp + monthly * months };
}
export const upfront = (id: LocationId, way: PayWay) => (way === 'lunas' ? terms(id).price : terms(id).down);

/** Alasan lokasi belum bisa dibeli, kosong kalau semua syarat terpenuhi. */
export function buyBlocker(s: GameState, id: LocationId, way: PayWay): string {
  const l = LOCATIONS[id];
  if (owns(s, id)) return 'Sudah milik {juragan}.';
  if (s.reputation < l.reputation) return `Reputasi masih ${Math.floor(s.reputation)}, perlu ${l.reputation}.`;
  if (way === 'cicil' && s.mortgage) return 'Selesaikan dulu cicilan yang berjalan.';
  if (s.cash < upfront(id, way)) return 'Kas belum cukup.';
  return '';
}

export const makeDoors = (id: LocationId): Door[] => LOCATIONS[id].doors.map(([area, facilities], i) => ({
  id: LOCATIONS[id].first! + i, loc: id, name: `${LOCATIONS[id].code}-${String(i + 1).padStart(2, '0')}`, area, facilities: [...facilities],
  priceFactor: 1, lease: null, damage: null, dirty: false, lostToPrice: 0,
}));

/** Kunjungan makan waktu pulang pergi. Paling malam sampai jam 21.00, dan tidak sebelum jam 6.00. */
export const canTravel = (s: GameState, id: LocationId) => s.hour >= 6 && s.hour + LOCATIONS[id].travel <= 21;
