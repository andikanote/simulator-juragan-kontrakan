import facilities from '../data/facilities.json';
import tenantData from '../data/tenants.json';
import * as ads from '../sim/kontrakin';
import { askingPrice } from '../sim/rent';
import * as sim from '../sim/sim';
import { SHOPS, monthlyOf, shopBlocker, shopIds, shopOf } from '../sim/usaha';
import type { Chat, Door, GameState, ShopId } from '../sim/types';
import { CLOCK, appHead, avatar, badge, device } from './device';
import { ART, ICONS, SHOP_ART } from './icons';

export type App = 'home' | 'iklan' | 'pesan' | 'usaha';
const STEP = { tanya: 'Menunggu balasan', jadwal: 'Menunggu balasan', janji: 'Janji survei', selesai: 'Selesai' };
const doorOf = (s: GameState, c: Chat) => sim.getDoor(s, c.doorId);

/** Layar handphone: beranda, iklan, pesan, dan usaha di Kontrak.in, atau satu obrolan. `fresh` adalah jumlah pesan yang baru muncul. */
export function phoneView(s: GameState, app: App, chatId: number, photo: (d: Door) => string, fresh: number): string {
  const c = s.chats.find((x) => x.id === chatId);
  return app === 'home' ? device(s, 'beranda', home(s)) : device(s, 'kontrakin', c ? chatView(s, c, fresh) : app === 'iklan' ? adsView(s, photo) : app === 'usaha' ? shopsView(s) : inboxView(s));
}

function home(s: GameState) {
  const n = ads.unread(s), rented = s.doors.filter((d) => d.lease).length, idle = s.doors.filter((d) => ads.canAdvertise(d) && !d.ad).length;
  const note = (app: App, text: string) => `<button class="ph-note" data-do="app" data-v="${app}">${ART.kontrakin}<span><b>Kontrak.in</b>${text}</span>${ICONS.next}</button>`;
  const icon = (act: string, v: string, kind: string, art: string, name: string, mark = '') => `<button data-do="${act}" data-v="${v}"><span class="ph-ico ${kind}">${art}</span>${mark}${name}</button>`;
  return `<div class="ph-home"><div class="ph-clock">${CLOCK}<span>${sim.dateText(s.day)}</span></div>
    <div class="ph-cards"><button data-do="book" data-v="uang"><small>Saldo</small><b>${sim.rupiah(s.cash)}</b></button><button data-do="book"><small>Kamar terisi</small><b>${rented} dari ${s.doors.length}</b><span class="ph-meter"><i style="width:${(rented / Math.max(1, s.doors.length)) * 100}%"></i></span></button></div>
    ${n ? note('pesan', `${n} pesan belum dibaca`) : idle ? note('iklan', `${idle} kamar kosong belum diiklankan`) : ''}</div>
    <div class="ph-apps">${icon('app', n ? 'pesan' : 'iklan', 'kontrakin', ART.kontrakin, 'Kontrak.in', badge(n))}${icon('map', '', 'peta', ART.map, 'Peta')}${icon('shop', '', 'toko', ART.shop, 'Toko')}${icon('book', '', 'buku', ICONS.book, 'Buku sewa')}</div>`;
}

function head(s: GameState, on: App) {
  const live = s.doors.filter((d) => d.ad), seen = live.reduce((n, d) => n + ads.adViews(s, d), 0), talks = s.doors.reduce((n, d) => n + ads.openChats(s, d.id), 0);
  const mine = s.shops ?? [], stats = on === 'usaha' ? `<span><b>${mine.length}</b>Toko dimiliki</span><span><b>${sim.rupiah(mine.reduce((n, x) => n + x.last, 0))}</b>Hasil kemarin</span><span><b>${sim.rupiah(mine.reduce((n, x) => n + x.month, 0))}</b>Bulan ini</span>`
    : `<span><b>${live.length}</b>Iklan tayang</span><span><b>${seen}</b>Kali dilihat</span><span><b>${talks}</b>Obrolan aktif</span>`;
  return `${appHead(ART.kontrakin, 'Kontrak.in', on === 'usaha' ? 'Toko yang dijual di sekitar kontrakan' : 'Iklan kontrakan dan janji survei')}
  <div class="ad-stats">${stats}</div>
  <div class="app-tabs"><button data-do="app" data-v="iklan" aria-pressed="${on === 'iklan'}">Iklan saya</button><button data-do="app" data-v="pesan" aria-pressed="${on === 'pesan'}">Pesan${badge(ads.unread(s))}</button><button data-do="app" data-v="usaha" aria-pressed="${on === 'usaha'}">Usaha</button></div>`;
}

function adsView(s: GameState, photo: (d: Door) => string) {
  const free = s.doors.filter((d) => !d.lease), idle = free.filter((d) => ads.canAdvertise(d) && !d.ad), rented = s.doors.filter((d) => d.lease);
  return `${head(s, 'iklan')}<div class="ph-list" data-scroll="iklan">
    ${idle.length > 1 ? `<button class="main" data-do="adall">Pasang iklan untuk ${idle.length} kamar kosong</button>` : ''}
    ${free.map((d) => {
      const n = ads.openChats(s, d.id), state = d.ad ? ['on', 'Tayang'] : d.dirty ? ['bad', 'Perlu dibersihkan'] : ['', 'Belum tayang'];
      return `<article class="ad"><div class="ad-pic"><img src="${photo(d)}" alt="Isi kamar ${d.name}"><span class="chip ${state[0]}">${state[1]}</span></div>
        <div class="ad-info"><div><b>${d.name}</b><span>${d.area} m²</span></div><strong>${sim.rupiah(askingPrice(d))}<small>per bulan</small></strong></div>
        <div class="chips">${d.facilities.map((f) => `<span>${facilities[f].name}</span>`).join('') || '<span>Kosongan</span>'}</div>
        <footer>${d.ad ? `<span>${ICONS.eye}${ads.adViews(s, d)}</span><span>${ICONS.chat}${n}</span><button data-do="unad" data-v="${d.id}">Turunkan iklan</button>`
          : d.dirty ? '<span>Bersihkan kamarnya dulu sebelum diiklankan.</span>' : `<button class="main" data-do="ad" data-v="${d.id}">Pasang iklan</button>`}</footer></article>`;
    }).join('') || '<p class="ph-empty"><b>Semua kamar terisi</b>Kamar yang kosong akan muncul di sini untuk diiklankan.</p>'}
    ${rented.length ? `<h3>Sudah disewa</h3><div class="ad-rented">${rented.map((d) => `<button data-do="door" data-v="${d.id}">${avatar(d.lease!.tenant.name)}<span><b>${d.name}</b>${d.lease!.tenant.name}, ${tenantData.types[d.lease!.tenant.type].name.toLowerCase()}</span>${ICONS.next}</button>`).join('')}</div>` : ''}</div>`;
}

/** Toko di seberang jalan yang bisa dibeli, dan hasil yang sudah dimiliki. */
function shopsView(s: GameState) {
  const card = (id: ShopId) => {
    const b = SHOPS[id], own = shopOf(s, id), why = own ? '' : shopBlocker(s, id), fact = (k: string, v: string) => `<span><small>${k}</small>${v}</span>`;
    return `<article class="ad biz"><div class="biz-top ${id}">${SHOP_ART[id]}<span class="chip ${own ? 'on' : ''}">${own ? 'Milikmu' : 'Dijual'}</span></div>
      <div class="ad-info"><div><b>${b.name}</b><span>${b.about}</span></div></div>
      <div class="biz-facts">${own ? fact('Hasil kemarin', sim.rupiah(own.last)) + fact('Bulan ini', sim.rupiah(own.month)) + fact('Sejak dibeli', sim.rupiah(own.total)) : fact('Harga', sim.rupiah(b.price)) + fact('Kira-kira hasil', `${sim.rupiah(monthlyOf(id))} per bulan`) + fact('Balik modal', `${Math.ceil(b.price / monthlyOf(id))} bulan`)}</div>
      <footer>${own ? `<span>Dibeli ${sim.dateText(own.since)}. Hasilnya masuk kas setiap hari.</span>` : `${why ? `<span>${why}</span>` : ''}<button class="main" data-do="buyshop" data-v="${id}" ${why ? 'disabled' : ''}>Beli toko</button>`}</footer></article>`;
  };
  return `${head(s, 'usaha')}<div class="ph-list" data-scroll="usaha">${[...shopIds].sort((a, b) => +!shopOf(s, a) - +!shopOf(s, b)).map(card).join('')}</div>`;
}

function inboxView(s: GameState) {
  const list = ads.inbox(s);
  return `${head(s, 'pesan')}<div class="ph-list rows" data-scroll="pesan">${list.map((c) => `<button class="ph-row ${c.unread ? 'new' : ''}" data-do="chat" data-v="${c.id}">${avatar(c.tenant.name)}<b>${c.tenant.name}</b><em>${ads.clock(c.at)}</em>
    <span>${c.lines.at(-1)!.who === 'juned' ? 'Kamu: ' : ''}${c.lines.at(-1)!.text}</span><small><i class="chip ${c.step === 'janji' ? 'on' : ''}">${STEP[c.step]}</i>${doorOf(s, c).name}</small></button>`).join('')
    || `<p class="ph-empty"><b>Belum ada pesan</b>${s.doors.some((d) => d.ad) ? 'Iklanmu sudah tayang. Calon penyewa biasanya menghubungi dalam beberapa hari.' : 'Pasang iklan dulu supaya calon penyewa bisa menghubungimu.'}</p>`}</div>`;
}

function chatView(s: GameState, c: Chat, fresh: number) {
  const list = ads.replies(s, c), door = doorOf(s, c), a = s.applicants.find((x) => x.id === c.applicantId);
  const foot = list.length ? list.map((r, i) => `<button class="reply" data-do="reply" data-v="${r.id}"><kbd>${i + 1}</kbd>${r.text}</button>`).join('')
    : `<p>${c.step === 'janji' && a ? (c.visit ? `Survei ${ads.whenText(s, c.visit)}. ${c.tenant.name} akan datang ke Kampung Melati, temui dia setelah melihat kamar.` : `${c.tenant.name} sudah di Kampung Melati. Temui langsung ya.`) : 'Obrolan ini sudah selesai.'}</p>`;
  return `<header class="app-head with"><button data-do="app" data-v="pesan" aria-label="Kembali ke daftar pesan">${ICONS.back}</button>${avatar(c.tenant.name)}<div><h2>${c.tenant.name}</h2><span>${tenantData.types[c.tenant.type].name}</span></div></header>
    <div class="ph-deal"><span><small>Kamar</small>${door.name}</span><span><small>Lama sewa</small>${c.tenor} bulan</span><span><small>Harga</small>${sim.rupiah(askingPrice(door))}</span></div>
    <div class="ph-chat">${c.lines.map((l, i) => { const k = i - (c.lines.length - fresh); return `<p class="${l.who === 'juned' ? 'me' : ''}${k >= 0 ? ' new' : ''}"${k > 0 ? ` style="animation-delay:${k * 0.7}s"` : ''}>${l.text}<small>${ads.clock(l.at)}</small></p>`; }).join('')}</div>
    <footer class="ph-reply">${foot}</footer>`;
}
