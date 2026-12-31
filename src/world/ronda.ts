import data from './ronda.json';
import type { Ambient } from './audio';
import type { Greetings } from './greet';
import { withName } from '../sim/owner';

// Obrolan dan kentongan warga yang ronda. Naskahnya di `src/world/ronda.json`, rekamannya di `public/suara/ronda`.
export type Watcher = 'dina' | 'udin' | 'rini' | 'tomo' | 'jali' | 'ipul';
type P = { x: number; y: number; z: number; who: Watcher };
export interface Talk { id: string; /** Nama juragan yang disebut di rekamannya. Dilewati kalau pemiliknya bernama lain. */ nama?: string; lines: { who: Watcher; text: string; /** Lama rekamannya dalam detik. Kosong berarti belum direkam, dan obrolannya belum dipakai. */ sec?: number }[] }
export const TALKS = data as { pos: Talk[]; keliling: Talk[] };
export const clipOf = (t: Talk, i: number) => `ronda/${t.id}-${i + 1}`;
/** Hanya obrolan yang semua kalimatnya sudah direkam yang dipakai, supaya semuanya terdengar seperti orang sungguhan. */
export const voiced = (t: Talk, owner: string) => t.lines.every((l) => l.sec) && (!t.nama || t.nama === owner);
const ORDER: Watcher[] = ['dina', 'udin', 'rini', 'tomo', 'jali', 'ipul'];
/** Ketukan kentongan dalam detik: titir pelan tanda aman, lalu jam. */
export const KNOCKS = { aman: [0, 0.28, 0.56, 1.15, 1.43, 1.71], jam: [0, 0.62, 1.24] };

/** Satu kelompok yang mengobrol bergantian. Kalimat berikutnya menunggu kalimat sebelumnya selesai. */
class Group {
  private n: number; private talk: Talk | null = null; private i = 0; private here: P[] = [];
  constructor(private list: Talk[], private id: number, private wait: number, private rest: () => number) { this.n = Math.floor(Math.random() * list.length); }
  private who: Watcher | null = null; private left = 0;
  /** Yang sedang bicara sekarang. */
  get speaker() { return this.left > 0 ? this.who : null; }
  get busy() { return !!this.talk && this.i > 0; }
  /** Obrolan berikutnya yang sudah direkam dan semua orangnya sedang ada. */
  private next(here: P[], owner: string): Talk | null {
    for (let k = 0; k < this.list.length; k++) { const t = this.list[(this.n + k) % this.list.length]; if (voiced(t, owner) && t.lines.every((l) => here.some((p) => p.who === l.who))) { this.n += k + 1; return t; } }
    return null;
  }
  update(dt: number, here: P[], sound: Ambient, greet: Greetings, owner: string) {
    this.here = here; this.left -= dt;
    if (this.talk?.lines.some((l) => !here.some((p) => p.who === l.who))) { this.talk = null; this.i = 0; this.wait = this.rest(); }
    this.talk ??= this.next(here, owner);
    if (!this.talk) return;
    const { talk } = this;
    sound.load(talk.lines.map((_, i) => clipOf(talk, i)));
    if ((this.wait -= dt) > 0) return;
    if (this.i >= talk.lines.length) { this.talk = null; this.i = 0; this.wait = this.rest(); return; }
    // Posisi dibaca lagi tiap kali, karena peronda bicara sambil berjalan.
    const l = talk.lines[this.i], p = here.find((q) => q.who === l.who)!, at = () => { const q = this.here.find((o) => o.who === l.who) ?? p; return { x: q.x, y: q.y + 1.95, z: q.z }; };
    this.who = l.who; this.left = l.sec!;
    const sec = l.sec!, text = withName(l.text, owner);
    sound.line(clipOf(talk, this.i), p.x, p.z);
    greet.say(this.id - ORDER.indexOf(l.who), text, at, 0, sec + 0.6);
    // Pertanyaan disambut lebih cepat, dan jedanya tidak pernah persis sama, seperti orang mengobrol.
    this.i++; this.wait = sec + (text.endsWith('?') ? 0.02 : 0.1) + Math.random() * 0.25;
  }
}

export class Ronda {
  get speaker() { return this.sit.speaker ?? this.walk.speaker; }
  private knock = 5;
  private sit = new Group(TALKS.pos, -60, 3, () => 6 + Math.random() * 6);
  private walk = new Group(TALKS.keliling, -70, 7, () => 14 + Math.random() * 10);
  /** `post` orang yang duduk di pos, `patrol` yang keliling. Kosong berarti tidak ada yang ronda. */
  /** `strike` meminta seseorang memukul kentongannya. Suaranya diputar tepat saat pemukulnya kena. */
  update(dt: number, post: P[], patrol: P[], sound: Ambient, greet: Greetings, owner: string, strike?: () => boolean) {
    this.sit.update(dt, post, sound, greet, owner);
    this.walk.update(dt, patrol, sound, greet, owner);
    // Kentongan menunggu yang memukulnya selesai bicara.
    if ((post.length || patrol.length) && !(patrol.length ? this.walk : this.sit).busy && (this.knock -= dt) < 0) {
      this.knock = 9 + Math.random() * 6;
      if (strike) { if (!strike()) this.knock = 2; return; }
      const p = patrol[0] ?? post[0];
      for (const t of patrol.length ? KNOCKS.aman : KNOCKS.jam) sound.kentong(p.x, p.z, t);
    }
  }
}
