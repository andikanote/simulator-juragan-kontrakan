import doorData from './data/doors.json';
import { locationIds, makeDoors } from './sim/expansion';
import { OLD_ROW, doorName, oldRow } from './sim/build';
import { cleanName, markName } from './sim/owner';
import type { GameState } from './sim/types';

// "utama" adalah simpanan berjalan, "aman" adalah akhir bulan terakhir dengan kas tidak negatif.
export type Slot = 'utama' | 'aman';

function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('juragan-kontrakan', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('simpanan');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('simpanan', mode);
      const req = run(tx.objectStore('simpanan'));
      tx.oncomplete = () => { resolve(req.result); open.result.close(); };
      tx.onerror = () => reject(tx.error);
    };
  });
}
export const save = (slot: Slot, s: GameState) => store('readwrite', (o) => o.put(JSON.parse(JSON.stringify(s)), slot));
/** Simpanan lama memakai K-01 dan seterusnya. Sekarang nama pintu mengikuti bloknya, juga di catatan dan percakapan. */
export function renamed(s: GameState): GameState {
  const names = new Map(s.doors.filter((d) => /^K-\d+$/.test(d.name)).map((d) => [d.name, d.id < 11 ? `A-0${d.id}` : doorName(Math.floor((d.id - 11) / 10), (d.id - 11) % 10)]));
  return names.size ? JSON.parse(JSON.stringify(s).replace(/\bK-\d+\b/g, (m) => names.get(m) ?? m)) : s;
}
export async function load(slot: Slot): Promise<GameState | null> {
  const old = (await store('readonly', (o) => o.get(slot))) as GameState | undefined;
  if (old?.version !== 1) return null;
  const s = renamed(old);
  // Simpanan lama belum punya data diri calon penyewa. Calon baru akan datang lagi.
  s.applicants = s.applicants.filter((a) => a.tenant.profile && a.lines);
  // Simpanan sebelum ada peta: semua pintu di Kampung Melati.
  for (const d of s.doors) d.loc ??= 'melati';
  // Luas kamar selalu mengikuti data terbaru. Harga sewa yang sedang berjalan tidak berubah.
  const areas = new Map([...doorData, ...locationIds.flatMap(makeDoors)].map((d) => [d.id, d.area]));
  for (const d of s.doors) d.area = areas.get(d.id) ?? d.area;
  // Simpanan sebelum ada toko: "Kasur dan lemari" dulu satu barang, dan penyewanya memakai perabot Pak Juned.
  if (!s.builds) {
    s.builds = [];
    for (const d of s.doors) {
      const had = d.facilities.includes('kasur');
      if (had) d.facilities.push('lemari');
      if (d.lease) { d.lease.furnished = had; d.lease.tenant.own = !had; }
    }
    for (const a of s.applicants) { a.tenant.own = a.id % 2 === 0; Object.assign(a, { tries: 0, deal: null, countered: false, refused: '' }); }
  }
  // Simpanan sebelum ada naik tingkat: deret lama ikut dicatat sebagai bangunan.
  if (!s.builds.some((b) => b.plot === OLD_ROW)) s.builds.unshift(oldRow());
  // Simpanan sebelum pemain bisa memilih nama. Namanya ditanyakan saat dilanjutkan.
  s.owner = cleanName(s.owner ?? '');
  for (const l of [...s.applicants.flatMap((a) => a.lines), ...s.log]) l.text = markName(l.text);
  // Simpanan sebelum ada Kontrak.in.
  s.chats ??= [];
  s.mortgage ??= null;
  for (const l of [s.ledger, ...s.reports]) l.property ??= 0;
  return s;
}
