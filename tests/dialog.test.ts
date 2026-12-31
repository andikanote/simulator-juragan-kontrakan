import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Ambient } from '../src/world/audio';
import { CLIPS, Dialog, TONES, clipFor, fileOf, voiceOf, type Line } from '../src/world/dialog';
import * as interview from '../src/sim/interview';
import { answerOffer } from '../src/sim/offer';
import { closeVisit, newGame, startVisit, talk } from '../src/sim/sim';
import facilities from '../src/data/facilities.json';
import tenantData from '../src/data/tenants.json';
import type { Applicant, ClaimId, DocId, QuestionId, Tenant, TenantType } from '../src/sim/types';

describe('suara wawancara', () => {
  it('semua yang bisa diucapkan juragan dan calon punya rekaman', () => {
    const used = new Set<string>(), missing = new Set<string>(), s = newGame(7), door = s.doors[0];
    const types = Object.keys(tenantData.types) as TenantType[];
    for (let n = 0; n < 3000; n++) {
      const t = { name: tenantData.names[n % tenantData.names.length], type: types[n % types.length], honesty: (n * 37) % 100, tidiness: (n * 53) % 100, harmony: (n * 71) % 100, finance: (n * 29) % 100, willingness: n % 7 === 0 ? 9e6 : 500000 + ((n * 91) % 12) * 100000, own: n % 3 === 0, extra: 1.1 } as Tenant;
      t.profile = interview.makeProfile(s, t);
      door.facilities = (n % 7 === 0 ? Object.keys(facilities) : n % 4 < 2 ? ['kasur'] : []) as never;
      const a = { id: n + 1, doorId: door.id, tenant: t, stage: 'cari', patience: n % 5 ? 20 : 7, asked: [], docs: [], confronted: [], lines: [], papers: false, deal: null, countered: false, refused: null, tries: 0, tenor: 3 } as unknown as Applicant;
      interview.startInterview(a, door);
      for (const q of Object.keys(interview.QUESTIONS) as QuestionId[]) interview.ask(s, a, q);
      interview.askPapers(a);
      for (const d of ['ktp', 'kk', 'rating'] as DocId[]) interview.requestDoc(a, d);
      for (const c of ['asal', 'status', 'kerja'] as ClaimId[]) if (n % 4) interview.confront(s, a, c);
      s.reputation = n % 7 === 0 ? 0 : (n * 13) % 100;
      answerOffer(s, a, door, n % 2 === 1, ((n * 17) % 100) / 100); answerOffer(s, a, door, n % 2 === 1, 0.99);
      for (const l of a.lines) { if (l.who === 'note') continue; const c = clipFor(l); if (c) used.add(c.id); else missing.add(l.text); }
    }
    const hear = (l: Line) => { if (l.who === 'note') return; const c = clipFor(l); if (c) used.add(c.id); else missing.add(l.text); };
    // Menagih: semua alasan, semua cara bicara, dan semua akhir.
    for (let n = 0; n < 1500; n++) {
      s.day = 60 + n; s.hour = 17; const t = { name: tenantData.names[n % tenantData.names.length], type: 'karyawan', honesty: 50, tidiness: 50, harmony: 50, finance: 90, willingness: 1e6, own: false, extra: 1 } as unknown as Tenant;
      door.lease = { tenant: t, monthly: 500000, startDay: 1, endDay: s.day + 30, arrears: { startDay: s.day - 40, debt: 500000, excuse: n % tenantData.excuses.length, evidenceFound: n % 2 === 0, rapport: 50, letterSent: false, plan: null, lastVisit: -9 } } as never;
      const v = startVisit(s, door.id); if (!v) throw new Error('tidak bisa menagih');
      for (const k of ['sabar', 'tegas', 'selidiki'] as const) talk(s, v, k);
      v.score = n % 3 ? 95 : 0; closeVisit(s, v, n % 4 < 2 ? 'lunas' : 'cicil'); v.lines.forEach(hear);
    }
    // Ucapan calon di luar wawancara, diambil dari kodenya supaya kalimat baru tidak terlewat.
    const code = readFileSync('src/world/visitors.ts', 'utf8').split('\n').filter((l) => l.includes('this.say(b,')).join('\n').replaceAll('${a.tenant.name}', 'Dewi');
    const spoken = [...code.matchAll(/['`]([^'`]*[.?!])['`]/g)].map((m) => m[1]);
    expect(spoken.length).toBe(8);
    for (let n = 0; n < 60; n++) {
      door.facilities = (n % 3 ? ['kasur'] : []) as never; door.area = n % 4 < 2 ? 12 : 24;
      const t = { name: 'Dewi', type: types[n % types.length], willingness: n % 2 ? 9e6 : 1, own: n % 5 === 0, extra: 1 } as Tenant;
      spoken.push(...interview.thoughts({ tenant: t } as Applicant, door));
    }
    for (const text of spoken) hear({ who: 'tenant', text });
    expect([...missing]).toEqual([]);
    expect(CLIPS.map((c) => c.id).filter((id) => !used.has(id))).toEqual([]);
  });
  it('tiap rekaman ada untuk pembicaranya dan potongannya tidak saling menimpa', () => {
    for (const v of ['pria', 'wanita']) for (const tone of TONES) expect(existsSync(`public/suara/${fileOf(v + tone)}.mp3`)).toBe(true);
    for (const v of ['juragan', 'pria', 'wanita'] as const) {
      expect(existsSync(`public/suara/${fileOf(v)}.mp3`)).toBe(true);
      const at = CLIPS.filter((c) => (c.who === 'juned') === (v === 'juragan')).map((c) => c.at[v]!);
      at.forEach(([from, length], i) => { expect(length).toBeGreaterThan(0.4); expect(length).toBeLessThan(7); if (i) expect(from).toBeGreaterThan(at[i - 1][0] + at[i - 1][1]); });
    }
  });
  it('suara penyewa berbeda-beda, dan orang yang sama selalu bersuara sama', () => {
    const all = tenantData.names.map((name) => voiceOf({ name } as Tenant));
    expect(new Set(all.map((v) => v.file)).size).toBe(6);
    expect(new Set(all.map((v) => `${v.file} ${v.rate}`)).size).toBe(tenantData.names.length);
    expect(voiceOf({ name: 'Dewi' } as Tenant)).toEqual(voiceOf({ name: 'Dewi' } as Tenant));
    tenantData.names.forEach((n, i) => expect(all[i].kind).toBe(tenantData.women.includes(n) ? 'wanita' : 'pria'));
  });
  it('juragan bertanya dulu, lalu penyewa menjawab, dan pertanyaan baru memotong yang lama', () => {
    const said: string[] = []; let stopped = 0;
    const sound = { say: (f: string) => said.push(f), hush: () => { stopped++; } } as unknown as Ambient, d = new Dialog();
    const lines: Line[] = [{ who: 'tenant', text: 'Permisi, {juragan}. Saya Dewi. Tadi saya sudah lihat Kamar 1, boleh tanya-tanya?' }, { who: 'juned', text: 'Boleh, silakan. Saya juga mau kenalan dulu ya.' }];
    const chat = { id: 3, lines, voice: { kind: 'wanita' as const, file: 'dialog/wanita-berat', rate: 1 } }, order: string[] = [];
    for (let t = 0; t < 12; t += 0.1) { const w = d.update(chat, t, sound)?.who; if (w && order.at(-1) !== w) order.push(w); }
    expect(order).toEqual(['tenant', 'juned']); expect(said).toEqual(['dialog/wanita-berat', 'dialog/juragan']);
    lines.push({ who: 'juned', text: 'Saya lihat KTP-nya, ya.' }, { who: 'tenant', text: 'Ini, {juragan}.' }, { who: 'note', text: 'Diam.' });
    const before = stopped; expect(d.update(chat, 20, sound)).toBeNull(); expect(stopped).toBe(before + 1); expect(d.update(chat, 20.3, sound)?.who).toBe('juned'); expect(said.length).toBe(4);
    d.update(null, 21, sound); expect(d.update(chat, 22, sound)).toBeNull(); expect(said.length).toBe(4);
  });
});
