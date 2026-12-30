import economy from '../data/economy.json';
import facilities from '../data/facilities.json';
import tenantData from '../data/tenants.json';
import { LOCATIONS, ownedIds, type PayWay } from '../sim/expansion';
import { askingPrice, fairOf, leaseTotal, surcharge } from '../sim/rent';
import * as sim from '../sim/sim';
import * as talkWith from '../sim/interview';
import { clockText, guestCards, interviewView } from './interview';
import type { Applicant, ClaimId, DesignId, DocId, Door, FacilityId, GameEvent, GameState, LocationId, MonthReport, QuestionId } from '../sim/types';
import { kotaName, mapView, placeView, type Spot } from './map';
import { ICONS } from './icons';
import { advised, buildCard, plotView } from './plot';
import { contents, priceLines, shopView, type Kind } from './shop';
import { VIEWS } from '../world/inspect';
import './style.css';

const { rupiah } = sim;
const STATUS = { kosong: 'Kosong', terisi: 'Terisi', menunggak: 'Menunggak', rusak: 'Rusak' };
const roomNames = (d: Door) => d.facilities.filter((f) => facilities[f].kind !== 'perabot').map((f) => facilities[f].name).join(', ') || 'Kamar standar';

export interface Host {
  state(): GameState;
  start(fresh: boolean): void;
  changed(): void;
  photo(a: Applicant): string;
  itemPhoto(id: FacilityId): string;
  roomPhoto(d: Door): string;
  designPhoto(id: DesignId, rooms: number): string;
  /** Hari ditambah jam, untuk kemajuan bangunan. */
  now(): number;
  fast(on: boolean): void;
  /** Percepat jam sampai hari ditambah jam ini. */
  wait(until: number): void;
  travel(): void;
  restoreSafe(): void;
  options(): Record<OptionKey, string>;
  setOption(key: OptionKey, value: string): void;
}
export type OptionKey = 'jam' | 'grafis' | 'cuaca' | 'fps' | 'kamera' | 'suara' | 'karakter' | 'sorot';
type Panel =
  | { kind: 'title'; hasSave: boolean }
  | { kind: 'book' | 'pause' | 'home' | 'wait' | 'broke' }
  | { kind: 'door'; id: number; at: boolean; note?: string }
  | { kind: 'interview'; id: number; doc?: DocId; log?: boolean }
  | { kind: 'map'; spot: Spot; way: PayWay }
  | { kind: 'place'; id: LocationId }
  | { kind: 'shop'; door: number; shelf: Kind; note?: string; back?: Panel }
  | { kind: 'plot'; plot: number; design: DesignId }
  | { kind: 'visit'; visit: sim.Visit; result?: string }
  | { kind: 'report'; report: MonthReport };

export class UI {
  panel: Panel | null = null;
  /** Kapan kalimat terakhir diucapkan, untuk gerakan karakter. */
  spokeAt = -1e9;
  private spoken = 0;
  private queue: Panel[] = [];
  private hud: Record<string, HTMLElement> = {};
  private layer: HTMLElement;
  private last: Record<string, string> = {};

  constructor(root: HTMLElement, private host: Host) {
    root.innerHTML = `
      <div class="labels" data-h="labels" aria-hidden="true"></div>
      <button class="cine" data-do="view" hidden>Kembali ke kamera biasa <kbd>C</kbd></button>
      <div class="hud" hidden>
        <div class="side">
          <div class="glass status">
            <div class="when"><span data-h="sky"></span><b data-h="clock"></b><span data-h="date"></span></div>
            <div class="kas"><b data-h="cash"></b><span class="rep" data-h="rep" title="Reputasi"></span></div>
          </div>
          <div class="glass todo" data-h="todo"></div>
        </div>
        <nav class="glass tools">
          <button data-do="book" title="Buku sewa (B)">${ICONS.book}Buku</button>
          <button data-do="shop" title="Toko (T)">${ICONS.shop}Toko</button>
          <button data-do="map" title="Peta Jakarta (M)">${ICONS.map}Peta</button>
          <button data-do="wait" title="Tunggu (N)">${ICONS.clock}Tunggu</button>
          <button data-do="travel" title="Tombol H"><span data-h="travel"></span></button>
          <button data-do="pause" title="Jeda (Esc)">${ICONS.pause}Jeda</button>
        </nav>
        <div class="toasts" data-h="toasts" role="status"></div>
        <div class="glass prompt" data-h="prompt" hidden></div>
        <div class="glass fast" data-h="fast" hidden><div><b data-h="fastday"></b><span>Waktu dipercepat</span></div><button data-do="stopfast">Berhenti</button></div>
        <div class="fps" data-h="fps"></div>
      </div>
      <div data-h="layer"></div>`;
    root.querySelectorAll<HTMLElement>('[data-h]').forEach((el) => { this.hud[el.dataset.h!] = el; });
    this.hud.hud = root.querySelector('.hud')!;
    this.hud.cine = root.querySelector('.cine')!;
    this.layer = this.hud.layer;
    root.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
      if (el && !(el as HTMLButtonElement).disabled) this.act(el.dataset.do!, el.dataset.v ?? '');
    });
    root.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      const s = host.state();
      if (el.dataset.price) {
        sim.setPriceFactor(s, +el.dataset.price, +el.value / 100);
        this.priceText(sim.getDoor(s, +el.dataset.price));
      } else if (el.dataset.stop) s.stopOn[el.dataset.stop as keyof GameState['stopOn']] = el.checked;
    });
    root.addEventListener('change', (e) => {
      const pick = e.target as HTMLSelectElement;
      if (pick.dataset.door !== undefined && this.panel?.kind === 'shop') { this.panel.door = +pick.value; this.panel.note = ''; return this.render(); }
      host.changed(); if (this.panel?.kind === 'door') this.render(); });
  }

  // ---------- HUD ----------
  private set(key: string, value: string) {
    if (this.last[key] === value) return;
    this.last[key] = value;
    this.hud[key].innerHTML = value;
  }
  update(info: { prompt: string; fps: string; fast: boolean; wait: number; nearHome: boolean }) {
    const s = this.host.state();
    const cine = this.host.options().kamera === 'sinematik' && !this.panel && !info.fast;
    this.hud.cine.hidden = !cine;
    this.hud.hud.hidden = cine || this.panel?.kind === 'title' || this.panel?.kind === 'interview';
    this.set('cash', rupiah(s.cash));
    this.set('date', sim.dateText(s.day));
    this.set('clock', clockText(s.hour));
    this.set('rep', `${ICONS.star}${Math.round(s.reputation)}`);
    this.set('sky', s.hour >= 6 && s.hour < 18 ? ICONS.sun : ICONS.moon);
    this.set('travel', info.nearHome ? `${ICONS.door}Kontrakan` : `${ICONS.home}Pulang`);
    this.set('fps', info.fps);
    this.set('prompt', info.prompt ? `<kbd>E</kbd>${info.prompt}` : '');
    this.hud.prompt.hidden = !info.prompt || !!this.panel;
    this.hud.fast.hidden = !info.fast && !info.wait;
    this.set('fastday', info.wait ? `Menunggu sampai ${clockText((info.wait % 1) * 24)}` : sim.dateText(s.day));
    const todos = s.doors.map((d) => [d, todo(s, d)] as const).filter(([, t]) => t);
    const list = buildCard(s, this.host.now()) + todos.slice(0, 3).map(([d, t]) => `<button class="line alert" data-do="door" data-v="${d.id}"><b>${d.name}</b><small>${t}</small></button>`).join('')
      + (todos.length > 3 ? `<button class="line more" data-do="book"><b>${todos.length - 3} pintu lain perlu dilihat</b></button>` : '') + guestCards(s, todos.length ? 3 : 5);
    this.set('todo', list);
    this.hud.todo.hidden = !list;
  }
  /** Nama dan isi pikiran di atas kepala calon penyewa. */
  labels(list: { id: number; name: string; text: string; kind: string; left: number; top: number; far: number }[]) {
    const box = this.hud.labels, seen = new Set<string>();
    for (const l of list) {
      const id = String(l.id);
      seen.add(id);
      let el = box.querySelector<HTMLElement>(`[data-id="${id}"]`);
      if (!el) { el = document.createElement('div'); el.dataset.id = id; box.append(el); }
      const html = l.kind === 'pikir' ? l.text : `<b>${l.name}</b>${l.text}`;
      if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; el.className = `tag ${l.kind}`; }
      el.style.transform = `translate(-50%, -100%) translate(${l.left.toFixed(1)}px, ${l.top.toFixed(1)}px) scale(${Math.max(0.7, Math.min(1, 9 / l.far)).toFixed(3)})`;
      el.style.zIndex = String(100 - Math.round(l.far));
    }
    box.querySelectorAll<HTMLElement>('[data-id]').forEach((el) => { if (!seen.has(el.dataset.id!)) el.remove(); });
  }
  toast(text: string, tone: '' | 'good' | 'bad' = '') {
    const el = document.createElement('div');
    el.className = `toast ${tone}`;
    el.textContent = text;
    this.hud.toasts.prepend(el);
    while (this.hud.toasts.children.length > 2) this.hud.toasts.lastChild!.remove();
    setTimeout(() => el.classList.add('bye'), 5200);
    setTimeout(() => el.remove(), 5600);
  }
  event(e: GameEvent) {
    if (e.kind === 'bulan') return;
    this.toast(e.text, e.kind === 'bayar' || e.kind === 'beli' || e.kind === 'selesai' ? 'good' : ['kabur', 'kerusakan', 'cicilan_macet'].includes(e.kind) || e.text.includes('belum membayar') ? 'bad' : '');
  }

  // ---------- Panel ----------
  interview(id: number) {
    const s = this.host.state(), a = s.applicants.find((x) => x.id === id);
    if (!a) return;
    talkWith.startInterview(a, sim.getDoor(s, a.doorId));
    this.spoken = 0;
    this.open({ kind: 'interview', id });
    this.host.changed();
  }
  openPlot(plot: number) {
    this.host.fast(false);
    this.open({ kind: 'plot', plot, design: advised(this.host.state(), plot) });
  }
  /** Tombol angka memilih kalimat. */
  pick(n: number) { this.layer.querySelectorAll<HTMLButtonElement>('.choice')[n - 1]?.click(); }
  open(p: Panel) { this.panel = p; this.render(true); }
  enqueue(p: Panel) { if (this.panel) this.queue.push(p); else this.open(p); }
  close() {
    if (this.panel?.kind === 'title' || this.panel?.kind === 'broke') return;
    if (this.panel?.kind === 'visit' && !this.panel.visit.done) return;
    // Selesai di satu pintu lokasi lain: kembali ke daftar pintunya, belum pulang.
    if (this.panel?.kind === 'shop' && this.panel.back) return this.open(this.panel.back);
    // Calon yang sudah menolak pamit begitu obrolan ditutup.
    if (this.panel?.kind === 'interview') {
      const id = this.panel.id, st = this.host.state(), a = st.applicants.find((x) => x.id === id);
      if (a?.refused) { sim.rejectApplicant(st, id); this.host.changed(); }
    }
    const p = this.panel, door = p?.kind === 'visit' ? p.visit.doorId : p?.kind === 'door' && p.at ? p.id : 0;
    const loc = door ? sim.getDoor(this.host.state(), door).loc : 'melati';
    if (loc !== 'melati') return this.open({ kind: 'place', id: loc });
    this.panel = null;
    this.layer.innerHTML = '';
    const next = this.queue.shift();
    if (next) this.open(next);
  }

  private render(focus = false) {
    const p = this.panel;
    if (!p) return;
    const s = this.host.state();
    if (p.kind === 'title') {
      this.layer.innerHTML = `<div class="title"><h1>Juragan<span>Kontrakan</span></h1>
        <p>Tiga pintu kosong di Kampung Melati. Pilih penyewanya, jaga kasnya, dan nikmati sorenya.</p>
        <div class="row">${p.hasSave ? '<button class="main" data-do="continue">Lanjutkan</button><button data-do="new">Mulai baru</button>' : '<button class="main" data-do="new">Mulai main</button>'}</div></div>`;
    } else if (p.kind === 'interview') {
      const a = s.applicants.find((x) => x.id === p.id);
      if (!a) return this.close();
      this.layer.innerHTML = interviewView(s, a, this.host.photo(a), p.doc, p.log);
      const log = this.layer.querySelector<HTMLElement>('.log');
      if (log) log.scrollTop = log.scrollHeight;
      if (a.lines.length !== this.spoken) {
        this.layer.querySelectorAll<HTMLElement>('.now > *').forEach((el, i) => { el.style.animationDelay = `${i * 0.35}s`; el.classList.add('new'); });
        this.spoken = a.lines.length; this.spokeAt = performance.now();
      }
      this.layer.querySelector<HTMLElement>('.chat')!.focus({ preventScroll: true });
      return;
    } else {
      const scroll = this.layer.querySelector('.panel')?.scrollTop ?? 0;
      const canClose = p.kind !== 'broke' && !(p.kind === 'visit' && !p.visit.done);
      this.layer.innerHTML = `<div class="shade"><section class="panel ${p.kind === 'book' ? 'wide' : p.kind === 'map' ? 'wide atlas' : p.kind === 'shop' ? 'wide store' : p.kind === 'plot' ? 'site' : ''}" role="dialog" aria-modal="true" tabindex="-1">
        ${canClose ? '<button class="close" data-do="close">Tutup</button>' : ''}${this.body(s, p)}</section></div>`;
      if (!focus) this.layer.querySelector('.panel')!.scrollTop = scroll;
    }
    if (focus) (this.layer.querySelector<HTMLElement>('.title .main, .panel'))?.focus();
  }

  private body(s: GameState, p: Exclude<Panel, { kind: 'title' | 'interview' }>): string {
    switch (p.kind) {
      case 'book': return bookView(s);
      case 'door': return doorView(s, sim.getDoor(s, p.id), p.at, p.note);
      case 'map': return mapView(s, p.spot, p.way);
      case 'place': return placeView(s, p.id, (d) => { const st = sim.doorStatus(d); return `<span class="st ${st}">${STATUS[st]}</span> <span class="soft">${todo(s, d)}</span>`; });
      case 'shop': { const d = sim.getDoor(s, p.door); return shopView(s, d, p.shelf, this.host.roomPhoto(d), (f) => this.host.itemPhoto(f), p.note); }
      case 'plot': return plotView(s, p.plot, p.design, this.host.now(), (id, n) => this.host.designPhoto(id, n));
      case 'visit': return visitView(s, p.visit, p.result);
      case 'report': return reportView(s, p.report);
      case 'home': return `<h2>Rumah Pak Juned</h2><p>Dari sini satu hari berlalu dalam ${economy.secondsPerDayFast} detik. Pilih kejadian yang menghentikan percepatan.</p>
        ${stops(s)}<div class="row"><button class="main" data-do="fast">Percepat waktu</button></div>`;
      case 'wait': return waitView(s);
      case 'pause': return `<h2>Jeda</h2><p>Permainan tersimpan otomatis di browser ini.</p>
        <h3>Kontrol</h3><table><tbody>
        ${[['Berjalan', 'W A S D atau panah'], ['Berlari', 'Shift'], ['Memutar kamera', 'Tahan klik lalu geser mouse'], ['Zoom', 'Roda mouse'], ['Ganti kamera: biasa, isometrik, sinematik', 'C'], ['Mengetuk pintu, bicara, memeriksa', 'E'], ['Memilih kalimat saat ngobrol', '1 sampai 9'], ['Buku sewa', 'B'], ['Menunggu', 'N'], ['Toko perabot', 'T'], ['Membangun', 'Klik lahan kosong'], ['Peta Jakarta', 'M'], ['Pulang atau ke kontrakan', 'H'], ['Jeda', 'Esc']].map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}
        </tbody></table>${choices('Kecepatan jam', 'jam', ['normal', 'sedang', 'cepat'], this.host.options().jam)}<p class="soft">Normal sama dengan jam sungguhan. Sedang: satu hari 48 menit. Cepat: satu hari 4 menit.</p>${choices('Grafis', 'grafis', ['otomatis', 'ultra', 'tinggi', 'sedang', 'rendah'], this.host.options().grafis)}${choices('Cuaca', 'cuaca', ['otomatis', 'cerah', 'berawan', 'gerimis', 'hujan'], this.host.options().cuaca)}${choices('Kamera', 'kamera', ['biasa', 'isometrik', 'sinematik'], this.host.options().kamera)}${this.host.options().karakter ? choices('Tampilan karakter (debug)', 'karakter', VIEWS, this.host.options().karakter) + choices('Karakter yang disorot', 'sorot', ['semua', 'Pak Juned', 'penyewa', 'tukang', 'warga'], this.host.options().sorot) : ''}${choices('Suara lingkungan', 'suara', ['nyala', 'mati'], this.host.options().suara)}${choices('Angka fps', 'fps', ['sembunyi', 'tampil'], this.host.options().fps)}
        <h3>Yang menghentikan percepatan</h3>${stops(s)}
        <div class="row"><button class="main" data-do="close">Lanjut main</button><button class="risky" data-do="new">Mulai dari awal</button></div>`;
      case 'broke': return `<h2>Kas masih minus</h2><p>Sudah dua bulan sejak pinjaman koperasi dan kas masih ${rupiah(s.cash)}. Jual fasilitas untuk menutupnya, atau ulangi dari akhir bulan terakhir yang aman.</p>
        <table><tbody>${s.doors.flatMap((d) => d.facilities.map((f) => `<tr><td>${d.name}</td><td>${facilities[f].name}</td><td class="num"><button data-do="sell" data-v="${d.id}:${f}">Jual ${rupiah(facilities[f].cost * economy.resaleFactor)}</button></td></tr>`)).join('')}</tbody></table>
        <div class="row"><button class="main" data-do="restore">Ulang dari bulan aman</button></div>`;
    }
  }

  private priceText(d: Door) {
    const out = this.layer.querySelector('#asking');
    if (out) out.textContent = rupiah(askingPrice(d));
    const full = this.layer.querySelector('#askingfull');
    if (full && surcharge(d)) full.textContent = rupiah(askingPrice(d, true));
    const pct = this.layer.querySelector('#pct');
    if (pct) pct.textContent = `${Math.round(d.priceFactor * 100)}% dari harga wajar`;
  }

  act(name: string, v = '') {
    const s = this.host.state();
    const p = this.panel;
    const guest = p?.kind === 'interview' ? s.applicants.find((a) => a.id === p.id) : undefined;
    const id = p?.kind === 'shop' ? p.door : p?.kind === 'door' ? p.id : p?.kind === 'visit' ? p.visit.doorId : 0;
    const note = (text: string) => { if ((p?.kind === 'door' || p?.kind === 'shop') && text) p.note = text; };
    const event = (e: GameEvent | null) => { if (e) this.event(e); };
    switch (name) {
      case 'close': return this.close();
      case 'continue': case 'new':
        if (name === 'new' && ((p?.kind === 'title' && p.hasSave) || p?.kind === 'pause') && !confirm('Mulai dari awal? Simpanan yang sekarang akan hilang.')) return;
        this.panel = null; this.queue = []; this.layer.innerHTML = '';
        return this.host.start(name === 'new');
      case 'book': case 'pause': this.host.fast(false); return this.open({ kind: name });
      case 'map': this.host.fast(false); return this.open({ kind: 'map', spot: 'melati', way: 'lunas' });
      case 'shop': {
        this.host.fast(false);
        // Dari panel pintu atau obrolan, toko langsung terbuka untuk kamar itu.
        const door = p?.kind === 'door' ? p.id : guest?.doorId ?? s.doors.find((d) => !d.lease)?.id ?? s.doors[0].id;
        return this.open({ kind: 'shop', door, shelf: 'perabot', back: p?.kind === 'door' || p?.kind === 'interview' ? p : undefined });
      }
      case 'shelf': if (p?.kind === 'shop') p.shelf = v as Kind; return this.render();
      case 'buyset': if (sim.buyFullSet(s, id)) note('Isi kamar sudah lengkap.'); break;
      case 'resell': if (sim.sellFacility(s, id, v as FacilityId)) note(`${facilities[v as FacilityId].name} terjual.`); break;
      case 'plot': return this.openPlot(+v);
      case 'design': if (p?.kind === 'plot') p.design = v as DesignId; this.render(); this.layer.querySelector<HTMLElement>('[aria-checked=true]')?.focus({ preventScroll: true }); return;
      case 'build':
        if (p?.kind !== 'plot') break;
        { const e = sim.startBuild(s, p.plot, p.design); if (e) { this.host.changed(); this.close(); return this.event(e); } }
        break;
      case 'offer': if (guest) sim.offerRoom(s, guest.id, v === 'isi'); break;
      case 'spot': if (p?.kind === 'map') p.spot = v as Spot; return this.render();
      case 'way': if (p?.kind === 'map') p.way = v as PayWay; return this.render();
      case 'buyloc': if (p?.kind === 'map') event(sim.buyLocation(s, v as LocationId, p.way)); break;
      case 'goto': if (sim.travelTo(s, v as LocationId)) { this.host.changed(); return this.open({ kind: 'place', id: v as LocationId }); } break;
      case 'doorat': return this.open({ kind: 'door', id: +v, at: true });
      case 'evidence': note(sim.findEvidence(s, id)); break;
      case 'door': this.host.fast(false); return this.open({ kind: 'door', id: +v, at: false });
      case 'travel': this.host.fast(false); return this.host.travel();
      case 'wait': this.host.fast(false); return this.open({ kind: 'wait' });
      case 'waitto': this.close(); if (!this.panel) this.host.wait(+v); return;
      case 'fast': this.panel = null; this.layer.innerHTML = ''; return this.host.fast(true);
      case 'option': { const [k, o] = v.split(':'); this.host.setOption(k as OptionKey, o); return this.render(); }
      case 'view': return this.host.setOption('kamera', 'biasa');
      case 'stopfast': return this.host.fast(false);
      case 'question': if (guest) talkWith.ask(s, guest, v as QuestionId); break;
      case 'papers': if (guest) talkWith.askPapers(guest); break;
      case 'doc': if (guest && p?.kind === 'interview' && talkWith.requestDoc(guest, v as DocId)) p.doc = v as DocId; break;
      case 'showdoc': if (p?.kind === 'interview') p.doc = v as DocId; break;
      case 'log': if (p?.kind === 'interview') p.log = !p.log; break;
      case 'hidedoc': if (p?.kind === 'interview') p.doc = undefined; break;
      case 'confront': if (guest && p?.kind === 'interview') { p.doc = undefined; talkWith.confront(s, guest, v as ClaimId); } break;
      case 'accept': {
        if (!guest) break;
        const others = s.applicants.filter((a) => a.doorId === guest.doorId && a !== guest), e = sim.acceptApplicant(s, guest.id);
        if (!e) break;
        this.host.changed(); this.close(); event(e);
        if (others.length) this.toast(`${others.map((a) => a.tenant.name).join(' dan ')} pamit karena ${sim.getDoor(s, guest.doorId).name} sudah terisi.`);
        return;
      }
      case 'reject':
        if (!guest) break;
        sim.rejectApplicant(s, guest.id); this.host.changed(); this.close();
        return this.toast(`${guest.tenant.name}: “Baik, Pak. Terima kasih waktunya.”`);
      case 'renew': event(sim.acceptRenewal(s, id)); break;
      case 'norenew': event(sim.rejectRenewal(s, id)); break;
      case 'remind': note(sim.sendReminder(s, id)); break;
      case 'letter': note(sim.sendLetter(s, id)); break;
      case 'mediate': note(sim.mediate(s, id)); break;
      case 'end': event(sim.endLease(s, id)); break;
      case 'clean': sim.cleanDoor(s, id); note('Kamar sudah bersih dan siap dipasarkan lagi.'); break;
      case 'repair': if (sim.repairDoor(s, id)) note('Tukang selesai. Kamar sudah beres.'); break;
      case 'buy': if (sim.buyFacility(s, id, v as FacilityId)) note(`${facilities[v as FacilityId].name} terpasang.`); break;
      case 'sell': {
        const [door, f] = v.split(':');
        sim.sellFacility(s, +door, f as FacilityId);
        if (s.cash >= 0) { s.negativeMonths = 0; this.panel = { kind: 'book' }; }
        break;
      }
      case 'loan': if (sim.takeLoan(s)) this.toast('Pinjaman koperasi masuk kas.', 'good'); break;
      case 'restore': this.panel = null; this.layer.innerHTML = ''; return this.host.restoreSafe();
      case 'visit': {
        const visit = sim.startVisit(s, id);
        if (visit) { this.host.changed(); return this.open({ kind: 'visit', visit }); }
        break;
      }
      case 'talk': if (p?.kind === 'visit') sim.talk(s, p.visit, v as 'sabar' | 'tegas' | 'selidiki'); break;
      case 'ask': if (p?.kind === 'visit') p.result = sim.closeVisit(s, p.visit, v as 'lunas' | 'cicil'); break;
      case 'answer': s.testerAnswer = v as 'lanjut' | 'cukup'; this.host.changed(); return this.close();
    }
    this.host.changed();
    this.render();
  }
}

function todo(s: GameState, d: Door): string {
  if (d.damage) return `${d.damage.name}, belum diperbaiki`;
  if (d.dirty) return 'Perlu dibersihkan';
  const l = d.lease;
  if (l?.renewal) return `${l.tenant.name} menunggu jawaban, ${l.renewal.expires - s.day} hari lagi`;
  if (l?.arrears) return `${l.tenant.name} menunggak ${sim.daysLate(s, l)} hari`;
  if (l && l.endDay - s.day <= 7) return `Sewa habis ${l.endDay - s.day} hari lagi`;
  return '';
}

function choices(title: string, key: string, list: string[], now: string) {
  return `<h3>${title}</h3><div class="seg">${list.map((o) => `<button data-do="option" data-v="${key}:${o}" aria-pressed="${o === now}">${o[0].toUpperCase()}${o.slice(1)}</button>`).join('')}</div>`;
}

/** Pilihan menunggu. Jam berjalan normal, jadi pemain melompati waktu kosong dari sini. */
function waitView(s: GameState) {
  const now = s.day + s.hour / 24, at = (h: number) => (s.hour < h ? s.day : s.day + 1) + h / 24, guest = sim.nextArrival(s);
  const list: [string, number][] = [['Satu jam', now + 1 / 24], ['Sampai pagi', at(7)], ['Sampai sore', at(16)]];
  if (guest) list.unshift(['Sampai calon berikutnya datang', s.day + (guest + 0.01) / 24]);
  return `<h2>Tunggu</h2><p>Sekarang jam ${clockText(s.hour)}. Satu jam lewat dalam satu detik, dan kamu bisa berhenti kapan saja.</p>
    <div class="waits">${list.map(([t, to]) => `<button data-do="waitto" data-v="${to}"><b>${t}</b><span>${Math.floor(to) > s.day ? 'Besok jam' : 'Jam'} ${clockText((to % 1) * 24)}</span></button>`).join('')}</div>
    <h3>Berhenti lebih awal kalau</h3>${stops(s)}<p class="soft">Mau melewati banyak hari sekaligus? Masuk ke rumah Pak Juned.</p>`;
}
function stops(s: GameState) {
  return ([['jatuh_tempo', 'Sewa jatuh tempo'], ['calon', 'Calon penyewa datang'], ['kerusakan', 'Ada kerusakan'], ['kabur', 'Penyewa kabur']] as const)
    .map(([k, t]) => `<label class="check"><input type="checkbox" data-stop="${k}" ${s.stopOn[k] ? 'checked' : ''}>${t}</label>`).join('');
}

function bookView(s: GameState) {
  const spend = economy.upkeepPerDoor * s.doors.length + economy.sharedBills + economy.livingCost + (s.mortgage?.monthly ?? 0);
  return `<h2>Buku sewa</h2><p class="soft">${sim.dateText(s.day)}. Biaya rutin tiap akhir bulan ${rupiah(spend)}${s.mortgage ? ', termasuk cicilan lokasi' : ''}.</p>
    <div class="scroll"><table><thead><tr><th>Pintu</th><th>Kondisi</th><th>Penyewa</th><th class="num">Harga per bulan</th><th>Habis</th><th class="num">Tunggakan</th><th></th></tr></thead><tbody>
    ${ownedIds(s).flatMap((loc) => s.doors.filter((d) => d.loc === loc)).map((d, i, all) => {
      const st = sim.doorStatus(d), l = d.lease;
      const head = s.doors.length > 3 && all[i - 1]?.loc !== d.loc ? `<tr class="group"><td colspan="7">${LOCATIONS[d.loc].name}, ${kotaName(LOCATIONS[d.loc].kota)}</td></tr>` : '';
      return `${head}<tr><td><b>${d.name}</b></td><td><span class="st ${st}">${STATUS[st]}</span></td><td>${l?.tenant.name ?? '<span class="soft">Belum ada</span>'}</td>
        <td class="num">${rupiah(l?.monthly ?? askingPrice(d))}</td><td>${l ? (l.arrears ? `Lewat ${sim.daysLate(s, l)} hari` : sim.dateText(l.endDay)) : ''}</td>
        <td class="num">${l?.arrears ? rupiah(l.arrears.debt) : ''}</td><td class="num"><button data-do="door" data-v="${d.id}">Lihat</button></td></tr>`;
    }).join('')}</tbody></table></div>
    ${s.cash < 0 && !s.loan.taken ? `<h3>Kas minus</h3><p>Koperasi warga bisa meminjamkan ${rupiah(economy.loanAmount)}, satu kali saja. Dicicil ${rupiah(economy.loanInstallment)} tiap akhir bulan.</p><button class="main" data-do="loan">Ambil pinjaman</button>` : ''}
    ${s.loan.left > 0 ? `<p>Sisa pinjaman koperasi ${rupiah(s.loan.left)}.</p>` : ''}
    ${s.losses.length ? `<h3>Utang yang hangus</h3><table><tbody>${s.losses.map((l) => `<tr><td>${l.name}</td><td>${l.door}</td><td>${sim.dateText(l.day)}</td><td class="num">${rupiah(l.amount)}</td></tr>`).join('')}</tbody></table>` : ''}
    <h3>Catatan terakhir</h3>${s.log.length ? s.log.slice(0, 12).map((e) => `<div class="hint"><b>${sim.dateText(e.day)}</b> ${e.text}</div>`).join('') : '<p class="soft">Belum ada kejadian. Tunggu calon penyewa selesai melihat kamar.</p>'}`;
}

function doorView(s: GameState, d: Door, at: boolean, note = '') {
  const l = d.lease;
  const guests = s.applicants.filter((a) => a.doorId === d.id);
  const st = sim.doorStatus(d);
  let html = `<h2>${d.name}, ${d.area} m²</h2><p><span class="st ${st}">${STATUS[st]}</span> ${roomNames(d)}. ${contents(d)}.</p>${note ? `<p><b>${note}</b></p>` : ''}`;
  if (d.damage) html += `<h3>${d.damage.name}</h3><p>Reputasi turun kalau dibiarkan lebih dari 3 hari.</p><button class="main" data-do="repair" ${s.cash < d.damage.cost ? 'disabled' : ''}>Panggil tukang ${rupiah(d.damage.cost)}</button>`;
  if (d.dirty) html += `<h3>Kamar ditinggal berantakan</h3><p>Bersihkan dulu sebelum bisa disewakan.</p>${at ? '<button class="main" data-do="clean">Bersihkan kamar</button>' : `<p class="soft">${d.loc === 'melati' ? 'Datangi pintunya' : 'Kunjungi lokasinya lewat peta'} untuk membersihkan.</p>`}`;
  if (l) html += leaseView(s, d, at);
  if (!l && !d.dirty) {
    html += `<h3>Calon penyewa</h3>`;
    if (!guests.length) html += `<p class="soft">Belum ada yang datang.${d.lostToPrice ? ` ${d.lostToPrice} orang batal karena harganya terlalu tinggi.` : ' Akhir pekan biasanya lebih ramai.'}</p>`;
    else html += guests.map((a) => applicantView(s, a)).join('');
  }
  const fair = fairOf(d);
  html += `<h3>Harga pasang</h3><div class="price"><input type="range" aria-label="Harga pasang ${d.name}" data-price="${d.id}" min="${economy.priceMin * 100}" max="${economy.priceMax * 100}" step="5" value="${Math.round(d.priceFactor * 100)}"><span class="soft" id="pct">${Math.round(d.priceFactor * 100)}% dari harga wajar</span><span class="soft">Wajar kosongan ${rupiah(fair)}</span>${priceLines(d)}</div>
    ${l ? '<p class="soft">Harga penyewa sekarang terkunci. Harga baru berlaku saat perpanjangan.</p>' : ''}
    <div class="row"><button class="main" data-do="shop">Belanja isi untuk ${d.name}</button></div>`;
  return html;
}

function applicantView(s: GameState, a: Applicant) {
  const where = !sim.isAround(s, a) ? 'Sedang tidak di sini, nanti datang lagi.' : { lihat: 'Sedang melihat-lihat kamar.', cari: 'Cocok dengan kamarnya dan sedang mencari Bapak. Dekati orangnya, lalu tekan E.', bicara: 'Menunggu jawaban Bapak. Dekati orangnya untuk lanjut bicara.' }[a.stage];
  return `<div class="person"><b>${a.tenant.name}</b>, mau sewa ${a.tenor} bulan. Menunggu paling lama ${a.leavesOn - s.day} hari.<p class="soft">${where}</p></div>`;
}

function leaseView(s: GameState, d: Door, at: boolean) {
  const l = d.lease!, ar = l.arrears, t = l.tenant;
  let html = `<h3>${t.name}, ${tenantData.types[t.type].name.toLowerCase()}</h3>`;
  if (l.renewal) return `${html}<p>Mau memperpanjang ${l.renewal.tenor} bulan dengan harga ${rupiah(l.renewal.monthly)} per bulan. Uangnya sudah siap.</p>
    <div class="row"><button class="main" data-do="renew">Perpanjang, terima ${rupiah(leaseTotal(l.renewal.monthly, l.renewal.tenor))}</button><button class="risky" data-do="norenew">Jangan diperpanjang</button></div>`;
  if (!ar) return `${html}<p>Sewa ${l.tenor} bulan ${l.furnished ? 'lengkap dengan perabot' : 'kosongan'}, ${rupiah(l.monthly)} per bulan, lunas sampai ${sim.dateText(l.endDay)}.</p>`;

  const late = sim.daysLate(s, l), stage = sim.arrearsStage(late);
  const advice = {
    pesan: 'Masih baru. Kirim pesan pengingat dulu.', datang: 'Waktunya datang, mendengar alasannya, dan menawarkan cicilan.',
    bukti: 'Cari bukti di sekitar kamar sebelum menagih lagi. Dia bisa kabur malam hari.', surat: 'Kirim surat peringatan dan ajak Pak RT menengahi.',
    akhiri: 'Sewa bisa diakhiri secara resmi. Lebih baik setelah surat dan mediasi.',
  }[stage];
  html += `<p>Menunggak <b>${late} hari</b>, utang <b>${rupiah(ar.debt)}</b>. ${advice}</p>`;
  if (ar.plan) html += `<p>Cicilan berjalan: ${rupiah(ar.plan.amount)} lagi pada ${sim.dateText(ar.plan.nextDay)}.</p>`;
  if (ar.evidenceFound) html += `<div class="hint"><b>Bukti</b> ${sim.excuseOf(l).evidence}</div>`;
  const home = sim.isHome(s, d);
  html += `<div class="row"><button data-do="remind" ${s.day - ar.lastReminder < 2 ? 'disabled' : ''}>Kirim pesan pengingat</button>`;
  if (late >= 8 && at) html += `<button class="main" data-do="visit" ${home && sim.canVisit(s, d) ? '' : 'disabled'}>Tagih langsung</button>`;
  if (late >= 61) html += `<button data-do="letter" ${ar.letterSent ? 'disabled' : ''}>${ar.letterSent ? 'Surat terkirim' : 'Kirim surat peringatan'}</button>`;
  if (late >= 61 && at) html += `<button data-do="mediate" ${ar.mediated ? 'disabled' : ''}>${ar.mediated ? 'Sudah dimediasi' : 'Mediasi bersama Pak RT'}</button>`;
  if (late > 90 && at) html += `<button class="risky" data-do="end">Akhiri sewa</button>`;
  if (late >= 31 && at && d.loc !== 'melati' && !ar.evidenceFound) html += '<button data-do="evidence">Periksa depan kamar</button>';
  html += '</div>';
  if (late >= 8) html += `<p class="soft">${!at ? (d.loc === 'melati' ? 'Datangi pintunya untuk menagih langsung.' : 'Kunjungi lokasinya lewat peta untuk menagih langsung.') : ar.lastVisit === s.day ? 'Hari ini sudah ditagih. Coba lagi besok.' : home ? 'Ada suara TV dari dalam. Dia di kamar.' : 'Tidak ada jawaban. Penyewa biasanya pulang mulai jam 16.00.'}</p>`;
  return html;
}

function visitView(s: GameState, v: sim.Visit, result?: string) {
  const d = sim.getDoor(s, v.doorId);
  const evidence = d.lease?.arrears?.evidenceFound;
  return `<h2>Menagih di ${d.name}</h2><div class="talk">${v.lines.map((l) => `<div class="${l.who}">${l.text}</div>`).join('')}</div>
    ${v.done ? `<p><b>${result}</b></p><div class="row"><button class="main" data-do="close">Pamit</button></div>`
      : `${v.rounds < 3 ? `<h3>Pendekatan</h3><div class="row"><button data-do="talk" data-v="sabar">Sabar</button><button data-do="talk" data-v="tegas">Tegas</button><button data-do="talk" data-v="selidiki">${evidence ? 'Selidiki, tunjukkan bukti' : 'Selidiki'}</button><span class="soft">Sisa ${3 - v.rounds} kali bicara</span></div>` : ''}
        <h3>Tutup pembicaraan</h3><div class="row"><button class="main" data-do="ask" data-v="lunas">Minta lunas</button><button class="main" data-do="ask" data-v="cicil">Tawarkan cicilan 3 kali</button></div>`}`;
}

function reportView(s: GameState, r: MonthReport) {
  const rows: [string, number][] = [['Sewa masuk', r.rent], ['Perawatan, iuran, dan kebutuhan hidup', r.upkeep], ['Perbaikan', r.repairs], ['Belanja toko', r.facilities], ['Lokasi, bangunan, dan cicilan', r.property], ['Pinjaman dan lainnya', r.other]];
  const net = rows.reduce((a, [, v]) => a + v, 0);
  const ask = r.month === 3 && !s.testerAnswer;
  return `<h2>Laporan bulan ${r.month}</h2><table><tbody>${rows.filter(([, v], i) => v !== 0 || i < 2).map(([k, v]) => `<tr><td>${k}</td><td class="num">${v > 0 ? '+' : ''}${rupiah(v)}</td></tr>`).join('')}
    <tr class="sum"><td>Sisa bulan ini</td><td class="num">${net > 0 ? '+' : ''}${rupiah(net)}</td></tr></tbody></table>
    <p>Kas sekarang <b>${rupiah(r.cash)}</b>.${r.lost ? ` Utang yang hangus bulan ini ${rupiah(r.lost)}.` : ''}${r.cash < 0 && !s.loan.taken ? ' Kas minus. Buka buku sewa untuk pinjaman koperasi.' : ''}</p>
    ${ask ? '<h3>Tiga bulan sudah lewat</h3><p>Ini batas uji prototipe. Masih mau lanjut main?</p><div class="row"><button class="main" data-do="answer" data-v="lanjut">Mau, lanjut</button><button data-do="answer" data-v="cukup">Cukup dulu</button></div>'
      : '<div class="row"><button class="main" data-do="close">Lanjut</button></div>'}`;
}
