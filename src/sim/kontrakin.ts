import { askingPrice, isFurniture } from './rent';
import facilities from '../data/facilities.json';
import * as sim from './sim';
import type { Applicant, Chat, Door, GameEvent, GameState } from './types';

/** Kontrak.in: juragan memasang iklan kamar kosong, calon penyewa mengirim pesan, lalu janjian survei. */

/** Hari ditambah bagian hari yang sudah lewat. */
export const nowOf = (s: GameState) => s.day + s.hour / 24;
/** Calon menunggu balasan selama satu hari dan mengingatkan sekali di tengahnya. */
const PATIENCE = 1, NUDGE = 0.35;
export const clock = (at: number) => { const m = Math.round((at % 1) * 1440); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}.${String(m % 60).padStart(2, '0')}`; };
export const whenText = (s: GameState, at: number) => {
  const d = Math.floor(at) - s.day;
  return `${d === 0 ? 'hari ini' : d === 1 ? 'besok' : sim.dateText(Math.floor(at)).toLowerCase()} jam ${clock(at)}`;
};

export const canAdvertise = (d: Door) => !d.lease && !d.dirty;
export function postAd(s: GameState, doorId: number): boolean {
  const d = sim.getDoor(s, doorId);
  if (!canAdvertise(d) || d.ad) return false;
  d.ad = nowOf(s);
  return true;
}
export function removeAd(s: GameState, doorId: number) { delete sim.getDoor(s, doorId).ad; }
/** Berapa kali iklannya dilihat. Harga yang lebih murah lebih banyak dilihat. */
export const adViews = (s: GameState, d: Door) => (d.ad ? Math.floor(3 + Math.max(0, nowOf(s) - d.ad) * 24 * (2.2 - d.priceFactor) * 1.7) : 0);

const isOpen = (c: Chat) => c.step === 'tanya' || c.step === 'jadwal';
/** Pesan yang sudah masuk, yang terbaru di atas. */
export const inbox = (s: GameState) => s.chats.filter((c) => c.seen).sort((a, b) => b.at - a.at);
export const openChats = (s: GameState, doorId: number) => s.chats.filter((c) => c.doorId === doorId && isOpen(c)).length;
export const unread = (s: GameState) => s.chats.filter((c) => c.seen && c.unread).length;
export const needsReply = (c: Chat) => c.seen && isOpen(c);

const say = (s: GameState, c: Chat, who: 'tenant' | 'juned', text: string) => { c.lines.push({ who, text, at: nowOf(s) }); c.at = nowOf(s); if (who === 'tenant') c.unread = true; };
const contents = (d: Door) => d.facilities.filter((f) => isFurniture(f)).map((f) => facilities[f].name.toLowerCase());

/** Calon baru melihat iklan. Pesannya masuk di jam tertentu hari itu. */
export function newChat(s: GameState, door: Door, tenant: Applicant['tenant'], tenor: number, roll: () => number) {
  const at = s.day + (7.5 + roll() * 11) / 24, prefer = roll() < 0.5 ? 'pagi' as const : 'sore' as const, pick = roll();
  const topic = askingPrice(door) > tenant.willingness * 1.12 || pick < 0.25 ? 'harga' as const : pick < 0.5 ? 'isi' as const : 'survei' as const;
  const c: Chat = { id: s.nextId++, doorId: door.id, tenant, tenor, at, seen: false, unread: true, nudged: false, step: topic === 'survei' ? 'jadwal' : 'tanya', topic, prefer, wish: null, picky: false, visit: null, applicantId: null, lines: [] };
  if (topic === 'survei') {
    const today = Math.floor((at % 1) * 24) + 3;
    c.wish = prefer === 'sore' && today >= 13 && today <= 18 ? s.day + today / 24 : s.day + 1 + (prefer === 'pagi' ? 9 : 16) / 24;
  }
  const hello = `Halo {juragan}, saya ${tenant.name}. Saya lihat iklan ${door.name} di Kontrak.in.`;
  c.lines.push({ who: 'tenant', at, text: topic === 'survei' ? `${hello} Kamarnya cocok buat saya. Boleh survei ${c.wish! >= s.day + 1 ? 'besok' : 'hari ini'} jam ${clock(c.wish!)}?`
    : topic === 'harga' ? `${hello} Harganya masih bisa kurang sedikit?` : `${hello} Masih kosong? Di dalamnya sudah ada perabot apa saja?` });
  s.chats.push(c);
  return c;
}

/** Waktu survei yang bisa ditawarkan. */
function slots(s: GameState, c: Chat): number[] {
  const now = nowOf(s), soon = Math.ceil(s.hour + 1), fits = (at: number) => !c.picky || ((at % 1) * 24 < 12) === (c.prefer === 'pagi');
  const list = [c.wish ?? 0, soon >= 8 && soon <= 19 ? s.day + soon / 24 : 0, s.day + 1 + 9 / 24, s.day + 1 + 16 / 24];
  return [...new Set(list.map((x) => +x.toFixed(5)))].filter((x) => x > now + 0.5 / 24 && fits(x)).slice(0, 3);
}
export interface Reply { id: string; text: string }
/** Pilihan jawaban juragan di obrolan ini. */
export function replies(s: GameState, c: Chat): Reply[] {
  if (!needsReply(c)) return [];
  const no = { id: 'tolak', text: 'Maaf, belum bisa. Semoga dapat tempat yang cocok ya.' };
  if (c.step === 'tanya') {
    const has = contents(sim.getDoor(s, c.doorId));
    return c.topic === 'harga'
      ? [{ id: 'nego', text: 'Bisa kita bicarakan waktu ketemu. Lihat kamarnya dulu saja.' }, { id: 'pas', text: 'Harganya sudah pas, sesuai iklan.' }, no]
      : [{ id: 'isi', text: has.length ? `Masih kosong. Sudah ada ${has.join(', ')}.` : 'Masih kosong. Kamarnya belum ada perabot, jadi bebas diisi sendiri.' }, { id: 'ketus', text: 'Baca iklannya saja.' }, no];
  }
  return [...slots(s, c).map((at, i) => ({ id: `jam:${at}`, text: at === +(c.wish ?? 0).toFixed(5) ? `Boleh, saya tunggu ${whenText(s, at)}.` : `${i ? 'Kalau' : 'Bisanya'} ${whenText(s, at)}, bagaimana?` })), no];
}

export function reply(s: GameState, chatId: number, id: string): boolean {
  const c = s.chats.find((x) => x.id === chatId), choice = c && replies(s, c).find((r) => r.id === id);
  if (!c || !choice) return false;
  const door = sim.getDoor(s, c.doorId), end = (text: string) => { say(s, c, 'tenant', text); c.step = 'selesai'; };
  say(s, c, 'juned', choice.text);
  c.nudged = false;
  if (id === 'tolak') end('Oh begitu. Baik, terima kasih, {juragan}.');
  else if (id === 'pas' && askingPrice(door) > c.tenant.willingness * 1.12) { door.lostToPrice++; end('Wah, belum masuk di kantong saya. Terima kasih ya, {juragan}.'); }
  else if (id === 'ketus' && c.tenant.harmony < 50) end('Ditanya baik-baik kok begitu. Saya cari yang lain saja.');
  else if (c.step === 'tanya') {
    c.step = 'jadwal';
    say(s, c, 'tenant', id === 'ketus' ? 'Oh, iya. Saya mau lihat langsung saja kalau begitu. Kapan bisa survei?' : id === 'pas' ? 'Baik, saya paham. Saya mau lihat kamarnya dulu. Kapan bisa survei?' : 'Siap, {juragan}. Kapan saya bisa survei?');
  } else {
    const at = +id.slice(4), morning = (at % 1) * 24 < 12;
    // Jam yang dia minta sendiri selalu cocok. Selain itu dia bisa menawar waktu satu kali.
    if (at !== +(c.wish ?? 0).toFixed(5) && morning !== (c.prefer === 'pagi') && !c.picky) {
      c.picky = true;
      say(s, c, 'tenant', c.prefer === 'pagi' ? 'Waduh, siang sampai sore saya kerja. Kalau pagi bisa?' : 'Waduh, pagi saya belum bisa. Kalau siang atau sore bagaimana?');
    } else book(s, c, door, at);
  }
  // Pemain sedang membaca obrolannya.
  c.unread = false;
  return true;
}

function book(s: GameState, c: Chat, door: Door, at: number) {
  const a = sim.addApplicant(s, door, c.tenant, c.tenor);
  // Hari dihitung dari angka yang dibulatkan supaya jam 00.00 tidak jatuh ke hari sebelumnya.
  Object.assign(a, { arriveDay: Math.floor(at), arriveHour: +((at % 1) * 24).toFixed(2), leavesOn: Math.floor(at) + 4, app: true });
  if (door.loc !== 'melati' && !sim.finishViewing(s, a.id)?.fits) {
    say(s, c, 'tenant', 'Setelah saya hitung lagi, harganya belum cocok. Maaf ya, {juragan}.'); c.step = 'selesai';
    return;
  }
  Object.assign(c, { step: 'janji', visit: at, applicantId: a.id });
  say(s, c, 'tenant', door.loc === 'melati' ? `Siap, {juragan}. Sampai ketemu ${whenText(s, at)} di ${door.name}.` : `Siap. Kamarnya saya lihat sendiri dulu, lalu saya ke Kampung Melati ${whenText(s, at)}.`);
}

/** Kamar sudah terisi: iklannya turun dan calon lain diberi tahu. */
export function closeDoor(s: GameState, doorId: number, chosen: number) {
  removeAd(s, doorId);
  for (const c of s.chats.filter((x) => x.doorId === doorId && x.step !== 'selesai')) {
    if (c.applicantId !== chosen) { say(s, c, 'juned', 'Maaf, kamarnya baru saja terisi.'); if (c.seen) say(s, c, 'tenant', 'Yah, telat ya. Terima kasih kabarnya, {juragan}.'); }
    c.step = 'selesai'; c.unread = false;
  }
  s.chats = s.chats.filter((c) => c.seen || c.doorId !== doorId);
}

/** Lama calon menunggu juragan setelah melihat kamar, dalam jam permainan. */
export const WAIT = 4;
/** Sampai kapan dia menunggu. Dia tidak menunggu lewat jam 21. */
export function waitFor(s: GameState, a: Applicant) {
  const now = nowOf(s), arrive = a.arriveDay + a.arriveHour / 24;
  let start = Math.max(now, arrive);
  if ((start % 1) * 24 < 8) start = Math.floor(start) + 8 / 24;
  else if ((start % 1) * 24 >= 21) start = Math.floor(start) + 1 + 8 / 24;
  return Math.min(start + WAIT / 24, Math.floor(start) + 21 / 24);
}

/** Dipanggil setiap jam bergerak: pesan masuk, calon yang mengingatkan, dan calon yang lelah menunggu. */
export function tick(s: GameState): GameEvent[] {
  const now = nowOf(s), out: GameEvent[] = [], tell = (kind: 'pesan' | 'pulang', text: string, doorId: number) => out.push({ day: s.day, kind, text, doorId });
  for (const a of [...s.applicants]) {
    if (a.stage !== 'cari') continue;
    a.waitUntil ??= waitFor(s, a);
    if (now < a.waitUntil) continue;
    const door = sim.getDoor(s, a.doorId), c = s.chats.find((x) => x.applicantId === a.id);
    sim.rejectApplicant(s, a.id);
    if (c) { say(s, c, 'tenant', 'Saya sudah menunggu, tapi {juragan} tidak datang. Saya pulang dulu ya.'); c.step = 'selesai'; }
    out.push(sim.emit(s, 'pulang', `${a.tenant.name} lelah menunggu {juragan} soal ${door.name}, lalu pulang.`, door.id));
  }
  for (const c of s.chats) {
    const door = sim.getDoor(s, c.doorId);
    if (!c.seen) {
      if (now < c.at) continue;
      c.seen = true;
      tell('pesan', `Kontrak.in, ${c.tenant.name} soal ${door.name}: “${c.topic === 'survei' ? 'Boleh survei kamarnya?' : c.topic === 'harga' ? 'Harganya masih bisa kurang?' : 'Masih kosong?'}”`, door.id);
    }
    if (c.step === 'janji') {
      if (!s.applicants.some((a) => a.id === c.applicantId)) c.step = 'selesai';
      else if (c.visit && now >= c.visit) { c.visit = null; say(s, c, 'tenant', 'Saya sudah sampai ya, {juragan}.'); tell('pesan', `${c.tenant.name} sudah datang untuk survei ${door.name}.`, door.id); }
    } else if (isOpen(c)) {
      const quiet = now - c.at + (c.nudged ? NUDGE : 0);
      if (quiet >= PATIENCE) { say(s, c, 'tenant', 'Ya sudah, saya cari kontrakan lain saja. Terima kasih.'); c.step = 'selesai'; out.push(sim.emit(s, 'pulang', `${c.tenant.name} tidak mendapat balasan di Kontrak.in dan mencari tempat lain.`, door.id)); }
      else if (!c.nudged && quiet >= NUDGE) { say(s, c, 'tenant', 'Halo, {juragan}? Kamarnya masih ada?'); c.nudged = true; }
    }
  }
  // Obrolan lama dibuang supaya simpanan tetap kecil.
  const done = s.chats.filter((c) => c.step === 'selesai').sort((a, b) => b.at - a.at).slice(12);
  if (done.length) s.chats = s.chats.filter((c) => !done.includes(c));
  return out;
}
