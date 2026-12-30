import data from '../data/designs.json';
import { rupiah } from './random';
import type { Build, DesignId, Door, FacilityId, GameState } from './types';

export interface Design { name: string; floors: number; perDoor: number; days: number; facilities: FacilityId[]; about: string }
export const DESIGNS = data.designs as Record<DesignId, Design>;
export const designIds = Object.keys(DESIGNS) as DesignId[];
export const PLOT_INFO = data.plots;
export const PHASES = data.phases;

export const doorCount = (plot: number, id: DesignId) => PLOT_INFO[plot].rooms * DESIGNS[id].floors;
export const buildCost = (plot: number, id: DesignId) => doorCount(plot, id) * DESIGNS[id].perDoor;
export const buildOn = (s: GameState, plot: number) => s.builds.find((b) => b.plot === plot);
export const activeBuild = (s: GameState) => s.builds.find((b) => !b.done);

/** Kemajuan 0-1. `now` adalah hari ditambah jam, jadi bangunan tumbuh sepanjang hari. */
export const progress = (b: Build, now: number) => (b.done ? 1 : Math.min(1, Math.max(0, (now - b.start) / DESIGNS[b.design].days)));
export const phaseAt = (p: number) => { const i = PHASES.findIndex((x) => p < x.until); return i < 0 ? PHASES.length - 1 : i; };

export function buildBlocker(s: GameState, plot: number, id: DesignId): string {
  if (buildOn(s, plot)) return 'Lahan ini sudah dipakai.';
  const now = activeBuild(s);
  if (now) return `Tukang masih mengerjakan ${PLOT_INFO[now.plot].name}. Tunggu sampai selesai.`;
  const cost = buildCost(plot, id);
  return s.cash < cost ? `Kas kurang ${rupiah(cost - s.cash)}.` : '';
}

/** Pintu untuk lantai bawah dulu, lalu lantai atas. */
export function newDoors(s: GameState, b: Build): Door[] {
  const count = s.doors.filter((d) => d.loc === 'melati').length;
  return Array.from({ length: doorCount(b.plot, b.design) }, (_, i) => ({
    id: 11 + b.plot * 10 + i, loc: 'melati', name: `K-${String(count + i + 1).padStart(2, '0')}`, area: 20, facilities: [...DESIGNS[b.design].facilities],
    priceFactor: 1, lease: null, damage: null, dirty: false, lostToPrice: 0,
  }));
}
