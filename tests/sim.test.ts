import { describe, expect, it } from 'vitest';
import { askingPrice, escapeChance, fairMonthly, isFull, leaseTotal, surcharge } from '../src/sim/rent';
import * as sim from '../src/sim/sim';
import * as talkWith from '../src/sim/interview';
import { LOCATIONS, buyBlocker, locationIds, terms, type PayWay } from '../src/sim/expansion';
import { DESIGNS, OLD_ROW, PLOT_INFO, TOP_TIER, activeBuild, buildCost, buildDays, buildOn, designIds, doorCount, upgradeCost, upgradesOf } from '../src/sim/build';
import { budgetOf } from '../src/sim/offer';
import * as kontrakin from '../src/sim/kontrakin';
import type { Applicant, GameState, QuestionId } from '../src/sim/types';

describe('rumus sewa sesuai tabel dokumen', () => {
  const rows: [number, Parameters<typeof fairMonthly>[1], number[]][] = [
    [15, [], [525000, 1575000, 3150000, 6300000]],
    [18, ['kamar_mandi'], [780000, 2340000, 4680000, 9360000]],
    [24, ['kamar_mandi', 'dapur'], [1090000, 3270000, 6540000, 13080000]],
  ];
  it.each(rows)('%i m2', (area, fac, totals) => {
    expect([1, 3, 6, 12].map((t) => leaseTotal(fairMonthly(area, fac), t))).toEqual(totals);
  });
  it('menolak tenor lain', () => expect(() => leaseTotal(1, 2)).toThrow());
});

describe('peluang kabur', () => {
  it('cocok dengan contoh 2,4% per malam, sekitar 52% dalam 30 malam', () => {
    const p = escapeChance(20, 3, 65);
    expect(p).toBeCloseTo(0.024);
    expect(1 - (1 - p) ** 30).toBeCloseTo(0.52, 2);
  });
  it('nol sebelum hari ke-31', () => {
    expect(escapeChance(0, 2, 30)).toBe(0);
    expect(escapeChance(0, 2, 31)).toBeGreaterThan(0);
  });
});

function deadbeat(seed = 5): GameState {
  const s = sim.newGame(seed);
  s.applicants = [];
  s.doors[1].lease = {
    tenant: { name: 'Uji', type: 'pedagang', honesty: 100, finance: 0, tidiness: 100, harmony: 100, willingness: 9e6, loyal: false },
    monthly: 780000, furnished: false, tenor: 1, startDay: 1, endDay: 2, renewal: null,
    arrears: { startDay: 2, monthsBilled: 1, debt: 780000, excuse: 0, rapport: 0, evidenceFound: false, lastVisit: 0, lastReminder: -9, letterSent: false, mediated: false, plan: null },
  };
  return s;
}

describe('tunggakan', () => {
  it('bertambah satu harga bulanan tiap 30 hari', () => {
    // Sesekali penyewa melunasi sendiri, jadi diuji di banyak permainan.
    let full = 0;
    for (let seed = 0; seed < 40; seed++) {
      const s = deadbeat(seed), debts = new Set<number>();
      for (let i = 0; i < 88; i++) { sim.advanceDay(s); if (s.doors[1].lease?.arrears) debts.add(s.doors[1].lease.arrears.debt); }
      expect([780000, 1560000, 2340000].slice(0, debts.size)).toEqual([...debts]);
      if (debts.size === 3) full++;
    }
    // Peluang tidak pernah melunasi sendiri selama 88 hari sekitar 84%.
    expect(full).toBeGreaterThan(24);
  });
  it('tindakan terbuka sesuai lama menunggak', () => {
    expect([7, 8, 30, 31, 60, 61, 90, 91].map(sim.arrearsStage)).toEqual(['pesan', 'datang', 'datang', 'bukti', 'bukti', 'surat', 'surat', 'akhiri']);
    const s = deadbeat();
    expect(sim.sendLetter(s, 2)).toBe('');
    expect(sim.endLease(s, 2)).toBeNull();
    s.day = 2 + 90;
    expect(sim.endLease(s, 2)).not.toBeNull();
    expect(s.losses[0].amount).toBe(780000);
  });
  it('cicilan tidak pernah menagih lebih dari utang', () => {
    for (let seed = 0; seed < 60; seed++) {
      const s = deadbeat(seed);
      s.day = 12; s.hour = 17;
      const before = s.cash;
      const v = sim.startVisit(s, 2)!;
      sim.talk(s, v, 'tegas'); sim.talk(s, v, 'tegas'); sim.talk(s, v, 'tegas');
      sim.closeVisit(s, v, 'cicil');
      const ar = s.doors[1].lease!.arrears;
      expect(s.cash - before + (ar?.debt ?? 0)).toBe(780000);
    }
  });
});

it('luas kamar sama di satu lokasi', () => {
  const s = sim.newGame(9);
  s.cash = 3e8; s.reputation = 90;
  for (const id of locationIds) sim.buyLocation(s, id, 'lunas');
  for (const id of locationIds) expect(new Set(s.doors.filter((d) => d.loc === id).map((d) => d.area)).size).toBe(1);
});

describe('kendali pemain', () => {
  it('tanpa tindakan, tidak ada penyewa baru dan tidak ada uang sewa masuk', () => {
    const s = sim.newGame(3);
    for (let i = 0; i < 60; i++) sim.advanceDay(s);
    expect(s.reports.every((r) => r.rent === 0 && r.repairs === 0 && r.facilities === 0)).toBe(true);
    expect(s.doors.every((d) => !d.lease)).toBe(true);
  });
  it('calon yang keberatan harga pulang sendiri, yang cocok mencari Pak Juned', () => {
    const s = sim.newGame(1), [a, b] = s.applicants;
    expect(sim.finishViewing(s, a.id)?.fits).toBe(true);
    expect(a.stage).toBe('cari');
    b.tenant.willingness = 100000;
    expect(sim.finishViewing(s, b.id)?.fits).toBe(false);
    expect(s.applicants).not.toContain(b);
    expect(sim.getDoor(s, b.doorId).lostToPrice).toBe(1);
  });
  it('tidak bisa diterima sebelum KTP, KK, dan rating diperiksa', () => {
    const s = sim.newGame(1), a = s.applicants[0], door = sim.getDoor(s, a.doorId);
    Object.assign(a.tenant.profile!, { married: true, lies: ['status'], family: [{ name: 'Uji', relation: 'Istri', age: 30 }] });
    sim.finishViewing(s, a.id); talkWith.startInterview(a, door);
    expect(talkWith.requestDoc(a, 'ktp')).toBe(false);
    talkWith.ask(s, a, 'status'); talkWith.askPapers(a);
    // Dia mengaku belum menikah, jadi KK baru bisa diminta setelah KTP dilihat.
    expect(talkWith.requestDoc(a, 'kk')).toBe(false);
    expect(sim.blocker(s, a)).not.toContain('keluarga');
    expect(talkWith.requestDoc(a, 'ktp')).toBe(true);
    expect(talkWith.requestDoc(a, 'rating')).toBe(true);
    expect(sim.acceptApplicant(s, a.id)).toBeNull();
    expect(sim.blocker(s, a)).toContain('Kartu keluarga');
    expect(talkWith.requestDoc(a, 'kk')).toBe(true);
    expect(sim.offerRoom(s, a.id, false)).toBeNull();
    talkWith.ask(s, a, 'perabot');
    a.tenant.own = true; a.tenant.willingness = 9e6;
    // Tanpa jawaban setuju dari calon, dia tidak bisa langsung dimasukkan.
    expect(sim.acceptApplicant(s, a.id)).toBeNull();
    while (sim.offerRoom(s, a.id, false) !== 'setuju') Object.assign(a, { refused: '', deal: null, tries: 0 });
    expect(sim.acceptApplicant(s, a.id)).not.toBeNull();
    expect(door.lease?.tenant).toBe(a.tenant);
  });
  it('kesabaran calon membatasi pertanyaan', () => {
    const s = sim.newGame(4), a = s.applicants[0];
    a.stage = 'cari'; talkWith.startInterview(a, sim.getDoor(s, a.doorId));
    const max = a.patience, ids = Object.keys(talkWith.QUESTIONS) as QuestionId[];
    expect(ids.filter((q) => talkWith.ask(s, a, q)).length).toBe(max + 1); // soal perabot tidak memakan kesabaran
    expect(max).toBeLessThan(ids.length - 1);
  });
  it('rating pemilik lama sejalan dengan kejujuran, dan yang jujur jarang mengarang', () => {
    const all = Array.from({ length: 400 }, (_, i) => sim.newGame(i * 31)).flatMap((s) => s.applicants.map((a) => a.tenant));
    const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
    const group = (lo: number, hi: number) => all.filter((t) => t.honesty >= lo && t.honesty < hi);
    const stars = (l: typeof all) => mean(l.flatMap((t) => t.profile!.stars ?? []));
    expect(stars(group(70, 101)) - stars(group(0, 35))).toBeGreaterThan(1);
    expect(mean(group(0, 35).map((t) => t.profile!.lies.length))).toBeGreaterThan(2 * mean(group(70, 101).map((t) => t.profile!.lies.length)));
  });
  it('harga dibatasi 80-130%', () => {
    const s = sim.newGame(1);
    sim.setPriceFactor(s, 1, 9);
    expect(askingPrice(s.doors[0])).toBe(910000);
    sim.setPriceFactor(s, 1, 0);
    expect(askingPrice(s.doors[0])).toBe(560000);
  });
});

const tally: Record<string, number> = { setuju: 0, nawar: 0, tolak: 0, batal: 0 };
/** Alur lengkap dari melihat kamar sampai berkas diperiksa. */
function screen(s: GameState, a: Applicant) {
  if (a.stage === 'lihat' && !sim.finishViewing(s, a.id)?.fits) return;
  talkWith.startInterview(a, sim.getDoor(s, a.doorId)); talkWith.askPapers(a);
  for (const d of ['ktp', 'kk', 'rating'] as const) talkWith.requestDoc(a, d);
  talkWith.ask(s, a, 'perabot');
  const door = sim.getDoor(s, a.doorId), r = sim.offerRoom(s, a.id, !a.tenant.own && surcharge(door) > 0);
  tally[r ?? 'batal']++;
  if (a.refused) sim.rejectApplicant(s, a.id); else sim.acceptApplicant(s, a.id);
}

/** Pemain sederhana: menerima siapa pun, selalu memperbaiki, menagih tiap 5 hari. */
export function playBot(seed: number, months: number, extra?: (s: GameState) => void) {
  const s = sim.newGame(seed);
  let arrears = 0, fled = 0, vacant = 0;
  const act = () => {
    for (const d of s.doors) {
      s.hour = 17;
      if (d.dirty) sim.cleanDoor(s, d.id);
      sim.repairDoor(s, d.id);
      sim.acceptRenewal(s, d.id);
      // Pasang iklan, balas pesan, dan sepakati waktu survei yang pertama ditawarkan.
      kontrakin.postAd(s, d.id); kontrakin.tick(s);
      for (const c of s.chats.filter((x) => x.doorId === d.id)) for (let i = 0; i < 4 && kontrakin.needsReply(c); i++) kontrakin.reply(s, c.id, kontrakin.replies(s, c)[0].id);
      const a = s.applicants.find((x) => x.doorId === d.id);
      if (a) screen(s, a);
      if (d.lease?.arrears && !d.lease.arrears.plan && s.day % 5 === 0) {
        sim.sendReminder(s, d.id); sim.findEvidence(s, d.id); sim.sendLetter(s, d.id); sim.mediate(s, d.id);
        const v = sim.startVisit(s, d.id);
        if (v) { sim.talk(s, v, 'sabar'); sim.talk(s, v, 'selidiki'); sim.closeVisit(s, v, 'cicil'); }
        sim.endLease(s, d.id);
      }
      if (!d.lease) vacant++;
    }
  };
  act();
  for (let i = 0; i < months * 30; i++) {
    const ev = sim.advanceDay(s);
    arrears += ev.filter((e) => e.text.includes('belum membayar')).length;
    fled += ev.filter((e) => e.kind === 'kabur').length;
    act();
    extra?.(s);
  }
  return { cash: s.cash, arrears, fled, vacant: vacant / (months * 90), min: Math.min(...s.reports.map((r) => r.cash)) };
}

it('simulasi 24 bulan, 300 permainan', () => {
  const runs = Array.from({ length: 300 }, (_, i) => playBot(i * 7919, 24));
  const avg = (k: keyof (typeof runs)[0]) => runs.reduce((a, r) => a + r[k], 0) / runs.length;
  const perMonth = (avg('cash') - 3e6) / 24;
  console.log({ tally, perMonth, arrears: avg('arrears'), fled: avg('fled'), vacant: avg('vacant'), broke: runs.filter((r) => r.min < 0).length });
  expect(perMonth).toBeGreaterThan(300000);
  expect(perMonth).toBeLessThan(1500000);
  expect(avg('arrears')).toBeGreaterThan(1);
});

describe('ekspansi', () => {
  const rich = () => { const s = sim.newGame(9); s.cash = 3e8; s.reputation = 90; return s; };
  it('butuh reputasi dan uang, dan tidak bisa dibeli dua kali', () => {
    const s = sim.newGame(9);
    expect(sim.buyLocation(s, 'stasiun', 'lunas')).toBeNull();
    s.reputation = 40;
    expect(buyBlocker(s, 'stasiun', 'lunas')).toContain('Kas');
    s.cash = 25e6;
    expect(sim.buyLocation(s, 'stasiun', 'lunas')).not.toBeNull();
    expect([s.cash, s.doors.length]).toEqual([0, 8]);
    expect(sim.buyLocation(s, 'stasiun', 'lunas')).toBeNull();
    expect(sim.buyLocation(s, 'melati', 'lunas')).toBeNull();
  });
  it('cicilan: uang muka, 12 bulan, lalu berhenti', () => {
    const s = rich(), t = terms('stasiun'), before = s.cash;
    sim.buyLocation(s, 'stasiun', 'cicil');
    expect(before - s.cash).toBe(t.down);
    expect(sim.buyLocation(s, 'kampus', 'cicil')).toBeNull();
    let paid = 0;
    for (let i = 0; i < 14 * 30; i++) sim.advanceDay(s);
    for (const r of s.reports) paid -= r.property;
    expect(paid).toBe(t.total);
    expect(s.mortgage).toBeNull();
  });
  it('semua lokasi: pintu unik, tarif sesuai, calon lokasi lain langsung mencari Pak Juned', () => {
    const s = rich();
    for (const id of locationIds) sim.buyLocation(s, id, 'lunas');
    expect(new Set(s.doors.map((d) => d.id)).size).toBe(26);
    expect(new Set(s.doors.map((d) => d.name)).size).toBe(26);
    const st = s.doors.find((d) => d.loc === 'stasiun')!;
    expect(askingPrice(st)).toBe(18 * LOCATIONS.stasiun.rate);
    for (let i = 0; i < 40; i++) {
      sim.advanceDay(s);
      const far = s.applicants.filter((a) => sim.getDoor(s, a.doorId).loc !== 'melati');
      expect(far.length).toBeLessThanOrEqual(4);
      expect(far.every((a) => a.stage === 'cari')).toBe(true);
    }
  });
});

it('pemain rajin bisa membeli semua lokasi', () => {
  const when: Record<string, number[]> = { stasiun: [], kampus: [], pabrik: [] };
  let broke = 0;
  const runs = 40, months = 60;
  for (let r = 0; r < runs; r++) {
    playBot(r * 104729, months, (s) => {
      for (const id of ['stasiun', 'kampus', 'pabrik'] as const) for (const way of ['lunas', 'cicil'] as PayWay[]) {
        const need = (way === 'lunas' ? terms(id).price : terms(id).down) + 2e6;
        if (s.cash >= need && sim.buyLocation(s, id, way)) when[id].push(sim.monthOf(s.day));
      }
      if (s.day === months * 30 && s.reports.some((x) => x.cash < 0)) broke++;
    });
  }
  const mid = (l: number[]) => l.sort((a, b) => a - b)[Math.floor(l.length / 2)];
  console.log(Object.entries(when).map(([k, l]) => `${k}: ${l.length}/${runs}, bulan ke-${mid(l)} (${l[0]}-${l.at(-1)})`).join('; '), 'pernah minus', broke);
  expect(when.stasiun.length).toBeGreaterThan(runs * 0.8);
}, 30000);

describe('perabot dan jawaban calon', () => {
  /** Peluang setuju, menawar, dan menolak dari banyak calon yang sama. */
  const odds = (set: (s: GameState, a: Applicant) => void, furnished: boolean) => {
    const n = { setuju: 0, nawar: 0, tolak: 0 };
    for (let i = 0; i < 300; i++) {
      const s = sim.newGame(i * 13), a = s.applicants[0], door = sim.getDoor(s, a.doorId);
      a.stage = 'bicara'; a.papers = true; a.docs = ['ktp', 'kk', 'rating']; a.asked = ['perabot'];
      a.tenant.willingness = askingPrice(door); set(s, a);
      n[sim.offerRoom(s, a.id, furnished)!]++;
      if (a.deal) expect(a.deal.monthly).toBeGreaterThan(askingPrice(door, a.deal.furnished) * 0.7);
      if (a.refused) expect(sim.acceptApplicant(s, a.id)).toBeNull();
    }
    return n;
  };
  const fill = (s: GameState, a: Applicant) => { s.cash = 1e8; expect(sim.buyFullSet(s, a.doorId)).toBe(true); };
  it('perabot menambah harga hanya kalau disewa bersama isinya', () => {
    const s = sim.newGame(2), d = s.doors[0]; s.cash = 1e8;
    const plain = askingPrice(d);
    expect(sim.buyFullSet(s, 1)).toBe(true);
    expect(isFull(d)).toBe(true);
    expect(askingPrice(d)).toBe(plain);
    expect(askingPrice(d, true)).toBe(plain + 335000);
  });
  it('yang belum punya perabot jauh lebih mau kalau kamarnya ada isinya', () => {
    const bare = odds((_s, a) => { a.tenant.own = false; }, false), full = odds((s, a) => { a.tenant.own = false; a.tenant.extra = 1.2; fill(s, a); }, true);
    expect(full.setuju).toBeGreaterThan(bare.setuju * 1.4);
    expect(bare.tolak).toBeGreaterThan(20);
  });
  it('yang sudah punya perabot jarang mau membayar tambahan', () => {
    const plain = odds((_s, a) => { a.tenant.own = true; }, false), full = odds((s, a) => { a.tenant.own = true; fill(s, a); }, true);
    expect(plain.setuju).toBeGreaterThan(220);
    expect(full.setuju).toBeLessThan(60);
  });
  it('anggaran naik hanya untuk yang butuh perabot', () => {
    const s = sim.newGame(2), a = s.applicants[0], d = sim.getDoor(s, a.doorId); fill(s, a);
    a.tenant.own = true; expect(budgetOf(a.tenant, d, true)).toBe(a.tenant.willingness);
    a.tenant.own = false; expect(budgetOf(a.tenant, d, true)).toBeGreaterThan(a.tenant.willingness);
  });
});

it('permainan baru tidak mewarisi barang dari permainan lama', () => {
  const s = sim.newGame(1); s.cash = 1e8; sim.buyFullSet(s, 1);
  expect(sim.newGame(1).doors[0].facilities).toEqual([]);
});

describe('membangun di lahan sendiri', () => {
  it('uang harus cukup, satu proyek sekaligus, pintu baru muncul setelah selesai', () => {
    const s = sim.newGame(3);
    expect(sim.startBuild(s, 0, 'petak')).toBeNull();
    s.cash = 1e8;
    const cost = buildCost(0, 'petak');
    expect(sim.startBuild(s, 0, 'petak')).not.toBeNull();
    expect(s.cash).toBe(1e8 - cost);
    expect(sim.startBuild(s, 1, 'petak')).toBeNull();
    const kinds: string[] = [];
    for (let i = 0; i < DESIGNS.petak.days; i++) { expect(s.doors.length).toBe(3); kinds.push(...sim.advanceDay(s).filter((e) => /Tahap|selesai\./.test(e.text)).map((e) => e.kind)); }
    // Dimulai sore hari, jadi selesai di sore hari terakhir.
    expect(sim.tickBuild(s, s.day + 15.6 / 24)?.kind).toBe('selesai');
    expect(kinds).toEqual(['info', 'info', 'info']);
    expect(s.doors.map((d) => d.name)).toEqual(['A-01', 'A-02', 'A-03', 'A-04', 'A-05']);
    expect(activeBuild(s)).toBeUndefined();
  });
  it('Isi semua kamar memberi penyewa ke setiap kamar kosong dan sewanya masuk kas', () => {
    const s = sim.newGame(3); s.cash = 1e9;
    PLOT_INFO.forEach((_, p) => { sim.startBuild(s, p, 'petak'); sim.finishBuild(s); });
    s.doors[1].dirty = true; s.doors[2].damage = { name: 'Atap bocor', cost: 1, since: 1 };
    sim.addApplicant(s, s.doors[0]);
    const cash = s.cash;
    expect(sim.fillRooms(s)?.kind).toBe('bayar');
    expect(s.doors.every((d) => d.lease && !d.damage && !d.dirty)).toBe(true);
    expect(new Set(s.doors.map((d) => d.lease!.tenant.name)).size).toBe(16);
    expect(s.applicants.length).toBe(0);
    expect(s.cash - cash).toBe(s.ledger.rent);
    expect(sim.fillRooms(s)).toBeNull();
    for (let i = 0; i < 40; i++) sim.advanceDay(s);
    expect(s.doors.filter((d) => d.lease).length).toBeGreaterThanOrEqual(15);
  });
  it('Goodhand membangun semua lahan gratis, termasuk yang sedang dikerjakan', () => {
    const s = sim.newGame(3); s.cash = 1e8;
    sim.startBuild(s, 2, 'modern');
    const cash = s.cash;
    expect(sim.buildAll(s)?.kind).toBe('selesai');
    expect(s.doors.length).toBe(16); expect(s.cash).toBe(cash);
    expect(s.builds.every((b) => b.done)).toBe(true); expect(s.builds.find((b) => b.plot === 2)!.design).toBe('modern');
    expect(sim.buildAll(s)).toBeNull();
    sim.giveCash(s, 1e9); expect(s.cash).toBe(cash + 1e9);
  });
  it('Goodhand menyelesaikan proyek saat itu juga, tanpa biaya tambahan', () => {
    const s = sim.newGame(3); s.cash = 1e8;
    expect(sim.finishBuild(s)).toBeNull();
    sim.startBuild(s, 3, 'susun');
    const cash = s.cash, day = s.day;
    expect(sim.finishBuild(s)?.kind).toBe('selesai');
    expect([s.cash, s.day, activeBuild(s), s.doors.length]).toEqual([cash, day, undefined, 7]);
    expect(sim.startBuild(s, 4, 'petak')).not.toBeNull();
  });
  it('semua lahan dan desain: id dan nama pintu unik, luas sama', () => {
    for (const id of designIds) {
      const s = sim.newGame(4); s.cash = 1e10; s.reputation = 90;
      for (const l of locationIds) sim.buyLocation(s, l, 'lunas');
      let n = 26;
      PLOT_INFO.forEach((_, p) => { if (buildOn(s, p)) return; expect(sim.startBuild(s, p, id)).not.toBeNull(); for (let i = 0; i < 20; i++) sim.advanceDay(s); n += doorCount(p, id); });
      expect(s.doors.length).toBe(n);
      expect(new Set(s.doors.map((d) => d.id)).size).toBe(n);
      expect(new Set(s.doors.map((d) => d.name)).size).toBe(n);
      expect(new Set(s.doors.filter((d) => d.loc === 'melati').map((d) => d.area)).size).toBe(1);
      expect(s.applicants.filter((a) => sim.getDoor(s, a.doorId).loc === 'melati').length).toBeLessThanOrEqual(6);
    }
  }, 20000);
  it('naik tingkat: penyewa tetap tinggal, fasilitas dan pintu bertambah, sampai tingkat teratas', () => {
    const s = sim.newGame(8); s.cash = 1e9;
    sim.fillRooms(s);
    const b = buildOn(s, OLD_ROW)!, tenants = s.doors.map((d) => d.lease!.tenant.name), monthly = s.doors.map((d) => d.lease!.monthly);
    s.doors[0].facilities.push('kulkas');
    expect(upgradesOf(b)).toEqual(['modern', 'susun', 'griya']);
    expect(upgradeCost(b, 'modern')).toBe(3 * 8e6 - 3 * 4e6 / 2);
    expect(sim.startUpgrade(s, OLD_ROW, 'petak')).toBeNull();
    const cash = s.cash;
    expect(sim.startUpgrade(s, OLD_ROW, 'modern')).not.toBeNull();
    expect(cash - s.cash).toBe(18e6); expect(activeBuild(s)).toBe(b);
    // Selama dikerjakan tidak ada proyek lain, dan pintunya tetap ada.
    expect(sim.startUpgrade(s, OLD_ROW, 'griya')).toBeNull(); expect(sim.startBuild(s, 0, 'petak')).toBeNull();
    for (let i = 0; i <= buildDays(b); i++) sim.advanceDay(s);
    expect(b).toMatchObject({ design: 'modern', done: true, doors: [1, 2, 3] }); expect(b.from).toBeUndefined();
    expect(s.doors.map((d) => d.lease!.tenant.name)).toEqual(tenants); expect(s.doors.map((d) => d.lease!.monthly)).toEqual(monthly);
    expect(s.doors[0].facilities).toEqual(['kulkas', 'kamar_mandi', 'dapur', 'keramik']);
    sim.startUpgrade(s, OLD_ROW, 'griya'); sim.finishBuild(s);
    expect(s.doors.map((d) => d.name)).toEqual(['A-01', 'A-02', 'A-03', 'A-11', 'A-12', 'A-13']);
    expect(new Set(s.doors.map((d) => d.id)).size).toBe(6);
    expect(DESIGNS[b.design].tier).toBe(TOP_TIER); expect(upgradesOf(b)).toEqual([]);
    for (const id of designIds) expect(sim.startUpgrade(s, OLD_ROW, id)).toBeNull();
  });
  it('Goodhand menaikkan semua bangunan ke tingkat teratas, id dan nama pintu tetap unik', () => {
    const s = sim.newGame(8); sim.buildAll(s); sim.buildAll(s, 'susun');
    const cash = s.cash;
    expect(sim.upgradeAll(s)?.kind).toBe('selesai');
    expect(s.doors.length).toBe(32); expect(s.cash).toBe(cash);
    expect(new Set(s.doors.map((d) => d.id)).size).toBe(32); expect(new Set(s.doors.map((d) => d.name)).size).toBe(32);
    expect(sim.upgradeAll(s)).toBeNull();
  });
  it('naik ke tingkat berapa pun selalu balik modal kurang dari dua tahun', () => {
    for (const from of designIds) for (const to of designIds) {
      if (DESIGNS[to].tier <= DESIGNS[from].tier) continue;
      const b = { plot: 0, design: from, start: 0, phase: 0, done: true, doors: [] }, rent = (list: string[], n: number) => n * fairMonthly(20, [...new Set(list)] as never);
      const gain = rent([...DESIGNS[from].facilities, ...DESIGNS[to].facilities], 2 * DESIGNS[from].floors) + rent(DESIGNS[to].facilities, 2 * (DESIGNS[to].floors - DESIGNS[from].floors)) - rent(DESIGNS[from].facilities, 2 * DESIGNS[from].floors);
      console.log(from, 'ke', to, (upgradeCost(b, to) / gain).toFixed(1), 'bulan');
      expect(upgradeCost(b, to) / gain).toBeLessThan(24);
    }
  });
  it('tingkat teratas terjangkau: bangun petak dulu, lalu naikkan satu per satu', () => {
    const when: number[] = []; let broke = 0, end = 0;
    for (let r = 0; r < 30; r++) {
      let at = 0;
      const x = playBot(r * 7907, 24, (s) => {
        const p = PLOT_INFO.findIndex((_, i) => !buildOn(s, i));
        if (p >= 0) { if (s.cash > buildCost(p, 'petak') + 2e6) sim.startBuild(s, p, 'petak'); return; }
        const b = s.builds.find((k) => k.done && upgradesOf(k).length);
        if (b && s.cash > upgradeCost(b, 'griya') + 2e6 && sim.startUpgrade(s, b.plot, 'griya')) at ||= sim.monthOf(s.day);
      });
      when.push(at || 25); end += x.cash; if (x.min < 0) broke++;
    }
    when.sort((a, b) => a - b);
    console.log('griya pertama lewat naik tingkat: bulan', when[15], 'paling lambat', when.at(-1), 'kas akhir', Math.round(end / 30 / 1e5) / 10, 'jt, pernah minus', broke);
    expect(when[15]).toBeLessThan(18);
  }, 60000);
  it('pemain rajin mampu membangun, dan modalnya kembali', () => {
    // Griya Premium tujuan akhir, bukan bangunan pertama. Jalurnya diuji di atas.
    for (const id of designIds.filter((d) => d !== 'griya')) {
      let first = 0, broke = 0, end = 0, base = 0;
      const runs = 40;
      for (let r = 0; r < runs; r++) {
        base += playBot(r * 7907, 24).cash;
        let at = 0;
        const x = playBot(r * 7907, 24, (s) => { const p = PLOT_INFO.findIndex((_, i) => !s.builds.some((b) => b.plot === i)); if (p >= 0 && s.cash > buildCost(p, id) + 2e6 && sim.startBuild(s, p, id)) at ||= sim.monthOf(s.day); });
        first += at || 25; end += x.cash; if (x.min < 0) broke++;
      }
      console.log(id, 'mulai bulan', (first / runs).toFixed(1), 'kas akhir', Math.round(end / runs / 1e5) / 10, 'jt, tanpa bangun', Math.round(base / runs / 1e5) / 10, 'jt, pernah minus', broke);
      expect(first / runs).toBeLessThan(20);
    }
  }, 60000);
});

describe('jam', () => {
  it('maju tanpa kehilangan detik dan melapor saat calon tiba atau ganti hari', () => {
    const s = sim.newGame(5);
    s.hour = 15.6;
    const next = sim.nextArrival(s);
    expect(next).toBeCloseTo(16.1);
    expect(sim.advanceClock(s, 1 / 3600)).toEqual({ arrived: false, midnight: false });
    expect(s.hour).toBeCloseTo(15.6 + 1 / 3600, 9);
    expect(sim.advanceClock(s, 0.6).arrived).toBe(true);
    s.hour = 23.9;
    expect(sim.nextArrival(s)).toBe(0);
    expect(sim.advanceClock(s, 0.2).midnight).toBe(true);
    expect(s.hour).toBeCloseTo(0.1);
  });
});
