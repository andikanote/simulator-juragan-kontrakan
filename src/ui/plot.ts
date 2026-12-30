import facilities from '../data/facilities.json';
import { DESIGNS, PHASES, PLOT_INFO, TOP_TIER, activeBuild, buildBlocker, buildCost, buildDays, buildOn, daysOf, designIds, doorCount, phaseAt, progress, upgradeBlocker, upgradeCost, upgradesOf } from '../sim/build';
import { fairMonthly } from '../sim/rent';
import * as sim from '../sim/sim';
import type { Build, DesignId, GameState } from '../sim/types';

const { rupiah } = sim;
const lower = (t: string) => (t === t.toUpperCase() ? t : t.toLowerCase());
const rentOf = (id: DesignId) => fairMonthly(20, DESIGNS[id].facilities);
const months = (plot: number, id: DesignId) => buildCost(plot, id) / (rentOf(id) * doorCount(plot, id));

/** Saran yang mengikuti keadaan kas: yang terbesar yang masih menyisakan pegangan sebulan. */
export function advised(s: GameState, plot: number): DesignId {
  const b = buildOn(s, plot), ups = b ? upgradesOf(b) : [];
  // Bangunan jadi: tingkat tertinggi yang terbayar, atau yang terdekat kalau kas belum cukup.
  if (b) return ups.filter((id) => s.cash >= upgradeCost(b, id)).at(-1) ?? ups[0] ?? b.design;
  const spare = 1500000, ok = designIds.filter((id) => s.cash >= buildCost(plot, id) + spare);
  return ok.length ? ok.reduce((a, b) => (rentOf(b) * doorCount(plot, b) > rentOf(a) * doorCount(plot, a) ? b : a)) : 'petak';
}

export function plotView(s: GameState, plot: number, design: DesignId, now: number, photo: (id: DesignId, rooms: number) => string): string {
  const b = buildOn(s, plot), info = PLOT_INFO[plot];
  if (b?.done) return doneView(s, b, design, photo);
  if (b) {
    const p = progress(b, now), ph = phaseAt(p), d = DESIGNS[b.design], left = Math.max(1, Math.ceil(buildDays(b) * (1 - p))), extra = doorCount(plot, b.design) - b.doors.length;
    return `<h2>${d.name}</h2><p class="soft">${info.name}, ${b.from ? `naik dari ${DESIGNS[b.from].name}. Penyewanya tetap tinggal${extra ? `, dan bertambah ${extra} pintu` : ''}` : `${extra} pintu baru`}</p>
      <img class="design" src="${photo(b.design, info.rooms)}" alt="Rencana ${d.name}">
      <div class="meter" role="progressbar" aria-valuenow="${Math.floor(p * 100)}" aria-valuemin="0" aria-valuemax="100" aria-label="Kemajuan pembangunan"><i style="width:${p * 100}%"></i></div>
      <p class="ahead"><b>${Math.floor(p * 100)}%</b><span>Kira-kira ${left} hari lagi</span></p>
      <ol class="phases">${PHASES.map((x, i) => `<li class="${i < ph ? 'past' : ''}" ${i === ph ? 'aria-current="step"' : ''}><b>${x.name}</b><span>${i < ph ? 'Selesai' : i === ph ? x.text : `Menunggu. ${x.load}.`}</span></li>`).join('')}</ol>
      <p class="soft">Tukang bekerja jam 07:00 sampai 17:00. Material diantar di awal tiap tahap. Mau cepat, percepat waktu dari rumah.</p>`;
  }
  const best = advised(s, plot), block = buildBlocker(s, plot, design), d = DESIGNS[design], n = doorCount(plot, design), cost = buildCost(plot, design), other = activeBuild(s);
  return `<h2>Bangun di ${info.name}</h2><p class="soft">Tanahnya sudah milik {juragan}. Tinggal pilih desain dan bayar tukangnya.</p>
    <div class="designs" role="radiogroup" aria-label="Desain bangunan">${designIds.map((id) => `<button role="radio" aria-checked="${id === design}" data-do="design" data-v="${id}">
      <img src="${photo(id, info.rooms)}" alt=""><b>${DESIGNS[id].name}</b>${id === best ? '<em>Saran untuk kas sekarang</em>' : DESIGNS[id].tier === TOP_TIER ? '<em>Tingkat teratas</em>' : ''}<span>${doorCount(plot, id)} pintu, ${DESIGNS[id].days} hari</span><strong>${rupiah(buildCost(plot, id))}</strong></button>`).join('')}</div>
    <p>${d.about}</p>
    <dl class="facts"><div><dt>Tiap kamar</dt><dd>20 m²${d.facilities.length ? `, ${d.facilities.map((f) => lower(facilities[f].name)).join(', ')}` : ', kosongan'}</dd></div>
      <div><dt>Sewa kalau penuh</dt><dd>${rupiah(rentOf(design) * n)} per bulan</dd></div><div><dt>Balik modal</dt><dd>Sekitar ${Math.ceil(months(plot, design))} bulan kalau penuh</dd></div></dl>
    <ul class="needs">${need(s.cash >= cost, `Kas ${rupiah(cost)}`, s.cash >= cost ? 'Sudah cukup' : `Kurang ${rupiah(cost - s.cash)}`)}${need(!other, 'Tukang tersedia', other ? `Sedang di ${PLOT_INFO[other.plot].name}` : 'Siap mulai')}</ul>
    <div class="row"><button class="main" data-do="build" ${block ? 'disabled' : ''}>Bangun, bayar ${rupiah(cost)}</button></div>`;
}

const need = (ok: boolean, label: string, have: string) => `<li class="${ok ? 'ok' : ''}"><b>${label}</b><span>${have}</span></li>`;
const tierText = (id: DesignId) => `Tingkat ${DESIGNS[id].tier} dari ${TOP_TIER}`;
const inside = (id: DesignId) => (DESIGNS[id].facilities.length ? DESIGNS[id].facilities.map((f) => lower(facilities[f].name)).join(', ') : 'kosongan');

/** Bangunan yang sudah jadi: daftar pintunya, lalu pilihan naik tingkat selama belum yang teratas. */
function doneView(s: GameState, b: Build, design: DesignId, photo: (id: DesignId, rooms: number) => string): string {
  const info = PLOT_INFO[b.plot], now = DESIGNS[b.design], ups = upgradesOf(b), id = ups.includes(design) ? design : ups[0];
  const head = `<h2>${info.name}</h2><p><b>${now.name}</b>, ${b.doors.length} pintu. ${tierText(b.design)}.</p><div class="row">${b.doors.map((d) => `<button data-do="door" data-v="${d}">${sim.getDoor(s, d).name}</button>`).join('')}</div>`;
  if (!id) return `${head}<h3>Sudah di tingkat teratas</h3><img class="design" src="${photo(b.design, info.rooms)}" alt="${now.name}"><p class="soft">Tidak ada lagi yang di atas ${now.name}. Tinggal jaga kamarnya tetap terisi.</p>`;
  const d = DESIGNS[id], cost = upgradeCost(b, id), block = upgradeBlocker(s, b, id), other = activeBuild(s), extra = doorCount(b.plot, id) - b.doors.length;
  const rent = (list: { facilities: readonly (keyof typeof facilities)[] }[]) => list.reduce((sum, x) => sum + fairMonthly(20, x.facilities.filter((f) => facilities[f].kind !== 'perabot')), 0);
  const doors = b.doors.map((x) => sim.getDoor(s, x)), after = [...doors.map((x) => ({ facilities: [...new Set([...x.facilities, ...d.facilities])] })), ...Array.from({ length: extra }, () => d)], gain = rent(after) - rent(doors);
  return `${head}<h3>Naik tingkat</h3>
    <div class="designs" role="radiogroup" aria-label="Pilihan naik tingkat">${ups.map((u) => `<button role="radio" aria-checked="${u === id}" data-do="design" data-v="${u}">
      <img src="${photo(u, info.rooms)}" alt=""><b>${DESIGNS[u].name}</b>${DESIGNS[u].tier === TOP_TIER ? '<em>Tingkat teratas</em>' : ''}<span>${doorCount(b.plot, u)} pintu, ${daysOf(u, true)} hari</span><strong>${rupiah(upgradeCost(b, u))}</strong></button>`).join('')}</div>
    <p>${d.about}</p>
    <dl class="facts"><div><dt>Tiap kamar</dt><dd>20 m², ${inside(id)}</dd></div><div><dt>Sewa bertambah</dt><dd>${rupiah(gain)} per bulan kalau penuh${extra ? `, dari ${extra} pintu baru dan harga yang naik` : ''}</dd></div>
      <div><dt>Balik modal</dt><dd>Sekitar ${Math.ceil(cost / Math.max(1, gain))} bulan kalau penuh</dd></div></dl>
    <ul class="needs">${need(s.cash >= cost, `Kas ${rupiah(cost)}`, s.cash >= cost ? 'Sudah cukup' : `Kurang ${rupiah(cost - s.cash)}`)}${need(!other, 'Tukang tersedia', other ? `Sedang di ${PLOT_INFO[other.plot].name}` : 'Siap mulai')}</ul>
    <p class="soft">Biayanya sudah dipotong separuh nilai bangunan lama. Penyewa tetap tinggal selama renovasi, dan harga barunya berlaku saat mereka memperpanjang.</p>
    <div class="row"><button class="main" data-do="upgrade" ${block ? 'disabled' : ''}>Naikkan, bayar ${rupiah(cost)}</button></div>`;
}

/** Kartu kemajuan di kiri layar. */
export function buildCard(s: GameState, now: number): string {
  const b = activeBuild(s);
  if (!b) return '';
  const p = progress(b, now), d = DESIGNS[b.design];
  return `<button class="line project" data-do="plot" data-v="${b.plot}"><b>${d.name}</b><small>${PHASES[phaseAt(p)].name}</small><em>${Math.max(1, Math.ceil(buildDays(b) * (1 - p)))} hari lagi</em><span class="meter"><i style="width:${Math.floor(p * 100)}%"></i></span></button>`;
}
