import facilities from '../data/facilities.json';
import { LOCATIONS, ownedIds } from '../sim/expansion';
import { FULL_SET, askingPrice, furnitureOf, isFull, surcharge } from '../sim/rent';
import * as sim from '../sim/sim';
import economy from '../data/economy.json';
import type { Door, FacilityId, GameState } from '../sim/types';
import { appHead, device } from './device';
import { ART, ICONS } from './icons';

const { rupiah } = sim;
export type Kind = 'perabot' | 'kamar' | 'layanan';
export const KINDS: Record<Kind, string> = { perabot: 'Perabot', kamar: 'Ruangan', layanan: 'Fasilitas' };
const ids = Object.keys(facilities) as FacilityId[];

/** Toko: gambar kamar dan harga sewanya di kiri, barang di kanan. `back` kalau dibuka dari panel pintu atau obrolan. */
export function shopView(s: GameState, d: Door, kind: Kind, room: string, photo: (id: FacilityId) => string, note = '', back = false): string {
  const need = sim.missingSet(d), cost = need.reduce((n, f) => n + facilities[f].cost, 0), extra = surcharge(d), busy = !!d.lease?.furnished;
  const doors = ownedIds(s).map((loc) => `<optgroup label="${LOCATIONS[loc].name}">${s.doors.filter((x) => x.loc === loc).map((x) => `<option value="${x.id}" ${x.id === d.id ? 'selected' : ''}>${x.name}, ${x.lease ? x.lease.tenant.name : 'kosong'}${furnitureOf(x).length ? `, ${isFull(x) ? 'isi lengkap' : `${furnitureOf(x).length} perabot`}` : ''}</option>`).join('')}</optgroup>`).join('');
  const count = (k: Kind) => { const all = ids.filter((f) => facilities[f].kind === k); return `${all.filter((f) => d.facilities.includes(f)).length}/${all.length}`; };
  return device(s, 'toko', `${appHead(ART.shop, 'Toko', 'Perabot dan fasilitas kamar', `<dl class="head-facts"><div><dt>Kas</dt><dd>${rupiah(s.cash)}</dd></div></dl>`)}
    <div class="shop"><aside data-scroll="kamar">
      <label class="pickdoor">Belanja untuk<select data-door>${doors}</select></label>
      <div class="room"><img src="${room}" alt="Isi ${d.name} sekarang"><span class="chip ${d.lease ? 'on' : ''}">${d.lease ? `Disewa ${d.lease.tenant.name}` : 'Kosong'}</span></div>
      <div class="rates"><div><small>Kosongan</small><b>${rupiah(askingPrice(d))}</b></div><div class="${extra ? 'best' : ''}"><small>Dengan perabot</small><b>${extra ? rupiah(askingPrice(d, true)) : 'Belum ada'}</b></div></div>
      <div class="set"><h4>Isi lengkap <span>${FULL_SET.length - need.length} dari ${FULL_SET.length}</span></h4><ul>${FULL_SET.map((f) => `<li class="${d.facilities.includes(f) ? 'on' : ''}"><img src="${photo(f)}" alt="">${facilities[f].name}</li>`).join('')}</ul>
        ${need.length ? `<p>Lengkap menambah sewa ${rupiah(economy.fullSetBonus)} lagi per bulan.</p><button class="main" data-do="buyset" ${s.cash < cost ? 'disabled' : ''}>${s.cash < cost ? `Kurang ${rupiah(cost - s.cash)}` : `Lengkapi, ${rupiah(cost)}`}</button>` : `<p>Bonus ${rupiah(economy.fullSetBonus)} per bulan sudah termasuk.</p>`}</div>
      <p class="soft" role="status">${note || (d.lease ? (busy ? `${d.lease.tenant.name} sedang memakai perabotnya. Harga baru berlaku saat perpanjangan.` : `${d.lease.tenant.name} sewa kosongan. Perabot baru dipakai penyewa berikutnya.`) : 'Yang belum punya perabot mau membayar lebih untuk kamar yang ada isinya.')}</p>
    </aside><div class="shelf" data-scroll="rak">
      <div class="app-tabs" role="group" aria-label="Jenis barang">${(Object.keys(KINDS) as Kind[]).map((k) => `<button data-do="shelf" data-v="${k}" aria-pressed="${k === kind}">${KINDS[k]}<small>${count(k)}</small></button>`).join('')}</div>
      <div class="goods">${ids.filter((f) => facilities[f].kind === kind).map((f) => {
        const i = facilities[f], own = d.facilities.includes(f), short = s.cash < i.cost;
        return `<article class="${own ? 'own' : ''}"><div class="pic"><img src="${photo(f)}" alt="">${own ? `<span class="chip on">${ICONS.check}Terpasang</span>` : ''}</div><h3>${i.name}</h3><p>${i.about}</p>
          <div class="gain"><b>+${rupiah(i.rent)}</b><span>sewa per bulan, balik modal ${Math.ceil(i.cost / i.rent)} bulan</span></div>
          ${own ? (kind === 'perabot' && !busy ? `<button data-do="resell" data-v="${f}">Jual ${rupiah(i.cost * economy.resaleFactor)}</button>` : `<span class="fixed">${kind === 'perabot' ? 'Sedang dipakai penyewa' : 'Menyatu dengan kamar'}</span>`)
            : `<button class="main" data-do="buy" data-v="${f}" ${short ? 'disabled' : ''}>${short ? `Kurang ${rupiah(i.cost - s.cash)}` : `Beli ${rupiah(i.cost)}`}</button>`}</article>`;
      }).join('')}</div></div></div>`, back);
}

/** Ringkasan di panel pintu. */
export const contents = (d: Door) => {
  const own = furnitureOf(d);
  return own.length ? `${isFull(d) ? 'Isi lengkap' : 'Sebagian isi'}: ${own.map((f) => facilities[f].name.toLowerCase()).join(', ')}` : 'Kosongan, penyewa membawa perabot sendiri';
};
export const priceLines = (d: Door) => `<div class="two"><div><span>Kosongan</span><b id="asking">${rupiah(askingPrice(d))}</b></div><div><span>Dengan perabot</span><b id="askingfull">${surcharge(d) ? rupiah(askingPrice(d, true)) : 'Belum ada'}</b></div></div>`;
