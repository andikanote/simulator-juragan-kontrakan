import { describe, expect, it } from 'vitest';
import { renamed } from '../src/save';
import { OLD_ROW, PLOT_INFO, doorName } from '../src/sim/build';
import { newGame } from '../src/sim/sim';
import { BEDS, CARS, HOME, IN_X, LANE, LOT, OUT_X, PLOTS, ROW, STREET, at, doorSpots, height, knockAt, spotsOn } from '../src/world/layout';
import { BLOCKS, hits, route, via, type P } from '../src/world/nav';

const rect = (p: { x: number; z: number; w: number; d: number }) => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 });
const overlap = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>) => a.x0 < b.x1 - 0.01 && b.x0 < a.x1 - 0.01 && a.z0 < b.z1 - 0.01 && b.z0 < a.z1 - 0.01;
const all = [...doorSpots, ...PLOTS.slice(0, OLD_ROW).flatMap((_, i) => spotsOn(i, 'petak', PLOT_INFO[i].rooms, Array.from({ length: PLOT_INFO[i].rooms }, (_, k) => ({ id: 100 + i * 10 + k, name: '' }))))];

describe('denah', () => {
  it('dua blok berisi delapan kamar, berhadapan di kiri dan kanan', () => {
    const a = all.filter((d) => d.fx === ROW.front), b = all.filter((d) => d.fx !== ROW.front);
    expect([a.length, b.length]).toEqual([8, 8]);
    expect(at(a[0], 0, 1).x).toBeGreaterThan(a[0].fx); expect(at(b[0], 0, 1).x).toBeLessThan(b[0].fx);
  });
  it('lahan tidak saling tumpang tindih dan tidak memakan jalur kendaraan', () => {
    const plots = PLOTS.map(rect), lanes = [IN_X, OUT_X].map((x) => ({ x0: x - LANE, x1: x + LANE, z0: -26, z1: 20 }));
    plots.forEach((p, i) => {
      for (const q of [...plots.slice(i + 1), ...lanes, ...BEDS]) expect(overlap(p, q), `lahan ${i}`).toBe(false);
      expect(p.x0 > LOT.x0 && p.x1 < LOT.x1 && p.z0 > LOT.z0 && p.z1 < LOT.z1).toBe(true);
    });
    expect(CARS.x - 2.1).toBeGreaterThan(OUT_X + LANE);
  });
  it('lebar lahan cukup untuk jumlah kamarnya', () => PLOTS.forEach((p, i) => expect(p.d).toBe(PLOT_INFO[i].rooms * 4)));
  it('bisa dijangkau dari trotoar, dari rumah juragan, dan antar pintu tanpa menembus bangunan', () => {
    const goals: P[] = [...all.map(knockAt), ...PLOTS.map((p) => ({ x: p.road.at(-1)![0], z: p.road.at(-1)![1] })), { x: -40, z: 22.7 }, { x: 40, z: 22.7 }, { x: HOME.x, z: HOME.z }];
    for (const from of goals) for (const to of goals) {
      const way = [from, ...route(from, to)];
      for (let i = 1; i < way.length; i++) for (const b of BLOCKS) expect(hits(way[i - 1], way[i], b, 0), `${JSON.stringify(from)} ke ${JSON.stringify(to)} lewat ${JSON.stringify(way[i])}`).toBe(false);
    }
  });
  it('menyeberang jalan hanya di zebra cross', () => {
    const way = [{ x: 30, z: 22.7 }, ...route({ x: 30, z: 22.7 }, { x: 20, z: 34.5 })], cross = way.findIndex((p) => p.z > STREET.z1);
    expect(way[cross].x).toBeCloseTo(way[cross - 1].x);
  });
  it('teras lebih tinggi dari jalur, jalur rata', () => { expect(height(12, ROW.front + 1)).toBe(0.14); for (let z = -25; z < 19; z++) expect(height(z, IN_X)).toBe(0); });
});

describe('nama pintu', () => {
  it('mengikuti blok, dan simpanan lama ikut diganti sampai ke catatannya', () => {
    const s = newGame(5);
    s.doors[0].name = 'K-01'; s.doors[1].name = 'K-02'; s.doors[2].name = 'K-03';
    s.doors.push({ ...s.doors[0], id: 32, name: 'K-04' }, { ...s.doors[0], id: 201, loc: 'kampus', name: 'GK-01' });
    s.log.push({ ...s.log[0], text: 'Sewa Ani di K-04 habis, GK-01 kosong.' });
    const r = renamed(s);
    expect(r.doors.map((d) => d.name)).toEqual(['A-01', 'A-02', 'A-03', doorName(2, 1), 'GK-01']);
    expect(r.log.at(-1)!.text).toBe('Sewa Ani di A-07 habis, GK-01 kosong.');
    expect(renamed(r)).toBe(r);
  });
  it('orang yang mengikuti titik belok selalu sampai', () => {
    const goals: P[] = [...all.map(knockAt), { x: -40, z: 22.7 }, HOME];
    for (const from of goals) for (const to of goals) {
      const p = { ...from }; let n = 0;
      for (; n < 1500 && Math.hypot(to.x - p.x, to.z - p.z) > 0.25; n++) { const v = via(p, to), d = Math.hypot(v.x - p.x, v.z - p.z) || 1, k = Math.min(d, 0.12); p.x += ((v.x - p.x) / d) * k; p.z += ((v.z - p.z) / d) * k; }
      expect(n, `${JSON.stringify(from)} ke ${JSON.stringify(to)} berhenti di ${JSON.stringify(p)}`).toBeLessThan(1500);
    }
  });
});
