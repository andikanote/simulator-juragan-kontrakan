import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import tenantData from '../src/data/tenants.json';
import { OLD_ROW, PLOT_INFO } from '../src/sim/build';
import { fillRooms, isHome, newGame } from '../src/sim/sim';
import { doorWay, legs, rideOf, slotAt, type Ride } from '../src/world/commute';
import { Greetings, lines, salam, type Talker } from '../src/world/greet';
import { BEDS, BIKES, CARS, IN_X, OUT_X, PLOTS, POS, height, spotsOn } from '../src/world/layout';
import { CHATS, rush, stroll } from '../src/world/crowd';
import { BLOCKS, hits } from '../src/world/nav';
import type { Ambient } from '../src/world/audio';
import { Ronda, TALKS, clipOf, voiced } from '../src/world/ronda';
import { Track } from '../src/world/track';
import { lengthOf, sounds } from '../src/world/voice';

const SIZE = { motor: [0.95, 0.31], mobil: [1.95, 0.9] } as const;
const all = (['motor', 'mobil'] as Ride[]).flatMap((kind) => Array.from({ length: kind === 'motor' ? BIKES.n : CARS.n }, (_, slot) => [true, false].map((out) => ({ kind, slot, out, track: new Track(legs(kind, slot, out)) }))).flat());
const walk = (t: Track) => Array.from({ length: Math.floor(t.length / 0.2) + 1 }, (_, i) => t.at(i * 0.2));

describe('kendaraan penyewa', () => {
  it('lintasannya menyambung, berakhir di petaknya, dan tidak meloncat', () => {
    for (const { kind, slot, out, track } of all) {
      const p = walk(track), home = slotAt(kind, slot), end = track.at(out ? 0 : track.length), name = `${kind} ${slot} ${out ? 'keluar' : 'masuk'}`;
      expect(Math.hypot(end.x - home.x, end.z - home.z), name).toBeLessThan(0.25);
      // Hidungnya menghadap barat di petak, sama dengan saat diparkir.
      expect(Math.cos(end.dir), name).toBeLessThan(-0.95);
      for (let i = 1; i < p.length; i++) expect(Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z), `${name} di ${i}`).toBeLessThan(0.35);
    }
  });
  it('selalu searah panah: masuk di kiri ke utara, di belakang ke timur, keluar di kanan ke selatan', () => {
    for (const { out, track } of all) for (const p of walk(track)) {
      if (p.back || p.z > 19 || p.z < -26) continue;
      if (Math.abs(p.x - IN_X) < 1.6 && p.z < 11 && p.z > -20) { expect(out).toBe(false); expect(Math.sin(p.dir)).toBeGreaterThan(0.7); }
      if (Math.abs(p.x - OUT_X) < 0.5 && p.z < 18 && p.z > -20) expect(Math.sin(p.dir)).toBeLessThan(-0.7);
      if (p.z < -23.9 && p.x > -7 && p.x < 7) expect(Math.cos(p.dir)).toBeGreaterThan(0.7);
    }
  });
  it('badannya tidak menyentuh lahan, taman, pos ronda, atau tembok depan', () => {
    const block = [...PLOTS.map((p) => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 })), ...BEDS, { x0: POS.x - 2.3, x1: POS.x + 2.3, z0: 15.2, z1: 19.6 }, { x0: -30, x1: IN_X - 2.45, z0: 19.6, z1: 21.5 }, { x0: IN_X + 2.45, x1: OUT_X - 2.45, z0: 19.6, z1: 21.5 }, { x0: OUT_X + 2.45, x1: 60, z0: 19.6, z1: 21.5 }];
    for (const { kind, slot, out, track } of all) for (const p of walk(track)) for (const a of [-1, 0, 1]) for (const b of [-1, 1]) {
      const [l, w] = SIZE[kind], x = p.x + Math.cos(p.dir) * a * l + Math.sin(p.dir) * b * w, z = p.z - Math.sin(p.dir) * a * l + Math.cos(p.dir) * b * w;
      const hit = block.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
      expect(hit, `${kind} ${slot} ${out ? 'keluar' : 'masuk'} di ${x.toFixed(1)},${z.toFixed(1)}`).toBeUndefined();
    }
  });
  it('kendaraan tergantung penyewanya dan tidak berubah-ubah, dan semua cara dipakai', () => {
    const seen = new Set<string>();
    for (const name of tenantData.names) for (const type of Object.keys(tenantData.types) as (keyof typeof tenantData.types)[]) { const r = rideOf(name, type as never); expect(rideOf(name, type as never)).toBe(r); seen.add(String(r)); if (type === 'mahasiswa' || type === 'pabrik') expect(r).not.toBe('mobil'); }
    expect([...seen].sort()).toEqual(['mobil', 'motor', 'null']);
  });
  it('penghuni lantai atas turun lewat tangga sampai ke tanah', () => {
    PLOTS.forEach((_, i) => { for (const d of spotsOn(i, 'griya', PLOT_INFO[i].rooms, Array.from({ length: PLOT_INFO[i].rooms * 2 }, (_, k) => ({ id: k + 1, name: '' })))) {
      const way = doorWay(d), last = way.at(-1)!;
      expect(way[0][2] ?? 0).toBeCloseTo(d.y ? 3.18 : 0); expect(last[2]).toBeUndefined(); expect(height(last[1], last[0])).toBeLessThan(0.15);
    } });
    expect(PLOT_INFO[OLD_ROW].rooms).toBe(3);
  });
  it('berangkat dan pulang bergantian, dan semua ada di rumah mulai jam 16', () => {
    const s = newGame(4); fillRooms(s);
    const leave = new Set<number>(), count = (h: number) => { s.hour = h; return s.doors.filter((d) => isHome(s, d)).length; };
    for (let day = 1; day < 12; day++) { s.day = day; expect(count(5.9)).toBe(3); expect(count(16)).toBe(3); for (const d of s.doors) for (let h = 6; h < 12; h += 0.1) { s.hour = h; if (!isHome(s, d)) { leave.add(Math.round(h * 10)); break; } } }
    expect(leave.size).toBeGreaterThan(1);
  });
});

describe('sapaan', () => {
  const talker = (id: number, name: string, x: number, mood: Talker['mood'] = 'santai'): Talker & { faced: number } => { const t = { id, name, x, y: 0, z: 0, mood, faced: 0, face: () => { t.faced++; } }; return t; };
  it('salamnya sesuai jam, dan yang lewat menyapa lebih dulu', () => {
    expect([5, 12, 16, 20, 2].map(salam)).toEqual(['Pagi', 'Siang', 'Sore', 'Malam', 'Malam']);
    expect(lines({ name: 'Dewi', mood: 'pergi' }, { name: 'Agus' }, 7, 0)).toEqual(['Pagi, Agus!', 'Eh, Dewi. Mau berangkat?']);
    const g = new Greetings(), a = talker(1, 'Agus', 0), b = talker(2, 'Dewi', 2, 'pulang');
    g.update(0.3, 17, [a, b]);
    expect(g.shown.map((x) => [x.id, x.text])).toEqual([[2, 'Sore, Agus!']]);
    for (let i = 0; i < 4; i++) g.update(0.3, 17, [a, b]);
    expect(g.shown.map((x) => x.id)).toEqual([2, 1]); expect([a.faced, b.faced]).toEqual([1, 1]);
  });
  it('tidak menyapa yang jauh, dan tidak mengulang ke orang yang sama', () => {
    const g = new Greetings(), a = talker(1, 'Agus', 0), b = talker(2, 'Dewi', 9);
    g.update(0.3, 9, [a, b]); expect(g.count).toBe(0);
    b.x = 1; for (let i = 0; i < 60; i++) g.update(0.3, 9, [a, b]); expect(g.count).toBe(1);
    for (let i = 0; i < 160; i++) g.update(0.3, 9, [a, b]); expect(g.count).toBe(2);
  });
});

describe('suara ronda', () => {
  const orang = (...who: string[]) => who.map((w, i) => ({ who: w as never, x: i, y: 0, z: 0 }));
  const dengar = (seconds: number, post: ReturnType<typeof orang>, patrol: ReturnType<typeof orang>, owner = 'Andika') => {
    const said: { at: number; name: string }[] = [], greet = new Greetings(), ronda = new Ronda();
    let t = 0;
    const sound = { load: () => {}, line: (name: string) => said.push({ at: t, name }), kentong: () => {} } as unknown as Ambient;
    for (; t < seconds; t += 0.1) { greet.update(0.1, 22, []); ronda.update(0.1, post, patrol, sound, greet, owner); }
    return said;
  };
  it('rekaman dan angka lamanya cocok, dan pembicaranya memang ada di tempat itu', () => {
    for (const [tempat, siapa] of [['pos', ['dina', 'udin', 'rini', 'tomo']], ['keliling', ['jali', 'ipul']]] as const) for (const t of TALKS[tempat]) t.lines.forEach((l, i) => {
      expect(existsSync(`public/suara/${clipOf(t, i)}.mp3`), clipOf(t, i)).toBe(!!l.sec); expect(siapa).toContain(l.who); if (l.sec) expect(l.sec).toBeGreaterThan(0.4); expect(!!t.nama && !l.sec).toBe(false);
    });
  });
  const isi = (list: typeof TALKS.pos, owner = 'Andika') => list.filter((t) => voiced(t, owner)).flatMap((t) => t.lines.map((l, i) => ({ name: clipOf(t, i), sec: l.sec!, i })));
  it('semua obrolan yang sudah direkam kebagian giliran, urut, dan tidak saling menimpa', () => {
    const said = dengar(1200, orang('dina', 'udin', 'rini', 'tomo'), []), all = isi(TALKS.pos);
    expect(new Set(said.map((s) => s.name)).size).toBe(all.length);
    said.forEach((s, k) => { const l = all.find((x) => x.name === s.name)!, next = said[k + 1]; if (l.i) expect(said[k - 1].name).toBe(s.name.replace(/\d+$/, String(l.i))); if (next) expect(next.at - s.at).toBeGreaterThanOrEqual(l.sec); });
  });
  it('lewat jam satu hanya obrolan dua orang yang masih jaga', () => {
    const berdua = isi(TALKS.pos.filter((t) => t.lines.every((l) => l.who === 'dina' || l.who === 'udin'))).map((l) => l.name);
    expect([...new Set(dengar(900, orang('dina', 'udin'), []).map((s) => s.name))].sort()).toEqual([...berdua].sort()); expect(dengar(60, orang('dina'), orang('jali'))).toEqual([]);
  });
  it('rekaman yang menyebut Pak Andika hanya terdengar kalau pemiliknya Andika', () => {
    const post = orang('dina', 'udin', 'rini', 'tomo'), ada = (owner: string) => dengar(600, post, [], owner).some((s) => s.name.startsWith('ronda/mampir'));
    expect(ada('Andika')).toBe(true); expect(ada('Bu Rina')).toBe(false); expect(dengar(60, post, [], 'Bu Rina').length).toBeGreaterThan(0);
  });
  it('kalimat diurai jadi bunyi berurutan sepanjang wajarnya orang bicara', () => {
    const list = sounds('Aman, Pak.');
    expect(list.filter((x) => x.kind === 'vokal').length).toBe(3); expect(list.filter((x) => x.kind === 'sengau').length).toBe(2);
    list.forEach((x, i) => { if (i) expect(x.at).toBeCloseTo(list[i - 1].at + list[i - 1].length); });
    expect(lengthOf('Semalam ada yang di atap.')).toBeGreaterThan(1.2); expect(lengthOf('Semalam ada yang di atap.')).toBeLessThan(3); expect(lengthOf('')).toBe(0);
  });
});

describe('warga yang ngobrol', () => {
  it('berdiri di luar jalan dan jalur datangnya tidak menembus bangunan', () => {
    for (const c of CHATS) for (const x of [-46, 46]) for (const s of [-0.55, 0.55]) {
      const spot = { x: c.x + s, z: c.z }, way = [{ x, z: 22.75 }, ...stroll({ x, z: 22.75 }, spot, c.via)], name = `${c.x} dari ${x}`;
      expect(way.at(-1), name).toEqual(spot);
      // Gerbang masuk dan keluar tidak boleh terhalang.
      expect(Math.min(Math.abs(spot.x - IN_X), Math.abs(spot.x - OUT_X)), name).toBeGreaterThan(3);
      for (const b of BLOCKS) expect(b.x0 < spot.x && b.x1 > spot.x && b.z0 < spot.z && b.z1 > spot.z, name).toBe(false);
      for (let i = 1; i < way.length; i++) for (const b of BLOCKS) expect(hits(way[i - 1], way[i], b, 0), `${name} ruas ${i}`).toBe(false);
    }
  });
});

describe('keramaian jalan', () => {
  it('padat hanya di jam ramai, dan pilihan pemain menggantinya', () => {
    for (const h of [8.5, 16, 17.9]) expect(rush(h)).toBe(1);
    for (const h of [2, 7, 10, 13, 15, 19, 22]) expect(rush(h), `jam ${h}`).toBeLessThan(0.2);
    expect(rush(9.25)).toBeCloseTo(0.5); expect(rush(17, 'sepi')).toBeLessThan(0.2); expect(rush(13, 'ramai')).toBe(1); expect(rush(23, 'ramai')).toBeLessThan(0.2);
  });
});
