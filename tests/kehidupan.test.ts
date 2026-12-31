import { describe, expect, it } from 'vitest';
import { BENCHES, BINS, FIELD, POS, RACKS, TAP } from '../src/world/layout';
import * as bakso from '../src/sim/bakso';
import * as sim from '../src/sim/sim';
import { PAIRS, shiftAt } from '../src/world/jaga';
import { Life, WET, ofKontrakan, onLane, type Now, type World } from '../src/world/life';
import { BLOCKS, Grid } from '../src/world/nav';
import { HIDES, HOPS, POST } from '../src/world/play';

const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
const box = (x: number, z: number, w: number, d: number) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
const plants = [[-14.1, 14.5], [-4.5, 10.75], [-4.5, -1.4], [-1.75, -1.4], [-1.35, 17.2], [1.35, 17.2], [-13.9, 1.7], [1.5, 14.8]].map(([x, z]) => ({ species: 'pot0', x, z, y: 0, size: 0.9 })).concat([[-4.6, 20.86], [5.3, 20.86], [16.2, 20.86]].map(([x, z]) => ({ species: 'bugenvil', x, z, y: 0.2, size: 0.7 })), [[-3.4, 36.65], [-4.1, 36.7], [-10.9, 36.65]].map(([x, z]) => ({ species: 'pot3', x, z, y: 0, size: 0.8 })));
plants.push(...[[-14, 36], [-10.5, 36], [-3, 36], [1.2, 36], [23, 22], [27, 22]].map(([x, z]) => ({ species: 'pot0', x, z, y: 0, size: 0.9 })));
/** Dunia kecil dengan benda padat yang sama tempatnya dengan di permainan. */
function world(): World {
  const solid = [...BLOCKS.filter((b) => b.z0 < 19.7 && b.x1 < 15 && b.x0 > -22 && b.x0 !== -8 && b.z0 !== 15.2), ...[-2.1, 2.1].flatMap((x) => [-1.85, 1.85].map((z) => box(POS.x + x, POS.z + z, 0.2, 0.2))), box(POS.x, POS.z, 2.2, 0.9), box(POS.x, POS.z - 1, 2.2, 0.35), box(POS.x, POS.z + 1, 2.2, 0.35), box(POS.x, POS.z - 1.95, 4, 0.08), ...plants.map((p) => box(p.x, p.z, 0.34, 0.34)), ...BINS.map((b) => box(b.x, b.z, 0.6, 0.6)), ...RACKS.map((r) => box(r.x, r.z, 0.92, 0.24)), box(TAP.x, TAP.z, 0.3, 0.2), ...BENCHES.map((b) => box(b.x, b.z, 2.1, 0.3))];
  return {
    solid: () => solid,
    free: (x, z, r) => !solid.some((c) => x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r),
    push: (p) => { for (const c of solid) { const nx = Math.min(c.x1, Math.max(c.x0, p.x)), nz = Math.min(c.z1, Math.max(c.z0, p.z)), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz); if (d < 0.2 && d > 1e-5) { p.x = nx + (dx / d) * 0.2; p.z = nz + (dz / d) * 0.2; } } },
    height: () => 0, length: () => 1.5, spout: { x: -0.13, y: 0.75, z: 0.62 }, touch: [0.08, 0.5],
    tips: Array.from({ length: 30 }, (_, i) => { const t = i / 30, k = t < 0.5 ? Math.max(0, (t - 0.08) / 0.42) : 1 - (t - 0.5) / 0.5; return { x: 0, y: 0.1, z: 0.55 + k * 0.42 }; }),
  };
}
const now = (hour: number, more: Partial<Now> = {}): Now => ({ hour, day: 3, rain: 0, player: { x: 30, z: 35 }, others: [], traffic: [], ...more });
const make = (seed = 5) => new Life(world(), plants, seeded(seed));
/** Jalankan `seconds` detik dengan jam yang tetap. */
function live(life: Life, seconds: number, at: Now, each: (t: number) => void = () => {}) { for (let t = 0; t < seconds; t += 1 / 30) { life.update(1 / 30, at); each(t); } }

describe('menyiram tanaman', () => {
  it('air hanya keluar saat menghadap tanaman kering, dan beberapa tanaman disiram sampai lembap', () => {
    const life = make(); for (const p of life.plants) p.moist = 0.1;
    const wet = new Set<string>(); let drops = 0;
    live(life, 240, now(9), () => {
      for (const f of life.fx) if (f.kind === 'air' && f.plant) {
        drops++; wet.add(f.plant.id);
        const a = life.agents.find((x) => x.act === 'siram' && x.target === f.plant)!;
        expect(a, f.plant.id).toBeTruthy(); expect(a.tool).toBe('gembor');
        const off = Math.atan2(f.plant.x - a.x, f.plant.z - a.z) - a.rot; expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.25);
        expect(Math.hypot(f.tx - f.plant.x, f.tz - f.plant.z)).toBeLessThan(f.plant.stem + 0.2);
      }
      for (const a of life.agents) if (a.act === 'siram') expect(a.target?.kind).toBe('tanaman');
    });
    expect(drops).toBeGreaterThan(200); expect(wet.size).toBeGreaterThan(4);
    for (const id of wet) expect(life.plants.find((p) => p.id === id)!.moist).toBeGreaterThan(0.45);
    expect(Math.max(...life.plants.map((p) => p.moist))).toBeLessThanOrEqual(WET + 0.03);
  });
  it('tanaman yang sudah lembap dibiarkan, dan hujan membatalkan penyiraman', () => {
    const calm = make(); for (const p of calm.plants) p.moist = 0.9;
    live(calm, 60, now(9), () => expect(calm.fx.some((f) => f.plant)).toBe(false));
    const rainy = make(); for (const p of rainy.plants) p.moist = 0.1;
    live(rainy, 60, now(9, { rain: 0.5 }), () => expect(rainy.fx.some((f) => f.plant)).toBe(false));
    expect(Math.min(...rainy.plants.map((p) => p.moist))).toBeGreaterThan(0.5);
  });
});

describe('menyapu', () => {
  it('sampah bergerak ke tumpukan, masuk pengki, lalu tong, dan areanya jadi bersih', () => {
    const life = make(9), before = life.areas.map((_, i) => life.clean(i)), full = life.bins.map((b) => b.fill), swept = new Set<number>(); let dust = 0;
    live(life, 330, now(9), () => { dust += life.fx.filter((f) => f.kind === 'debu').length; for (const a of life.agents) if (a.act === 'sapu') { expect(a.tool).toBe('sapu'); expect(a.target?.kind ?? 'area').toBe('area'); } life.areas.forEach((_, i) => { if (life.clean(i) > before[i] + 0.25) swept.add(i); }); });
    expect(dust).toBeGreaterThan(50); expect(swept.size).toBeGreaterThan(1);
    expect(life.bins.some((b, i) => b.fill > full[i])).toBe(true);
    expect(life.reports.some((r) => r.activity === 'sapu' && r.ok)).toBe(true);
  });
  it('area yang bersih tidak disapu lagi', () => {
    const life = make(); live(life, 40, now(12.5)); for (const l of life.litter) l.on = false;
    live(life, 60, now(9), () => expect(life.agents.some((a) => a.act === 'sapu')).toBe(false));
  });
});

describe('permainan anak', () => {
  for (const day of [3, 4, 5, 6, 7]) it(`hari ${day}: permainannya selesai dengan sebab yang jelas dan di luar jalur kendaraan`, () => {
    const life = make(day * 31), at = now(15, { day }), games = new Set<string>(); let chase = 0, frames = 0;
    live(life, 260, at, () => {
      const { play } = life; if (play.game) games.add(play.game);
      if (play.game === 'bola') { frames++; chase += life.kids.filter((k) => k.step === 'kejar').length; }
      if (play.phase !== 'pulang' && play.phase !== 'datang') for (const k of life.kids) expect(onLane(k.x, k.z) && play.game !== 'bola', `${play.game} ${k.name} ${k.step} ${k.x.toFixed(1)},${k.z.toFixed(1)}`).toBe(false);
    });
    expect(life.play.history.length).toBeGreaterThan(1); expect(games.size).toBeGreaterThan(1);
    for (const h of life.play.history) expect(h.why.length).toBeGreaterThan(5);
    if (frames) expect(chase / frames).toBeLessThan(3.2);
  });
  it('pulang saat hujan atau menjelang magrib, dan tidak bermain malam hari', () => {
    for (const next of [now(15.2, { rain: 0.5 }), now(18.2)]) { const life = make(); live(life, 20, now(15)); expect(life.kids.every((k) => k.shown)).toBe(true); live(life, 95, next); expect(life.kids.some((k) => k.shown)).toBe(false); }
    const night = make(); live(night, 30, now(22.5)); expect(night.agents.some((a) => a.shown && a.job !== 'ronda')).toBe(false);
  });
  it('jam yang melompat balik ke sore membuat anak-anak main lagi', () => { const life = make(), near = { player: { x: -5, z: -8 } }; live(life, 20, now(15, near)); live(life, 3, now(22, near)); expect(life.play.phase).toBe('pulang'); live(life, 40, now(15, near)); expect(life.play.busy && life.play.phase !== 'pulang').toBe(true); });
  it('tempat sembunyi, tiang hitung, dan kotak engklek tidak di jalur kendaraan', () => { for (const p of [...HIDES, ...HOPS, POST, { x: FIELD.x0, z: FIELD.z0 }, { x: FIELD.x1, z: FIELD.z1 }]) expect(onLane(p.x, p.z)).toBe(false); });
});

describe('siklus kegiatan', () => {
  it('jalan memutari benda kecil, menyeberang di zebra, dan menolak tempat tertutup', () => {
    const g = new Grid(), wall = box(0, 10, 4, 0.4); g.fill([wall, box(-6, 5, 0.4, 3), box(-3, 5, 0.4, 3), box(-4.5, 3.5, 3.4, 0.4), box(-4.5, 6.5, 3.4, 0.4)]);
    const way = [{ x: 0, z: 8 }, ...g.path({ x: 0, z: 8 }, { x: 0, z: 12 })!];
    for (let i = 1; i < way.length; i++) for (let k = 0; k <= 20; k++) { const x = way[i - 1].x + ((way[i].x - way[i - 1].x) * k) / 20, z = way[i - 1].z + ((way[i].z - way[i - 1].z) * k) / 20; expect(x > wall.x0 && x < wall.x1 && z > wall.z0 && z < wall.z1).toBe(false); }
    expect(g.path({ x: 0, z: 8 }, { x: -4.5, z: 5 })).toBeNull(); expect(g.path({ x: -10, z: 22.7 }, { x: -10, z: 34.5 })!.length).toBeGreaterThan(1);
  });
  it('pesanan benda dilepas setelah selesai, dan satu tanaman tidak dipakai dua orang', () => {
    const life = make(3); live(life, 200, now(8), () => { for (const s of life.smart) expect(s.by.size).toBeLessThanOrEqual(s.room); });
    live(life, 100, now(12)); live(life, 60, now(23));
    for (const s of life.smart) expect(s.by.size, s.id).toBe(0); expect(life.pans.size).toBe(0); expect(life.filling).toBe(false);
  });
  it('keadaan dunia bertahan di simpanan, dan simpanan lama atau rusak tetap aman', () => {
    const a = make(1); live(a, 30, now(9)); const s = JSON.parse(JSON.stringify(a.save())), b = make(2); b.restore(s);
    expect(b.save()).toEqual(s); b.restore(undefined); b.restore({ moist: [1], dust: [], dirt: [], bins: [] }); expect(b.save()).toEqual(s);
  });
});

describe('aturan lingkungan', () => {
  const tenants = [{ id: 1, name: 'Sari', female: true }, { id: 2, name: 'Joko', female: false }];
  it('anak-anak hanya main Senin sampai Jumat jam 15.00 sampai 18.00, lalu pulang', () => {
    const out = (day: number, hour: number) => { const life = make(); live(life, 25, now(hour, { day })); return life.kids.some((k) => k.shown); };
    for (const day of [3, 4, 5, 6, 7]) { expect(out(day, 15.1), `hari ${day}`).toBe(true); expect(out(day, 14.8)).toBe(false); expect(out(day, 18.1)).toBe(false); }
    for (const day of [1, 2, 8, 9]) for (const hour of [9, 16]) expect(out(day, hour), `libur ${day}`).toBe(false);
    const life = make(); live(life, 60, now(17.5)); live(life, 0.2, now(18.01)); expect(['pulang', 'sepi']).toContain(life.play.phase); expect(life.play.game && life.play.phase === 'main').toBeFalsy();
  });
  it('warga beraktivitas hanya dari 08.00 sampai 19.00', () => {
    const work = (hour: number) => { const life = make(); live(life, 40, now(hour)); return life.agents.some((a) => a.shown && !a.child && a.job !== 'ronda'); };
    for (const h of [5, 7.9, 19.1, 21, 2]) expect(work(h), `jam ${h}`).toBe(false);
    for (const h of [9, 13, 17]) expect(work(h), `jam ${h}`).toBe(true);
  });
  it('tanaman kontrakan hanya disiram penyewa, dan warga hanya mengurus tanamannya sendiri', () => {
    const life = make(4); for (const p of life.plants) p.moist = 0.1; let own = 0, theirs = 0;
    const each = () => { for (const f of life.fx) if (f.kind === 'air' && f.plant) { const a = life.agents.find((x) => x.act === 'siram' && x.target === f.plant)!; if (ofKontrakan(f.plant)) { expect(a.job).toBe('penyewa'); own++; } else { expect(a.job).not.toBe('penyewa'); theirs++; } } };
    live(life, 200, now(8.4, { tenants }), each); live(life, 100, now(9, { tenants }), each);
    expect(own).toBeGreaterThan(50); expect(theirs).toBeGreaterThan(50);
    const empty = make(4); for (const p of empty.plants) p.moist = 0.1; live(empty, 60, now(8.4), () => { for (const f of empty.fx) if (f.plant) expect(ofKontrakan(f.plant)).toBe(false); });
  });
});

describe('ronda malam', () => {
  const at = (hour: number) => now(hour, { player: { x: -10, z: 5 } }), crew = (l: Life) => l.agents.filter((a) => a.job === 'ronda');
  it('datang berjalan kaki, tiga pasang bergantian keliling tiap dua jam, lalu pulang jam 04.30', () => {
    for (const seed of [6, 21, 77]) {
      const life = make(seed), seen = new Map<string, { x: number; z: number }>(), acts = new Set<string>(); let jump = 0, knocks = 0, empty = 0, frames = 0, cups = 0;
      /** Detik tiap orang berkeliling jauh dari pos sambil membawa alat, per giliran. */
      const out: Record<string, number>[] = [{}, {}, {}, {}];
      const run = (from: number, to: number) => { for (let h = from; h < to; h += 1 / 30 / 25) { const t = at(h % 24); life.update(1 / 30, t); knocks += life.knocks.length;
        const on = crew(life).filter((a) => a.shown); if (h > 21.5 && h < 28.4) { frames++; if (on.filter((a) => a.seat !== undefined).length < 2) empty++; expect(on.filter((a) => a.left === 'kentongan').length).toBe(1); expect(on.filter((a) => a.tool === 'senter').length).toBe(1); }
        cups += life.cups.filter((c) => c.held).length; expect(life.cups.filter((c) => c.held).length).toBe(on.filter((a) => a.tool === 'gelas').length);
        for (const a of crew(life)) { const p = seen.get(a.name); if (!a.shown) { seen.delete(a.name); continue; } acts.add(a.act); if (p) jump = Math.max(jump, Math.hypot(a.x - p.x, a.z - p.z)); else expect(Math.hypot(a.x + 10, a.z - 5)).toBeGreaterThan(15); seen.set(a.name, { x: a.x, z: a.z }); if (h < 28.5 && (a.left === 'kentongan' || a.tool === 'senter') && Math.hypot(a.x - POS.x, a.z - POS.z) > 7) { const o = out[shiftAt(h % 24)]; o[a.name] = (o[a.name] ?? 0) + 1 / 30; } }
      } };
      run(19.8, 19.99); expect(crew(life).some((a) => a.shown)).toBe(false);
      run(19.99, 28.49); expect(crew(life).every((a) => a.shown)).toBe(true);
      out.forEach((o, k) => { for (const n of PAIRS[k % 3]) expect(o[n] ?? 0, `giliran ${k} ${n} ${JSON.stringify(out)}`).toBeGreaterThan(8); });
      expect(jump).toBeLessThan(0.12); expect(knocks).toBeGreaterThan(5); expect(cups).toBeGreaterThan(100); expect(empty / frames).toBeLessThan(0.35);
      for (const act of ['duduk', 'ngopi', 'jalan', 'patroli', 'senter', 'sorot', 'kentong', 'pukul']) expect([...acts], act).toContain(act);
      run(28.5, 32); expect(crew(life).some((a) => a.shown)).toBe(false); expect(jump).toBeLessThan(0.12);
    }
  });
});

describe('tukang bakso', () => {
  it('dialognya sampai bakso jadi, dan kas berkurang sesuai harga sekali saja', () => {
    for (const id of [0, 1] as const) {
      const s = sim.newGame(3), cash = s.cash, o = bakso.newOrder(id, 0), item = bakso.SELLERS[id].menu[0];
      const ask = bakso.choices(s, o).find((c) => c.id.startsWith('obrol'))!; expect(bakso.choose(s, o, ask.id)).toBe(false); expect(o.lines).toHaveLength(3);
      expect(bakso.choose(s, o, item.id)).toBe(false); expect(s.cash).toBe(cash); expect(bakso.choose(s, o, 'sedang')).toBe(true); expect(s.cash).toBe(cash - item.price);
      expect(bakso.choose(s, o, 'sedang')).toBe(false); expect(s.cash).toBe(cash - item.price);
    }
    const poor = sim.newGame(3); poor.cash = 0; const o = bakso.newOrder(0, 0); bakso.choose(poor, o, 'urat'); expect(o.step).toBe('pilih'); expect(poor.cash).toBe(0);
  });
});
