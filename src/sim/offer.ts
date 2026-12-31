import tenantData from '../data/tenants.json';
import { clamp, rupiah } from './random';
import { askingPrice, furnitureOf, isFurniture, roundPrice, surcharge } from './rent';
import { facilityWord } from './interview';
import type { Applicant, Door, FacilityId, GameState, Tenant } from './types';

export interface Factor { label: string; tone: 'good' | 'ok' | 'bad'; text: string; weight: number }

/** Harga bulanan tertinggi yang masih nyaman. Yang belum punya perabot mau menambah untuk isi kamar. */
export const budgetOf = (t: Tenant, door: Door, furnished: boolean) => t.willingness + (furnished && !t.own ? surcharge(door) * (t.extra ?? 1.1) : 0);

/** Yang ditimbang calon sebelum menjawab tawaran. */
export function weigh(s: GameState, a: Applicant, door: Door, furnished: boolean): Factor[] {
  const t = a.tenant, ratio = askingPrice(door, furnished) / budgetOf(t, door, furnished), out: Factor[] = [];
  out.push(ratio <= 0.92 ? { label: 'Harga', tone: 'good', text: 'Murah menurut dia', weight: 0.06 }
    : ratio <= 1 ? { label: 'Harga', tone: 'good', text: 'Masuk anggarannya', weight: 0 }
      : ratio <= 1.07 ? { label: 'Harga', tone: 'ok', text: 'Agak mahal buat dia', weight: -0.28 }
        : { label: 'Harga', tone: 'bad', text: 'Di atas anggarannya', weight: ratio <= 1.15 ? -0.5 : -0.85 });
  if (t.own) out.push(furnished ? { label: 'Isi kamar', tone: 'bad', text: 'Sudah punya sendiri', weight: -0.3 } : { label: 'Isi kamar', tone: 'good', text: 'Bawa perabot sendiri', weight: 0 });
  else if (!furnished) out.push({ label: 'Isi kamar', tone: 'bad', text: 'Belum punya perabot', weight: -0.35 });
  else out.push(door.facilities.includes('kasur') ? { label: 'Isi kamar', tone: 'good', text: 'Tinggal bawa baju', weight: 0.05 } : { label: 'Isi kamar', tone: 'ok', text: 'Kasurnya belum ada', weight: -0.15 });
  const wants = (tenantData.types[t.type].wants as FacilityId[]).filter((w) => !isFurniture(w)), missing = wants.filter((w) => !door.facilities.includes(w));
  out.push(missing.length ? { label: 'Fasilitas', tone: missing.length === wants.length ? 'bad' : 'ok', text: `Tidak ada ${missing.map(facilityWord).join(' dan ')}`, weight: -0.08 * missing.length } : { label: 'Fasilitas', tone: 'good', text: 'Yang dicari ada', weight: 0 });
  const wrong = a.confronted.filter((c) => !t.profile!.lies.includes(c)).length;
  out.push(wrong ? { label: 'Obrolan', tone: 'bad', text: 'Tersinggung karena dicurigai', weight: -0.15 * wrong } : a.patience === 0 ? { label: 'Obrolan', tone: 'ok', text: 'Capek ditanya-tanya', weight: -0.08 } : { label: 'Obrolan', tone: 'good', text: 'Nyaman', weight: 0.02 });
  const rep = clamp((s.reputation - 35) / 250, -0.12, 0.12);
  out.push({ label: 'Nama Bapak', tone: rep >= 0 ? 'good' : rep > -0.05 ? 'ok' : 'bad', text: rep >= 0 ? 'Dikenal baik' : rep > -0.05 ? 'Belum banyak yang kenal' : 'Kurang baik di kampung', weight: rep });
  return out;
}
export const interest = (f: Factor[]) => clamp(0.92 + f.reduce((n, x) => n + x.weight, 0), 0.03, 0.97);

const LEAVE: Record<string, string> = {
  Harga: 'Maaf, {juragan}. Harganya belum masuk di kantong saya. Saya cari yang lain dulu.',
  'Isi kamar': 'Maaf, {juragan}. Saya belum punya perabot, jadi berat kalau harus beli semua sendiri.',
  Fasilitas: 'Kamarnya enak, {juragan}, tapi fasilitasnya belum sesuai. Saya pikir-pikir dulu ya.',
  Obrolan: 'Terima kasih, {juragan}, tapi sepertinya saya kurang cocok di sini.',
  'Nama Bapak': 'Saya tanya-tanya warga dulu ya, {juragan}. Nanti saya kabari.',
};

/** Pak Juned menawarkan, `roll` 0-1 adalah nasib. Calon bisa setuju, menawar balik sekali, atau menolak. */
export function answerOffer(s: GameState, a: Applicant, door: Door, furnished: boolean, roll: number): 'setuju' | 'nawar' | 'tolak' {
  const price = askingPrice(door, furnished), factors = weigh(s, a, door, furnished), t = a.tenant;
  const chance = interest(factors) - (a.deal ? 0.2 : 0);
  a.lines.push({ who: 'juned', text: furnished ? `Nah, begini. Saya tawarkan lengkap dengan perabotnya, ${rupiah(price)} sebulan. Bagaimana?` : `Nah, begini. Saya tawarkan kosongan, ${rupiah(price)} sebulan. Perabot bawa sendiri ya. Bagaimana?` });
  const again = a.tries++ > 0, was = a.deal;
  a.deal = null; a.countered = false;
  if (roll < chance) {
    a.deal = { monthly: price, furnished };
    a.lines.push({ who: 'tenant', text: furnished ? 'Setuju, {juragan}. Enak, tinggal bawa baju saja.' : t.own ? 'Setuju, {juragan}. Nanti kasur sama lemari saya angkut ke sini.' : 'Setuju, {juragan}. Perabotnya saya cicil pelan-pelan.' });
    return 'setuju';
  }
  const worst = factors.reduce((x, y) => (y.weight < x.weight ? y : x));
  // Yang punya perabot sendiri menawar kosongan. Lainnya menawar paket yang sama.
  const pack = furnished && !t.own, cut = worst.label === 'Isi kamar' && !t.own ? 0.9 : 0.95;
  const bid = Math.floor((Math.min(askingPrice(door, pack), budgetOf(t, door, pack)) * cut) / 5000) * 5000;
  if (!again && roll < chance + (1 - chance) * 0.65 && bid > askingPrice(door, pack) * 0.75) {
    a.deal = { monthly: roundPrice(bid), furnished: pack }; a.countered = true;
    a.lines.push({ who: 'tenant', text: furnished && t.own ? `Perabot saya sudah ada, {juragan}. Kosongan saja ${rupiah(bid)}, boleh?`
      : worst.label === 'Isi kamar' ? (furnishable(door) ? `Saya belum punya perabot, {juragan}. Ada yang sekalian isinya? Kalau kosongan, saya sanggup ${rupiah(bid)}.` : `Saya harus beli kasur sendiri, {juragan}. Kalau ${rupiah(bid)} saya ambil.`)
        : `Kalau ${rupiah(bid)} saya ambil sekarang, {juragan}. Boleh?` });
    return 'nawar';
  }
  a.refused = worst.label;
  a.lines.push({ who: 'tenant', text: was ? 'Kalau begitu belum jodoh, {juragan}. Terima kasih waktunya.' : worst.label === 'Isi kamar' && t.own ? 'Saya sudah punya perabot, {juragan}. Sayang kalau bayar lebih. Saya cari yang lain ya.' : LEAVE[worst.label] });
  return 'tolak';
}
const furnishable = (door: Door) => furnitureOf(door).length > 0;
