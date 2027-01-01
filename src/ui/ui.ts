import { SELLERS, choices as offers, choose, type Order } from '../sim/bakso';
import economy from '../data/economy.json';
import facilities from '../data/facilities.json';
import tenantData from '../data/tenants.json';
import { type PayWay } from '../sim/expansion';
import { askingPrice, fairOf, leaseTotal, surcharge } from '../sim/rent';
import * as sim from '../sim/sim';
import * as talkWith from '../sim/interview';
import { clockText, guestCards, interviewView } from './interview';
import type { Applicant, ClaimId, DesignId, DocId, Door, FacilityId, GameEvent, GameState, LocationId, MonthReport, QuestionId, ShopId } from '../sim/types';
import { mapView, placeView, type Spot } from './map';
import { ART, ICONS } from './icons';
import { phoneView, type App } from './phone';
import { STATUS, bar, bookView, inDays, todo, type Tab } from './book';
import * as kontrakin from '../sim/kontrakin';
import { NAME_MAX, cleanName, withName } from '../sim/owner';
import { DESIGNS, PLOT_INFO, TOP_TIER, activeBuild, upgradesOf } from '../sim/build';
import { advised, buildCard, plotView } from './plot';
import { contents, priceLines, shopView, type Kind } from './shop';
import { VIEWS } from '../world/inspect';
import './style.css';

const { rupiah } = sim;
const PACES = Object.keys(economy.clockSpeed), LIMIT = ['hemat', '60', 'maks'], QUALITY = ['otomatis', 'ultra', 'tinggi', 'sedang', 'rendah'], CAMERAS = ['biasa', 'isometrik', 'sinematik'], SOUND = ['nyala', 'mati'];
/** Tombol dan gunanya, untuk Settings. */
const KEYS: [string, string][] = [
  ['W A S D', 'Berjalan, bisa juga tombol panah'], ['Shift', 'Berlari, memakai stamina'], ['Geser', 'Memutar kamera, tahan klik lalu geser'], ['Roda', 'Zoom dengan roda mouse'],
  ['E', 'Mengetuk pintu, bicara, memeriksa'], ['C', 'Ganti kamera'], ['X', 'Kecepatan waktu'], ['N', 'Menunggu'], ['B', 'Buku sewa'], ['T', 'Toko perabot'], ['P', 'Handphone dan Kontrak.in'],
  ['M', 'Peta Jakarta'], ['F', 'Layar penuh'], ['H', 'Pulang atau ke kontrakan'], ['Esc', 'Jeda'],
];
const roomNames = (d: Door) => d.facilities.filter((f) => facilities[f].kind !== 'perabot').map((f) => facilities[f].name).join(', ') || 'Kamar standar';

export interface Host {
  state(): GameState;
  /** `owner` diisi kalau pemain baru mengetik namanya. */
  start(fresh: boolean, owner?: string): void;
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
  /** Juragan baru makan bakso: tenaganya pulih. */
  eat(): void;
  travel(): void;
  restoreSafe(): void;
  options(): Record<OptionKey, string>;
  setOption(key: OptionKey, value: string): void;
  /** Tombol Goodhand hanya untuk tester. */
  readonly tester: boolean;
}
export type OptionKey = 'jam' | 'batas' | 'grafis' | 'cuaca' | 'kamera' | 'suara' | 'ramai' | 'karakter' | 'sorot';
type Panel =
  | { kind: 'title'; hasSave: boolean; /** Sedang mengisi nama, untuk permainan baru atau simpanan lama. */ naming?: 'new' | 'continue'; wrong?: boolean }
  | { kind: 'settings' | 'home' | 'wait' | 'broke' }
  | { kind: 'book'; tab?: Tab }
  | { kind: 'phone'; app: App; chat?: number; /** Jumlah pesan yang sudah terlihat di obrolan ini. */ shown?: number }
  /** Permainan beku, hanya ada keterangan jeda. */
  | { kind: 'pause' }
  | { kind: 'door'; id: number; at: boolean; note?: string; /** Aplikasi yang membukanya, dituju lagi saat ditutup. */ back?: Panel }
  | { kind: 'interview'; id: number; doc?: DocId; log?: boolean }
  | { kind: 'map'; spot: Spot; way: PayWay }
  | { kind: 'place'; id: LocationId }
  | { kind: 'shop'; door: number; shelf: Kind; note?: string; back?: Panel }
  | { kind: 'plot'; plot: number; design: DesignId }
  /** Alat tester. */
  | { kind: 'goodhand'; note?: string }
  | { kind: 'visit'; visit: sim.Visit; result?: string }
  | { kind: 'report'; report: MonthReport }
  | { kind: 'bakso'; order: Order };

type Fps = { now: number; low: number; /** Angka yang dituju batas fps. */ goal: number; /** Sengaja digambar lebih jarang. */ rest: boolean; level: string };
/** Satu baris: angka fps, penilaiannya terhadap batas yang dipilih, dan kualitas grafis yang sedang aktif. */
function fpsText(f: Fps) {
  const [tone, text] = f.rest ? ['rest', 'Hemat daya'] : f.now >= f.goal * 0.85 ? ['ok', 'Lancar'] : f.now >= f.goal * 0.6 ? ['mid', 'Cukup'] : ['low', 'Berat'];
  return `<span>FPS : <b>${f.now || '-'}</b>${f.now ? ` <em class="${tone}">(${text})</em>` : ''},</span> <span>Grafis : <b>${f.level.charAt(0).toUpperCase()}${f.level.slice(1)}</b></span>`;
}
type Screen = Extract<Panel, { kind: 'phone' | 'map' | 'shop' | 'book' }>;

export class UI {
  panel: Panel | null = null;
  private spoken = 0;
  private queue: Panel[] = [];
  private hud: Record<string, HTMLElement> = {};
  private layer: HTMLElement;
  private last: Record<string, string> = {};
  private speed: Fps = { now: 0, low: 0, goal: 30, rest: false, level: '' };

  constructor(root: HTMLElement, private host: Host) {
    root.innerHTML = `
      <div class="labels" data-h="labels" aria-hidden="true"></div>
      <button class="cine" data-do="view" hidden>Kembali ke kamera biasa <kbd>C</kbd></button>
      <div class="hud" hidden>
        <div class="side">
          <div class="glass status">
            <div class="when"><span data-h="sky"></span><b data-h="clock"></b><span data-h="date"></span></div>
            <div class="kas"><b data-h="cash"></b><span class="rep" data-h="rep" title="Reputasi"></span></div>
            <div class="stamina" data-h="stamina" role="meter" aria-label="Stamina" aria-valuemin="0" aria-valuemax="100">${ICONS.bolt}<span class="bar"><i></i></span><em></em></div>
          </div>
          <div class="glass todo" data-h="todo"></div>
          <div class="glass todo leases" data-h="leases"></div>
        </div>
        <div class="glass fps" data-h="fps" title="Gambar per detik"></div>
        <nav class="glass tools">
          <button data-do="book" title="Buku sewa (B)">${ICONS.book}Buku</button>
          <button data-do="wait" title="Tunggu (N)">${ICONS.clock}Tunggu</button>
          <button data-do="travel" title="Tombol H"><span data-h="travel"></span></button>
          ${document.fullscreenEnabled ? `<button data-do="full" title="Layar penuh (F)"><span data-h="full"></span></button>` : ''}
          <button data-do="settings" title="Settings">${ICONS.gear}Settings</button>
          <button data-do="pause" title="Jeda (Esc)">${ICONS.pause}Jeda</button>
          ${host.tester ? `<button data-do="goodhand" title="Alat tester">${ICONS.hand}Goodhand</button>` : ''}
        </nav>
        <nav class="places">
          <button data-do="phone" title="Handphone (P)" aria-label="Handphone">${ART.phone}<i class="badge" data-h="phone" hidden></i></button>
        </nav>
        <div class="toasts" data-h="toasts" role="status"></div>
        <div class="glass prompt" data-h="prompt" hidden></div>
        <div class="glass fast" data-h="fast" hidden><div><b data-h="fastday"></b><span>Waktu dipercepat</span></div><button data-do="stopfast">Berhenti</button></div>
      </div>
      <div data-h="layer"></div>`;
    root.querySelectorAll<HTMLElement>('[data-h]').forEach((el) => { this.hud[el.dataset.h!] = el; });
    this.hud.hud = root.querySelector('.hud')!;
    this.hud.cine = root.querySelector('.cine')!;
    this.layer = this.hud.layer;
    root.addEventListener('submit', (e) => { e.preventDefault(); this.named(); });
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
      // Nama yang sedang diketik di layar judul belum boleh menulis simpanan.
      if (this.panel?.kind === 'title') return;
      const pick = e.target as HTMLSelectElement;
      if (pick.dataset.door !== undefined && this.panel?.kind === 'shop') { this.panel.door = +pick.value; this.panel.note = ''; return this.render(); }
      host.changed(); if (this.panel?.kind === 'door') this.render(); });
  }

  // ---------- HUD ----------
  /** Ganti penanda {juragan} dengan nama pemain. */
  private n(text: string) { return withName(text, this.host.state().owner); }
  private set(key: string, raw: string) {
    const value = this.n(raw);
    if (this.last[key] === value) return;
    this.last[key] = value;
    this.hud[key].innerHTML = value;
  }
  update(info: { prompt: string; fps: Fps; stamina: { left: number; tired: boolean }; fast: boolean; wait: number; nearHome: boolean }) {
    const s = this.host.state();
    const cine = this.host.options().kamera === 'sinematik' && !this.panel && !info.fast;
    this.hud.cine.hidden = !cine;
    this.hud.hud.hidden = cine || this.panel?.kind === 'title' || this.panel?.kind === 'interview' || this.panel?.kind === 'pause';
    this.set('cash', rupiah(s.cash));
    this.set('date', `${sim.weekday(s.day)}, ${sim.dateText(s.day)}`);
    this.set('clock', clockText(s.hour));
    this.set('rep', `${ICONS.star}${Math.round(s.reputation)}`);
    this.set('sky', s.hour >= 6 && s.hour < 18 ? ICONS.sun : ICONS.moon);
    this.set('travel', info.nearHome ? `${ICONS.door}Kontrakan` : `${ICONS.home}Pulang`);
    if (this.hud.full) this.set('full', document.fullscreenElement ? `${ICONS.shrink}Kecilkan` : `${ICONS.expand}Penuh`);
    // Selama panel terbuka gambarnya sengaja lebih jarang, jadi yang dicatat angka saat bermain.
    if (!this.panel) this.speed = info.fps;
    this.set('fps', fpsText(this.panel ? this.speed : info.fps));
    const left = Math.ceil(info.stamina.left * 100), state = `${left} ${info.stamina.tired}`;
    if (this.last.stamina !== state) {
      this.last.stamina = state;
      const el = this.hud.stamina;
      el.className = `stamina ${info.stamina.tired ? 'tired' : left < 35 ? 'weak' : ''}`; el.setAttribute('aria-valuenow', String(left));
      el.querySelector<HTMLElement>('i')!.style.width = `${left}%`; el.querySelector('em')!.textContent = info.stamina.tired ? 'Capek' : `${left}%`;
    }
    this.set('prompt', info.prompt ? `<kbd>E</kbd>${info.prompt}` : '');
    this.hud.prompt.hidden = !info.prompt || !!this.panel;
    this.hud.fast.hidden = !info.fast && !info.wait;
    this.set('fastday', info.wait ? `Menunggu sampai ${clockText((info.wait % 1) * 24)}` : sim.dateText(s.day));
    const todos = s.doors.map((d) => [d, todo(s, d)] as const).filter(([, t]) => t);
    const list = buildCard(s, this.host.now()) + todos.slice(0, 3).map(([d, t]) => `<button class="line alert" data-do="door" data-v="${d.id}"><b>${d.name}</b><small>${t}</small></button>`).join('')
      + (todos.length > 3 ? `<button class="line more" data-do="book"><b>${todos.length - 3} pintu lain perlu dilihat</b></button>` : '') + adHint(s) + guestCards(s, todos.length ? 3 : 5);
    const news = kontrakin.unread(s);
    this.set('phone', String(news)); this.hud.phone.hidden = !news; this.hud.phone.parentElement!.classList.toggle('ring', !!news);
    this.refresh();
    this.set('todo', list);
    this.hud.todo.hidden = !list;
    // Penyewa yang tenang: sisa sewanya selalu terlihat, yang paling cepat habis di atas.
    const calm = s.doors.filter((d) => d.lease && !todo(s, d)).map((d) => ({ d, i: sim.leaseInfo(s, d)! })).sort((a, b) => a.i.left - b.i.left);
    this.set('leases', calm.slice(0, 3).map(({ d, i }) => `<button class="line lease" data-do="door" data-v="${d.id}"><b>${d.name} ${d.lease!.tenant.name}</b><small>Bayar lagi ${sim.dateText(i.next.day)}</small><em>${i.left} hari</em>${bar(i)}</button>`).join('')
      + (calm.length > 3 ? `<button class="line more" data-do="book"><b>${calm.length - 3} penyewa lain di buku sewa</b></button>` : ''));
    this.hud.leases.hidden = !calm.length;
  }
  /** Nama dan isi pikiran di atas kepala calon penyewa. */
  labels(list: { id: number; name: string; text: string; kind: string; left: number; top: number; far: number }[]) {
    const box = this.hud.labels, seen = new Set<string>();
    for (const l of list) {
      const id = String(l.id);
      seen.add(id);
      let el = box.querySelector<HTMLElement>(`[data-id="${id}"]`);
      if (!el) { el = document.createElement('div'); el.dataset.id = id; box.append(el); }
      const html = l.kind === 'pikir' || l.kind === 'sapa' ? this.n(l.text) : `<b>${l.name}</b>${l.text}`;
      if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; el.className = `tag ${l.kind}`; }
      el.style.transform = `translate(-50%, -100%) translate(${l.left.toFixed(1)}px, ${l.top.toFixed(1)}px) scale(${Math.max(0.7, Math.min(1, 9 / l.far)).toFixed(3)})`;
      el.style.zIndex = String(100 - Math.round(l.far));
    }
    box.querySelectorAll<HTMLElement>('[data-id]').forEach((el) => { if (!seen.has(el.dataset.id!)) el.remove(); });
  }
  toast(text: string, tone: '' | 'good' | 'bad' = '') {
    const el = document.createElement('div');
    el.className = `toast ${tone}`;
    el.textContent = this.n(text);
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
  pick(n: number) { this.layer.querySelectorAll<HTMLButtonElement>('.choice, .reply')[n - 1]?.click(); }
  open(p: Panel) { this.panel = p; this.render(true); }
  enqueue(p: Panel) { if (this.panel) this.queue.push(p); else this.open(p); }
  close() {
    if (this.panel?.kind === 'title' || this.panel?.kind === 'broke') return;
    if (this.panel?.kind === 'visit' && !this.panel.visit.done) return;
    // Selesai di satu pintu lokasi lain: kembali ke daftar pintunya, belum pulang.
    if ((this.panel?.kind === 'shop' || this.panel?.kind === 'door') && this.panel.back) return this.open(this.panel.back);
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
        <p>Dari tiga pintu, jadi juragan kontrakan di Jakarta. Pilih penyewa yang tepat, bangun kontrakan baru, dan kembangkan usahamu ke seluruh kota.</p>
        ${p.naming ? `<form class="naming" novalidate><label for="owner">Siapa nama juragannya?</label>
          <input id="owner" type="text" maxlength="${NAME_MAX + 4}" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Ketik nama kamu" aria-describedby="ownerhint" ${p.wrong ? 'aria-invalid="true"' : ''}>
          <p id="ownerhint" class="${p.wrong ? 'wrong' : ''}">${p.wrong ? 'Nama wajib diisi, paling sedikit dua huruf.' : 'Penyewa dan warga akan memanggilmu dengan nama ini.'}</p>
          <div class="row"><button class="main" type="submit">${p.naming === 'new' ? 'Mulai main' : 'Lanjutkan'}</button><button type="button" data-do="unname">Kembali</button></div></form></div>` : `<div class="row">${p.hasSave ? '<button class="main" data-do="continue">Lanjutkan</button><button data-do="new">Mulai baru</button>' : '<button class="main" data-do="new">Mulai main</button>'}</div></div>`}`;
    } else if (p.kind === 'pause') {
      // Seluruh layar adalah tombolnya, jadi klik di mana saja melanjutkan permainan.
      this.layer.innerHTML = `<button class="frozen" data-do="close"><span class="halt"><span class="disc">${ICONS.pause}</span><b>Permainan dijeda</b>
        <span>${sim.dateText(s.day)}, pukul ${clockText(s.hour)}</span><strong>${ICONS.play}Klik untuk kembali bermain</strong><small>atau tekan <kbd>Esc</kbd></small></span></button>`;
      this.layer.querySelector<HTMLElement>('.frozen')!.focus();
      return;
    } else if (p.kind === 'phone' || p.kind === 'map' || p.kind === 'shop' || p.kind === 'book') {
      const c = p.kind === 'phone' ? s.chats.find((x) => x.id === p.chat) : undefined, fresh = c && p.kind === 'phone' && p.shown !== undefined ? c.lines.length - p.shown : 0;
      if (c && p.kind === 'phone') { c.unread = false; p.shown = c.lines.length; }
      const was = this.layer.querySelector<HTMLElement>('.phone'), wide = was?.classList.contains('lebar'), held = document.activeElement as HTMLElement | null, key = was?.contains(held) && held?.dataset.do ? `[data-do="${held.dataset.do}"][data-v="${held.dataset.v ?? ''}"]` : '';
      const scrolls = focus ? [] : [...this.layer.querySelectorAll<HTMLElement>('[data-scroll]')].map((el) => [el.dataset.scroll!, el.scrollTop] as const);
      this.layer.innerHTML = this.n(this.screen(s, p, fresh)); this.drawn = this.screen(s, p, 0); this.clocks();
      const now = this.layer.querySelector<HTMLElement>('.phone')!, log = this.layer.querySelector('.ph-chat');
      // Handphone yang sudah di tangan tidak muncul dari bawah lagi, hanya melebar atau menyempit.
      if (was) now.classList.add(wide === now.classList.contains('lebar') ? 'open' : 'turn');
      if (log) log.scrollTop = log.scrollHeight;
      for (const [k, top] of scrolls) { const el = this.layer.querySelector(`[data-scroll="${k}"]`); if (el) el.scrollTop = top; }
      ((!focus && key && now.querySelector<HTMLElement>(key)) || now).focus({ preventScroll: true });
      return;
    } else if (p.kind === 'interview') {
      const a = s.applicants.find((x) => x.id === p.id);
      if (!a) return this.close();
      this.layer.innerHTML = this.n(interviewView(s, a, this.host.photo(a), p.doc, p.log));
      const log = this.layer.querySelector<HTMLElement>('.log');
      if (log) log.scrollTop = log.scrollHeight;
      if (a.lines.length !== this.spoken) {
        this.layer.querySelectorAll<HTMLElement>('.now > *').forEach((el, i) => { el.style.animationDelay = `${i * 0.35}s`; el.classList.add('new'); });
        this.spoken = a.lines.length;
      }
      this.layer.querySelector<HTMLElement>('.chat')!.focus({ preventScroll: true });
      return;
    } else {
      const scroll = this.layer.querySelector('.panel')?.scrollTop ?? 0;
      const canClose = p.kind !== 'broke' && !(p.kind === 'door' && p.back) && !(p.kind === 'visit' && !p.visit.done);
      this.layer.innerHTML = this.n(`<div class="shade"><section class="panel ${p.kind === 'settings' ? 'wide' : p.kind === 'plot' ? 'site' : ''}" role="dialog" aria-modal="true" tabindex="-1">
        ${canClose ? '<button class="close" data-do="close">Tutup</button>' : ''}${p.kind === 'door' && p.back ? `<button class="return" data-do="close">${ICONS.back}Kembali</button>` : ''}${this.body(s, p)}</section></div>`);
      if (!focus) this.layer.querySelector('.panel')!.scrollTop = scroll;
    }
    if (focus) (this.layer.querySelector<HTMLElement>('.title input') ?? this.layer.querySelector<HTMLElement>('.title .main, .panel'))?.focus();
  }

  /** Aplikasi handphone. Selama salah satunya terbuka, jam permainan tetap berjalan. */
  get live() { const p = this.panel; return !!p && (p.kind === 'phone' || p.kind === 'map' || p.kind === 'book' || (p.kind === 'shop' && !p.back) || (p.kind === 'door' && !!p.back)); }
  private screen(s: GameState, p: Screen, fresh: number): string {
    switch (p.kind) {
      case 'phone': return phoneView(s, p.app, p.chat ?? 0, (d) => this.host.roomPhoto(d), fresh);
      case 'map': return mapView(s, p.spot, p.way);
      case 'book': return bookView(s, p.tab ?? 'pintu');
      case 'shop': { const d = sim.getDoor(s, p.door); return shopView(s, d, p.shelf, this.host.roomPhoto(d), (f) => this.host.itemPhoto(f), p.note, !!p.back); }
    }
  }
  private drawn = ''; private looked = 0;
  private clocks() { const t = kontrakin.clock(this.host.state().hour / 24); this.layer.querySelectorAll('[data-clock]').forEach((el) => { if (el.textContent !== t) el.textContent = t; }); }
  /** Jam di handphone berjalan terus. Isi layarnya digambar ulang hanya kalau ada yang berubah, dan tidak selagi pemain memilih dari daftar. */
  private refresh() {
    const p = this.panel;
    if (!p || (p.kind !== 'phone' && p.kind !== 'map' && p.kind !== 'book' && p.kind !== 'shop')) return;
    this.clocks();
    if (performance.now() - this.looked < 500 || document.activeElement?.tagName === 'SELECT') return;
    this.looked = performance.now();
    if (this.screen(this.host.state(), p, 0) !== this.drawn) this.render();
  }

  private body(s: GameState, p: Exclude<Panel, { kind: 'title' | 'interview' | 'pause' } | Screen>): string {
    switch (p.kind) {
      case 'door': return doorView(s, sim.getDoor(s, p.id), p.at, p.note);
      case 'place': return placeView(s, p.id, (d) => { const st = sim.doorStatus(d); return `<span class="st ${st}">${STATUS[st]}</span> <span class="soft">${todo(s, d)}</span>`; });
      case 'plot': return plotView(s, p.plot, p.design, this.host.now(), (id, n) => this.host.designPhoto(id, n));
      case 'goodhand': return handView(s, p.note);
      case 'bakso': return baksoView(s, p.order);
      case 'visit': return visitView(s, p.visit, p.result);
      case 'report': return reportView(s, p.report);
      case 'home': return `<h2>Rumah {juragan}</h2><p>Dari sini satu hari berlalu dalam ${economy.secondsPerDayFast} detik. Pilih kejadian yang menghentikan percepatan.</p>
        ${stops(s)}<div class="row"><button class="main" data-do="fast">Percepat waktu</button></div>`;
      case 'wait': return waitView(s);
      case 'settings': { const o = this.host.options(); return `<h2>Settings</h2><p>Permainan tersimpan otomatis di browser ini.</p>
        <div class="duo"><div>
          ${choices('Grafis', 'grafis', QUALITY, o.grafis)}
          ${document.fullscreenEnabled ? '<div class="row"><button data-do="full">Layar penuh <kbd>F</kbd></button></div>' : ''}
          ${choices('Batas fps', 'batas', LIMIT, o.batas)}<p class="soft">${this.speed.now ? `Tadi ${this.speed.now} fps, terendah ${this.speed.low}, grafis ${this.speed.level}. ` : ''}Hemat: 30 sampai 40 fps, perangkat lebih dingin. Maks mengikuti layar dan paling cepat panas.</p>
          ${choices('Kecepatan waktu', 'jam', PACES, o.jam)}<p class="soft">Satu hari lewat dalam ${Object.entries(economy.clockSpeed).map(([k, v]) => `${1440 / v} menit di ${k}`).join(', ')}.</p>
          ${choices('Kamera', 'kamera', CAMERAS, o.kamera)}${choices('Cuaca', 'cuaca', ['otomatis', 'cerah', 'berawan', 'gerimis', 'hujan'], o.cuaca)}${choices('Keramaian jalan', 'ramai', ['jam ramai', 'sepi', 'ramai'], o.ramai)}<p class="soft">Jam ramai: padat hanya jam 08.00 sampai 09.00 dan 16.00 sampai 18.00, selebihnya lengang.</p>${choices('Suara lingkungan', 'suara', SOUND, o.suara)}
          ${o.karakter ? choices('Tampilan karakter (debug)', 'karakter', VIEWS, o.karakter) + choices('Karakter yang disorot', 'sorot', ['semua', 'juragan', 'penyewa', 'tukang', 'warga'], o.sorot) : ''}
        </div><div>
          <h3>Kontrol</h3><table class="tight"><tbody>
          ${[...KEYS.map(([k, t]) => [t, k]), ['Memilih kalimat saat ngobrol', '1 sampai 9'], ['Membangun', 'Klik lahan kosong']].map(([t, k]) => `<tr><td>${t}</td><td><b>${k}</b></td></tr>`).join('')}
          </tbody></table>
        </div></div>
        <h3>Yang menghentikan percepatan</h3>${stops(s)}
        <div class="row"><button class="main" data-do="close">Lanjut main</button><button class="risky" data-do="new">Mulai dari awal</button></div>
        <p class="soft">Model 3D gerobak bakso, musala, dan Rumah Juragan karya PandhuWibowo, lisensi <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, diringankan dan diubah untuk permainan ini. Adzan dilantunkan Aaqib Azeez, domain publik (CC0), dari Wikimedia Commons.</p>`; }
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

  /** Peringatan sebelum simpanan ditimpa, di atas layar yang sedang terbuka. Belum ada yang dihapus di sini. */
  private askNew(s: GameState) {
    const from = document.activeElement as HTMLElement | null, box = document.createElement('div'), rented = s.doors.filter((d) => d.lease).length;
    box.className = 'shade ask';
    box.innerHTML = this.n(`<section class="panel" role="alertdialog" aria-modal="true" aria-labelledby="asktitle" aria-describedby="asktext" tabindex="-1">
      <h2 id="asktitle">Mulai dari awal?</h2><p id="asktext">Simpanan yang sekarang akan hilang dan tidak bisa dikembalikan.</p>
      <dl><div><dt>Tanggal</dt><dd>${sim.dateText(s.day)}</dd></div><div><dt>Kas</dt><dd>${rupiah(s.cash)}</dd></div><div><dt>Pintu terisi</dt><dd>${rented} dari ${s.doors.length}</dd></div></dl>
      <div class="row"><button class="main" data-stay>Batal</button><button class="risky" data-do="new" data-v="yakin">Ya, mulai baru</button></div></section>`);
    const stay = () => { box.remove(); from?.focus(); }, buttons = [...box.querySelectorAll('button')];
    box.addEventListener('click', (e) => { if (e.target === box || (e.target as HTMLElement).closest('[data-stay]')) stay(); });
    // Tombol keyboard berhenti di sini, supaya Esc tidak ikut menutup menu di belakangnya.
    box.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Escape') { e.preventDefault(); stay(); }
      else if (e.code === 'Tab') { e.preventDefault(); buttons[document.activeElement === buttons[0] ? 1 : 0].focus(); }
    });
    this.layer.append(box);
    buttons[0].focus();
  }
  private begin(fresh: boolean, owner?: string) { this.panel = null; this.layer.innerHTML = ''; this.host.start(fresh, owner); }
  /** Nama dari layar judul. Tanpa nama yang layak, permainan tidak dimulai. */
  private named() {
    const p = this.panel, owner = cleanName(this.layer.querySelector<HTMLInputElement>('#owner')?.value ?? '');
    if (p?.kind !== 'title' || !p.naming) return;
    if (!owner) { p.wrong = true; return this.render(true); }
    this.begin(p.naming === 'new', owner);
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
        if (name === 'new' && ((p?.kind === 'title' && p.hasSave) || p?.kind === 'settings') && v !== 'yakin') return this.askNew(s);
        this.queue = [];
        // Permainan baru selalu menanyakan nama. Simpanan lama yang belum punya nama ditanya sekali.
        if (name === 'new' || !s.owner) return this.open({ kind: 'title', hasSave: p?.kind === 'settings' || (p?.kind === 'title' && p.hasSave), naming: name });
        return this.begin(false);
      case 'unname': if (p?.kind === 'title') this.open({ kind: 'title', hasSave: p.hasSave }); return;
      case 'settings': case 'pause': this.host.fast(false); return this.open({ kind: name });
      case 'book': this.host.fast(false); return this.open({ kind: 'book', tab: (v || 'pintu') as Tab });
      case 'booktab': if (p?.kind === 'book') p.tab = v as Tab; return this.render();
      case 'phone': this.host.fast(false); return this.open({ kind: 'phone', app: v === 'iklan' || v === 'usaha' ? v : 'home' });
      case 'app': return this.open({ kind: 'phone', app: v as App });
      case 'chat': return this.open({ kind: 'phone', app: 'pesan', chat: +v });
      case 'reply': if (p?.kind === 'phone' && p.chat) kontrakin.reply(s, p.chat, v); break;
      case 'ad': kontrakin.postAd(s, +v); if (p?.kind !== 'phone') { this.host.changed(); return this.open({ kind: 'phone', app: 'iklan' }); } break;
      case 'unad': kontrakin.removeAd(s, +v); break;
      case 'buyshop': event(sim.buyShop(s, v as ShopId)); break;
      case 'adall': for (const d of s.doors) kontrakin.postAd(s, d.id); break;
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
      case 'upgrade':
        if (p?.kind !== 'plot') break;
        { const e = sim.startUpgrade(s, p.plot, p.design); if (e) { this.host.changed(); this.close(); return this.event(e); } }
        break;
      case 'goodhand': this.host.fast(false); return this.open({ kind: 'goodhand' });
      case 'hand': {
        if (p?.kind !== 'goodhand' || !this.host.tester) break;
        const e = v === 'kas' ? sim.giveCash(s, 1e9) : v === 'selesai' ? sim.finishBuild(s) : v === 'bangun' ? sim.buildAll(s) : v === 'naik' ? sim.upgradeAll(s) : sim.fillRooms(s);
        if (e) p.note = e.text;
        break;
      }
      case 'offer': if (guest) sim.offerRoom(s, guest.id, v === 'isi'); break;
      case 'spot': if (p?.kind === 'map') p.spot = v as Spot; return this.render();
      case 'way': if (p?.kind === 'map') p.way = v as PayWay; return this.render();
      case 'buyloc': if (p?.kind === 'map') event(sim.buyLocation(s, v as LocationId, p.way)); break;
      case 'goto': if (sim.travelTo(s, v as LocationId)) { this.host.changed(); return this.open({ kind: 'place', id: v as LocationId }); } break;
      case 'doorat': return this.open({ kind: 'door', id: +v, at: true });
      case 'evidence': note(sim.findEvidence(s, id)); break;
      case 'door': this.host.fast(false); return this.open({ kind: 'door', id: +v, at: false, back: p?.kind === 'book' || p?.kind === 'map' || p?.kind === 'phone' ? p : undefined });
      case 'travel': this.host.fast(false); return this.host.travel();
      case 'wait': this.host.fast(false); return this.open({ kind: 'wait' });
      case 'waitto': this.close(); if (!this.panel) this.host.wait(+v); return;
      case 'fast': this.panel = null; this.layer.innerHTML = ''; return this.host.fast(true);
      case 'option': { const [k, o] = v.split(':'); this.host.setOption(k as OptionKey, o); return this.render(); }
      // Ditolak browser kalau bukan dari klik atau tombol, jadi kegagalannya cukup diberitahukan.
      case 'full': void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => this.toast('Browser ini tidak mengizinkan layar penuh.')); return;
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
        return this.toast(`${guest.tenant.name}: “Baik, {juragan}. Terima kasih waktunya.”`);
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
      case 'bakso': if (p?.kind === 'bakso' && choose(s, p.order, v)) this.host.eat(); break;
      case 'talk': if (p?.kind === 'visit') sim.talk(s, p.visit, v as 'sabar' | 'tegas' | 'selidiki'); break;
      case 'ask': if (p?.kind === 'visit') p.result = sim.closeVisit(s, p.visit, v as 'lunas' | 'cicil'); break;
      case 'answer': s.testerAnswer = v as 'lanjut' | 'cukup'; this.host.changed(); return this.close();
    }
    this.host.changed();
    this.render();
  }
}

/** Ajakan memasang iklan, hanya selama ada kamar kosong yang belum diiklankan. */
function adHint(s: GameState) {
  const idle = s.doors.filter((d) => kontrakin.canAdvertise(d) && !d.ad && !s.applicants.some((a) => a.doorId === d.id));
  return idle.length ? `<button class="line" data-do="phone" data-v="iklan"><b>${idle.length > 2 ? `${idle.length} kamar kosong` : idle.map((d) => d.name).join(' dan ')}</b><small>Pasang iklan di Kontrak.in</small></button>` : '';
}
function choices(title: string, key: string, list: string[], now: string) {
  return `<h3>${title}</h3><div class="seg">${list.map((o) => `<button data-do="option" data-v="${key}:${o}" aria-pressed="${o === now}">${key === 'jam' ? o : o[0].toUpperCase() + o.slice(1)}</button>`).join('')}</div>`;
}

/** Pilihan menunggu. Pemain bisa melompati waktu kosong dari sini. */
function waitView(s: GameState) {
  const now = s.day + s.hour / 24, at = (h: number) => (s.hour < h ? s.day : s.day + 1) + h / 24, guest = sim.nextArrival(s);
  const list: [string, number][] = [['Satu jam', now + 1 / 24], ['Sampai pagi', at(7)], ['Sampai sore', at(16)]];
  if (guest) list.unshift(['Sampai calon berikutnya datang', s.day + (guest + 0.01) / 24]);
  return `<h2>Tunggu</h2><p>Sekarang jam ${clockText(s.hour)}. Satu jam lewat dalam satu detik, dan kamu bisa berhenti kapan saja.</p>
    <div class="waits">${list.map(([t, to]) => `<button data-do="waitto" data-v="${to}"><b>${t}</b><span>${Math.floor(to) > s.day ? 'Besok jam' : 'Jam'} ${clockText((to % 1) * 24)}</span></button>`).join('')}</div>
    <h3>Berhenti lebih awal kalau</h3>${stops(s)}<p class="soft">Mau melewati banyak hari sekaligus? Masuk ke rumah {juragan}.</p>`;
}
function stops(s: GameState) {
  return ([['jatuh_tempo', 'Sewa jatuh tempo'], ['calon', 'Calon penyewa datang atau mengirim pesan'], ['kerusakan', 'Ada kerusakan'], ['kabur', 'Penyewa kabur']] as const)
    .map(([k, t]) => `<label class="check"><input type="checkbox" data-stop="${k}" ${s.stopOn[k] ? 'checked' : ''}>${t}</label>`).join('');
}

/** Alat tester dalam satu panel. Tombol yang tidak ada gunanya saat ini dimatikan. */
function handView(s: GameState, note?: string) {
  const b = activeBuild(s), empty = s.doors.filter((d) => !d.lease).length, lots = PLOT_INFO.length - s.builds.length + (b ? 1 : 0);
  const low = s.builds.filter((x) => x.done && upgradesOf(x).length).length;
  const row = (v: string, name: string, text: string, on: boolean) => `<li><div><b>${name}</b><span>${text}</span></div><button class="main" data-do="hand" data-v="${v}" aria-label="${name}" ${on ? '' : 'disabled'}>Jalankan</button></li>`;
  return `<h2>Goodhand</h2><p class="soft">Alat tester untuk melompati waktu dan biaya. Perubahannya langsung tersimpan di permainan ini.</p>
    ${note ? `<p class="handnote" role="status">${note}</p>` : ''}
    <ul class="hands">${row('kas', 'Tambah kas Rp1 miliar', `Kas sekarang ${rupiah(s.cash)}`, true)}
      ${row('selesai', 'Selesaikan bangunan', b ? `${DESIGNS[b.design].name} di ${PLOT_INFO[b.plot].name}` : 'Tidak ada yang sedang dibangun', !!b)}
      ${row('bangun', 'Bangun semua lahan', lots ? `${lots} lahan belum jadi, dibangun gratis sebagai Petak Kampung` : 'Semua lahan sudah terbangun', lots > 0)}
      ${row('naik', 'Naikkan semua ke tingkat teratas', low ? `${low} bangunan belum ${Object.values(DESIGNS).find((d) => d.tier === TOP_TIER)!.name}` : 'Semua bangunan sudah di tingkat teratas', low > 0)}
      ${row('isi', 'Isi semua kamar', empty ? `${empty} dari ${s.doors.length} kamar masih kosong` : 'Semua kamar sudah terisi', empty > 0)}</ul>`;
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
    if (!guests.length) html += `<p class="soft">Belum ada yang datang.${d.lostToPrice ? ` ${d.lostToPrice} orang batal karena harganya terlalu tinggi.` : ''}${d.ad ? ' Iklannya sudah tayang di Kontrak.in.' : ' Pasang iklan supaya calon penyewa menghubungimu.'}</p>`;
    else html += guests.map((a) => applicantView(s, a)).join('');
    html += d.ad ? '<div class="row"><button data-do="phone" data-v="iklan">Lihat iklan di Kontrak.in</button></div>' : `<div class="row"><button class="main" data-do="ad" data-v="${d.id}">Pasang iklan di Kontrak.in</button></div>`;
  }
  const fair = fairOf(d);
  html += `<h3>Harga pasang</h3><div class="price"><input type="range" aria-label="Harga pasang ${d.name}" data-price="${d.id}" min="${economy.priceMin * 100}" max="${economy.priceMax * 100}" step="5" value="${Math.round(d.priceFactor * 100)}"><span class="soft" id="pct">${Math.round(d.priceFactor * 100)}% dari harga wajar</span><span class="soft">Wajar kosongan ${rupiah(fair)}</span>${priceLines(d)}</div>
    ${l ? '<p class="soft">Harga penyewa sekarang terkunci. Harga baru berlaku saat perpanjangan.</p>' : ''}
    <div class="row"><button class="main" data-do="shop">Belanja isi untuk ${d.name}</button></div>`;
  const b = s.builds.find((x) => x.doors.includes(d.id));
  if (b) html += `<h3>Bangunan</h3><p>${PLOT_INFO[b.plot].name}, ${b.from ? `sedang dinaikkan jadi ${DESIGNS[b.design].name}` : `${DESIGNS[b.design].name}, tingkat ${DESIGNS[b.design].tier} dari ${TOP_TIER}`}.</p><div class="row"><button data-do="plot" data-v="${b.plot}">${b.from ? 'Lihat pekerjaannya' : upgradesOf(b).length ? 'Naikkan tingkat bangunan' : 'Lihat bangunan'}</button></div>`;
  return html;
}

function applicantView(s: GameState, a: Applicant) {
  const where = !sim.isAround(s, a) ? 'Sedang tidak di sini, nanti datang lagi.' : { lihat: 'Sedang melihat-lihat kamar.', cari: `Cocok dengan kamarnya dan menunggu {juragan} sampai jam ${kontrakin.clock(a.waitUntil ?? 0)}. Dekati orangnya, lalu tekan E.`, bicara: 'Menunggu jawaban {juragan}. Dekati orangnya untuk lanjut bicara.' }[a.stage];
  return `<div class="person"><b>${a.tenant.name}</b>, mau sewa ${a.tenor} bulan. Menunggu paling lama ${a.leavesOn - s.day} hari.<p class="soft">${where}</p></div>`;
}

/** Ringkasan sewa: sisa waktu, kapan harus bayar lagi, dan berapa. */
function leaseFacts(s: GameState, d: Door) {
  const l = d.lease!, i = sim.leaseInfo(s, d)!, ar = l.arrears, home = sim.isHome(s, d);
  const facts: [string, string, string][] = [
    ['Sisa sewa', ar ? 'Habis' : `${i.left} hari`, ar ? `lewat ${sim.daysLate(s, l)} hari` : `sampai ${sim.dateText(l.endDay)}`],
    l.renewal ? ['Tunggu jawaban', inDays(i.next.in), sim.dateText(i.next.day)] : ar && !ar.plan ? ['Harus bayar', 'Sekarang', `sejak ${sim.dateText(ar.startDay)}`] : [ar ? 'Cicilan berikutnya' : 'Bayar berikutnya', inDays(i.next.in), sim.dateText(i.next.day)],
    [{ sewa: 'Perkiraan tagihan', perpanjang: 'Siap dibayar', cicilan: 'Besar cicilan', tunggakan: 'Utang' }[i.next.kind], rupiah(i.next.amount), i.next.kind === 'sewa' ? 'per bulan, ikut harga pasang' : i.next.kind === 'cicilan' ? `sisa utang ${rupiah(ar!.debt)}` : i.next.kind === 'perpanjang' ? `untuk ${l.renewal!.tenor} bulan` : `naik lagi ${sim.dateText(sim.addMonths(ar!.startDay, ar!.monthsBilled))}`],
    ['Sewa sekarang', `${rupiah(l.monthly)}`, 'per bulan'],
    ['Sudah dibayar', rupiah(i.paid), `${l.tenor} bulan, mulai ${sim.dateText(l.startDay)}`],
    ['Penyewa', home ? 'Ada di kamar' : 'Sedang keluar', l.furnished ? 'memakai perabot kontrakan' : 'membawa perabot sendiri'],
  ];
  return `${ar ? '' : bar(i)}<dl class="sewa-info">${facts.map(([k, v, t]) => `<div><dt>${k}</dt><dd>${v}<small>${t}</small></dd></div>`).join('')}</dl>`;
}

function leaseView(s: GameState, d: Door, at: boolean) {
  const l = d.lease!, ar = l.arrears, t = l.tenant;
  let html = `<h3>${t.name}, ${tenantData.types[t.type].name.toLowerCase()}</h3>${leaseFacts(s, d)}`;
  if (l.renewal) return `${html}<p>Mau memperpanjang ${l.renewal.tenor} bulan dengan harga ${rupiah(l.renewal.monthly)} per bulan. Uangnya sudah siap.</p>
    <div class="row"><button class="main" data-do="renew">Perpanjang, terima ${rupiah(leaseTotal(l.renewal.monthly, l.renewal.tenor))}</button><button class="risky" data-do="norenew">Jangan diperpanjang</button></div>`;
  if (!ar) return html;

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

function baksoView(s: GameState, o: Order) {
  const { name, cart } = SELLERS[o.seller], list = offers(s, o);
  return `<h2>${name}</h2><p class="soft">${cart}. Sekali makan, tenaga {juragan} pulih penuh.</p><div class="talk">${o.lines.map((l) => `<div class="${l.who}">${l.text}</div>`).join('')}</div>
    <div class="row">${list.map((c) => `<button ${c.price ? 'class="main" ' : ''}data-do="bakso" data-v="${c.id}" ${c.off ? 'disabled' : ''}>${c.text}${c.price ? ` ${rupiah(c.price)}` : ''}</button>`).join('')}
    <button data-do="close">${o.step === 'selesai' ? 'Sama-sama' : 'Nanti saja'}</button></div>`;
}

function reportView(s: GameState, r: MonthReport) {
  const rows: [string, number][] = [['Sewa masuk', r.rent], ['Perawatan, iuran, dan kebutuhan hidup', r.upkeep], ['Hasil usaha toko', r.business ?? 0], ['Perbaikan', r.repairs], ['Belanja toko', r.facilities], ['Lokasi, bangunan, dan cicilan', r.property], ['Pinjaman dan lainnya', r.other]];
  const net = rows.reduce((a, [, v]) => a + v, 0);
  const ask = r.month === 3 && !s.testerAnswer;
  return `<h2>Laporan bulan ${r.month}</h2><table><tbody>${rows.filter(([, v], i) => v !== 0 || i < 2).map(([k, v]) => `<tr><td>${k}</td><td class="num">${v > 0 ? '+' : ''}${rupiah(v)}</td></tr>`).join('')}
    <tr class="sum"><td>Sisa bulan ini</td><td class="num">${net > 0 ? '+' : ''}${rupiah(net)}</td></tr></tbody></table>
    <p>Kas sekarang <b>${rupiah(r.cash)}</b>.${r.lost ? ` Utang yang hangus bulan ini ${rupiah(r.lost)}.` : ''}${r.cash < 0 && !s.loan.taken ? ' Kas minus. Buka buku sewa untuk pinjaman koperasi.' : ''}</p>
    ${ask ? '<h3>Tiga bulan sudah lewat</h3><p>Ini batas uji prototipe. Masih mau lanjut main?</p><div class="row"><button class="main" data-do="answer" data-v="lanjut">Mau, lanjut</button><button data-do="answer" data-v="cukup">Cukup dulu</button></div>'
      : '<div class="row"><button class="main" data-do="close">Lanjut</button></div>'}`;
}
