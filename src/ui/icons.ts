const svg = (d: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  book: svg('<path d="M5 4.5A1.5 1.5 0 0 1 6.500 3H19v15H6.500A1.500 1.500 0 0 0 5 19.500zM5 19.500A1.500 1.500 0 0 0 6.500 21H19M9 7.500h6M9 11h4"/>'),
  home: svg('<path d="m3.500 11 8.500-7 8.500 7M6 9.500V20h12V9.500M10 20v-5.500h4V20"/>'),
  door: svg('<path d="M4 21h16M6.500 21V3.500h11V21M14 12.500v.01"/>'),
  hand: svg('<path d="M8 12.500V5.500a1.500 1.500 0 0 1 3 0V11m0-6.500V4a1.500 1.500 0 0 1 3 0v7m0-5.500a1.500 1.500 0 0 1 3 0V12m0-3a1.500 1.500 0 0 1 3 0v5.500a6.500 6.500 0 0 1-6.500 6.500h-1.200a6.500 6.500 0 0 1-5-2.300L4.200 14.600a1.600 1.600 0 0 1 2.400-2.100L8 14"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M5.600 18.400l2.200-2.200M16.200 7.800l2.200-2.200"/><circle cx="12" cy="12" r="6.200"/>'),
  bolt: svg('<path d="M13 3 6 13.500h5L10 21l7.500-11H12z"/>'),
  back: svg('<path d="m14.500 5-7 7 7 7"/>'),
  play: svg('<path d="M8 5.500v13l10.500-6.500z" fill="currentColor"/>'),
  pause: svg('<path d="M9 6v12M15 6v12"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.500 2"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M5.600 18.400l1.100-1.100M17.300 6.700l1.100-1.100"/>'),
  moon: svg('<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>'),
  star: svg('<path d="m12 4 2.400 5 5.600.700-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z"/>'),
};

const art = (d: string) => `<svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">${d}</svg>`;
/** Ikon bergambar untuk tombol besar di kanan bawah. */
export const ART = {
  // Warung dengan tenda belang, etalase, dan pintu.
  shop: art(`<path d="M8 21h32v18.500a2.500 2.500 0 0 1-2.500 2.500h-27A2.500 2.500 0 0 1 8 39.500z" fill="#fff3dc"/><path d="M8 21h32v4.500H8z" fill="#d9bd8f"/>
    <rect x="12" y="27" width="12.500" height="9" rx="1.500" fill="#7cc4e8"/><path d="m14 34 4.500-6h3L17 34z" fill="#c9ebfa"/><rect x="11" y="36" width="14.500" height="2.600" rx="1.300" fill="#a9713d"/>
    <path d="M28.500 28.500A1.500 1.500 0 0 1 30 27h5a1.500 1.500 0 0 1 1.500 1.500V42h-8z" fill="#a9562f"/><circle cx="34.300" cy="35.300" r="1" fill="#ffd286"/>
    <path d="M9.500 7h29L43 18H5z" fill="#fffaf0"/><path d="M9.500 7h5.800L12.600 18H5zM21.100 7h5.800l1.300 11h-8.400zM32.700 7h5.800L43 18h-7.600z" fill="#e8574a"/>
    <path d="M5 18h7.600v2.700a3.800 3.800 0 0 1-7.600 0zM19.800 18h8.400v2.700a4.200 4.200 0 0 1-8.400 0zM35.400 18H43v2.700a3.800 3.800 0 0 1-7.600 0z" fill="#cf4135"/>
    <path d="M12.600 18h7.200v2.700a3.600 3.600 0 0 1-7.200 0zM28.200 18h7.200v2.700a3.600 3.600 0 0 1-7.200 0z" fill="#ecdcc0"/>`),
  // Handphone dengan layar menyala.
  phone: art(`<rect x="12" y="3" width="24" height="42" rx="5" fill="#2b3349"/><rect x="14" y="6.500" width="20" height="35" rx="2.500" fill="#7cc4e8"/><path d="M14 25 34 13v26a2.500 2.500 0 0 1-2.500 2.500h-15A2.500 2.500 0 0 1 14 39z" fill="#5fb0da"/>
    <path d="m24 14 8 6.800V30a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 16 30v-9.200z" fill="#fffaf0"/><path d="M14.500 21.500 24 13l9.500 8.500" fill="none" stroke="#e8574a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M21.500 31.500v-6h5v6z" fill="#a9562f"/><rect x="20" y="36" width="8" height="2.400" rx="1.200" fill="#fffaf0"/>`),
  // Kontrak.in: rumah di dalam pin.
  kontrakin: art(`<rect x="3" y="3" width="42" height="42" rx="11" fill="#1f7a55"/><path d="M24 40c-8-8.500-12.500-13.500-12.500-20a12.500 12.500 0 0 1 25 0c0 6.500-4.500 11.500-12.500 20z" fill="#fffaf0"/><path d="m24 11.500 8 6.700v7.300a1.500 1.500 0 0 1-1.500 1.500h-13a1.500 1.500 0 0 1-1.500-1.500v-7.300z" fill="#ffc469"/><path d="M21.500 27v-5.500h5V27z" fill="#8a5200"/>`),
  // Peta lipat dengan jalan, sungai, dan pin lokasi.
  map: art(`<path d="M5 14.500 17 10v28.500L5 43z" fill="#8fd3a1"/><path d="m17 10 14 4.500V43l-14-4.500z" fill="#c5ebc0"/><path d="M31 14.500 43 10v28.500L31 43z" fill="#8fd3a1"/>
    <path d="M5 33.500c5-3 8-1.500 12-.5s9 4.500 14 2.500 8-4 12-5v5c-4 1-8 3.500-12 5s-10-1.500-14-2.500-7-2-12 .5z" fill="#6db9ea"/>
    <path d="m5 24 12-3.500L31 26l12-5" fill="none" stroke="#fffaf0" stroke-width="2.800"/><path d="M11 12.300v28.500" fill="none" stroke="#fffaf0" stroke-width="2" stroke-dasharray="3 2.500"/>
    <ellipse cx="28" cy="29.500" rx="4.500" ry="1.500" fill="#1d23334d"/><path d="M28 29c-5.500-6.500-9-10.300-9-15a9 9 0 0 1 18 0c0 4.700-3.500 8.500-9 15z" fill="#e8574a"/><path d="M28 5a9 9 0 0 1 0 24c5.500-6.500 9-10.300 9-15a9 9 0 0 0-9-9z" fill="#cf4135"/><circle cx="28" cy="14" r="3.700" fill="#fffaf0"/>`),
};
