import economy from '../data/economy.json';
import tenantData from '../data/tenants.json';
import { LOCATIONS, ownedIds } from '../sim/expansion';
import { askingPrice } from '../sim/rent';
import * as sim from '../sim/sim';
import { SHOPS, monthlyOf } from '../sim/usaha';
import type { Door, GameState } from '../sim/types';
import { appHead, avatar, device, tile } from './device';
import { ICONS } from './icons';

const { rupiah } = sim;
export type Tab = 'pintu' | 'uang' | 'catatan';
const TABS: Record<Tab, string> = { pintu: 'Pintu', uang: 'Keuangan', catatan: 'Catatan' };
export const STATUS = { kosong: 'Kosong', terisi: 'Terisi', menunggak: 'Menunggak', rusak: 'Rusak' };
export const DUE = { sewa: 'Perpanjangan', perpanjang: 'Siap dibayar', cicilan: 'Cicilan', tunggakan: 'Tunggakan' };
export const inDays = (n: number) => (n > 0 ? `${n} hari lagi` : n === 0 ? 'hari ini' : `lewat ${-n} hari`);
export const bar = (i: sim.LeaseInfo) => `<span class="bar ${i.next.kind === 'tunggakan' || i.next.kind === 'cicilan' ? 'late' : i.left <= 7 ? 'soon' : ''}"><i style="width:${Math.round((1 - i.passed) * 100)}%"></i></span>`;
/** Hal yang perlu dikerjakan di satu pintu, kosong kalau tidak ada. */
export function todo(s: GameState, d: Door): string {
  if (d.damage) return `${d.damage.name}, belum diperbaiki`;
  if (d.dirty) return 'Perlu dibersihkan';
  const l = d.lease;
  if (l?.renewal) return `${l.tenant.name} menunggu jawaban, ${l.renewal.expires - s.day} hari lagi`;
  if (l?.arrears) return `${l.tenant.name} menunggak ${sim.daysLate(s, l)} hari`;
  if (l && l.endDay - s.day <= 7) return `Sewa habis ${l.endDay - s.day} hari lagi`;
  return '';
}

export function bookView(s: GameState, tab: Tab): string {
  const rent = s.doors.reduce((n, d) => n + (d.lease && !d.lease.arrears ? d.lease.monthly : 0), 0), rented = s.doors.filter((d) => d.lease).length;
  const costs: [string, number][] = [[`Perawatan ${s.doors.length} pintu`, economy.upkeepPerDoor * s.doors.length], ['Iuran dan tagihan bersama', economy.sharedBills], ['Kebutuhan hidup', economy.livingCost]];
  if (s.mortgage) costs.push([`Cicilan ${LOCATIONS[s.mortgage.loc].name}`, s.mortgage.monthly]);
  const shops = (s.shops ?? []).reduce((n, x) => n + monthlyOf(x.id), 0), spend = costs.reduce((n, [, v]) => n + v, 0), net = rent + shops - spend;
  return device(s, 'buku', `${appHead(ICONS.book, 'Buku sewa', sim.dateText(s.day))}
    <div class="app-pane" data-scroll="buku"><div class="tiles">${tile('Kas', rupiah(s.cash), s.cash < 0 ? 'Minus' : '', s.cash < 0 ? 'bad' : '')}${tile('Kamar terisi', `${rented} dari ${s.doors.length}`, `${Math.round((rented / Math.max(1, s.doors.length)) * 100)}% terisi`)}${tile('Nilai sewa', rupiah(rent), 'per bulan, yang lancar')}${tile('Sisa per bulan', `${net > 0 ? '+' : ''}${rupiah(net)}`, `biaya rutin ${rupiah(spend)}`, net < 0 ? 'bad' : 'good')}</div>
    <div class="app-tabs">${(Object.keys(TABS) as Tab[]).map((t) => `<button data-do="booktab" data-v="${t}" aria-pressed="${t === tab}">${TABS[t]}</button>`).join('')}</div>
    ${tab === 'pintu' ? doors(s) : tab === 'uang' ? money(s, costs, spend) : notes(s)}</div>`);
}

function doors(s: GameState) {
  const ids = ownedIds(s);
  return ids.map((loc) => `${ids.length > 1 ? `<h3>${LOCATIONS[loc].name}</h3>` : ''}<div class="bk-grid">${s.doors.filter((d) => d.loc === loc).map((d) => card(s, d)).join('')}</div>`).join('');
}
function card(s: GameState, d: Door) {
  const st = sim.doorStatus(d), l = d.lease, i = sim.leaseInfo(s, d), job = todo(s, d);
  return `<button class="bk-card" data-do="door" data-v="${d.id}"><span class="bk-top"><b>${d.name}</b><span class="st ${st}">${STATUS[st]}</span></span>
    ${l && i ? `<span class="bk-who">${avatar(l.tenant.name)}<span><b>${l.tenant.name}</b>${tenantData.types[l.tenant.type].name}</span></span>
      <span class="bk-time"><span>Sisa sewa</span><b>${l.arrears ? `Lewat ${sim.daysLate(s, l)} hari` : `${i.left} hari`}</b>${bar(i)}</span>
      <span class="bk-facts"><span><small>Sewa per bulan</small>${rupiah(l.monthly)}</span><span><small>${DUE[i.next.kind]}</small>${i.next.kind === 'tunggakan' ? rupiah(i.next.amount) : sim.dateText(i.next.day)}</span></span>`
      : `<span class="bk-who"><i class="ava none">${ICONS.door}</i><span><b>Belum ada penyewa</b>${d.ad ? 'Iklan sedang tayang' : d.dirty ? 'Belum bisa diiklankan' : 'Belum diiklankan'}</span></span>
      <span class="bk-facts"><span><small>Harga pasang</small>${rupiah(askingPrice(d))}</span><span><small>Luas</small>${d.area} m²</span></span>`}
    ${job ? `<span class="bk-job">${job}</span>` : ''}</button>`;
}

function money(s: GameState, costs: [string, number][], spend: number) {
  const next = s.doors.flatMap((d) => { const i = sim.leaseInfo(s, d); return i ? [{ d, i }] : []; }).sort((a, b) => a.i.next.day - b.i.next.day).slice(0, 6);
  return `<div class="bk-cols"><section class="sheet"><h3>Uang yang ditunggu</h3>${next.map(({ d, i }) => `<button class="bk-line" data-do="door" data-v="${d.id}">${avatar(d.lease!.tenant.name)}<span><b>${d.name} ${d.lease!.tenant.name}</b>${DUE[i.next.kind]}, ${inDays(i.next.in)}</span><strong>${rupiah(i.next.amount)}</strong></button>`).join('') || '<p class="soft">Belum ada penyewa.</p>'}</section>
    <section class="sheet"><h3>Biaya tiap akhir bulan</h3><dl class="facts">${costs.map(([k, v]) => `<div><dt>${k}</dt><dd>${rupiah(v)}</dd></div>`).join('')}<div class="sum"><dt>Total</dt><dd>${rupiah(spend)}</dd></div></dl>
      ${s.loan.left > 0 ? `<p class="soft">Sisa pinjaman koperasi ${rupiah(s.loan.left)}, dicicil ${rupiah(economy.loanInstallment)} tiap akhir bulan di luar biaya di atas.</p>` : ''}</section>
    ${s.shops?.length ? `<section class="sheet"><h3>Hasil usaha</h3><dl class="facts">${s.shops.map((x) => `<div><dt>${SHOPS[x.id].name}, bulan ini</dt><dd>${rupiah(x.month)}</dd></div>`).join('')}<div class="sum"><dt>Total sejak dibeli</dt><dd>${rupiah(s.shops.reduce((n, x) => n + x.total, 0))}</dd></div></dl></section>` : ''}
    ${s.cash < 0 && !s.loan.taken ? `<section class="sheet warn"><h3>Kas minus</h3><p>Koperasi warga bisa meminjamkan ${rupiah(economy.loanAmount)}, satu kali saja. Dicicil ${rupiah(economy.loanInstallment)} tiap akhir bulan.</p><button class="main" data-do="loan">Ambil pinjaman</button></section>` : ''}
    ${s.losses.length ? `<section class="sheet"><h3>Utang yang hangus</h3><dl class="facts">${s.losses.map((l) => `<div><dt>${l.name}, ${l.door}, ${sim.dateText(l.day)}</dt><dd>${rupiah(l.amount)}</dd></div>`).join('')}</dl></section>` : ''}</div>`;
}
const notes = (s: GameState) => (s.log.length ? `<ol class="sheet bk-log">${s.log.slice(0, 30).map((e) => `<li class="${['kabur', 'kerusakan', 'cicilan_macet'].includes(e.kind) ? 'bad' : ['bayar', 'beli', 'selesai'].includes(e.kind) ? 'good' : ''}"><time>${sim.dateText(e.day)}</time><span>${e.text}</span></li>`).join('')}</ol>` : '<p class="ph-empty"><b>Belum ada kejadian</b>Pembayaran, kerusakan, dan kabar penyewa dicatat di sini.</p>');
