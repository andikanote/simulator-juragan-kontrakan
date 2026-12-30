import '@fontsource-variable/baloo-2';
import '@fontsource-variable/plus-jakarta-sans';
import { failed } from './loading';

// Videonya dimulai dulu, baru kode permainan yang berat dimuat. Menyusun dunia menahan halaman, sedangkan video yang sudah jalan tetap bergerak.
const video = document.querySelector<HTMLVideoElement>('#loading video')!;
if (matchMedia('(prefers-reduced-motion: reduce)').matches) video.pause();
else await Promise.race([new Promise((go) => { if (!video.paused && video.readyState > 2) go(0); else video.addEventListener('playing', go, { once: true }); }), new Promise((go) => setTimeout(go, 1500))]);
import('./main').catch((e: unknown) => { console.error(e); failed(); });
