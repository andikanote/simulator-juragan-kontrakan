import data from '../data/designs.json';
import { rupiah } from './random';
import type { Build, DesignId, Door, FacilityId, GameState } from './types';

export interface Design { name: string; /** 1 paling sederhana, `TOP_TIER` paling atas. */ tier: number; floors: number; perDoor: number; days: number; facilities: FacilityId[]; about: string }
export const DESIGNS = data.designs as Record<DesignId, Design>;
/** Desain yang bisa dipilih pemain. Deret lama hanya ada sejak awal permainan. */
export const designIds = (Object.keys(DESIGNS) as DesignId[]).filter((id) => id !== 'lama');
export const TOP_TIER = Math.max(...designIds.map((id) => DESIGNS[id].tier));
export const PLOT_INFO = data.plots;
/** Tempat tiga pintu pertama, sudah berdiri sejak hari pertama. */
export const OLD_ROW = 6;
export const oldRow = (): Build => ({ plot: OLD_ROW, design: 'lama', start: 0, phase: 0, done: true, doors: [1, 2, 3] });
export const PHASES = data.phases;

export const doorCount = (plot: number, id: DesignId) => PLOT_INFO[plot].rooms * DESIGNS[id].floors;
export const buildCost = (plot: number, id: DesignId) => doorCount(plot, id) * DESIGNS[id].perDoor;
export const buildOn = (s: GameState, plot: number) => s.builds.find((b) => b.plot === plot);
export const activeBuild = (s: GameState) => s.builds.find((b) => !b.done);

/** Lama pengerjaan. Renovasi lebih cepat karena pondasi dan lantai bawahnya sudah ada. */
export const daysOf = (id: DesignId, renov = false) => (renov ? Math.round(DESIGNS[id].days * data.upgrade.speed) : DESIGNS[id].days);
export const buildDays = (b: Build) => daysOf(b.design, !!b.from);
/** Kemajuan 0-1. `now` adalah hari ditambah jam, jadi bangunan tumbuh sepanjang hari. */
export const progress = (b: Build, now: number) => (b.done ? 1 : Math.min(1, Math.max(0, (now - b.start) / buildDays(b))));
export const phaseAt = (p: number) => { const i = PHASES.findIndex((x) => p < x.until); return i < 0 ? PHASES.length - 1 : i; };

export function buildBlocker(s: GameState, plot: number, id: DesignId): string {
  if (buildOn(s, plot)) return 'Lahan ini sudah dipakai.';
  const now = activeBuild(s);
  if (now) return `Tukang masih mengerjakan ${PLOT_INFO[now.plot].name}. Tunggu sampai selesai.`;
  const cost = buildCost(plot, id);
  return s.cash < cost ? `Kas kurang ${rupiah(cost - s.cash)}.` : '';
}

/** Desain di atas tingkat bangunan ini, dari yang terdekat. Kosong kalau sudah di tingkat teratas. */
export const upgradesOf = (b: Build): DesignId[] => designIds.filter((id) => DESIGNS[id].tier > DESIGNS[b.design].tier);
/** Biaya naik tingkat: harga bangunan baru dipotong separuh nilai bangunan lama. */
export const upgradeCost = (b: Build, id: DesignId) => buildCost(b.plot, id) - buildCost(b.plot, b.design) * data.upgrade.credit;
export function upgradeBlocker(s: GameState, b: Build, id: DesignId): string {
  if (!b.done || !upgradesOf(b).includes(id)) return 'Bangunan ini tidak bisa dinaikkan ke desain itu.';
  const now = activeBuild(s), cost = upgradeCost(b, id);
  if (now) return `Tukang masih mengerjakan ${PLOT_INFO[now.plot].name}. Tunggu sampai selesai.`;
  return s.cash < cost ? `Kas kurang ${rupiah(cost - s.cash)}.` : '';
}

/** Nomor pintu mengikuti arah kendaraan: Blok A dari depan ke belakang, lalu Blok B dari belakang ke depan. A-14 ada tepat di atas A-04. */
export function doorName(plot: number, i: number): string {
  const p = PLOT_INFO[plot];
  return `${p.blok}-${String(p.first + (i % p.rooms) + (i >= p.rooms ? 10 : 0)).padStart(2, '0')}`;
}
/** Pintu untuk lantai bawah dulu, lalu lantai atas. Saat renovasi hanya lantai atas yang belum ada. */
export function newDoors(b: Build): Door[] {
  const had = b.doors.length;
  return Array.from({ length: doorCount(b.plot, b.design) - had }, (_, k) => k + had).map((i) => ({
    id: 11 + b.plot * 10 + i, loc: 'melati', name: doorName(b.plot, i), area: 20, facilities: [...DESIGNS[b.design].facilities],
    priceFactor: 1, lease: null, damage: null, dirty: false, lostToPrice: 0,
  }));
}
