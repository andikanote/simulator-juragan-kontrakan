import data from './dialog.json';
import tenantData from '../data/tenants.json';
import type { Tenant } from '../sim/types';
import { isWoman } from '../sim/interview';
import type { Ambient } from './audio';

// Suara obrolan juragan dan penyewa: saat calonnya datang, wawancara, tawar-menawar, dan menagih. Naskah dan letak rekamannya di `dialog.json`, rekamannya di `public/suara/dialog`.
export type Voice = 'juragan' | 'pria' | 'wanita';
export interface Clip { id: string; who: 'juned' | 'tenant'; /** Kalimat di permainan. `*` berarti bagian yang berubah-ubah. */ match: string; /** Yang diucapkan di rekaman. */ say: string; /** Awal dan lama rekamannya dalam detik. */ at: Partial<Record<Voice, [number, number]>> }
export interface Line { who: 'tenant' | 'juned' | 'note'; text: string }
export interface Turn { who: 'tenant' | 'juned'; /** Kalimat untuk gerak bibir. */ text: string; from: number; to: number }
export interface Chat { id: number; lines: Line[]; voice: TenantVoice }
/** Suara seorang penyewa. Rekaman pria dan wanita masing-masing punya tiga warna: biasa, berat, dan ringan. */
export interface TenantVoice { kind: 'pria' | 'wanita'; file: string; rate: number }
export const CLIPS = data as unknown as Clip[];
const PATTERNS = CLIPS.map((c) => new RegExp(`^${c.match.split('*').map((s) => s.replace(/[.?+^${}()|[\]\\]/g, '\\$&')).join('.*')}$`));

/** Rekaman untuk satu kalimat, null kalau tidak ada. */
export function clipFor(l: Line): Clip | null { const i = CLIPS.findIndex((c, k) => c.who === l.who && PATTERNS[k].test(l.text)); return i < 0 ? null : CLIPS[i]; }
export const fileOf = (v: string) => `dialog/${v}`;
export const TONES = ['', '-berat', '-ringan'];
/** Suara tiap penyewa mengikuti namanya, jadi tetap sama dari wawancara sampai ditagih. */
const VOICES = new Map<string, TenantVoice>();
export function voiceOf(t: Tenant): TenantVoice {
  const known = VOICES.get(t.name);
  if (known) return known;
  const kind = isWoman(t) ? 'wanita' : 'pria', same = tenantData.names.filter((n) => tenantData.women.includes(n) === isWoman(t)), i = Math.max(0, same.indexOf(t.name));
  const voice: TenantVoice = { kind, file: fileOf(kind + TONES[i % TONES.length]), rate: 0.94 + (Math.floor(i / TONES.length) % 7) * 0.02 };
  VOICES.set(t.name, voice);
  return voice;
}
/** Ucapan calon di luar wawancara, misalnya saat melihat kamar. */
export function speakAt(t: Tenant, text: string, at: { x: number; z: number }, sound: Ambient) {
  const v = voiceOf(t), cut = clipFor({ who: 'tenant', text })?.at[v.kind];
  if (cut) sound.sayAt(v.file, cut[0], cut[1], v.rate, at.x, at.z);
}

/** Memutar kalimat baru bergantian: yang bertanya dulu, lalu yang menjawab. */
export class Dialog {
  private id = 0; private seen = 0; private turns: Turn[] = [];
  update(chat: Chat | null, now: number, sound: Ambient): Turn | null {
    if (!chat) { if (this.id) { this.id = 0; this.turns = []; sound.hush(); } return null; }
    if (chat.id !== this.id) {
      if (this.id) sound.hush();
      // Obrolan yang dibuka lagi tidak diulang. Yang baru mulai isinya dua kalimat pembuka.
      this.id = chat.id; this.turns = []; this.seen = chat.lines.length > 2 ? chat.lines.length : 0;
    }
    if (chat.lines.length !== this.seen) {
      const fresh = chat.lines.slice(this.seen);
      this.seen = chat.lines.length; sound.hush();
      let t = 0.1;
      this.turns = fresh.flatMap((l) => {
        if (l.who === 'note') return [];
        const clip = clipFor(l), juned = l.who === 'juned', at = clip?.at[juned ? 'juragan' : chat.voice.kind], rate = juned ? 1 : chat.voice.rate, length = at ? at[1] / rate : 2;
        if (at) sound.say(juned ? fileOf('juragan') : chat.voice.file, at[0], at[1], rate, t);
        const turn: Turn = { who: l.who, text: clip?.say ?? l.text.slice(0, 40), from: now + t, to: now + t + length };
        t += length + 0.25;
        return [turn];
      });
    }
    return this.turns.find((x) => now >= x.from && now < x.to) ?? null;
  }
}
