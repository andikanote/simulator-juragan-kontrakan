// Nama pemilik dipilih pemain. Semua teks memakai penanda {juragan}, dan baru diganti saat ditampilkan.
export const NAME_MAX = 18;

/** Rapikan nama yang diketik: tanpa tanda aneh, tanpa "Pak" di depan, huruf awal besar. Kosong kalau tidak layak dipakai. */
export function cleanName(raw: string): string {
  const name = raw.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trim()
    .replace(/^(bapak|pak)\s+(?=\S)/i, '').replace(/^(ibu|bu)\s+(?=\S)/i, 'Bu ')
    .slice(0, NAME_MAX).trim().replace(/(^|[ -])(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase());
  return (name.replace(/^Bu /, '').match(/\p{L}/gu)?.length ?? 0) >= 2 ? name : '';
}
/** Panggilan dari warga dan penyewa. Yang mengetik "Bu Rina" tetap dipanggil Bu Rina. */
export const callName = (owner: string) => (!owner ? 'Juragan' : owner.startsWith('Bu ') ? owner : `Pak ${owner}`);
export const withName = (text: string, owner: string) => text.replaceAll('{juragan}', callName(owner));
/** Teks dari simpanan lama masih menyebut Pak Juned atau Bapak. */
export const markName = (text: string) => text.replace(/Pak Juned|\bBapak\b|\bPak(?=[,.!?”])/g, '{juragan}');
