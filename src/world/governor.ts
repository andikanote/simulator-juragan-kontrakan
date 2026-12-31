/** Anak tangga beban gambar: jumlah sampel penghalus tepi, lalu skala resolusi adegan. HUD tidak ikut mengecil. */
export interface Rung { samples: number; scale: number }
/** Yang paling tidak terlihat dikorbankan lebih dulu: sebagian penghalus tepi, baru resolusi. */
export function ladder(samples: number): Rung[] {
  const low = Math.min(samples, 2);
  return [...(samples > 2 ? [{ samples, scale: 1 }] : []), ...[1, 0.85, 0.7, 0.6].map((scale) => ({ samples: low, scale }))];
}
export type Verdict = 'turun' | 'naik' | 'habis' | null;

/** Lama satu penilaian dalam milidetik. */
const SPAN = 800;

/** Menjaga fps: turun satu anak tangga kalau komputer kewalahan, naik lagi kalau sudah longgar. */
export class Governor {
  rung = 0;
  private sum = 0; private n = 0; private bad = 0; private calm = 0; private patience = 12000; private sinceUp = Infinity; private rest = 0;
  /** Penilaian pertama setelah berubah dilewati, karena ukuran gambarnya baru dibuat ulang. */
  private settle = false;
  /** Mulai turun dari mana dan secepat apa waktu itu. */
  private base: { rung: number; pace: number } | null = null;
  constructor(public top = 5) {}

  /** `start` anak tangga terakhir di komputer ini, supaya tidak mulai dari berat lagi setiap kali dibuka. */
  reset(top = this.top, start = 0) { Object.assign(this, { top, rung: Math.max(0, Math.min(top - 1, start)), sum: 0, n: 0, bad: 0, calm: 0, patience: 12000, sinceUp: Infinity, rest: 0, settle: false, base: null }); }

  /** `raw` jarak dari gambar sebelumnya, `goal` jarak yang diinginkan. Hasilnya langkah yang baru diambil. */
  add(raw: number, goal: number): Verdict {
    this.sum += raw; this.n++;
    if (this.sum < SPAN) return null;
    const mean = this.sum / this.n, span = this.sum;
    this.sum = this.n = 0; this.sinceUp += span; this.rest = Math.max(0, this.rest - span);
    if (this.settle) { this.settle = false; return null; }
    if (mean > goal * 1.12) {
      this.calm = 0;
      if (this.rest || (!this.base && ++this.bad < 2)) return null;
      this.bad = 0;
      this.base ??= { rung: this.rung, pace: mean };
      if (this.rung >= this.top - 1) {
        // Sudah paling ringan tapi tidak lebih cepat berarti bukan kartu grafisnya yang membatasi, misalnya layar 30 Hz atau hemat baterai. Gambarnya dikembalikan.
        const { rung, pace } = this.base; this.base = null;
        if (rung < this.rung && mean > pace * 0.92) { this.rung = rung; this.rest = 60000; this.settle = true; return 'naik'; }
        this.rest = 10000;
        return 'habis';
      }
      // Baru saja naik lalu kewalahan lagi: tunggu lebih lama sebelum mencoba naik lagi, supaya tidak bolak-balik.
      if (this.sinceUp < 15000) this.patience = Math.min(180000, this.patience * 2.5);
      this.sinceUp = Infinity;
      // Kalau jauh dari sasaran, langsung turun dua anak tangga.
      this.rung = Math.min(this.top - 1, this.rung + (mean > goal * 1.4 ? 2 : 1)); this.settle = true;
      return 'turun';
    }
    this.bad = 0; this.base = null;
    if (mean > goal * 1.05) { this.calm = 0; return null; }
    this.calm += span;
    if (this.rung === 0 || this.calm < this.patience) return null;
    this.calm = 0; this.sinceUp = 0; this.rung--; this.settle = true;
    return 'naik';
  }
}
