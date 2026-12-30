import facilities from '../data/facilities.json';
import data from '../data/profiles.json';
import tenantData from '../data/tenants.json';
import { askingPrice, isFurniture } from './rent';
import { between, clamp, pick, rand, rupiah } from './random';
import type { Applicant, ClaimId, DocId, Door, FacilityId, GameState, Profile, QuestionId, Tenant, TenantType } from './types';

export const QUESTIONS: Record<QuestionId, { short: string; ask: string }> = {
  perabot: { short: 'Sudah punya perabot?', ask: 'Kamu sudah punya isi kontrakan atau furniturnya?' },
  kenalan: { short: 'Nama dan asal', ask: 'Sebelumnya, nama lengkapnya siapa? Aslinya dari mana?' },
  kerja: { short: 'Pekerjaan', ask: 'Sekarang kegiatannya apa? Kerja di mana?' },
  penghasilan: { short: 'Penghasilan', ask: 'Maaf ya, kira-kira pemasukannya berapa sebulan?' },
  status: { short: 'Status dan penghuni', ask: 'Sudah menikah? Nanti di kamar tinggal sama siapa?' },
  alasan: { short: 'Alasan pindah', ask: 'Sebelumnya tinggal di mana? Kenapa pindah?' },
  kebiasaan: { short: 'Kebiasaan', ask: 'Suka terima tamu malam-malam? Soal kebersihan bagaimana?' },
  bayar: { short: 'Cara bayar', ask: 'Kalau sewa jatuh tempo, biasanya bagaimana bayarnya?' },
};
export const DOCS: Record<DocId, string> = { ktp: 'KTP', kk: 'Kartu keluarga', rating: 'Rating pemilik lama' };
export const CLAIMS: Record<ClaimId, string> = { asal: 'Alamat', status: 'Status', kerja: 'Pekerjaan' };

/** Huruf awal dikecilkan untuk di tengah kalimat, kecuali singkatan seperti AC. */
export const facilityWord = (f: FacilityId) => facilities[f].name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
const jobs = data.jobs as Record<TenantType, { ktp: string; list: string[][] }>;
export const isWoman = (t: Tenant) => tenantData.women.includes(t.name);

/** Data diri calon. Yang jujur bercerita sesuai KTP, yang tidak jujur bisa mengarang di beberapa bagian. */
export function makeProfile(s: GameState, t: Tenant): Profile {
  const woman = isWoman(t), info = jobs[t.type];
  const [job, place] = pick(s, info.list);
  const married = t.type === 'keluarga' || (t.type !== 'mahasiswa' && rand(s) < 0.35);
  const age = Math.round(t.type === 'mahasiswa' ? between(s, 18, 23) : married ? between(s, 25, 42) : between(s, 21, 35));
  const surname = (w: boolean) => pick(s, (w ? data.surnamesWomen : data.surnames).filter((x) => x !== t.name));
  const others = tenantData.names.filter((n) => n !== t.name && tenantData.women.includes(n) !== woman);
  const fullName = `${t.name} ${surname(woman)}`;
  const child = (max: number) => ({ name: `${pick(s, tenantData.names)} ${pick(s, data.surnames)}`, relation: 'Anak' as const, age: Math.max(1, Math.round(between(s, 1, max))) });
  const spouse = { name: `${pick(s, others)} ${surname(!woman)}`, relation: woman ? 'Suami' as const : 'Istri' as const, age: clamp(age + Math.round(between(s, -4, 4)), 21, 50) };
  const kids = married ? Array.from({ length: Math.floor(between(s, 0, age > 30 ? 2.99 : 1.99)) }, () => child(Math.max(1, age - 24))) : [];
  const lie = () => rand(s) < (1 - t.honesty / 100) * 0.6;
  const district = pick(s, data.districts), city = pick(s, data.cities);
  const lies: ClaimId[] = [];
  if (lie()) lies.push('asal');
  if (married && t.type !== 'keluarga' && lie()) lies.push('status');
  if (t.type !== 'mahasiswa' && t.type !== 'keluarga' && t.finance < 55 && lie()) lies.push('kerja');
  // Rating dari pemilik lama paling dekat dengan kenyataan, tapi tetap ada melesetnya.
  const score = clamp(t.honesty * 0.6 + t.tidiness * 0.2 + t.harmony * 0.2 + between(s, -9, 9), 0, 100);
  const first = rand(s) < (t.type === 'mahasiswa' ? 0.3 : 0.08);
  const income = Math.round((t.willingness * (1.9 + (t.finance / 100) * 3)) / 50000) * 50000;
  return {
    fullName, age, city, married, job, place, ktpJob: lies.includes('kerja') ? 'Belum/tidak bekerja' : info.ktp,
    address: `${pick(s, data.streets)} No. ${Math.ceil(between(s, 1, 90))}, ${district}`, district,
    claimedDistrict: lies.includes('asal') ? pick(s, data.districts.filter((d) => d !== district)) : district,
    years: Math.max(1, Math.round(between(s, 0.5, Math.min(9, age - 17)))), income: Math.round((income * (rand(s) > t.honesty / 100 ? between(s, 1.1, 1.5) : 1)) / 50000) * 50000,
    family: married ? [spouse, ...kids] : [], lies, birth: `${String(Math.ceil(between(s, 0, 28))).padStart(2, '0')}-${String(Math.ceil(between(s, 0, 12))).padStart(2, '0')}`,
    serial: String(Math.floor(between(s, 1000, 9999))), look: rand(s) < 0.5 ? 0 : 1,
    owner: pick(s, data.owners), stars: first ? null : clamp(Math.round((0.6 + (score / 100) * 4.6) * 2) / 2, 1, 5),
    lateMonths: first ? 0 : Math.max(0, Math.round((62 - t.honesty) / 9 + between(s, -1, 1))),
  };
}

/** Selesai melihat kamar: kalau cocok dia mencari Pak Juned, kalau tidak dia pulang. */
export function finishViewing(a: Applicant, door: Door, asking: number): { fits: boolean; text: string } {
  const wants = tenantData.types[a.tenant.type].wants as FacilityId[];
  const missing = wants.filter((w) => !door.facilities.includes(w));
  if (asking > a.tenant.willingness * 1.12) {
    return { fits: false, text: `${a.tenant.name} pulang dari ${door.name}: ${missing.length === wants.length ? `harganya belum sepadan, ${facilityWord(missing[0])} juga tidak ada.` : 'harganya di atas kemampuannya.'}` };
  }
  a.stage = 'cari';
  return { fits: true, text: `${a.tenant.name} cocok dengan ${door.name} dan menunggu {juragan} di depan kamar.` };
}

/** Komentar saat melihat kamar, untuk balon di atas kepalanya. */
export function thoughts(a: Applicant, door: Door): string[] {
  const wants = tenantData.types[a.tenant.type].wants as FacilityId[];
  return [
    `Oh, ini ${door.name}.`,
    door.facilities.includes(wants[0]) ? `Wah, ada ${facilityWord(wants[0])}.` : `${facilities[wants[0]].name} belum ada, ya.`,
    askingPrice(door) > a.tenant.willingness ? 'Lumayan, tapi agak mahal.' : !a.tenant.own && door.facilities.some(isFurniture) ? 'Sudah ada isinya, enak nih.' : door.area >= 20 ? 'Kamarnya luas juga.' : 'Hmm, boleh juga.',
  ];
}

export function startInterview(a: Applicant, door: Door) {
  if (a.stage !== 'bicara') a.stage = 'bicara';
  if (a.lines.length) return;
  a.lines.push(
    { who: 'tenant', text: `Permisi, {juragan}. Saya ${a.tenant.name}${a.app ? ' yang janjian lewat Kontrak.in' : ''}. Tadi saya sudah lihat ${door.name}, boleh tanya-tanya?` },
    { who: 'juned', text: 'Boleh, silakan. Saya juga mau kenalan dulu ya.' },
  );
}

const level = (v: number) => (v < 40 ? 0 : v < 62 ? 1 : 2);

export function ask(s: GameState, a: Applicant, q: QuestionId): boolean {
  // Soal perabot wajib ditanya sebelum menawarkan harga, jadi tidak memakan kesabaran.
  if (a.stage !== 'bicara' || a.refused || (a.patience <= 0 && q !== 'perabot') || a.asked.includes(q)) return false;
  const t = a.tenant, p = t.profile!, lied = (c: ClaimId) => p.lies.includes(c);
  // Gelagat saat menjawab adalah petunjuk, bukan kepastian.
  const noisy = (v: number, spread: number) => clamp(v + between(s, -spread, spread), 0, 100);
  const kids = p.family.filter((f) => f.relation === 'Anak').length;
  let answer = '', note = '';
  switch (q) {
    case 'perabot':
      answer = t.own ? 'Sudah, {juragan}. Kasur sama lemari saya bawa sendiri. Kosongan saja cukup.' : 'Belum, {juragan}. Kalau bisa sekalian isinya. Nambah sedikit tidak apa-apa.';
      if (!t.own) note = (t.extra ?? 1) > 1.25 ? 'Dia kelihatan malas belanja perabot sendiri.' : 'Dia menghitung dulu di kepalanya.';
      break;
    case 'kenalan':
      answer = `${p.fullName}, {juragan}. Umur ${p.age}. Asli ${p.city}, sekarang tinggal di ${p.claimedDistrict}.`;
      if (lied('asal')) note = 'Dia berpikir sebentar sebelum menyebut alamat.';
      break;
    case 'kerja':
      answer = t.type === 'mahasiswa' ? `${p.job}, {juragan}, ${p.place}. Sudah tahun ke-${Math.min(4, p.years)}.` : `${p.job}, {juragan}, di ${p.place}. Sudah ${p.years} tahun.`;
      if (lied('kerja')) note = 'Waktu ditanya nama atasannya, dia malah membahas cuaca.';
      break;
    case 'penghasilan':
      answer = t.type === 'mahasiswa' ? `Kiriman orang tua sama kerja sambilan, sekitar ${rupiah(p.income)}, {juragan}.` : `Rata-rata ${rupiah(p.income)} sebulan, {juragan}.`;
      note = ['Dia menghitung di jari, lalu tertawa kecil.', 'Jawabannya cepat, tapi tidak rinci.', 'Dia menjelaskan pos pengeluarannya satu per satu.'][level(noisy(t.finance, 20))];
      break;
    case 'status':
      answer = p.married && !lied('status')
        ? `Sudah menikah, {juragan}. Nanti tinggal sama ${p.family[0].relation.toLowerCase()} saya${kids ? ` dan ${kids} anak` : ''}.`
        : 'Belum menikah, {juragan}. Sendirian saja.';
      if (lied('status')) note = 'Tangannya refleks menutupi cincin.';
      break;
    case 'alasan':
      answer = p.stars === null ? 'Ini pertama kali saya ngontrak, {juragan}. Biasanya di rumah orang tua.' : `Dulu ngontrak di tempat ${p.owner}. ${pick(s, p.stars < 3 ? data.badReasons : data.reasons)}`;
      break;
    case 'kebiasaan':
      answer = ['Teman saya banyak, {juragan}. Suka ngumpul sampai malam.', 'Kadang ada tamu, {juragan}, tapi nggak sering.', 'Saya jarang terima tamu, {juragan}. Malam biasanya istirahat.'][level(noisy(t.harmony, 18))];
      note = ['Bungkus permen jatuh dari sakunya, dan dia biarkan.', 'Pakaiannya rapi, sepatunya agak berdebu.', 'Dia melepas sandal dan merapikannya sebelum mendekat.'][level(noisy(t.tidiness, 18))];
      break;
    case 'bayar':
      answer = ['Pokoknya beres, {juragan}. Tenang saja, kita kan sudah seperti saudara.', 'Biasanya habis gajian, {juragan}. Paling telat sedikit.', 'Saya sisihkan dari awal bulan, {juragan}. Lebih enak kalau tepat waktu.'][level(noisy(t.honesty, 26))];
      break;
  }
  a.asked.push(q);
  if (q === 'perabot') { a.lines.push({ who: 'juned', text: QUESTIONS[q].ask }, { who: 'tenant', text: answer }); if (note) a.lines.push({ who: 'note', text: note }); return true; }
  a.patience--;
  a.lines.push({ who: 'juned', text: QUESTIONS[q].ask }, { who: 'tenant', text: answer });
  if (note) a.lines.push({ who: 'note', text: note });
  if (a.patience === 0) a.lines.push({ who: 'note', text: `${t.name} melirik jam. Dia tidak mau ditanya-tanya lagi.` });
  return true;
}

/** Pak Juned oke dengan obrolannya, lanjut minta berkas. */
export function askPapers(a: Applicant) {
  if (a.stage !== 'bicara' || a.papers) return;
  a.papers = true;
  a.lines.push({ who: 'juned', text: 'Baik, sejauh ini saya oke. Boleh saya lihat berkasnya?' }, { who: 'tenant', text: 'Boleh, {juragan}. Ini sudah saya siapkan.' });
}

/** Kartu keluarga hanya diminta kalau pemain tahu dia sudah menikah, dari cerita atau dari KTP. */
export const knowsMarried = (a: Applicant) => {
  const p = a.tenant.profile!;
  return p.married && (a.docs.includes('ktp') || (a.asked.includes('status') && !p.lies.includes('status')));
};
export const missingDocs = (a: Applicant): DocId[] => (['ktp', 'kk', 'rating'] as DocId[]).filter((d) => !a.docs.includes(d) && (d !== 'kk' || a.tenant.profile!.married));

export function requestDoc(a: Applicant, d: DocId): boolean {
  if (!a.papers || a.docs.includes(d) || (d === 'kk' && !knowsMarried(a))) return false;
  const p = a.tenant.profile!;
  a.docs.push(d);
  if (d === 'ktp') a.lines.push({ who: 'juned', text: 'Saya lihat KTP-nya, ya.' }, { who: 'tenant', text: 'Ini, {juragan}.' });
  else if (d === 'kk') a.lines.push({ who: 'juned', text: 'Karena sudah menikah, saya perlu lihat kartu keluarganya juga.' }, { who: 'tenant', text: p.lies.includes('status') ? 'Oh... iya, {juragan}. Ada kok.' : 'Ada, {juragan}. Silakan.' });
  else a.lines.push({ who: 'juned', text: 'Saya telepon pemilik kontrakan yang lama dulu, ya.' }, { who: 'note', text: p.stars === null ? 'Belum ada pemilik lama yang bisa dihubungi.' : `${p.owner} mengangkat telepon.` });
  return true;
}

/** Yang diucapkan calon dan yang tertulis di KTP, untuk dibandingkan pemain sendiri. */
export function claimPair(p: Profile, c: ClaimId): { said: string; written: string } {
  if (c === 'asal') return { said: p.claimedDistrict, written: p.district };
  if (c === 'status') return { said: p.lies.includes('status') || !p.married ? 'Belum menikah' : 'Menikah', written: p.married ? 'Kawin' : 'Belum kawin' };
  return { said: p.job, written: p.ktpJob };
}
const CLAIM_FROM: Record<ClaimId, QuestionId> = { asal: 'kenalan', status: 'status', kerja: 'kerja' };
export const canConfront = (a: Applicant, c: ClaimId) => a.docs.includes('ktp') && a.asked.includes(CLAIM_FROM[c]) && !a.confronted.includes(c);

export function confront(s: GameState, a: Applicant, c: ClaimId): boolean {
  if (!canConfront(a, c)) return false;
  const p = a.tenant.profile!;
  a.confronted.push(c);
  a.lines.push({ who: 'juned', text: `Soal ${CLAIMS[c].toLowerCase()}, kok di KTP tertulis “${claimPair(p, c).written}”?` });
  if (p.lies.includes(c)) a.lines.push({ who: 'tenant', text: pick(s, data.excuses[c]) }, { who: 'note', text: 'Ceritanya memang tidak cocok. Dia jadi salah tingkah.' });
  else a.lines.push({ who: 'tenant', text: 'Memang begitu, {juragan}. Sama saja, kan?' }, { who: 'note', text: 'Tidak ada yang janggal.' });
  return true;
}

export function reviewText(t: Tenant): string {
  const p = t.profile!;
  if (p.stars === null) return 'Belum pernah mengontrak, jadi belum punya rating.';
  const pay = p.lateMonths > 3 ? `Hati-hati, {juragan}. Telat bayar sampai ${p.lateMonths} kali.` : p.lateMonths > 0 ? `Pernah telat ${p.lateMonths} kali, tapi akhirnya bayar.` : 'Bayarnya selalu tepat waktu.';
  return `${pay} ${['Kamarnya saya cat ulang habis dia pindah.', 'Kamarnya lumayan terawat.', 'Kamarnya bersih waktu ditinggal.'][level(t.tidiness)]}`;
}
