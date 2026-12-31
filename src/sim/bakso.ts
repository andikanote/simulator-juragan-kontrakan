import { rupiah } from './random';
import { spend } from './sim';
import type { GameState } from './types';

// Obrolan dan jual beli dengan dua tukang bakso keliling. Sekali makan, tenaga juragan pulih penuh.
export type SellerId = 0 | 1;
export interface Menu { id: string; name: string; price: number }
export const SELLERS: { name: string; cart: string; greet: string[]; sound: string[]; menu: Menu[]; chat: [string, string][] }[] = [
  {
    name: 'Mang Ujang', cart: 'Bakso & Mie Ayam',
    greet: ['Baksonya, {juragan}! Kuahnya baru mendidih, wangi pisan.', 'Eh, {juragan}. Sok atuh, mau bakso atau mie ayam?', 'Mangga, {juragan}. Uratnya masih banyak nih.'],
    sound: ['Baksooo! Mie ayaaam!', 'Bakso, bakso! Masih anget!', 'Mie ayam, bakso uraaat!'],
    menu: [{ id: 'urat', name: 'Bakso urat', price: 15000 }, { id: 'telur', name: 'Bakso telur', price: 18000 }, { id: 'mie', name: 'Mie ayam bakso', price: 20000 }],
    chat: [['Dagangannya rame, Mang?', 'Alhamdulillah, {juragan}. Kalau sore anak-anak pada main, laris manis.'], ['Kok gantian sama Cak Man?', 'Iya, biar adil. Kalau dia di dalam, saya di luar. Nanti tukeran.'], ['Rahasia kuahnya apa, Mang?', 'Tulang sapi direbus dari subuh, {juragan}. Sama doa istri di rumah.']],
  },
  {
    name: 'Cak Man', cart: 'Bakso Malang',
    greet: ['Monggo, {juragan}! Bakso Malang asli, gorengannya kriuk.', 'Lho, {juragan}. Pas banget, siomaynya baru diangkat.', 'Bakso, {juragan}? Panas-panas begini malah enak, lho.'],
    sound: ['Bakso Malang! Baksooo!', 'Bakso, siomay, goreng kriuk!', 'Monggo, bakso Malang!'],
    menu: [{ id: 'biasa', name: 'Bakso Malang', price: 16000 }, { id: 'campur', name: 'Campur komplet', price: 22000 }, { id: 'siomay', name: 'Siomay kuah', price: 14000 }],
    chat: [['Dari Malang beneran, Cak?', 'Asli Kepanjen, {juragan}. Gerobak ini saya dorong sudah sepuluh tahun.'], ['Muternya sampai mana, Cak?', 'Dari seberang jalan, masuk sini, terus keluar lagi. Gantian sama Mang Ujang.'], ['Capek ya dorong terus?', 'Capek ya capek, tapi kalau ada yang manggil langsung seger lagi.']],
  },
];
const LEVELS: [string, string, string][] = [['tidak', 'Nggak pedas', 'Siap, kuah bening aja. Anak kecil juga doyan.'], ['sedang', 'Sedang', 'Pas itu. Dua sendok, bikin melek.'], ['pedas', 'Pedas banget', 'Waduh, sambalnya lagi galak lho ini. Siap!']];
export interface Order { seller: SellerId; step: 'pilih' | 'pedas' | 'selesai'; item: string; lines: { who: 'tenant' | 'juned'; text: string }[]; asked: number[] }
export interface Choice { id: string; text: string; price?: number; off?: boolean }

export const newOrder = (seller: SellerId, n: number): Order => { const { greet } = SELLERS[seller]; return { seller, step: 'pilih', item: '', lines: [{ who: 'tenant', text: greet[n % greet.length] }], asked: [] }; };
export function choices(s: GameState, o: Order): Choice[] {
  const { menu, chat } = SELLERS[o.seller];
  if (o.step === 'pedas') return LEVELS.map(([id, text]) => ({ id, text }));
  if (o.step === 'selesai') return [];
  return [...menu.map((m) => ({ id: m.id, text: m.name, price: m.price, off: s.cash < m.price })), ...chat.flatMap(([ask], i) => (o.asked.includes(i) ? [] : [{ id: `obrol${i}`, text: ask }])).slice(0, 1)];
}
/** Pilih satu jawaban. True kalau baksonya jadi dibeli. */
export function choose(s: GameState, o: Order, id: string): boolean {
  const { menu, chat } = SELLERS[o.seller], say = (who: 'tenant' | 'juned', text: string) => { o.lines.push({ who, text }); };
  if (!choices(s, o).some((c) => c.id === id && !c.off)) return false;
  if (id.startsWith('obrol')) { const i = +id.slice(5); o.asked.push(i); say('juned', chat[i][0]); say('tenant', chat[i][1]); return false; }
  if (o.step === 'pilih') { const m = menu.find((x) => x.id === id)!; o.item = id; o.step = 'pedas'; say('juned', `${m.name} satu, makan di sini.`); say('tenant', 'Siap! Sambalnya gimana, {juragan}?'); return false; }
  const m = menu.find((x) => x.id === o.item)!, level = LEVELS.find((l) => l[0] === id)!;
  spend(s, m.price); o.step = 'selesai';
  say('juned', `${level[1]} aja.`); say('tenant', level[2]); say('tenant', `Ini ${m.name.toLowerCase()}nya. ${rupiah(m.price)} ya, {juragan}. Makasih!`);
  return true;
}
