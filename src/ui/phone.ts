import facilities from '../data/facilities.json';
import * as ads from '../sim/kontrakin';
import { askingPrice } from '../sim/rent';
import * as sim from '../sim/sim';
import type { Chat, Door, GameState } from '../sim/types';
import { ART, ICONS } from './icons';

export type App = 'home' | 'iklan' | 'pesan';
const STEP = { tanya: 'Menunggu balasan', jadwal: 'Menunggu balasan', janji: 'Janji survei', selesai: 'Selesai' };
const badge = (n: number) => (n ? `<i class="badge">${n}</i>` : '');
const doorOf = (s: GameState, c: Chat) => sim.getDoor(s, c.doorId);

/** Layar handphone: beranda, iklan dan pesan Kontrak.in, atau satu obrolan. `fresh` adalah jumlah pesan yang baru muncul. */
export function phoneView(s: GameState, app: App, chatId: number, photo: (d: Door) => string, fresh: number): string {
  const c = s.chats.find((x) => x.id === chatId);
  const body = app === 'home' ? home(s) : c ? chatView(s, c, fresh) : app === 'iklan' ? adsView(s, photo) : inboxView(s);
  return `<div class="shade"><section class="phone" role="dialog" aria-modal="true" aria-label="Handphone" tabindex="-1">
    <div class="ph-top"><b>${ads.clock(s.day + s.hour / 24)}</b><span>${sim.dateText(s.day)}</span></div>
    <div class="ph-body ${app === 'home' ? 'wall' : ''}">${body}</div>
    <div class="ph-nav">${app === 'home' ? '' : `<button data-do="app" data-v="home">${ICONS.home}Beranda</button>`}<button data-do="close">Tutup handphone</button></div></section></div>`;
}

function home(s: GameState) {
  const n = ads.unread(s);
  return `<div class="ph-clock"><b>${ads.clock(s.day + s.hour / 24)}</b><span>${sim.dateText(s.day)}</span></div>
    ${n ? `<button class="ph-note" data-do="app" data-v="pesan">${ART.kontrakin}<span><b>Kontrak.in</b>${n} pesan belum dibaca</span></button>` : ''}
    <div class="ph-apps"><button data-do="app" data-v="${n ? 'pesan' : 'iklan'}">${ART.kontrakin}${badge(n)}Kontrak.in</button>
      <button data-do="map">${ART.map}Peta</button><button data-do="shop">${ART.shop}Toko</button><button data-do="book"><span class="ph-ico">${ICONS.book}</span>Buku sewa</button></div>`;
}

const head = (s: GameState, on: App) => `<header class="ph-head">${ART.kontrakin}<div><b>Kontrak.in</b><span>Iklan kontrakan dan janji survei</span></div></header>
  <div class="ph-tabs"><button data-do="app" data-v="iklan" aria-pressed="${on === 'iklan'}">Iklan saya</button><button data-do="app" data-v="pesan" aria-pressed="${on === 'pesan'}">Pesan${badge(ads.unread(s))}</button></div>`;

function adsView(s: GameState, photo: (d: Door) => string) {
  const free = s.doors.filter((d) => !d.lease), idle = free.filter((d) => ads.canAdvertise(d) && !d.ad);
  return `${head(s, 'iklan')}<div class="ph-list">
    ${idle.length > 1 ? `<button class="main" data-do="adall">Pasang iklan untuk ${idle.length} kamar kosong</button>` : ''}
    ${free.map((d) => {
      const has = d.facilities.map((f) => facilities[f].name).join(', ') || 'Belum ada perabot', n = ads.openChats(s, d.id);
      return `<article class="ad ${d.ad ? 'on' : ''}"><img src="${photo(d)}" alt="Isi kamar ${d.name}"><div><b>${d.name}, ${d.area} m²</b><strong>${sim.rupiah(askingPrice(d))}<small> per bulan</small></strong><span>${has}</span></div>
        <footer>${d.ad ? `<span class="live">Tayang, dilihat ${ads.adViews(s, d)} kali${n ? `, ${n} obrolan` : ''}</span><button data-do="unad" data-v="${d.id}">Turunkan</button>`
          : d.dirty ? '<span>Bersihkan kamarnya dulu sebelum diiklankan.</span>' : `<span>Belum diiklankan</span><button class="main" data-do="ad" data-v="${d.id}">Pasang iklan</button>`}</footer></article>`;
    }).join('') || '<p class="ph-empty"><b>Semua kamar terisi</b>Kamar yang kosong akan muncul di sini untuk diiklankan.</p>'}</div>`;
}

function inboxView(s: GameState) {
  const list = ads.inbox(s);
  return `${head(s, 'pesan')}<div class="ph-list">${list.map((c) => `<button class="ph-row ${c.unread ? 'new' : ''}" data-do="chat" data-v="${c.id}"><i>${c.tenant.name[0]}</i><b>${c.tenant.name}</b><em>${ads.clock(c.at)}</em>
    <span>${c.lines.at(-1)!.who === 'juned' ? 'Kamu: ' : ''}${c.lines.at(-1)!.text}</span><small class="${c.step}">${doorOf(s, c).name}, ${STEP[c.step].toLowerCase()}</small></button>`).join('')
    || `<p class="ph-empty"><b>Belum ada pesan</b>${s.doors.some((d) => d.ad) ? 'Iklanmu sudah tayang. Calon penyewa biasanya menghubungi dalam beberapa hari.' : 'Pasang iklan dulu supaya calon penyewa bisa menghubungimu.'}</p>`}</div>`;
}

function chatView(s: GameState, c: Chat, fresh: number) {
  const list = ads.replies(s, c), door = doorOf(s, c), a = s.applicants.find((x) => x.id === c.applicantId);
  const foot = list.length ? list.map((r, i) => `<button class="reply" data-do="reply" data-v="${r.id}"><kbd>${i + 1}</kbd>${r.text}</button>`).join('')
    : `<p>${c.step === 'janji' && a ? (c.visit ? `Survei ${ads.whenText(s, c.visit)}. ${c.tenant.name} akan datang ke Kampung Melati, temui dia setelah melihat kamar.` : `${c.tenant.name} sudah di Kampung Melati. Temui langsung ya.`) : 'Obrolan ini sudah selesai.'}</p>`;
  return `<header class="ph-head with"><button data-do="app" data-v="pesan" aria-label="Kembali ke daftar pesan">${ICONS.back}</button><i>${c.tenant.name[0]}</i><div><b>${c.tenant.name}</b><span>${door.name}, mau sewa ${c.tenor} bulan</span></div></header>
    <div class="ph-chat">${c.lines.map((l, i) => { const k = i - (c.lines.length - fresh); return `<p class="${l.who === 'juned' ? 'me' : ''}${k >= 0 ? ' new' : ''}"${k > 0 ? ` style="animation-delay:${k * 0.7}s"` : ''}>${l.text}<small>${ads.clock(l.at)}</small></p>`; }).join('')}</div>
    <footer class="ph-reply">${foot}</footer>`;
}
