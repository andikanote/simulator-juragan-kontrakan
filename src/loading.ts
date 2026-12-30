/** Layar pembuka di index.html: gambar sampul dan garis kemajuan. Tampil sebelum kode permainan selesai diunduh. */
const el = document.querySelector<HTMLElement>('#loading')!, bar = el.querySelector<HTMLElement>('.bar i')!, text = el.querySelector<HTMLElement>('.what')!;

/** Tulis kemajuan, lalu beri browser kesempatan menggambar sebelum pekerjaan berat berikutnya. */
export async function step(done: number, what: string) {
  bar.style.transform = `scaleX(${done})`; el.querySelector('.bar')!.setAttribute('aria-valuenow', String(Math.round(done * 100))); text.textContent = what;
  if (import.meta.env.DEV) performance.mark(`muat ${what}`);
  await new Promise<void>((go) => { const c = new MessageChannel(); c.port1.onmessage = () => go(); setTimeout(() => c.port2.postMessage(0), 24); });
}
/** Gambar memudar dan permainan yang sudah siap di belakangnya terlihat. */
export function reveal() {
  if (el.classList.contains('done')) return;
  el.classList.add('done');
  setTimeout(() => el.remove(), 900);
}
export function failed() {
  text.textContent = 'Permainan gagal dimuat. Periksa koneksi, lalu coba lagi.';
  const b = document.createElement('button'); b.textContent = 'Muat ulang'; b.onclick = () => location.reload(); text.after(b);
  el.querySelector('.bar')!.remove();
}
