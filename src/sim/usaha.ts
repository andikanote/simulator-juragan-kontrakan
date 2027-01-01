import data from '../data/businesses.json';
import { isWeekend } from './calendar';
import type { GameState, Shop, ShopId } from './types';

// Toko di seberang jalan yang bisa dibeli juragan. Hasil bersihnya masuk kas setiap ganti hari.
export interface Business { name: string; price: number; /** Reputasi paling sedikit supaya pemiliknya mau menjual. */ reputation: number; /** Omzet dan biaya rata-rata sehari. */ sales: number; costs: number; weekend: number; about: string }
export const SHOPS = data as Record<ShopId, Business>;
export const shopIds = Object.keys(SHOPS) as ShopId[];
export const shopOf = (s: GameState, id: ShopId): Shop | undefined => s.shops?.find((x) => x.id === id);

/** Alasan toko belum bisa dibeli, kosong kalau semua syarat terpenuhi. */
export function shopBlocker(s: GameState, id: ShopId): string {
  const b = SHOPS[id];
  if (shopOf(s, id)) return 'Sudah milik {juragan}.';
  if (s.reputation < b.reputation) return `Reputasi masih ${Math.floor(s.reputation)}, perlu ${b.reputation}.`;
  if (s.cash < b.price) return 'Kas belum cukup.';
  return '';
}
/** Rata-rata hasil bersih sebulan, sudah memperhitungkan akhir pekan. */
export const monthlyOf = (id: ShopId) => { const b = SHOPS[id]; return Math.round(((b.sales * (22 + 8 * b.weekend)) / 30 - b.costs) * 30 / 50000) * 50000; };
/** Hasil bersih satu hari. `luck` 0-1. Biaya tetap keluar walau tokonya sepi, jadi kadang rugi sedikit. */
export function dayProfit(id: ShopId, day: number, luck: number): number {
  const b = SHOPS[id];
  return Math.round((b.sales * (isWeekend(day) ? b.weekend : 1) * (0.72 + luck * 0.56) - b.costs) / 1000) * 1000;
}
