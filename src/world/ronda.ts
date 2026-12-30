import type { Ambient } from './audio';
import type { Greetings } from './greet';

// Obrolan dan kentongan warga yang ronda. Balon ucapan dan suaranya dari kalimat yang sama.
type P = { x: number; y: number; z: number };
const TALK: [string, string][] = [
  ['Kopinya masih ada?', 'Masih, tinggal tuang.'], ['Blok B aman?', 'Aman, baru keliling.'], ['Semalam ada yang di atap.', 'Kucing itu. Hahaha!'], ['Giliran siapa keliling?', 'Saya, habis ini.'],
  ['Dingin ya malam ini.', 'Makanya sarungan.'], ['Skak!', 'Waduh, kalah lagi. Hahaha!'], ['Lampu belakang nyala?', 'Nyala semua.'], ['Gorengannya habis?', 'Situ yang makan. Hahaha!'],
];
const WALK: [string, string][] = [['Aman, aman!', 'Aman, Pak.'], ['Pagar belakang dikunci?', 'Sudah tadi.'], ['Senternya ke situ.', 'Oh, cuma kucing.'], ['Ronda, ronda!', 'Aman!']];
/** Ketukan kentongan dalam detik: titir pelan tanda aman, lalu jam. */
export const KNOCKS = { aman: [0, 0.28, 0.56, 1.15, 1.43, 1.71], jam: [0, 0.62, 1.24] };

export class Ronda {
  private chat = 2; private knock = 5; private walkTalk = 6; private n = 0;
  /** `post` orang yang duduk di pos, `patrol` yang keliling. Kosong berarti tidak ada yang ronda. */
  update(dt: number, post: P[], patrol: P[], sound: Ambient, greet: Greetings) {
    if (post.length > 1 && (this.chat -= dt) < 0) {
      const [a, b] = TALK[this.n++ % TALK.length], i = this.n % post.length, k = (i + 1) % post.length;
      this.chat = 5.5 + Math.random() * 4 + this.pair(a, b, post, i, k, -60, sound, greet);
    }
    if (patrol.length > 1 && (this.walkTalk -= dt) < 0) { const [a, b] = WALK[this.n++ % WALK.length]; this.walkTalk = 11 + Math.random() * 7 + this.pair(a, b, patrol, 0, 1, -70, sound, greet); }
    if ((post.length || patrol.length) && (this.knock -= dt) < 0) {
      this.knock = 9 + Math.random() * 6;
      const p = patrol[0] ?? post[0];
      for (const t of patrol.length ? KNOCKS.aman : KNOCKS.jam) sound.kentong(p.x, p.z, t);
    }
  }
  private pair(a: string, b: string, list: P[], i: number, k: number, id: number, sound: Ambient, greet: Greetings): number {
    const lift = (p: P) => () => ({ x: p.x, y: p.y + 1.95, z: p.z });
    const t = sound.voice(a, list[i].x, list[i].z, 0, 104 + i * 13), u = t + 0.35, v = sound.voice(b, list[k].x, list[k].z, u, 104 + k * 13);
    greet.say(id - i, a, lift(list[i]), 0, t + 1.2); greet.say(id - k, b, lift(list[k]), u, v + 1.4);
    return u + v;
  }
}
