import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as sim from '../src/sim/sim';
import { callName, cleanName, markName, withName } from '../src/sim/owner';
import { askingPrice } from '../src/sim/rent';
import { guard } from '../src/world/build';
import { overlaps, pushOut } from '../src/world/player';

describe('nama juragan', () => {
  it('merapikan nama dan menolak yang kosong', () => {
    expect(cleanName('  andika   prananto ')).toBe('Andika Prananto');
    expect(cleanName('Pak Budi')).toBe('Budi');
    expect(cleanName('bu rina')).toBe('Bu Rina');
    expect(cleanName('<img src=x>')).not.toMatch(/[<>="]/);
    for (const x of ['', '   ', 'a', '123', '<>', 'bu a']) expect(cleanName(x)).toBe('');
    expect(cleanName('x'.repeat(60)).length).toBeLessThanOrEqual(18);
  });
  it('dipakai untuk memanggil, termasuk teks simpanan lama', () => {
    expect(withName('Permisi, {juragan}!', 'Andika')).toBe('Permisi, Pak Andika!');
    expect(callName('Bu Rina')).toBe('Bu Rina');
    expect(withName(markName('Permisi, Pak Juned. Sudah, Pak. Lapor Pak RT dan Pak Tarno.'), 'Andika')).toBe('Permisi, Pak Andika. Sudah, Pak Andika. Lapor Pak RT dan Pak Tarno.');
  });
  it('tidak ada lagi nama lama di teks permainan', () => {
    const dir = (d: string) => readdirSync(new URL(d, import.meta.url)).map((f) => new URL(d + f, import.meta.url));
    for (const f of [...dir('../src/sim/'), ...dir('../src/ui/'), ...dir('../src/data/')]) {
      if (f.pathname.endsWith('owner.ts')) continue;
      const code = readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)).join('\n').replace(/'Nama Bapak'/g, '');
      expect(code, f.pathname).not.toMatch(/Pak Juned|\bBapak\b|\bPak[,.!?]/);
    }
  });
});

describe('pantauan sewa', () => {
  const rented = () => {
    const s = sim.newGame(5), d = s.doors[0], tenant = s.applicants[0].tenant;
    d.lease = { tenant, monthly: 700000, furnished: false, tenor: 3, startDay: 1, endDay: 91, renewal: null, arrears: null };
    return { s, d, l: d.lease };
  };
  it('menghitung sisa hari dan tagihan berikutnya', () => {
    const { s, d } = rented();
    s.day = 31; s.hour = 0;
    expect(sim.leaseInfo(s, d)).toMatchObject({ left: 60, paid: 2100000, next: { kind: 'sewa', day: 91, in: 60, amount: askingPrice(d) } });
    expect(sim.leaseInfo(s, d)!.passed).toBeCloseTo(1 / 3);
    expect(sim.leaseInfo(s, s.doors[1])).toBeNull();
  });
  it('mengikuti perpanjangan, tunggakan, dan cicilan', () => {
    const { s, d, l } = rented();
    s.day = 93;
    l.renewal = { tenor: 6, monthly: 750000, expires: 98 };
    expect(sim.leaseInfo(s, d)!.next).toEqual({ kind: 'perpanjang', day: 98, in: 5, amount: 4500000 });
    l.renewal = null;
    l.arrears = { startDay: 91, monthsBilled: 1, debt: 700000, excuse: 0, rapport: 0, evidenceFound: false, lastVisit: 0, lastReminder: 0, letterSent: false, mediated: false, plan: null };
    expect(sim.leaseInfo(s, d)).toMatchObject({ left: 0, next: { kind: 'tunggakan', in: -2, amount: 700000 } });
    l.arrears.plan = { amount: 234000, left: 2, nextDay: 100 };
    expect(sim.leaseInfo(s, d)!.next).toEqual({ kind: 'cicilan', day: 100, in: 7, amount: 234000 });
  });
});

describe('benda padat', () => {
  it('mendorong badan keluar dari semua sisi', () => {
    const post = [guard(0, 0, 0.1, 2.9)];
    for (const [x, z] of [[0.2, 0], [-0.2, 0.5], [0, 1.6], [0.01, 0]]) { const p = { x, z }; pushOut(p, post, 0.35); expect(overlaps(p, post, 0.33)).toBe(false); }
  });
});
