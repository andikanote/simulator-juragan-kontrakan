// Kalender permainan: hari ke-1 adalah 01-01-2028, hari Sabtu. Tahun kabisat mengikuti kalender sungguhan.
export const FIRST_YEAR = 2028;
const DAY = 864e5, FIRST = Date.UTC(FIRST_YEAR, 0, 1), dateOf = (day: number) => new Date(FIRST + (Math.floor(day) - 1) * DAY), two = (n: number) => String(n).padStart(2, '0');
const NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
/** Bulan dihitung terus sejak mulai main: Januari tahun kedua adalah bulan 13. */
export const monthOf = (day: number) => { const d = dateOf(day); return (d.getUTCFullYear() - FIRST_YEAR) * 12 + d.getUTCMonth() + 1; };
export const dayOfMonth = (day: number) => dateOf(day).getUTCDate();
/** Tanggal yang sama beberapa bulan kemudian. Dari tanggal 31 ke bulan yang lebih pendek, jatuhnya di hari terakhir bulan itu. */
export function addMonths(day: number, months: number) {
  const d = dateOf(day), y = d.getUTCFullYear(), m = d.getUTCMonth() + months, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return (Date.UTC(y, m, Math.min(d.getUTCDate(), last)) - FIRST) / DAY + 1;
}
export const weekday = (day: number) => NAMES[dateOf(day).getUTCDay()];
export const isWeekend = (day: number) => dateOf(day).getUTCDay() % 6 === 0;
/** Format dd-mm-yyyy. */
export const dateText = (day: number) => { const d = dateOf(day); return `${two(d.getUTCDate())}-${two(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`; };
