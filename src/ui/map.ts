import map from '../data/jakarta.json';
import { LOCATIONS, buyBlocker, canTravel, locationIds, makeDoors, owns, terms, upfront, type PayWay } from '../sim/expansion';
import { fairOf } from '../sim/rent';
import * as sim from '../sim/sim';
import type { GameState, LocationId } from '../sim/types';
import { appHead, device, tile } from './device';
import { ART, ICONS } from './icons';

const { rupiah } = sim;
export type Spot = LocationId | 'pusat';
export const kotaName = (k: string) => `Jakarta ${k[0].toUpperCase()}${k.slice(1)}`;
const at = (lat: number, lon: number) => [(lon - map.lon0) * map.sx, (map.lat0 - lat) * map.sy] as const;
/** Tengah nama kota di peta. */
const KOTA: Record<string, [number, number]> = { barat: [150, 335], pusat: [585, 345], utara: [735, 235], timur: [765, 610], selatan: [395, 660] };
const LANDMARKS: [string, number, number, 1 | -1][] = [
  ['Monas', -6.1754, 106.8272, 1], ['Kota Tua', -6.1347, 106.8132, -1], ['Ancol', -6.1216, 106.8453, 1], ['Tanjung Priok', -6.1044, 106.8828, 1],
  ['Gelora Bung Karno', -6.2186, 106.8026, -1], ['Taman Mini', -6.3026, 106.8947, 1],
];
const spots: Spot[] = ['melati', 'selatan', 'barat', 'utara', 'pusat'].map((k) => (k === 'pusat' || k === 'melati' ? k : locationIds.find((id) => LOCATIONS[id].kota === k)!) as Spot);
const spotOf = (kota: string): Spot => locationIds.find((id) => LOCATIONS[id].kota === kota) ?? 'pusat';
const pintu = (s: GameState, id: LocationId) => s.doors.filter((d) => d.loc === id);

function drawMap(s: GameState, now: Spot): string {
  const kotaNow = now === 'pusat' ? 'pusat' : LOCATIONS[now].kota;
  const line = (d: string, cls: string) => `<path d="${d}" class="${cls}"/>`;
  const pins = locationIds.map((id) => {
    const l = LOCATIONS[id], [x, y] = at(l.lat, l.lon), mine = owns(s, id);
    const state = mine ? 'mine' : s.reputation >= l.reputation ? 'open' : 'locked', w = l.name.length * 13.5 + 34;
    const icon = id === 'melati' ? '<path d="M-13 1 0 -11 13 1M-9 -2V11H9V-2" />' : mine ? '<path d="m-9 0 6 7 12-13"/>' : state === 'open' ? '<path d="M-8 0H8M0 -8V8"/>' : '<path d="M-8 -1H8V9H-8zM-5 -1V-5a5 5 0 0 1 10 0V-1"/>';
    return `<g class="pin ${state} ${now === id ? 'now' : ''}" data-do="spot" data-v="${id}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
      ${id === 'melati' ? '<circle class="halo" cy="-44" r="46"/>' : ''}<path class="drop" d="M0 0C-7 -14 -27 -24 -27 -45a27 27 0 1 1 54 0C27 -24 7 -14 0 0z"/><g class="icon" transform="translate(0 -45)">${icon}</g>
      <rect x="${-w / 2}" y="6" width="${w}" height="36" rx="18"/><text y="32">${l.name}</text></g>`;
  }).join('');
  return `<svg class="map" viewBox="0 20 ${map.w} ${map.h - 40}" role="img" aria-label="Peta Jakarta dengan lokasi kontrakan">
    <path class="land" d="${map.darat}"/>
    ${Object.entries(map.kota).map(([k, d]) => `<path class="kota ${k} ${k === kotaNow ? 'now' : ''}" d="${d}" data-do="spot" data-v="${spotOf(k)}"/>`).join('')}
    <g class="net">${line(map.sungai, 'sungai')}${line(map.jalan, 'jalan')}${line(map.tol, 'tol')}${line(map.rel, 'rel')}</g>
    <text class="sea" x="640" y="74">Teluk Jakarta</text>
    ${Object.entries(KOTA).map(([k, [x, y]]) => `<text class="kota-name" x="${x}" y="${y}">${kotaName(k)}</text>`).join('')}
    ${LANDMARKS.map(([n, la, lo, side]) => { const [x, y] = at(la, lo); return `<g class="mark" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="6"/><text x="${side * 12}" y="7" text-anchor="${side > 0 ? 'start' : 'end'}">${n}</text></g>`; }).join('')}
    ${pins}</svg>`;
}

export function mapView(s: GameState, now: Spot, way: PayWay): string {
  const mine = locationIds.filter((id) => owns(s, id)), income = s.doors.reduce((n, d) => n + (d.lease?.monthly ?? 0), 0);
  return device(s, 'peta', `${appHead(ART.map, 'Peta Jakarta', `${mine.length} dari ${locationIds.length} lokasi milikmu`, `<dl class="head-facts"><div><dt>Kas</dt><dd>${rupiah(s.cash)}</dd></div><div><dt>Reputasi</dt><dd>${Math.floor(s.reputation)}</dd></div><div><dt>Sewa per bulan</dt><dd>${rupiah(income)}</dd></div></dl>`)}
    <div class="atlas"><div class="map-box">${drawMap(s, now)}
      <div class="map-tabs" role="group" aria-label="Pilih wilayah">${spots.map((id) => `<button data-do="spot" data-v="${id}" aria-pressed="${id === now}">${kotaName(id === 'pusat' ? id : LOCATIONS[id].kota).slice(8)}</button>`).join('')}</div>
      <div class="map-key"><span class="mine">Milikmu</span><span class="open">Bisa dibeli</span><span class="locked">Reputasi kurang</span></div>
      <a class="osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© Kontributor OpenStreetMap</a></div>
    <div class="map-side" data-scroll="lokasi">${now === 'pusat' ? '<span class="chip">Belum dijual</span><h3>Jakarta Pusat</h3><p>Belum ada kontrakan yang dijual di sini. Harga tanahnya masih di luar jangkauan juragan kampung.</p>' : detail(s, now, way)}</div></div>`);
}

function detail(s: GameState, id: LocationId, way: PayWay): string {
  const l = LOCATIONS[id], mine = owns(s, id), rep = s.reputation >= l.reputation;
  const head = `<span class="chip ${mine ? 'on' : rep ? 'sale' : ''}">${mine ? 'Milikmu' : rep ? 'Dijual' : 'Terkunci'}</span><h3>${l.name}</h3><p class="soft">${l.area}, ${kotaName(l.kota)}</p><p>${l.about}</p>`;
  if (mine) {
    const doors = pintu(s, id), full = doors.filter((d) => d.lease).length, income = doors.reduce((n, d) => n + (d.lease?.monthly ?? 0), 0);
    return `${head}<div class="tiles">${tile('Terisi', `${full} dari ${doors.length}`, 'pintu')}${tile('Sewa berjalan', rupiah(income), 'per bulan')}${s.mortgage?.loc === id ? tile('Cicilan', rupiah(s.mortgage.monthly), `${s.mortgage.left} bulan lagi`) : ''}</div>
      <div class="map-doors">${doors.map((d) => `<button data-do="door" data-v="${d.id}" class="${sim.doorStatus(d)}"><b>${d.name}</b>${d.lease?.tenant.name ?? 'Kosong'}</button>`).join('')}</div>
      ${id === 'melati' ? '<p class="soft">{juragan} tinggal di seberang jalannya.</p>' : `<div class="buy"><button class="main" data-do="goto" data-v="${id}" ${canTravel(s, id) ? '' : 'disabled'}>Kunjungi, ${String(l.travel).replace('.', ',')} jam di jalan</button>${canTravel(s, id) ? '' : '<p class="soft">Sudah terlalu malam. Berangkat besok mulai jam 06.00.</p>'}</div>`}`;
  }
  const t = terms(id), block = buyBlocker(s, id, way), pay = upfront(id, way), cash = s.cash >= pay, potential = makeDoors(id).reduce((n, d) => n + fairOf(d), 0);
  const need = (ok: boolean, label: string, have: string, part: number) => `<li class="${ok ? 'ok' : ''}"><b>${ok ? ICONS.check : ICONS.lock}${label}</b><span>${ok ? 'Sudah cukup' : have}</span><i class="ph-meter"><i style="width:${Math.max(0, Math.min(1, part)) * 100}%"></i></i></li>`;
  const option = (w: PayWay, name: string, price: number, text: string) => `<button data-do="way" data-v="${w}" aria-pressed="${way === w}"><span>${name}</span><b>${rupiah(price)}</b><small>${text}</small></button>`;
  return `${head}<div class="tiles">${tile('Isi', `${l.doors.length} pintu`)}${tile('Sewa kalau penuh', rupiah(potential), 'per bulan')}${tile('Balik modal', `${Math.ceil(t.price / potential)} bulan`, 'kalau selalu penuh')}</div>
    <h4>Cara bayar</h4><div class="pay" role="group" aria-label="Cara bayar">${option('lunas', 'Lunas', t.price, 'sekali bayar')}${option('cicil', `Cicil ${t.months} bulan`, t.down, `uang muka, lalu ${rupiah(t.monthly)} per bulan`)}</div>
    ${way === 'cicil' ? `<p class="soft">Totalnya ${rupiah(t.total)}, dibayar tiap akhir bulan.</p>` : ''}
    <h4>Syarat</h4><ul class="needs">${need(rep, `Reputasi ${l.reputation}`, `Sekarang ${Math.floor(s.reputation)}`, s.reputation / l.reputation)}${need(cash, `Kas ${rupiah(pay)}`, `Kurang ${rupiah(pay - s.cash)}`, s.cash / pay)}</ul>
    ${!rep ? '<p class="soft">Reputasi naik kalau kerusakan diperbaiki dalam 3 hari dan tidak ada yang dibiarkan sampai akhir bulan.</p>' : block && cash ? `<p class="soft">${block}</p>` : ''}
    <div class="buy"><button class="main" data-do="buyloc" data-v="${id}" ${block ? 'disabled' : ''}>Beli, bayar ${rupiah(pay)}</button></div>`;
}

/** Daftar pintu di lokasi yang sedang dikunjungi. */
export function placeView(s: GameState, id: LocationId, line: (d: GameState['doors'][number]) => string): string {
  const l = LOCATIONS[id];
  return `<h2>${l.name}</h2><p class="soft">${l.area}, ${kotaName(l.kota)}. {juragan} sedang di sini, jadi bisa membersihkan, menagih, dan mencari bukti.</p>
    <div class="scroll"><table><tbody>${pintu(s, id).map((d) => `<tr><td><b>${d.name}</b></td><td>${line(d)}</td><td>${d.lease?.tenant.name ?? '<span class="soft">Belum ada</span>'}</td><td class="num"><button data-do="doorat" data-v="${d.id}">Datangi</button></td></tr>`).join('')}</tbody></table></div>
    <div class="row"><button class="main" data-do="close">Kembali ke Kampung Melati</button></div>`;
}
