// Suara orang yang disusun dari huruf kalimatnya: nada tenggorokan melewati saringan yang meniru bentuk mulut.
export interface Sound { /** Detik sejak kalimat mulai. */ at: number; length: number; kind: 'vokal' | 'sengau' | 'desis' | 'letup' | 'jeda'; f: [number, number, number] }
const VOWEL: Record<string, [number, number, number]> = { a: [740, 1260, 2550], i: [300, 2200, 2950], u: [330, 820, 2300], e: [480, 1800, 2500], o: [480, 920, 2400] };
const HUM: [number, number, number] = [260, 1050, 2200];

/** Uraikan kalimat jadi bunyi. Nadanya naik di kalimat tanya. */
export function sounds(text: string): Sound[] {
  const out: Sound[] = [], s = text.toLowerCase();
  let t = 0;
  const add = (kind: Sound['kind'], length: number, f = HUM) => { out.push({ at: t, length, kind, f }); t += length; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i], f = VOWEL[c];
    if (f) { const last = !/[a-z]/.test(s[i + 1] ?? ' ') || !/[a-z]/.test(s[i + 2] ?? ' '); add('vokal', last ? 0.15 : 0.105, f); }
    else if (c === 'n' && s[i + 1] === 'g') { add('sengau', 0.07); i++; }
    else if ('mn'.includes(c)) add('sengau', 0.06);
    else if ('shfzc'.includes(c)) add('desis', c === 'h' ? 0.05 : 0.075);
    else if ('ptkbdgjq'.includes(c)) add('letup', 0.055);
    else if ('lrwy'.includes(c)) add('sengau', 0.035, [380, 1150, 2300]);
    else if (c === ' ') add('jeda', 0.035);
    else if (',.?!'.includes(c)) add('jeda', 0.17);
  }
  return out;
}
export const lengthOf = (text: string) => { const l = sounds(text).at(-1); return l ? l.at + l.length : 0; };

/** Ucapkan satu kalimat ke `out`. `pitch` nada dasar dalam hertz, `noise` derau putih. Mengembalikan lamanya. */
export function speak(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, text: string, start: number, pitch: number, loud: number): number {
  const list = sounds(text), end = lengthOf(text), ask = text.includes('?');
  if (!list.length) return 0;
  const throat = ctx.createOscillator(), mix = ctx.createGain(), mouth = ctx.createGain();
  throat.type = 'sawtooth'; mouth.gain.value = 0; mix.gain.value = loud;
  const bands = [1, 2.6, 2.4].map((g, k) => {
    const f = ctx.createBiquadFilter(), v = ctx.createGain();
    f.type = 'bandpass'; f.Q.value = [5, 9, 11][k]; v.gain.value = g; throat.connect(f).connect(v).connect(mouth);
    return f;
  });
  mouth.connect(mix).connect(out);
  const T = (s: Sound) => start + s.at;
  throat.frequency.setValueAtTime(pitch * 1.12, start); mouth.gain.setValueAtTime(0, start);
  list.forEach((s, i) => {
    const t = T(s), k = s.at / end;
    if (s.kind === 'vokal') {
      const lift = ask && k > 0.7 ? 1 + (k - 0.7) * 1.1 : 1.14 - k * 0.26;
      throat.frequency.setTargetAtTime(pitch * lift * (i % 3 ? 1 : 1.07), t, 0.03);
    }
    if (s.kind === 'vokal' || s.kind === 'sengau') bands.forEach((f, n) => f.frequency.setTargetAtTime(s.f[n], t, 0.014));
    mouth.gain.setTargetAtTime(s.kind === 'vokal' ? 1 : s.kind === 'sengau' ? 0.4 : 0, t, s.kind === 'vokal' ? 0.012 : 0.009);
    if (s.kind === 'desis' || s.kind === 'letup') {
      const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), at = s.kind === 'letup' ? t + 0.035 : t, len = s.kind === 'letup' ? 0.022 : s.length;
      n.buffer = noise; f.type = 'bandpass'; f.frequency.value = s.kind === 'letup' ? 1900 : 4200; f.Q.value = 0.8;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud * 0.22, at + len * 0.3); g.gain.linearRampToValueAtTime(0, at + len);
      n.connect(f).connect(g).connect(out); n.start(at, (i * 0.37) % 2, len + 0.01);
    }
  });
  mouth.gain.setTargetAtTime(0, start + end, 0.03);
  throat.start(start); throat.stop(start + end + 0.25);
  return end;
}

/** Satu ketukan kentongan bambu: letupan kayu lalu gema pendek di rongganya. */
export function knock(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, t: number, loud: number) {
  for (const [f, g, d] of [[612, 1, 0.16], [1010, 0.45, 0.09], [1730, 0.22, 0.05]]) {
    const o = ctx.createOscillator(), v = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f * 1.05, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(loud * g, t + 0.003); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(v).connect(out); o.start(t); o.stop(t + d + 0.02);
  }
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = noise; f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 1.2;
  g.gain.setValueAtTime(loud * 0.7, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
  n.connect(f).connect(g).connect(out); n.start(t, 0.3, 0.03);
}
