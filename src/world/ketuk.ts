/** Detik jatuhnya tiap ketukan kentongan sejak gerakannya mulai: titir tanda aman, dan ketukan jam. Dipakai gerakan dan suaranya. */
const LEAD = 0.3;
export const TITIR = [0, 0.28, 0.56, 1.15, 1.43, 1.71].map((t) => t + LEAD), JAM = [0, 0.62, 1.24].map((t) => t + LEAD);
/** Tinggi meja pos ronda, letak gelas kopi dari badan yang duduk, dan bagian gerakan minum saat gelasnya sedang di tangan. */
export const TABLE = 0.54, CUP = { x: -0.18, z: 0.55 }, SIP = [0.16, 0.86];
const ease = (a: number, b: number, t: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Gerakan minum: `lean` mencondong meraih gelas di meja, `out` tangan sudah di meja, `up` gelas di mulut. */
export const sip = (t: number) => ({ out: ease(0, 0.12, t) - ease(0.9, 1, t), up: ease(0.18, 0.4, t) - ease(0.62, 0.82, t), lean: ease(0, 0.12, t) - ease(0.18, 0.34, t) + ease(0.68, 0.84, t) - ease(0.88, 1, t) });
