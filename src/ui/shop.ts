import facilities from '../data/facilities.json';
import { LOCATIONS, ownedIds } from '../sim/expansion';
import { FULL_SET, askingPrice, furnitureOf, isFull, surcharge } from '../sim/rent';
import * as sim from '../sim/sim';
import economy from '../data/economy.json';
import type { Door, FacilityId, GameState } from '../sim/types';

const { rupiah } = sim;
export type Kind = 'perabot' | 'kamar' | 'layanan';
export const KINDS: Record<Kind, string> = { perabot: 'Perabot', kamar: 'Dinding dan ruangan', layanan: 'Fasilitas' };
const ids = Object.keys(facilities) as FacilityId[];

/** Toko: gambar kamar dan harga sewanya di kiri, barang di kanan. */
export function shopView(s: GameState, d: Door, kind: Kind, room: string, photo: (id: FacilityId) => string, note = ''): string {
  const need = sim.missingSet(d), cost = need.reduce((n, f) => n + facilities[f].cost, 0), extra = surcharge(d), busy = !!d.lease?.furnished;
  const doors = ownedIds(s).map((loc) => `<optgroup label="${LOCATIONS[loc].name}">${s.doors.filter((x) => x.loc === loc).map((x) => `<option value="${x.id}" ${x.id === d.id ? 'selected' : ''}>${x.name}, ${x.lease ? x.lease.tenant.name : 'kosong'}${furnitureOf(x).length ? `, ${isFull(x) ? 'isi lengkap' : `${furnitureOf(x).length} perabot`}` : ''}</option>`).join('')}</optgroup>`).join('');
  return `<div class="shop"><aside>
      <h2>Toko</h2><p class="purse">Kas <b>${rupiah(s.cash)}</b></p>
      <label class="pickdoor">Belanja untuk<select data-door>${doors}</select></label>
      <img class="room" src="${room}" alt="Isi ${d.name} sekarang">
      <dl class="facts"><div><dt>Sewa kosongan</dt><dd>${rupiah(askingPrice(d))}</dd></div>
        <div><dt>Dengan perabot</dt><dd>${extra ? rupiah(askingPrice(d, true)) : 'Belum ada perabot'}</dd></div></dl>
      <div class="set"><div class="pips" role="img" aria-label="${FULL_SET.length - need.length} dari ${FULL_SET.length} perabot lengkap">${FULL_SET.map((f) => `<i class="${d.facilities.includes(f) ? 'on' : ''}"></i>`).join('')}</div>
        ${need.length ? `<p><b>Isi lengkap</b> menambah sewa ${rupiah(economy.fullSetBonus)} lagi. Kurang ${need.map((f) => facilities[f].name.toLowerCase()).join(', ')}.</p><button class="main" data-do="buyset" ${s.cash < cost ? 'disabled' : ''}>Lengkapi, ${rupiah(cost)}</button>`
          : `<p><b>Isi lengkap.</b> Bonus ${rupiah(economy.fullSetBonus)} per bulan sudah termasuk.</p>`}</div>
      <p class="soft" role="status">${note || (d.lease ? (busy ? `${d.lease.tenant.name} sedang memakai perabotnya. Harga baru berlaku saat perpanjangan.` : `${d.lease.tenant.name} sewa kosongan. Perabot baru dipakai penyewa berikutnya.`) : 'Yang belum punya perabot mau membayar lebih untuk kamar yang ada isinya.')}</p>
    </aside><div>
      <div class="seg" role="group" aria-label="Jenis barang">${(Object.keys(KINDS) as Kind[]).map((k) => `<button data-do="shelf" data-v="${k}" aria-pressed="${k === kind}">${KINDS[k]}</button>`).join('')}</div>
      <div class="goods">${ids.filter((f) => facilities[f].kind === kind).map((f) => {
        const i = facilities[f], own = d.facilities.includes(f);
        return `<article class="${own ? 'own' : ''}"><img src="${photo(f)}" alt=""><h3>${i.name}</h3><p>${i.about}</p><p class="plus">Sewa +${rupiah(i.rent)} per bulan</p>
          ${own ? `<div class="have"><b>Terpasang</b>${kind === 'perabot' && !busy ? `<button class="quiet" data-do="resell" data-v="${f}">Jual ${rupiah(i.cost * economy.resaleFactor)}</button>` : ''}</div>`
            : `<button data-do="buy" data-v="${f}" ${s.cash < i.cost ? 'disabled' : ''}>${s.cash < i.cost ? `Kurang ${rupiah(i.cost - s.cash)}` : `Beli ${rupiah(i.cost)}`}</button>`}</article>`;
      }).join('')}</div></div></div>`;
}

/** Ringkasan di panel pintu. */
export const contents = (d: Door) => {
  const own = furnitureOf(d);
  return own.length ? `${isFull(d) ? 'Isi lengkap' : 'Sebagian isi'}: ${own.map((f) => facilities[f].name.toLowerCase()).join(', ')}` : 'Kosongan, penyewa membawa perabot sendiri';
};
export const priceLines = (d: Door) => `<div class="two"><div><span>Kosongan</span><b id="asking">${rupiah(askingPrice(d))}</b></div><div><span>Dengan perabot</span><b id="askingfull">${surcharge(d) ? rupiah(askingPrice(d, true)) : 'Belum ada'}</b></div></div>`;
