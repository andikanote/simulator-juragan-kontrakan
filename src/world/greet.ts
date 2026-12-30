// Sapaan antar tetangga: siapa menyapa siapa, apa katanya, dan balon ucapannya.
export type Mood = 'pergi' | 'pulang' | 'santai';
export interface Talker { id: number; name: string; x: number; y: number; z: number; mood: Mood; riding?: boolean; /** Menoleh ke lawan bicara dan melambai. */ face(x: number, z: number): void }
export interface Bubble { id: number; text: string; from: number; until: number; at: () => { x: number; y: number; z: number } }

export const salam = (hour: number) => (hour < 4 || hour >= 18.5 ? 'Malam' : hour < 11 ? 'Pagi' : hour < 15 ? 'Siang' : 'Sore');
const REPLY: Record<Mood, ((name: string, hour: number) => string)[]> = {
  pergi: [(n) => `Eh, ${n}. Mau berangkat?`, () => 'Hati-hati di jalan ya!', (n) => `Mari, ${n}!`, (n) => `Semangat, ${n}!`],
  pulang: [(n) => `Baru pulang, ${n}?`, () => 'Eh, sudah sampai. Macet ya?', (n) => `Istirahat dulu, ${n}.`, (n, h) => `${salam(h)} juga, ${n}!`],
  santai: [(n) => `Eh, ${n}. Sehat?`, (n, h) => `${salam(h)} juga, ${n}!`, (n) => `Mampir sini, ${n}!`],
};
/** Kalimat pembuka dan balasannya. Yang sedang lewat menyapa lebih dulu. */
export function lines(a: { name: string; mood: Mood }, b: { name: string }, hour: number, n: number): [string, string] {
  const list = REPLY[a.mood];
  return [`${salam(hour)}, ${b.name}!`, list[n % list.length](a.name, hour)];
}

const PAIR = 45, REST = 6;
export class Greetings {
  bubbles: Bubble[] = [];
  /** Berapa sapaan yang sudah terjadi, untuk pengujian. */
  count = 0;
  private time = 0; private check = 0; private pairs = new Map<string, number>(); private last = new Map<number, number>();

  say(id: number, text: string, at: Bubble['at'], delay = 0, length = 2.8) { this.bubbles = this.bubbles.filter((b) => b.id !== id); this.bubbles.push({ id, text, from: this.time + delay, until: this.time + delay + length, at }); }
  /** Balon yang sedang tampil. */
  get shown() { return this.bubbles.filter((b) => b.from <= this.time); }

  update(dt: number, hour: number, list: Talker[]) {
    this.time += dt;
    this.bubbles = this.bubbles.filter((b) => b.until > this.time);
    if ((this.check -= dt) > 0) return;
    this.check = 0.2;
    const ready = (t: Talker) => this.time - (this.last.get(t.id) ?? -99) > REST;
    for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) {
      const p = list[i], q = list[k], reach = p.riding || q.riding ? 6.5 : 3.6;
      if (p.id === q.id || Math.hypot(p.x - q.x, p.z - q.z) > reach || Math.abs(p.y - q.y) > 1.5 || !ready(p) || !ready(q)) continue;
      const key = `${Math.min(p.id, q.id)}:${Math.max(p.id, q.id)}`;
      if (this.time - (this.pairs.get(key) ?? -99) < PAIR) continue;
      const [a, b] = p.mood === 'santai' && q.mood !== 'santai' ? [q, p] : [p, q], [first, reply] = lines(a, b, hour, this.count);
      this.pairs.set(key, this.time); this.last.set(a.id, this.time); this.last.set(b.id, this.time); this.count++;
      // Posisi dibaca lagi dari orangnya, karena yang naik motor terus berjalan.
      const lift = (t: Talker) => () => ({ x: t.x, y: t.y + (t.riding ? 2.05 : 1.95), z: t.z });
      this.say(a.id, first, lift(a)); this.say(b.id, reply, lift(b), 0.9);
      a.face(b.x, b.z); b.face(a.x, a.z);
    }
  }
}
