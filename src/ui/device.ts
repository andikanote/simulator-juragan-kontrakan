import { weekday } from '../sim/calendar';
import { unread } from '../sim/kontrakin';
import type { GameState } from '../sim/types';
import { ICONS } from './icons';
import { wallpaper } from './wallpaper';

// Bingkai handphone yang dipakai semua aplikasi. Peta, Toko, dan Buku sewa memakai layar lebar.
export type Skin = 'beranda' | 'kontrakin' | 'peta' | 'toko' | 'buku';
/** Jam di layar diisi dan dijalankan oleh `ui.ts`, jadi isinya kosong di sini. */
export const CLOCK = '<b data-clock></b>';
export const badge = (n: number) => (n ? `<i class="badge">${n}</i>` : '');
const SIGNAL = `<svg viewBox="0 0 62 14" width="62" height="14" fill="currentColor" aria-hidden="true"><rect y="9" width="3" height="4" rx="1"/><rect x="4.500" y="6.500" width="3" height="6.500" rx="1"/><rect x="9" y="4" width="3" height="9" rx="1"/><rect x="13.500" y="1.500" width="3" height="11.500" rx="1"/>
  <path d="M21.500 5.500a9 9 0 0 1 12 0M24 8.500a5.200 5.200 0 0 1 7 0" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><circle cx="27.500" cy="11.600" r="1.400"/>
  <rect x="38.700" y="1.700" width="19" height="10.600" rx="3.200" fill="none" stroke="currentColor" stroke-width="1.400" opacity=".6"/><rect x="40.600" y="3.600" width="13" height="6.800" rx="1.600"/><rect x="59" y="5" width="2" height="4" rx="1" opacity=".6"/></svg>`;

/** `back` diisi kalau aplikasinya dibuka dari layar lain, misalnya Toko dari panel pintu. Tombolnya jadi Kembali. */
export function device(s: GameState, skin: Skin, body: string, back = false): string {
  const home = skin === 'beranda', wide = !home && skin !== 'kontrakin', label = { beranda: 'Handphone', kontrakin: 'Kontrak.in', peta: 'Peta Jakarta', toko: 'Toko', buku: 'Buku sewa' }[skin];
  const nav = home ? '<button data-do="close"><i></i>Tutup</button>' : back ? `<button data-do="close">${ICONS.back}Kembali</button>`
    : `<button class="to-home" data-do="app" data-v="home">${ICONS.home}Beranda${skin === 'kontrakin' ? '' : badge(unread(s))}</button><button data-do="close">${ICONS.close}Tutup</button>`;
  return `<div class="shade"><button class="ph-out" data-do="close" tabindex="-1" aria-label="Tutup handphone"></button><section class="phone ${skin} ${wide ? 'lebar' : ''}" role="dialog" aria-modal="true" aria-label="${label}" tabindex="-1">
    ${home ? wallpaper(s.hour) : ''}<div class="ph-top">${home ? `<b>${weekday(s.day)}</b>` : CLOCK}<i></i><span>${SIGNAL}</span></div>
    <div class="ph-body" data-scroll="isi">${body}</div><div class="ph-nav">${nav}</div></section></div>`;
}
/** Kepala aplikasi: ikon, nama, keterangan, dan angka penting di kanan. */
export const appHead = (icon: string, name: string, sub: string, right = '') => `<header class="app-head"><span class="app-icon">${icon}</span><div><h2>${name}</h2><span>${sub}</span></div>${right}</header>`;
export const tile = (label: string, value: string, sub = '', tone = '') => `<div class="tile ${tone}"><small>${label}</small><b>${value}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
const TINTS = ['#ffd699', '#bfe3cf', '#c9d9f5', '#f3c9c0', '#dccdf0', '#f5dfa0'];
/** Lingkaran berinisial. Warnanya mengikuti nama, jadi orang yang sama selalu sama. */
export const avatar = (name: string) => `<i class="ava" style="background:${TINTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length]}">${name[0]}</i>`;
