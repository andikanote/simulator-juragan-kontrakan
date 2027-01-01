import '@fontsource-variable/baloo-2';
import '@fontsource-variable/plus-jakarta-sans';
import { failed } from './loading';

// Gambarnya ditunggu tampil dulu, baru kode permainan yang berat dimuat, karena menyusun dunia menahan halaman.
const cover = new Image(); cover.src = '/loading-senja.jpg';
await Promise.race([cover.decode().catch(() => {}), new Promise((go) => setTimeout(go, 1500))]);
import('./main').catch((e: unknown) => { console.error(e); failed(); });
