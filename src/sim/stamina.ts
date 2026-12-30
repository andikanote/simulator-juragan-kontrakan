// Tenaga juragan untuk berlari. Hanya hitungan waktu, tidak ikut disimpan.
export interface Stamina { /** 0 habis, 1 penuh. */ left: number; /** Kehabisan napas: belum bisa lari sampai pulih secukupnya. */ tired: boolean }
/** Berapa detik dari penuh sampai habis saat lari, dan dari habis sampai penuh saat jalan atau diam. */
export const RUN_SECONDS = 14, WALK_SECONDS = 24, REST_SECONDS = 9;
/** Setelah habis, baru bisa lari lagi di atas batas ini. */
export const READY = 0.3;

export const newStamina = (): Stamina => ({ left: 1, tired: false });

/** Majukan `dt` detik. Mengembalikan true kalau juragan benar-benar berlari. */
export function tickStamina(s: Stamina, dt: number, moving: boolean, wantsRun: boolean): boolean {
  const run = moving && wantsRun && !s.tired;
  s.left = Math.max(0, Math.min(1, s.left + dt * (run ? -1 / RUN_SECONDS : 1 / (moving ? WALK_SECONDS : REST_SECONDS))));
  if (s.left === 0) s.tired = true;
  else if (s.tired && s.left >= READY) s.tired = false;
  return run;
}
