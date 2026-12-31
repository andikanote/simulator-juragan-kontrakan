// Suara lingkungan dibangkitkan langsung di browser. Yang memakai rekaman hanya obrolan ronda dan obrolan dengan calon penyewa, dari `public/suara`.
import { knock } from './voice';
type Loop = { gain: GainNode; filter: BiquadFilterNode };
export interface Ambience { hour: number; rain: number; wind: number; night: number; /** Jarak ke tengah jalan raya dalam meter. */ road: number; wet: number; /** Telinga pemain dan arah kanannya. */ ear?: { x: number; z: number; rx: number; rz: number }; /** Kendaraan bergerak terdekat di dalam kompleks. */ engine?: { x: number; z: number; speed: number; car: boolean } | null }

export class Ambient {
  on = true;
  private ctx: AudioContext | null = null;
  private out!: GainNode; private white!: AudioBuffer; private brown!: AudioBuffer;
  private loops: Record<'rain' | 'roof' | 'wind' | 'road', Loop> | null = null;
  private bird = 1; private cricket = 0; private motor = 4; private last: Ambience | null = null;

  constructor() {
    // Browser baru mengizinkan suara setelah pemain menyentuh halaman.
    const wake = () => { if (this.on && !this.held) this.start(); };
    addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) void this.ctx.suspend(); else if (this.on && !this.held) void this.ctx.resume(); });
  }
  private held = false;
  /** Bisu sementara selama permainan dijeda. */
  hold(on: boolean) { if (this.held === on) return; this.held = on; if (on) void this.ctx?.suspend(); else if (this.on) this.start(); }
  set(on: boolean) { this.on = on; if (!on) void this.ctx?.suspend(); else this.start(); }

  private start() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; }
    if (typeof AudioContext === 'undefined') return;
    const ctx = this.ctx = new AudioContext(), n = ctx.sampleRate * 4;
    this.white = ctx.createBuffer(1, n, ctx.sampleRate); this.brown = ctx.createBuffer(1, n, ctx.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0);
    let v = 0;
    for (let i = 0; i < n; i++) { w[i] = Math.random() * 2 - 1; v = (v + 0.02 * w[i]) / 1.02; b[i] = v * 3.5; }
    // Ujung dan awal disambung halus supaya putarannya tidak berbunyi klik.
    for (let i = 0; i < 2000; i++) { const k = i / 2000; b[n - 2000 + i] = b[n - 2000 + i] * (1 - k) + b[0] * k; }
    this.out = ctx.createGain(); this.out.gain.value = 0;
    const limit = ctx.createDynamicsCompressor();
    this.out.connect(limit).connect(ctx.destination);
    this.out.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 2);
    const loop = (buffer: AudioBuffer, type: BiquadFilterType, freq: number, q: number, rate = 1): Loop => {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = buffer; src.loop = true; src.playbackRate.value = rate; filter.type = type; filter.frequency.value = freq; filter.Q.value = q; gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.out); src.start();
      return { gain, filter };
    };
    this.loops = { rain: loop(this.white, 'highpass', 1800, 0.3), roof: loop(this.white, 'bandpass', 520, 0.6, 0.7), wind: loop(this.brown, 'bandpass', 320, 0.7), road: loop(this.brown, 'lowpass', 170, 0.4, 0.8) };
  }

  update(dt: number, a: Ambience) {
    this.last = a;
    const { ctx, loops } = this;
    if (!ctx || !loops || ctx.state !== 'running') return;
    const to = (p: AudioParam, v: number, k = 0.4) => p.setTargetAtTime(v, ctx.currentTime, k), near = Math.max(0, 1 - a.road / 45), day = a.hour > 5 && a.hour < 23 ? 1 : 0.35;
    to(loops.rain.gain.gain, 0.11 * a.rain ** 0.8); to(loops.rain.filter.frequency, 3200 - 1700 * a.rain);
    to(loops.roof.gain.gain, 0.16 * a.rain ** 1.4);
    const gust = 0.6 + 0.4 * Math.sin(ctx.currentTime * 0.37) * Math.sin(ctx.currentTime * 0.13 + 1);
    to(loops.wind.gain.gain, 0.42 * a.wind * gust); to(loops.wind.filter.frequency, 220 + 260 * a.wind * gust);
    to(loops.road.gain.gain, (0.07 + 0.4 * near * near) * day);
    // Burung pagi dan sore, jangkrik malam. Keduanya diam saat hujan.
    const dry = 1 - Math.min(1, a.rain * 3), sing = dry * Math.max(0, 1 - a.night) * (a.hour < 9.5 ? 1 : a.hour > 15.5 ? 0.6 : 0.25);
    if ((this.bird -= dt) < 0) { this.bird = (0.8 + Math.random() * 3.5) / Math.max(0.2, sing); if (sing > 0.05) this.chirp(sing); }
    if ((this.cricket -= dt) < 0) { this.cricket = 0.55 + Math.random() * 0.5; const k = dry * a.night; if (k > 0.1) this.trill(k); }
    this.hum(a.engine);
    if ((this.motor -= dt) < 0) { this.motor = 5 + Math.random() * 9; if (day === 1) this.pass(0.03 + near * 0.12); }
  }

  private tone(type: OscillatorType, pan: number) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
    o.type = type; g.gain.value = 0; p.pan.value = pan; o.connect(g).connect(p).connect(this.out);
    return { o, g: g.gain, t: ctx.currentTime + 0.02 };
  }
  private chirp(k: number) {
    const { o, g, t } = this.tone('sine', Math.random() * 1.6 - 0.8), base = 2300 + Math.random() * 1900, n = 2 + Math.floor(Math.random() * 4), step = 0.09 + Math.random() * 0.07, loud = 0.035 * k * (0.4 + Math.random() * 0.6);
    for (let i = 0; i < n; i++) { const s = t + i * step; o.frequency.setValueAtTime(base * (1 + Math.random() * 0.15), s); o.frequency.exponentialRampToValueAtTime(base * (0.75 + Math.random() * 0.5), s + step * 0.7); g.setValueAtTime(0, s); g.linearRampToValueAtTime(loud, s + 0.015); g.linearRampToValueAtTime(0, s + step * 0.75); }
    o.start(t); o.stop(t + n * step + 0.05);
  }
  private trill(k: number) {
    const { o, g, t } = this.tone('sine', Math.random() * 1.8 - 0.9), loud = 0.012 * k * (0.4 + Math.random() * 0.6);
    o.frequency.value = 4100 + Math.random() * 500;
    for (let i = 0; i < 9; i++) { g.setValueAtTime(0, t + i * 0.036); g.linearRampToValueAtTime(loud, t + i * 0.036 + 0.01); g.linearRampToValueAtTime(0, t + i * 0.036 + 0.028); }
    o.start(t); o.stop(t + 0.4);
  }
  /** Motor lewat: dengung yang naik, lalu menjauh. */
  private pass(loud: number) {
    const ctx = this.ctx!, dir = Math.random() < 0.5 ? 1 : -1, { o, g, t } = this.tone('sawtooth', 0), f = ctx.createBiquadFilter(), pan = ctx.createStereoPanner(), amp = ctx.createGain();
    o.disconnect(); f.type = 'lowpass'; f.frequency.value = 420; amp.gain.value = 0; o.connect(f).connect(amp).connect(pan).connect(this.out); g.value = 0;
    o.frequency.setValueAtTime(92, t); o.frequency.linearRampToValueAtTime(78, t + 5);
    amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(loud, t + 2.4); amp.gain.linearRampToValueAtTime(0, t + 5);
    pan.pan.setValueAtTime(-0.9 * dir, t); pan.pan.linearRampToValueAtTime(0.9 * dir, t + 5);
    o.start(t); o.stop(t + 5.1);
  }
  private burst(buffer: AudioBuffer, at: number, length: number, type: BiquadFilterType, freq: number, loud: number, attack: number, rate = 1) {
    const ctx = this.ctx!, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at;
    s.buffer = buffer; s.playbackRate.value = rate; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 2, length); s.stop(t + length);
  }
  thunder(delay: number) {
    if (this.ctx?.state !== 'running') return;
    this.burst(this.brown, delay, 3.8, 'lowpass', 190, 1.1, 0.12, 0.7);
    this.burst(this.brown, delay + 0.5, 3, 'lowpass', 120, 0.8, 0.4, 0.5);
  }
  /** Keras dan arah suara dari satu titik. `reach` jarak terjauh yang masih terdengar. */
  private from(x: number, z: number, reach: number): { k: number; pan: number } {
    const e = this.last?.ear;
    if (!e) return { k: 0, pan: 0 };
    const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
    return { k: Math.max(0, 1 - d / reach) ** 1.6, pan: Math.max(-0.85, Math.min(0.85, (dx * e.rx + dz * e.rz) / Math.max(3, d))) };
  }
  private spot(x: number, z: number, reach: number): { node: AudioNode; k: number } | null {
    if (this.ctx?.state !== 'running') return null;
    const { k, pan } = this.from(x, z, reach);
    if (k < 0.02) return null;
    const p = this.ctx.createStereoPanner(); p.pan.value = pan; p.connect(this.out);
    return { node: p, k };
  }
  /** Rekaman yang sudah diminta. `null` berarti belum siap atau gagal dimuat. */
  private clips = new Map<string, AudioBuffer | null>();
  /** Ambil rekaman sebelum gilirannya diputar. Aman dipanggil berulang. */
  load(names: string[]) {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const name of names) {
      if (this.clips.has(name)) continue;
      this.clips.set(name, null);
      fetch(`/suara/${name}.mp3`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).then((b) => this.clips.set(name, b)).catch(() => {});
    }
  }
  /** Lepaskan rekaman berawalan `prefix` yang tidak dipakai lagi, supaya memorinya kosong. */
  drop(prefix: string, keep: string[]) { for (const [name, clip] of this.clips) if (clip && name.startsWith(prefix) && !keep.includes(name)) this.clips.delete(name); }
  /** Putar satu kalimat rekaman di satu tempat. Diam kalau rekamannya belum siap. */
  line(name: string, x: number, z: number) {
    const clip = this.clips.get(name);
    const s = clip && this.spot(x, z, 30);
    if (!s) return;
    const src = this.ctx!.createBufferSource(), g = this.ctx!.createGain();
    src.buffer = clip; g.gain.value = 0.95 * s.k; src.connect(g).connect(s.node); src.start();
  }
  /** Potongan rekaman yang diucapkan di satu tempat. Ikut berhenti kalau pemain mulai mengobrol. */
  sayAt(name: string, from: number, length: number, rate: number, x: number, z: number) {
    const clip = this.clips.get(name), s = clip && this.spot(x, z, 22);
    if (!s) return;
    this.say(name, from, length, rate, 0, 1.1 * s.k, s.node);
  }
  private speech: { src: AudioBufferSourceNode; g: GainNode }[] = [];
  /** Ucapkan potongan rekaman `wait` detik lagi, tepat di depan pemain. Diam kalau rekamannya belum siap. */
  say(name: string, from: number, length: number, rate: number, wait: number, loud = 0.9, to: AudioNode = this.out) {
    const ctx = this.ctx, clip = this.clips.get(name);
    if (!clip || ctx?.state !== 'running') return;
    const src = ctx.createBufferSource(), g = ctx.createGain(), one = { src, g };
    src.buffer = clip; src.playbackRate.value = rate; g.gain.value = loud; src.connect(g).connect(to);
    src.start(ctx.currentTime + wait, from, length); this.speech.push(one);
    src.onended = () => { this.speech = this.speech.filter((x) => x !== one); };
  }
  /** Hentikan ucapan yang sedang atau akan diputar, misalnya saat pemain langsung bertanya lagi. */
  hush() {
    for (const { src, g } of this.speech) { const t = this.ctx!.currentTime; g.gain.setTargetAtTime(0, t, 0.03); src.stop(t + 0.15); }
    this.speech = [];
  }
  /** Tukang bakso memukul mangkok dengan sendok: tiga denting pendek. */
  ting(x: number, z: number) {
    const s = this.spot(x, z, 34); if (!s) return;
    const ctx = this.ctx!;
    for (const wait of [0, 0.19, 0.38]) for (const [f, k, d] of [[2350, 1, 0.32], [3880, 0.5, 0.2], [5620, 0.28, 0.12]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + 0.03 + wait;
      o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045 * k * s.k, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(s.node); o.start(t); o.stop(t + d + 0.02);
    }
  }
  /** Satu ketukan kentongan. Terdengar lebih jauh daripada orang bicara. */
  kentong(x: number, z: number, wait: number) {
    const s = this.spot(x, z, 60);
    if (s) knock(this.ctx!, s.node, this.white, this.ctx!.currentTime + 0.03 + wait, 0.12 * s.k);
  }
  private motorOf: { o: OscillatorNode; f: BiquadFilterNode; g: GainNode; p: StereoPannerNode } | null = null;
  /** Dengung kendaraan penyewa yang sedang lewat di dekat pemain. */
  private hum(e: Ambience['engine']) {
    const ctx = this.ctx!, near = e ? this.from(e.x, e.z, 26) : { k: 0, pan: 0 };
    if (!this.motorOf) {
      if (near.k < 0.02) return;
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
      o.type = 'sawtooth'; f.type = 'lowpass'; g.gain.value = 0; o.connect(f).connect(g).connect(p).connect(this.out); o.start();
      this.motorOf = { o, f, g, p };
    }
    const m = this.motorOf, t = ctx.currentTime, v = e?.speed ?? 0;
    if (e) { m.o.frequency.setTargetAtTime((e.car ? 48 : 66) + v * (e.car ? 7 : 12), t, 0.15); m.f.frequency.setTargetAtTime((e.car ? 240 : 380) + v * 45, t, 0.15); m.p.pan.setTargetAtTime(near.pan, t, 0.1); }
    m.g.gain.setTargetAtTime(near.k * 0.075, t, 0.18);
  }
  step(power: number) {
    if (this.ctx?.state !== 'running') return;
    const wet = this.last?.wet ?? 0;
    this.burst(this.white, 0, 0.09, 'lowpass', 420, 0.06 * power, 0.008, 0.6);
    if (wet > 0.3) this.burst(this.white, 0.01, 0.16, 'bandpass', 1500, 0.05 * power * wet, 0.02);
  }
}
