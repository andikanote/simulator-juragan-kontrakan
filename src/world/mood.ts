import type { Applicant, GameEvent, GameState } from '../sim/types';
import type { Character } from './character';
import type { Expression } from './face';

// Menghubungkan kejadian di permainan dengan wajah karakter.
/** Perasaan calon penyewa dari keadaan wawancaranya. */
export function applicantMood(a: Applicant): [Expression, number] {
  const last = a.lines.filter((l) => l.who === 'note').at(-1) === a.lines.at(-1) ? a.lines.at(-1)?.text ?? '' : '', said = a.lines.filter((l) => l.who === 'tenant').at(-1)?.text ?? '';
  if (a.refused) return ['kecewa', 0.9];
  if (/salah tingkah|tidak cocok/.test(last)) return ['khawatir', 1];
  if (a.patience <= 0) return ['marah', 0.5];
  if (a.deal) return ['bahagia', 1];
  if (/melirik/.test(last)) return ['lelah', 0.7];
  if (a.stage === 'bicara' && a.lines.length > 2 && said.endsWith('?')) return ['bingung', 0.45];
  return ['senyum', 1];
}

/** Wajah Pak Juned: kejadian baru memicu ekspresi sesaat, keadaan keuangan dan jam menentukan wajah sehari-harinya. */
export class OwnerMood {
  /** Kejadian terbaru ada di urutan pertama catatan. */
  private cash = NaN; private last: GameEvent | undefined; private day = 0; private hold = 0;
  /** Dipanggil saat memuat simpanan, supaya perbedaan uang tidak dianggap kejadian. */
  reset(s: GameState) { this.cash = s.cash; this.last = s.log[0]; this.day = s.day; this.hold = 0; }
  update(s: GameState, ch: Character, dt: number) {
    if (Number.isNaN(this.cash) || Math.abs(s.day - this.day) > 1) this.reset(s);
    const flash = (e: Expression, power: number, time: number) => { ch.face.show(e, power, time); this.hold = time; };
    const news = s.log[0] !== this.last ? s.log.slice(0, Math.max(1, Math.min(6, s.log.indexOf(this.last!)))) : [], gain = s.cash - this.cash;
    this.last = s.log[0]; this.cash = s.cash; this.day = s.day; this.hold -= dt;
    const has = (...k: string[]) => news.some((n) => k.includes(n.kind));
    if (has('kabur')) flash('kaget', 1, 4);
    else if (has('kerusakan', 'cicilan_macet')) flash('kecewa', 1, 4);
    else if (has('ribut')) flash('marah', 0.8, 4);
    else if (has('selesai', 'beli')) flash('bersemangat', 1, 4);
    else if (has('bayar') || gain >= 300000) flash('tertawa', 0.9, 3.5);
    else if (has('jatuh_tempo')) flash('bingung', 0.8, 3);
    else if (gain <= -5000000) flash('khawatir', 0.8, 3);
    if (this.hold > 0) return;
    const poor = s.cash < 0 || s.negativeMonths > 0;
    ch.face.show(poor ? 'khawatir' : s.hour >= 22 || s.hour < 4.5 ? 'lelah' : '', poor ? 0.7 : 0.8);
  }
}
