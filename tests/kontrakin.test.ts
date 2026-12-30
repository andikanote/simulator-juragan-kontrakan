import { describe, expect, it } from 'vitest';
import * as k from '../src/sim/kontrakin';
import * as sim from '../src/sim/sim';
import type { Chat, GameState } from '../src/sim/types';

/** Permainan dengan satu obrolan yang baru masuk ke handphone. `rolls` menentukan jam, waktu luang, dan isi pesannya. */
function withChat(rolls = [0.2, 0.2, 0.9], loc = 0): { s: GameState; c: Chat } {
  const s = sim.newGame(1), tenant = s.applicants[loc].tenant;
  s.applicants = []; s.day = 3; s.hour = 7; tenant.willingness = 9e6;
  k.postAd(s, s.doors[loc].id);
  const c = k.newChat(s, s.doors[loc], tenant, 6, () => rolls.shift()!);
  s.hour = 12; k.tick(s);
  return { s, c };
}
const pass = (s: GameState, hours: number) => { const out = []; for (let i = 0; i < hours * 4; i++) { if (sim.advanceClock(s, 0.25).midnight) out.push(...sim.advanceDay(s)); out.push(...k.tick(s)); } return out; };

describe('iklan', () => {
  it('hanya untuk kamar kosong yang bersih, dan turun saat kamarnya terisi', () => {
    const s = sim.newGame(1), a = s.applicants[0], d = sim.getDoor(s, a.doorId);
    d.dirty = true; expect(k.postAd(s, d.id)).toBe(false);
    d.dirty = false; expect(k.postAd(s, d.id)).toBe(true); expect(k.postAd(s, d.id)).toBe(false);
    a.deal = { monthly: 500000, furnished: false }; a.stage = 'bicara'; a.papers = true; a.docs = ['ktp', 'kk', 'rating']; a.asked = ['perabot'];
    expect(sim.acceptApplicant(s, a.id)).not.toBeNull();
    expect(d.ad).toBeUndefined(); expect(k.postAd(s, d.id)).toBe(false);
  });
  it('mendatangkan jauh lebih banyak peminat daripada tanpa iklan', () => {
    const count = (ad: boolean) => { let n = 0; for (let g = 0; g < 60; g++) { const s = sim.newGame(g * 97); s.applicants = []; for (let i = 0; i < 20; i++) { if (ad) s.doors.forEach((d) => k.postAd(s, d.id)); s.applicants = []; s.chats = []; sim.advanceDay(s); n += s.applicants.length + s.chats.length; } } return n; };
    expect(count(true)).toBeGreaterThan(count(false) * 2.5);
  });
});

describe('obrolan', () => {
  it('pesan baru terlihat setelah jamnya tiba', () => {
    const s = sim.newGame(1); s.hour = 6;
    k.newChat(s, s.doors[0], s.applicants[0].tenant, 6, () => 0.5);
    expect(k.tick(s)).toEqual([]); expect(k.inbox(s)).toEqual([]);
    s.hour = 14; expect(k.tick(s).map((e) => e.kind)).toEqual(['pesan']); expect(k.unread(s)).toBe(1);
  });
  it('waktu yang disepakati menjadi jadwal kedatangan', () => {
    const { s, c } = withChat(), first = k.replies(s, c)[0];
    expect(first.id).toBe(`jam:${+c.wish!.toFixed(5)}`);
    expect(k.reply(s, c.id, first.id)).toBe(true);
    const a = s.applicants[0];
    expect([c.step, a.stage, a.arriveDay, a.arriveHour, a.tenant]).toEqual(['janji', 'lihat', 4, 9, c.tenant]);
    expect(sim.isAround(s, a)).toBe(false);
    // Belum waktunya, jadi pergantian hari tidak menganggap dia sudah melihat kamar.
    pass(s, 13); expect([s.day, a.stage]).toEqual([4, 'lihat']);
    pass(s, 9); expect(sim.isAround(s, a)).toBe(true);
  });
  it('bisa menawar waktu satu kali, lalu semua pilihan cocok untuknya', () => {
    const { s, c } = withChat(), sore = k.replies(s, c).find((r) => r.id.startsWith('jam:') && (+r.id.slice(4) % 1) * 24 >= 12)!;
    k.reply(s, c.id, sore.id);
    expect([c.step, c.picky, s.applicants.length]).toEqual(['jadwal', true, 0]);
    const next = k.replies(s, c).filter((r) => r.id.startsWith('jam:'));
    expect(next.length).toBeGreaterThan(0);
    expect(next.every((r) => (+r.id.slice(4) % 1) * 24 < 12)).toBe(true);
    k.reply(s, c.id, next[0].id); expect(c.step).toBe('janji');
  });
  it('setiap jam selalu ada waktu survei yang bisa ditawarkan', () => {
    for (const prefer of ['pagi', 'sore'] as const) for (let h = 0; h < 24; h += 0.5) {
      const { s, c } = withChat(); s.hour = h; Object.assign(c, { seen: true, picky: true, prefer, wish: null });
      expect(k.replies(s, c).length, `${prefer} ${h}`).toBeGreaterThan(1);
    }
  });
  it('harga pas membuat yang tidak mampu mundur, dan menolak menutup obrolan', () => {
    const { s, c } = withChat([0.2, 0.2, 0.1]); c.tenant.willingness = 1000;
    k.reply(s, c.id, 'pas'); expect([c.step, s.doors[0].lostToPrice]).toEqual(['selesai', 1]);
    const b = withChat(); k.reply(b.s, b.c.id, 'tolak'); expect([b.c.step, b.s.applicants.length]).toEqual(['selesai', 0]);
  });
  it('tidak dibalas: mengingatkan sekali, lalu mencari tempat lain', () => {
    const { s, c } = withChat(), out = pass(s, 30);
    expect(c.lines.filter((l) => l.text.startsWith('Halo, {juragan}?')).length).toBe(1);
    expect(c.step).toBe('selesai'); expect(s.applicants.some((a) => a.tenant === c.tenant)).toBe(false);
    expect(out.some((e) => e.kind === 'pulang' && e.text.includes('tidak mendapat balasan'))).toBe(true);
  });
});

describe('juragan tidak menemui calon', () => {
  it('dia pulang setelah empat jam', () => {
    const s = sim.newGame(1), a = s.applicants[0]; s.applicants = [a];
    sim.finishViewing(s, a.id); expect(a.waitUntil).toBeCloseTo(1 + 19.5 / 24);
    pass(s, 3.75); expect(s.applicants).toContain(a);
    expect(pass(s, 0.5).map((e) => e.kind)).toEqual(['pulang']); expect(s.applicants).toEqual([]);
  });
  it('yang sudah diajak bicara tetap menunggu jawaban', () => {
    const s = sim.newGame(1), a = s.applicants[0]; s.applicants = [a];
    sim.finishViewing(s, a.id); a.stage = 'bicara'; pass(s, 6); expect(s.applicants).toContain(a);
  });
  it('tidak menunggu lewat jam sembilan malam', () => {
    const s = sim.newGame(1), a = s.applicants[0]; s.hour = 19; a.arriveHour = 18;
    expect((k.waitFor(s, a) % 1) * 24).toBeCloseTo(21);
    s.hour = 22; expect(k.waitFor(s, a)).toBeCloseTo(2 + 12 / 24);
  });
});
