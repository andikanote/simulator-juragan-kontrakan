import economy from '../data/economy.json';
import doorData from '../data/doors.json';
import facilities from '../data/facilities.json';
import tenantData from '../data/tenants.json';
import * as talkWith from './interview';
import { between, clamp, pick, rand, rupiah } from './random';
import { LOCATIONS, buyBlocker, canTravel, makeDoors, terms, upfront, type PayWay } from './expansion';
import { DESIGNS, PHASES, PLOT_INFO, TOP_TIER, activeBuild, buildBlocker, buildCost, buildDays, buildOn, designIds, newDoors, oldRow, phaseAt, progress, upgradeBlocker, upgradeCost } from './build';
import { closeDoor, newChat, openChats, tick, waitFor } from './kontrakin';
import { answerOffer, budgetOf } from './offer';
import { FULL_SET, askingPrice, escapeChance, fairOf, isFurniture, leaseTotal, roundPrice } from './rent';
import type {
  Applicant, Approach, DesignId, Door, DoorStatus, EventKind, FacilityId, GameEvent, GameState, Lease, Ledger, LocationId, Tenant, TenantType,
} from './types';

/** Kalender: tiap game baru mulai 1 Januari. Februari selalu 28 hari, tidak ada tahun kabisat. */
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], YEAR = 365;
export { rupiah };
const emptyLedger = (): Ledger => ({ rent: 0, upkeep: 0, repairs: 0, facilities: 0, property: 0, other: 0 });

export function newGame(seed = Date.now() | 0): GameState {
  const s: GameState = {
    version: 1, owner: '', rng: seed, nextId: 1, day: 1, hour: 15.5,
    cash: economy.startCash, reputation: economy.startReputation,
    doors: doorData.map((d) => ({
      ...d, loc: 'melati' as const, facilities: [...d.facilities] as FacilityId[], priceFactor: 1, lease: null, damage: null, dirty: false, lostToPrice: 0,
    })),
    applicants: [], chats: [], builds: [oldRow()], ledger: emptyLedger(), reports: [], losses: [], log: [],
    mortgage: null, loan: { taken: false, left: 0 }, negativeMonths: 0,
    stopOn: { jatuh_tempo: true, calon: true, kerusakan: true, kabur: true }, testerAnswer: null,
  };
  // Semua pintu kosong. Hari pertama datang satu calon untuk tiap pintu.
  while (s.applicants.length < 3) {
    const a = addApplicant(s, s.doors[s.applicants.length]);
    if (!fits(a, askingPrice(getDoor(s, a.doorId)))) s.applicants.pop();
  }
  // Datang bergantian, supaya pemain sempat menemui satu per satu.
  s.applicants.forEach((a, i) => { a.arriveDay = 1; a.arriveHour = [15.5, 16.1, 17.2][i]; });
  return s;
}

export const getDoor = (s: GameState, id: number): Door => {
  const door = s.doors.find((d) => d.id === id);
  if (!door) throw new Error(`Pintu ${id} tidak ada`);
  return door;
};
/** `day` hari ke berapa sejak mulai main. Bulannya dihitung terus: Januari tahun kedua adalah bulan 13. */
function calendar(day: number) {
  const year = Math.floor((day - 1) / YEAR); let date = day - year * YEAR, m = 0;
  while (date > LENGTHS[m]) date -= LENGTHS[m++];
  return { year, m, date };
}
export const monthOf = (day: number) => { const c = calendar(day); return c.year * 12 + c.m + 1; };
export const dayOfMonth = (day: number) => calendar(day).date;
/** Tanggal yang sama beberapa bulan kemudian. Dari tanggal 31 ke bulan yang lebih pendek, jatuhnya di hari terakhir bulan itu. */
export function addMonths(day: number, months: number) {
  const c = calendar(day), total = c.year * 12 + c.m + months, m = total % 12;
  return Math.floor(total / 12) * YEAR + LENGTHS.slice(0, m).reduce((a, b) => a + b, 0) + Math.min(c.date, LENGTHS[m]);
}
export const isWeekend = (day: number) => day % 7 === 6 || day % 7 === 0;
export const dateText = (day: number) => { const c = calendar(day); return `${c.date} ${MONTHS[c.m]}${c.year ? ` thn ${c.year + 1}` : ''}`; };
export const daysLate = (s: GameState, lease: Lease) => (lease.arrears ? s.day - lease.arrears.startDay + 1 : 0);
export const excuseOf = (lease: Lease) => tenantData.excuses[lease.arrears?.excuse ?? 0];

export interface LeaseInfo {
  /** Hari yang tersisa sampai masa sewa habis, dan bagian yang sudah lewat 0-1. */
  left: number; passed: number;
  /** Yang sudah dibayar untuk masa sewa ini. */
  paid: number;
  /** Uang berikutnya yang ditunggu. `in` negatif berarti sudah lewat sekian hari. */
  next: { kind: 'sewa' | 'perpanjang' | 'cicilan' | 'tunggakan'; day: number; in: number; amount: number };
}
/** Masa sewa dan pembayaran berikutnya di satu pintu, null kalau kosong. */
export function leaseInfo(s: GameState, door: Door): LeaseInfo | null {
  const l = door.lease;
  if (!l) return null;
  const ar = l.arrears, next = (kind: LeaseInfo['next']['kind'], day: number, amount: number) => ({ kind, day, in: day - s.day, amount });
  return {
    left: Math.max(0, l.endDay - s.day), passed: clamp((s.day + s.hour / 24 - l.startDay) / Math.max(1, l.endDay - l.startDay), 0, 1),
    paid: l.monthly * l.tenor,
    next: l.renewal ? next('perpanjang', l.renewal.expires, leaseTotal(l.renewal.monthly, l.renewal.tenor))
      : ar?.plan ? next('cicilan', ar.plan.nextDay, Math.min(ar.plan.amount, ar.debt))
        : ar ? next('tunggakan', ar.startDay, ar.debt)
          : next('sewa', l.endDay, askingPrice(door, l.furnished)),
  };
}

export function doorStatus(door: Door): DoorStatus {
  if (door.damage) return 'rusak';
  if (!door.lease) return 'kosong';
  return door.lease.arrears ? 'menunggak' : 'terisi';
}

export function emit(s: GameState, kind: EventKind, text: string, doorId?: number): GameEvent {
  const e: GameEvent = { day: s.day, kind, text, doorId };
  s.log.unshift(e);
  s.log.length = Math.min(s.log.length, 80);
  return e;
}
function money(s: GameState, amount: number, bucket: keyof Ledger) {
  s.cash += amount;
  s.ledger[bucket] += amount;
}
const addRep = (s: GameState, v: number) => { s.reputation = clamp(s.reputation + v, 0, 100); };

// ---------- Calon penyewa ----------

function makeTenant(s: GameState, door: Door): Tenant {
  const types = (Object.keys(tenantData.types) as TenantType[]).filter((t) => door.area >= tenantData.types[t].minArea);
  // Tiap lokasi punya peminat utama.
  const usual = types.filter((t) => LOCATIONS[door.loc].types.includes(t));
  const type = pick(s, usual.length && rand(s) < 0.65 ? usual : types);
  const info = tenantData.types[type];
  const used = new Set([...s.applicants.map((a) => a.tenant.name), ...s.chats.map((c) => c.tenant.name), ...s.doors.map((d) => d.lease?.tenant.name)]);
  const unused = tenantData.names.filter((n) => !used.has(n));
  const matches = info.wants.filter((w) => !isFurniture(w as FacilityId) && door.facilities.includes(w as FacilityId)).length;
  const trait = () => Math.round((between(s, 5, 100) + between(s, 5, 100)) / 2);
  const tenant: Tenant = {
    name: pick(s, unused.length ? unused : tenantData.names),
    type, honesty: trait(), finance: trait(), tidiness: trait(), harmony: trait(),
    willingness: roundPrice(fairOf(door) * (info.budget * between(s, 0.9, 1.2) + matches * 0.05)),
    own: rand(s) < info.own, extra: between(s, 0.85, 1.5), loyal: false,
  };
  tenant.profile = talkWith.makeProfile(s, tenant);
  return tenant;
}

const fits = (a: Applicant, asking: number) => asking <= a.tenant.willingness * 1.12;

export function addApplicant(s: GameState, door: Door, tenant = makeTenant(s, door), tenor = pick(s, tenantData.types[tenant.type].tenors)): Applicant {
  const a: Applicant = {
    id: s.nextId++, doorId: door.id, tenant, tenor,
    tries: 0, deal: null, countered: false, refused: '', leavesOn: s.day + 5,
    stage: 'lihat', arriveDay: s.day, arriveHour: between(s, 8, 15.5), patience: tenant.harmony < 35 ? 4 : tenant.harmony > 70 ? 6 : 5,
    asked: [], papers: false, docs: [], confronted: [], lines: [],
  };
  s.applicants.push(a);
  return a;
}

/** Calon pulang malam hari dan datang lagi besok pagi. */
export const isAround = (s: GameState, a: Applicant) =>
  s.hour < 21 && (s.day > a.arriveDay ? s.hour >= 8 : s.day === a.arriveDay && s.hour >= a.arriveHour);

/** Calon baru datang di jamnya sendiri, calon kemarin kembali jam 8. */
const comesAt = (s: GameState, a: Applicant) => (a.arriveDay === s.day ? a.arriveHour : a.arriveDay < s.day ? 8 : Infinity);
/** Jam datang calon berikutnya hari ini, 0 kalau tidak ada yang ditunggu. */
export const nextArrival = (s: GameState) => s.applicants.map((a) => comesAt(s, a)).filter((h) => h > s.hour && h < 24).sort((a, b) => a - b)[0] ?? 0;

/** Majukan jam. `arrived` benar kalau ada calon yang baru tiba di selang itu. Ganti hari diurus pemanggilnya. */
export function advanceClock(s: GameState, hours: number): { arrived: boolean; midnight: boolean } {
  const from = s.hour;
  s.hour += hours;
  const arrived = s.applicants.some((a) => comesAt(s, a) > from && comesAt(s, a) <= s.hour);
  if (s.hour < 24) return { arrived, midnight: false };
  s.hour -= 24;
  return { arrived, midnight: true };
}

export function finishViewing(s: GameState, applicantId: number): { fits: boolean; text: string } | null {
  const a = s.applicants.find((x) => x.id === applicantId);
  if (!a || a.stage !== 'lihat') return null;
  const door = getDoor(s, a.doorId);
  const r = talkWith.finishViewing(a, door, askingPrice(door));
  if (!r.fits) { door.lostToPrice++; rejectApplicant(s, a.id); }
  else a.waitUntil = waitFor(s, a);
  return r;
}

export function setPriceFactor(s: GameState, doorId: number, factor: number) {
  const door = getDoor(s, doorId);
  door.priceFactor = clamp(factor, economy.priceMin, economy.priceMax);
}

/** Alasan calon belum bisa diterima, kosong kalau semua syarat lengkap. */
export function blocker(s: GameState, a: Applicant): string {
  const door = getDoor(s, a.doorId);
  if (door.lease) return `${door.name} sudah terisi.`;
  if (door.damage) return `Perbaiki dulu kerusakan di ${door.name}.`;
  if (door.dirty) return `Bersihkan dulu ${door.name}.`;
  const missing = talkWith.missingDocs(a);
  // Jangan bocorkan status menikah sebelum pemain mengetahuinya sendiri.
  if (missing.length) return `Belum diperiksa: ${missing.filter((d) => d !== 'kk' || talkWith.knowsMarried(a)).map((d) => talkWith.DOCS[d]).join(', ')}.`;
  if (!a.asked.includes('perabot')) return 'Tanyakan dulu apakah dia sudah punya perabot.';
  return '';
}

/** Menawarkan kamar kosongan atau bersama perabot. Calon yang memutuskan. */
export function offerRoom(s: GameState, applicantId: number, furnished: boolean): 'setuju' | 'nawar' | 'tolak' | null {
  const a = s.applicants.find((x) => x.id === applicantId);
  if (!a || !a.papers || a.refused || (a.deal && !a.countered) || blocker(s, a)) return null;
  const door = getDoor(s, a.doorId);
  if (furnished && !door.facilities.some(isFurniture)) return null;
  return answerOffer(s, a, door, furnished, rand(s));
}

/** Pak Juned menerima harga yang sudah disetujui calon. */
export function acceptApplicant(s: GameState, applicantId: number): GameEvent | null {
  const a = s.applicants.find((x) => x.id === applicantId);
  if (!a) return null;
  const door = getDoor(s, a.doorId);
  if (!a.deal || a.refused || blocker(s, a)) return null;
  const { monthly, furnished } = a.deal;
  door.lease = {
    tenant: a.tenant, monthly, furnished, tenor: a.tenor, startDay: s.day, endDay: addMonths(s.day, a.tenor), renewal: null, arrears: null,
  };
  door.lostToPrice = 0;
  const total = leaseTotal(monthly, a.tenor);
  money(s, total, 'rent');
  s.applicants = s.applicants.filter((x) => x.doorId !== door.id);
  closeDoor(s, door.id, a.id);
  return emit(s, 'bayar', `${a.tenant.name} masuk ${door.name}${furnished ? ' lengkap dengan perabot' : ''} untuk ${a.tenor} bulan dan membayar ${rupiah(total)}.`, door.id);
}

/** Alat tester: semua kamar kosong diisi penyewa yang bayarnya lancar. Kamar rusak dan kotor dibereskan dulu. */
export function fillRooms(s: GameState): GameEvent | null {
  const empty = s.doors.filter((d) => !d.lease);
  let paid = 0;
  for (const door of empty) {
    door.damage = null; door.dirty = false; door.lostToPrice = 0;
    const tenant = makeTenant(s, door), tenor = Math.max(...tenantData.types[tenant.type].tenors), monthly = askingPrice(door);
    tenant.honesty = Math.max(tenant.honesty, 75); tenant.finance = Math.max(tenant.finance, 75);
    door.lease = { tenant, monthly, furnished: !tenant.own && door.facilities.some(isFurniture), tenor, startDay: s.day, endDay: addMonths(s.day, tenor), renewal: null, arrears: null };
    paid += leaseTotal(monthly, tenor);
    closeDoor(s, door.id, 0);
  }
  if (!empty.length) return null;
  s.applicants = s.applicants.filter((a) => !getDoor(s, a.doorId).lease);
  money(s, paid, 'rent');
  return emit(s, 'bayar', `${empty.length} kamar terisi. Sewa ${rupiah(paid)} masuk kas.`);
}

export function rejectApplicant(s: GameState, applicantId: number) {
  s.applicants = s.applicants.filter((x) => x.id !== applicantId);
}

// ---------- Perpanjangan ----------

export function acceptRenewal(s: GameState, doorId: number): GameEvent | null {
  const door = getDoor(s, doorId);
  const lease = door.lease;
  if (!lease?.renewal) return null;
  const { tenor, monthly } = lease.renewal;
  const total = leaseTotal(monthly, tenor);
  Object.assign(lease, { tenor, monthly, startDay: lease.endDay, endDay: addMonths(lease.endDay, tenor), renewal: null });
  money(s, total, 'rent');
  return emit(s, 'bayar', `${lease.tenant.name} memperpanjang ${door.name} ${tenor} bulan dan membayar ${rupiah(total)}.`, door.id);
}

export function rejectRenewal(s: GameState, doorId: number): GameEvent | null {
  const door = getDoor(s, doorId);
  if (!door.lease?.renewal) return null;
  const name = door.lease.tenant.name;
  door.lease = null;
  return emit(s, 'pindah', `${name} pindah baik-baik dari ${door.name}.`, door.id);
}

// ---------- Tunggakan ----------

function payDebt(s: GameState, door: Door, amount: number): GameEvent {
  const lease = door.lease!;
  const ar = lease.arrears!;
  const paid = Math.min(amount, ar.debt);
  ar.debt -= paid;
  money(s, paid, 'rent');
  if (ar.debt > 0) return emit(s, 'bayar', `${lease.tenant.name} mencicil ${rupiah(paid)}. Sisa utang ${rupiah(ar.debt)}.`, door.id);
  // Utang menutup bulan-bulan yang sudah ditempati, jadi masa sewa maju sebanyak itu.
  Object.assign(lease, { tenor: 1, startDay: ar.startDay, endDay: addMonths(ar.startDay, ar.monthsBilled), arrears: null });
  return emit(s, 'bayar', `${lease.tenant.name} melunasi tunggakan ${door.name}, ${rupiah(paid)} masuk kas.`, door.id);
}

export type ArrearsStage = 'pesan' | 'datang' | 'bukti' | 'surat' | 'akhiri';
export function arrearsStage(late: number): ArrearsStage {
  if (late <= 7) return 'pesan';
  if (late <= 30) return 'datang';
  if (late <= 60) return 'bukti';
  if (late <= 90) return 'surat';
  return 'akhiri';
}

export function sendReminder(s: GameState, doorId: number): string {
  const door = getDoor(s, doorId);
  const lease = door.lease;
  const ar = lease?.arrears;
  if (!lease || !ar || s.day - ar.lastReminder < 2) return '';
  ar.lastReminder = s.day;
  const t = lease.tenant;
  const base = arrearsStage(daysLate(s, lease)) === 'pesan' ? 0.1 + 0.4 * (t.honesty / 100) * (t.finance / 100) : 0.03;
  if (!ar.plan && rand(s) < base) {
    payDebt(s, door, ar.debt);
    return `${t.name}: “Maaf lupa, {juragan}! Sudah saya transfer semua ya.”`;
  }
  return pick(s, [`${t.name} membaca pesan, tapi belum membalas.`, `${t.name}: “Siap {juragan}, segera ya.”`, `${t.name}: “Besok, {juragan}.”`]);
}

export function isHome(s: GameState, door: Door): boolean {
  const lease = door.lease;
  if (!lease) return false;
  // Berangkat bergantian antara jam 6 dan 9, pulang antara jam 14.30 dan 16. Setelah itu semua ada.
  if (s.hour >= 14.5 + (door.id * 5 % 7) / 7 * 1.5 || s.hour < 6 + (door.id * 3 % 8) / 8 * 3) return true;
  // Siang hari hanya sebagian yang ada. Tetap sama sepanjang hari itu.
  return lease.tenant.type === 'keluarga' || (s.day * 7 + door.id * 13) % 10 < 3;
}

export interface Visit { doorId: number; score: number; rounds: number; lines: { who: 'tenant' | 'juned' | 'note'; text: string }[]; done: boolean }

export const canVisit = (s: GameState, door: Door) => !!door.lease?.arrears && daysLate(s, door.lease) >= 8 && door.lease.arrears.lastVisit !== s.day;

export function startVisit(s: GameState, doorId: number): Visit | null {
  const door = getDoor(s, doorId);
  if (!canVisit(s, door) || !isHome(s, door)) return null;
  const lease = door.lease!;
  const ar = lease.arrears!;
  ar.lastVisit = s.day;
  return {
    doorId, score: 10 + ar.rapport + (ar.letterSent ? 12 : 0), rounds: 0, done: false,
    lines: [
      { who: 'juned', text: `Permisi, ${lease.tenant.name}. Nah, begini, soal sewa ${door.name}.` },
      { who: 'tenant', text: excuseOf(lease).text },
    ],
  };
}

export function talk(s: GameState, v: Visit, approach: Approach) {
  if (v.done || v.rounds >= 3) return;
  const lease = getDoor(s, v.doorId).lease!;
  const ar = lease.arrears!;
  const { genuine } = excuseOf(lease);
  const say = (juned: string, answer: string, note: string, gain: number) => {
    v.lines.push({ who: 'juned', text: juned }, { who: 'tenant', text: answer }, { who: 'note', text: note });
    v.score = clamp(v.score + gain, 0, 100);
  };
  if (approach === 'sabar') {
    if (genuine) say('Saya mengerti. Kita cari jalan keluarnya, ya.', 'Terima kasih, {juragan}. Saya sebenarnya malu, uangnya memang belum cukup.', 'Bahunya turun. Matanya berkaca-kaca, dan dia mulai jujur soal uangnya.', 24);
    else say('Saya mengerti. Kita cari jalan keluarnya, ya.', 'Iya, {juragan}. Nanti pasti saya bayar.', 'Dia cepat-cepat mengangguk dan melirik jam.', 5);
  } else if (approach === 'tegas') {
    if (genuine) {
      say('Janji harus ditepati. Saya butuh kepastian hari ini.', 'Saya nggak lari, {juragan}. Saya cuma butuh waktu.', 'Dia menunduk dan diam. Tetangga sebelah ikut menengok.', 3);
      addRep(s, -1);
    } else say('Janji harus ditepati. Saya butuh kepastian hari ini.', 'Eh... iya, {juragan}. Sebentar, saya hitung dulu.', 'Senyumnya hilang. Dia mulai menghitung sesuatu di jarinya.', 20);
  } else if (ar.evidenceFound) {
    if (genuine) say('Saya lihat buktinya. Ternyata memang berat ya.', 'Benar, {juragan}. Terima kasih sudah percaya.', 'Dia lega karena {juragan} percaya.', 30);
    else say('Lalu yang di depan kamar itu apa?', 'Eh... itu... titipan teman, {juragan}.', 'Dia menggaruk kepala. Alasannya habis.', 42);
  } else if (genuine) say('Boleh ceritakan lebih lengkap?', 'Ceritanya panjang, {juragan}. Tapi semuanya benar, bisa dicek.', 'Ceritanya runtut, dan detailnya sama walau ditanya dua kali.', 12);
  else say('Boleh ceritakan lebih lengkap?', 'Ya... pokoknya begitu, {juragan}. Kemarin... eh, minggu lalu, ya?', 'Ceritanya berubah di tengah jalan. Ada yang tidak cocok.', 12);
  v.rounds++;
}

/** Penutup adegan menagih: minta lunas atau tawarkan cicilan tiga kali. */
export function closeVisit(s: GameState, v: Visit, ask: 'lunas' | 'cicil'): string {
  const door = getDoor(s, v.doorId);
  const lease = door.lease!;
  const ar = lease.arrears!;
  const { genuine } = excuseOf(lease);
  v.done = true;
  ar.rapport = Math.round(v.score * 0.4);
  const name = lease.tenant.name, answer = (text: string) => { v.lines.push({ who: 'tenant', text }); };
  v.lines.push({ who: 'juned', text: ask === 'lunas' ? 'Bagaimana kalau dilunasi hari ini?' : 'Kalau begitu, dicicil tiga kali saja, ya?' });
  if (ask === 'lunas') {
    const able = genuine ? 0.15 + lease.tenant.finance / 200 : 0.9;
    if (rand(s) < (v.score / 100) * able) {
      const debt = ar.debt;
      payDebt(s, door, debt);
      answer('Ini, {juragan}. Saya lunasi sekarang, ya.');
      return `${name} masuk sebentar lalu keluar membawa amplop. ${rupiah(debt)} lunas.`;
    }
    answer('Belum bisa sekarang, {juragan}. Beri saya waktu.');
    return `${name} belum membayar. Coba lagi besok.`;
  }
  if (rand(s) < 0.35 + v.score / 90) {
    const amount = Math.ceil(ar.debt / 3 / 1000) * 1000;
    ar.plan = { amount, left: 3, nextDay: s.day + 7 };
    payDebt(s, door, amount);
    if (door.lease?.arrears?.plan) door.lease.arrears.plan.left = 2;
    answer('Setuju, {juragan}. Saya cicil, ya. Terima kasih.');
    return `${name} setuju mencicil. ${rupiah(amount)} dibayar sekarang, sisanya tiap 7 hari.`;
  }
  answer('Nanti saya pikirkan dulu, {juragan}.');
  return `${name} belum setuju mencicil. Coba lagi besok.`;
}

export function findEvidence(s: GameState, doorId: number): string {
  const lease = getDoor(s, doorId).lease;
  if (!lease?.arrears || daysLate(s, lease) < 31) return '';
  lease.arrears.evidenceFound = true;
  return excuseOf(lease).evidence;
}

export function sendLetter(s: GameState, doorId: number): string {
  const lease = getDoor(s, doorId).lease;
  if (!lease?.arrears || daysLate(s, lease) < 61 || lease.arrears.letterSent) return '';
  lease.arrears.letterSent = true;
  return `Surat peringatan diterima ${lease.tenant.name}. Tagihan berikutnya akan lebih didengar.`;
}

export function mediate(s: GameState, doorId: number): string {
  const door = getDoor(s, doorId);
  const lease = door.lease;
  const ar = lease?.arrears;
  if (!lease || !ar || daysLate(s, lease) < 61 || ar.mediated) return '';
  ar.mediated = true;
  if (!ar.plan && rand(s) < 0.45 + ar.rapport / 100 + (ar.letterSent ? 0.15 : 0)) {
    const amount = Math.ceil(ar.debt / 3 / 1000) * 1000;
    ar.plan = { amount, left: 3, nextDay: s.day + 7 };
    return `Setelah rapat yang sempat ditunda dua kali, Pak RT berhasil. ${lease.tenant.name} akan mencicil ${rupiah(amount)} tiap 7 hari.`;
  }
  return 'Pak RT sudah menengahi, tapi belum ada kesepakatan. Paling tidak prosesnya tercatat.';
}

export function endLease(s: GameState, doorId: number): GameEvent | null {
  const door = getDoor(s, doorId);
  const lease = door.lease;
  if (!lease?.arrears || daysLate(s, lease) <= 90) return null;
  const { mediated, letterSent, debt } = lease.arrears;
  const proper = mediated && letterSent;
  if (!proper) addRep(s, -8);
  s.losses.push({ name: lease.tenant.name, door: door.name, amount: debt, day: s.day });
  door.lease = null;
  door.dirty = true;
  return emit(s, 'pindah', `Sewa ${lease.tenant.name} di ${door.name} diakhiri. ${proper ? 'Prosesnya rapi, warga maklum.' : 'Warga menilai caranya terburu-buru.'}`, door.id);
}

// ---------- Kamar dan uang ----------

export function cleanDoor(s: GameState, doorId: number) { getDoor(s, doorId).dirty = false; }

export function repairDoor(s: GameState, doorId: number): boolean {
  const door = getDoor(s, doorId);
  if (!door.damage || s.cash < door.damage.cost) return false;
  money(s, -door.damage.cost, 'repairs');
  if (s.day - door.damage.since <= 3) addRep(s, 3);
  door.damage = null;
  return true;
}

export function buyFacility(s: GameState, doorId: number, id: FacilityId): boolean {
  const door = getDoor(s, doorId);
  if (door.facilities.includes(id) || s.cash < facilities[id].cost) return false;
  money(s, -facilities[id].cost, 'facilities');
  door.facilities.push(id);
  // Calon yang sedang menunggu ikut menghargai kamar yang lebih baik.
  if (!isFurniture(id)) for (const a of s.applicants) if (a.doorId === doorId) a.tenant.willingness += facilities[id].rent;
  return true;
}

/** Perabot yang kurang untuk isi lengkap. */
export const missingSet = (door: Door) => FULL_SET.filter((f) => !door.facilities.includes(f));
export function buyFullSet(s: GameState, doorId: number): boolean {
  const need = missingSet(getDoor(s, doorId));
  if (!need.length || s.cash < need.reduce((n, f) => n + facilities[f].cost, 0)) return false;
  return need.every((f) => buyFacility(s, doorId, f));
}

export function sellFacility(s: GameState, doorId: number, id: FacilityId): boolean {
  const door = getDoor(s, doorId);
  if (!door.facilities.includes(id)) return false;
  door.facilities = door.facilities.filter((f) => f !== id);
  money(s, facilities[id].cost * economy.resaleFactor, 'other');
  return true;
}

export function takeLoan(s: GameState): boolean {
  if (s.loan.taken || s.cash >= 0) return false;
  s.loan = { taken: true, left: economy.loanAmount };
  s.negativeMonths = 0;
  money(s, economy.loanAmount, 'other');
  return true;
}

export const isBankrupt = (s: GameState) => s.cash < 0 && s.loan.taken && s.negativeMonths >= 2;

// ---------- Lokasi baru ----------

export function buyLocation(s: GameState, id: LocationId, way: PayWay): GameEvent | null {
  if (buyBlocker(s, id, way)) return null;
  const t = terms(id), l = LOCATIONS[id];
  money(s, -upfront(id, way), 'property');
  if (way === 'cicil') s.mortgage = { loc: id, monthly: t.monthly, left: t.months };
  s.doors.push(...makeDoors(id));
  return emit(s, 'beli', `${l.name} di Jakarta ${l.kota[0].toUpperCase()}${l.kota.slice(1)} resmi milik {juragan}. ${l.doors.length} pintu siap disewakan.`);
}

/** Berangkat ke lokasi lain. Waktu berjalan selama perjalanan. */
export function travelTo(s: GameState, id: LocationId): boolean {
  if (!canTravel(s, id)) return false;
  s.hour += LOCATIONS[id].travel;
  return true;
}

// ---------- Membangun di lahan sendiri ----------

export function startBuild(s: GameState, plot: number, design: DesignId): GameEvent | null {
  if (buildBlocker(s, plot, design)) return null;
  const cost = buildCost(plot, design);
  money(s, -cost, 'property');
  s.builds.push({ plot, design, start: s.day + s.hour / 24, phase: 0, done: false, doors: [] });
  return emit(s, 'beli', `${DESIGNS[design].name} mulai dibangun di ${PLOT_INFO[plot].name}. ${rupiah(cost)} dibayar, selesai dalam ${DESIGNS[design].days} hari.`);
}

/** Naik tingkat. Bangunannya tetap dihuni, jadi sewa yang sedang berjalan tidak terganggu. */
export function startUpgrade(s: GameState, plot: number, design: DesignId): GameEvent | null {
  const b = buildOn(s, plot);
  if (!b || upgradeBlocker(s, b, design)) return null;
  const cost = upgradeCost(b, design);
  money(s, -cost, 'property');
  Object.assign(b, { from: b.design, design, start: s.day + s.hour / 24, phase: 0, done: false });
  return emit(s, 'beli', `${PLOT_INFO[plot].name} mulai dinaikkan jadi ${DESIGNS[design].name}. ${rupiah(cost)} dibayar, selesai dalam ${buildDays(b)} hari. Penyewanya tetap tinggal.`);
}
/** Alat tester: semua bangunan langsung naik ke tingkat teratas, gratis. */
export function upgradeAll(s: GameState): GameEvent | null {
  finishBuild(s);
  const top = designIds.find((id) => DESIGNS[id].tier === TOP_TIER)!, list = s.builds.filter((b) => b.done && b.design !== top);
  for (const b of list) { Object.assign(b, { from: b.design, design: top, start: s.day + s.hour / 24, phase: 0, done: false }); finishBuild(s); }
  return list.length ? emit(s, 'selesai', `${list.length} bangunan sekarang ${DESIGNS[top].name}.`) : null;
}

/** Alat tester: bangunan yang sedang dikerjakan langsung jadi, tanpa biaya tambahan. */
export function finishBuild(s: GameState): GameEvent | null {
  const b = activeBuild(s);
  return b ? tickBuild(s, b.start + buildDays(b) + 0.001) : null;
}

/** Alat tester: semua lahan yang masih kosong langsung berdiri bangunan, gratis. */
export function buildAll(s: GameState, design: DesignId = 'petak'): GameEvent | null {
  const before = s.doors.length;
  finishBuild(s);
  PLOT_INFO.forEach((_, plot) => {
    if (s.builds.some((b) => b.plot === plot)) return;
    s.builds.push({ plot, design, start: s.day + s.hour / 24, phase: 0, done: false, doors: [] });
    finishBuild(s);
  });
  return s.doors.length > before ? emit(s, 'selesai', `Semua lahan sudah terbangun. Bertambah ${s.doors.length - before} pintu.`) : null;
}
/** Alat tester: kas bertambah tanpa tercatat di buku bulanan. */
export function giveCash(s: GameState, amount: number): GameEvent {
  s.cash += amount;
  return emit(s, 'bayar', `Kas ditambah ${rupiah(amount)}.`);
}

/** Memajukan pembangunan sampai saat `now`. Mengembalikan kejadian kalau tahapnya berganti atau selesai. */
export function tickBuild(s: GameState, now: number): GameEvent | null {
  const b = activeBuild(s);
  if (!b) return null;
  const p = progress(b, now), phase = phaseAt(p);
  if (p >= 1) {
    const doors = newDoors(b), kept = s.doors.filter((d) => b.doors.includes(d.id)), renov = !!b.from;
    // Kamar lama ikut mendapat fasilitas desain baru, dan yang sudah dibeli sendiri tidak hilang.
    for (const d of kept) { d.facilities = [...new Set([...d.facilities, ...DESIGNS[b.design].facilities])]; d.damage = null; }
    b.done = true; b.doors.push(...doors.map((d) => d.id)); delete b.from;
    s.doors.push(...doors);
    addRep(s, 2);
    if (renov) return emit(s, 'selesai', `${PLOT_INFO[b.plot].name} sekarang ${DESIGNS[b.design].name}.${doors.length ? ` Bertambah ${doors.length} pintu, ${doors[0].name} sampai ${doors.at(-1)!.name}.` : ''} Harga pasangnya ikut naik.`);
    return emit(s, 'selesai', `${DESIGNS[b.design].name} selesai. ${doors[0].name} sampai ${doors.at(-1)!.name} siap disewakan.`);
  }
  if (phase <= b.phase) return null;
  b.phase = phase;
  return emit(s, 'info', `Tahap ${PHASES[phase].name.toLowerCase()} dimulai. ${PHASES[phase].text}`);
}

// ---------- Pergantian hari ----------

export function advanceDay(s: GameState): GameEvent[] {
  const out: GameEvent[] = [];
  const push = (kind: EventKind, text: string, doorId?: number) => out.push(emit(s, kind, text, doorId));
  s.day++;
  const built = tickBuild(s, s.day);
  if (built) out.push(built);

  for (const door of s.doors) {
    if (door.lease) tickLease(s, door, push);
    tickDamage(s, door, push);
  }

  s.applicants = s.applicants.filter((a) => a.leavesOn > s.day && !a.refused);
  // Yang kemarin belum sempat selesai melihat kamar dianggap sudah memutuskan.
  for (const a of [...s.applicants]) if (a.stage === 'lihat' && a.arriveDay < s.day) finishViewing(s, a.id);
  for (const door of s.doors) {
    if (door.lease || door.damage || door.dirty || s.applicants.filter((a) => a.doorId === door.id).length + openChats(s, door.id) >= 2) continue;
    // Tanpa iklan hanya orang yang kebetulan lewat dan membaca papan Kosong.
    const chance = (door.ad ? 1.1 : 0.3) * 0.28 * (1.9 - door.priceFactor) * (0.6 + s.reputation / 100) * (isWeekend(s.day) ? 1.6 : 1);
    if (rand(s) < Math.min(0.95, chance)) {
      const remote = door.loc !== 'melati';
      if (remote && s.applicants.filter((a) => getDoor(s, a.doorId).loc !== 'melati').length >= economy.maxRemoteApplicants) continue;
      if (!remote && s.applicants.filter((a) => getDoor(s, a.doorId).loc === 'melati').length >= economy.maxLocalApplicants) continue;
      if (door.ad) {
        const tenant = makeTenant(s, door);
        newChat(s, door, tenant, pick(s, tenantData.types[tenant.type].tenors), () => rand(s));
        continue;
      }
      const a = addApplicant(s, door);
      if (!remote) push('calon', `${a.tenant.name} datang untuk melihat ${door.name}.`, door.id);
      // Kamar di lokasi lain sudah dilihat sendiri, lalu calon datang ke Kampung Melati.
      else if (finishViewing(s, a.id)?.fits) push('calon', `${a.tenant.name} cocok dengan ${door.name} di ${LOCATIONS[door.loc].name} dan datang mencari {juragan}.`, door.id);
    }
  }

  out.push(...tick(s));
  if (dayOfMonth(s.day) === 1) closeMonth(s, push);
  return out;
}

type Push = (kind: EventKind, text: string, doorId?: number) => void;

function tickLease(s: GameState, door: Door, push: Push) {
  const lease = door.lease!;
  const t = lease.tenant;

  if (!t.loyal && rand(s) < 0.004) t.finance = clamp(t.finance - between(s, 25, 45), 5, 100);
  if (rand(s) < (100 - t.harmony) * 0.0002) {
    addRep(s, -1);
    push('ribut', `${t.name} di ${door.name} ribut dengan tetangga soal jemuran.`, door.id);
  }

  if (lease.renewal) {
    if (s.day >= lease.renewal.expires) {
      door.lease = null;
      push('pindah', `${t.name} tidak mendapat jawaban soal perpanjangan dan pindah dari ${door.name}.`, door.id);
    }
    return;
  }

  if (!lease.arrears) {
    if (s.day < lease.endDay) return;
    const asking = askingPrice(door, lease.furnished), limit = budgetOf(t, door, lease.furnished) * 1.05;
    if (asking > limit || (!t.loyal && rand(s) < 0.25)) {
      door.lease = null;
      push('pindah', `Sewa ${t.name} di ${door.name} habis. ${asking > limit ? 'Harga barunya terlalu mahal, jadi dia pindah.' : 'Dia pindah kerja dan pamit baik-baik.'}`, door.id);
      return;
    }
    if (t.loyal || rand(s) < 0.1 + 0.85 * ((t.honesty * 0.55 + t.finance * 0.45) / 100)) {
      lease.renewal = { tenor: t.loyal ? 1 : pick(s, tenantData.types[t.type].tenors), monthly: asking, expires: s.day + 7 };
      push('jatuh_tempo', `Sewa ${t.name} di ${door.name} habis. Dia siap membayar perpanjangan ${lease.renewal.tenor} bulan.`, door.id);
      return;
    }
    const genuine = rand(s) < (t.honesty / 100) * 0.6 + ((100 - t.finance) / 100) * 0.4;
    const options = tenantData.excuses.map((e, i) => ({ e, i })).filter((x) => x.e.genuine === genuine);
    lease.arrears = {
      startDay: s.day, monthsBilled: 1, debt: lease.monthly, excuse: pick(s, options).i, rapport: 0, evidenceFound: false,
      lastVisit: 0, lastReminder: -9, letterSent: false, mediated: false, plan: null,
    };
    push('jatuh_tempo', `Sewa ${t.name} di ${door.name} habis, tapi dia belum membayar.`, door.id);
    return;
  }

  tickArrears(s, door, push);
}

function tickArrears(s: GameState, door: Door, push: Push) {
  const lease = door.lease!;
  const ar = lease.arrears!;
  const t = lease.tenant;
  const late = daysLate(s, lease);

  if (s.day >= addMonths(ar.startDay, ar.monthsBilled)) {
    ar.monthsBilled++;
    ar.debt += lease.monthly;
    push('jatuh_tempo', `Tunggakan ${t.name} di ${door.name} masuk bulan ke-${ar.monthsBilled}: ${rupiah(ar.debt)}.`, door.id);
  }

  if (rand(s) < escapeChance(t.honesty, Math.ceil(ar.debt / lease.monthly), late)) {
    s.losses.push({ name: t.name, door: door.name, amount: ar.debt, day: s.day });
    door.lease = null;
    door.dirty = true;
    push('kabur', `${t.name} kabur dari ${door.name} tengah malam. Utang ${rupiah(ar.debt)} hangus.`, door.id);
    return;
  }

  if (ar.plan) {
    if (s.day < ar.plan.nextDay) return;
    const keeps = excuseOf(lease).genuine ? 0.92 : 0.45 + ar.rapport / 100;
    if (rand(s) < keeps) {
      const plan = ar.plan;
      plan.left--;
      plan.nextDay = s.day + 7;
      if (plan.left <= 0) ar.plan = null;
      const e = payDebt(s, door, plan.amount);
      s.log.shift();
      push(e.kind, e.text, door.id);
    } else {
      ar.plan = null;
      push('cicilan_macet', `${t.name} di ${door.name} tidak membayar cicilan. Perlu ditagih lagi.`, door.id);
    }
  } else if (rand(s) < 0.002 + 0.02 * (t.honesty / 100) * (t.finance / 100)) {
    const e = payDebt(s, door, ar.debt);
    s.log.shift();
    push(e.kind, e.text, door.id);
  }
}

function tickDamage(s: GameState, door: Door, push: Push) {
  if (door.damage) {
    if (s.day - door.damage.since > 3) addRep(s, -0.5);
    return;
  }
  const messy = door.lease ? (100 - door.lease.tenant.tidiness) / 50 : 0;
  if (rand(s) < 0.004 * (1 + messy)) {
    const [name, cost] = pick(s, [['Atap bocor', 350000], ['Keran patah', 120000], ['Listrik korslet', 200000], ['Pintu lepas engsel', 150000]] as const);
    door.damage = { name, cost, since: s.day };
    push('kerusakan', `${name} di ${door.name}. Biaya tukang ${rupiah(cost)}.`, door.id);
  }
}

function closeMonth(s: GameState, push: Push) {
  money(s, -(economy.upkeepPerDoor * s.doors.length + economy.sharedBills + economy.livingCost), 'upkeep');
  if (s.loan.left > 0) {
    const pay = Math.min(s.loan.left, economy.loanInstallment);
    s.loan.left -= pay;
    money(s, -pay, 'other');
  }
  if (s.mortgage) {
    money(s, -s.mortgage.monthly, 'property');
    if (--s.mortgage.left <= 0) { push('info', `Cicilan ${LOCATIONS[s.mortgage.loc].name} lunas.`); s.mortgage = null; }
  }
  // Warga senang kalau tidak ada kerusakan yang dibiarkan.
  if (s.doors.every((d) => !d.damage || s.day - d.damage.since <= 3)) addRep(s, economy.tidyMonthReputation);
  s.negativeMonths = s.cash < 0 ? s.negativeMonths + 1 : 0;
  const month = monthOf(s.day) - 1;
  const lost = s.losses.filter((l) => monthOf(l.day - 1) === month).reduce((sum, l) => sum + l.amount, 0);
  s.reports.push({ month, ...s.ledger, cash: s.cash, lost });
  s.ledger = emptyLedger();
  push('bulan', `Bulan ${month} ditutup dengan kas ${rupiah(s.cash)}.`);
}
