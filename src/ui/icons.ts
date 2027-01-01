const svg = (d: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  book: svg('<path d="M5 4.5A1.5 1.5 0 0 1 6.500 3H19v15H6.500A1.500 1.500 0 0 0 5 19.500zM5 19.500A1.500 1.500 0 0 0 6.500 21H19M9 7.500h6M9 11h4"/>'),
  home: svg('<path d="m3.500 11 8.500-7 8.500 7M6 9.500V20h12V9.500M10 20v-5.500h4V20"/>'),
  door: svg('<path d="M4 21h16M6.500 21V3.500h11V21M14 12.500v.01"/>'),
  hand: svg('<path d="M8 12.500V5.500a1.500 1.500 0 0 1 3 0V11m0-6.500V4a1.500 1.500 0 0 1 3 0v7m0-5.500a1.500 1.500 0 0 1 3 0V12m0-3a1.500 1.500 0 0 1 3 0v5.500a6.500 6.500 0 0 1-6.500 6.500h-1.200a6.500 6.500 0 0 1-5-2.300L4.200 14.600a1.600 1.600 0 0 1 2.400-2.100L8 14"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M5.600 18.400l2.200-2.200M16.200 7.800l2.200-2.200"/><circle cx="12" cy="12" r="6.200"/>'),
  bolt: svg('<path d="M13 3 6 13.500h5L10 21l7.500-11H12z"/>'),
  back: svg('<path d="m14.500 5-7 7 7 7"/>'),
  next: svg('<path d="m9.500 5 7 7-7 7"/>'),
  close: svg('<path d="m6.500 6.500 11 11M17.500 6.500l-11 11"/>'),
  expand: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  shrink: svg('<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>'),
  eye: svg('<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>'),
  chat: svg('<path d="M4 5.500h16v11h-9L6.500 20v-3.500H4z"/>'),
  check: svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>'),
  lock: svg('<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>'),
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
  // Handphone miring dengan wallpaper senja, deretan kontrakan, dan dock.
  phone: `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><defs><linearGradient id="hp-langit" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#4b4a9c"/><stop offset=".55" stop-color="#e0708a"/><stop offset="1" stop-color="#ffc072"/></linearGradient><clipPath id="hp-layar"><rect x="18" y="5" width="28" height="54" rx="6.500"/></clipPath></defs>
    <g transform="rotate(9 32 32)"><rect x="14.500" y="1.500" width="35" height="61" rx="10" fill="#5d6785"/><rect x="15.500" y="2.500" width="33" height="59" rx="9" fill="#11141d"/>
    <g clip-path="url(#hp-layar)"><path d="M18 5h28v54H18z" fill="url(#hp-langit)"/><circle cx="38" cy="21" r="4.500" fill="#ffe9b0"/><path d="M18 36h4v-7h4v5h4V24h1.500v10H36v-5h5v4h5v12H18z" fill="#9a4f7c"/>
    <path d="M20 39h24v12H20z" fill="#fff3dc"/><path d="m17 40 5-7h20l5 7z" fill="#d9503f"/><path d="M29.500 42.500h5V51h-5z" fill="#8a4a2a"/><path d="M22.500 42.500H27V47h-4.500zM37 42.500h4.500V47H37z" fill="#ffc969"/><path d="M18 50h28v9H18z" fill="#2a2f4d"/>
    <rect x="20.500" y="52" width="4.800" height="4.800" rx="1.500" fill="#2fa873"/><rect x="26.600" y="52" width="4.800" height="4.800" rx="1.500" fill="#7cc4e8"/><rect x="32.700" y="52" width="4.800" height="4.800" rx="1.500" fill="#ffc469"/><rect x="38.800" y="52" width="4.800" height="4.800" rx="1.500" fill="#6f95d6"/></g>
    <rect x="27" y="7" width="10" height="2.800" rx="1.400" fill="#11141d"/><path d="M21 9.500q0-2 2-2" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.400" stroke-linecap="round"/></g></svg>`,
  // Kontrak.in: rumah di dalam pin.
  kontrakin: art(`<rect x="3" y="3" width="42" height="42" rx="11" fill="#1f7a55"/><path d="M24 40c-8-8.500-12.500-13.500-12.500-20a12.500 12.500 0 0 1 25 0c0 6.500-4.500 11.500-12.500 20z" fill="#fffaf0"/><path d="m24 11.500 8 6.700v7.300a1.500 1.500 0 0 1-1.500 1.500h-13a1.500 1.500 0 0 1-1.500-1.500v-7.300z" fill="#ffc469"/><path d="M21.500 27v-5.500h5V27z" fill="#8a5200"/>`),
  // Peta lipat dengan jalan, sungai, dan pin lokasi.
  map: art(`<path d="M5 14.500 17 10v28.500L5 43z" fill="#8fd3a1"/><path d="m17 10 14 4.500V43l-14-4.500z" fill="#c5ebc0"/><path d="M31 14.500 43 10v28.500L31 43z" fill="#8fd3a1"/>
    <path d="M5 33.500c5-3 8-1.500 12-.5s9 4.500 14 2.500 8-4 12-5v5c-4 1-8 3.500-12 5s-10-1.500-14-2.500-7-2-12 .5z" fill="#6db9ea"/>
    <path d="m5 24 12-3.500L31 26l12-5" fill="none" stroke="#fffaf0" stroke-width="2.800"/><path d="M11 12.300v28.500" fill="none" stroke="#fffaf0" stroke-width="2" stroke-dasharray="3 2.500"/>
    <ellipse cx="28" cy="29.500" rx="4.500" ry="1.500" fill="#1d23334d"/><path d="M28 29c-5.500-6.500-9-10.300-9-15a9 9 0 0 1 18 0c0 4.700-3.500 8.500-9 15z" fill="#e8574a"/><path d="M28 5a9 9 0 0 1 0 24c5.500-6.500 9-10.300 9-15a9 9 0 0 0-9-9z" fill="#cf4135"/><circle cx="28" cy="14" r="3.700" fill="#fffaf0"/>`),
};

/** Gambar tiap toko yang bisa dibeli: barang dagangannya, bukan ikon umum. */
export const SHOP_ART: Record<'pulsa' | 'pangkas' | 'fotokopi' | 'bengkel', string> = {
  pulsa: art(`<rect x="13" y="4" width="19" height="35" rx="4.500" fill="#2b2f3d"/><rect x="15" y="8" width="15" height="26" rx="2" fill="#8fd3f0"/><path d="M17.500 29v-3h2.400v3zM21.300 29v-6h2.400v6zM25.100 29v-9h2.400v9z" fill="#1f6d8c"/><rect x="25" y="23" width="18" height="21" rx="3" fill="#ffd05a"/><path d="m35.500 26-6 9.500h4.300l-1.300 6.500 6.300-9.500h-4.500z" fill="#b4571b"/>`),
  pangkas: art(`<rect x="7" y="9" width="11" height="31" rx="3" fill="#fff"/><path d="m7 19 11-7v6L7 25zM7 31l11-7v6L7 37z" fill="#d8473d"/><path d="m7 25 11-7v3L7 28zM7 37l11-7v3L8 39.500z" fill="#3a6fb8"/><rect x="6" y="6" width="13" height="4.500" rx="2" fill="#c9ced6"/><rect x="6" y="38.500" width="13" height="4.500" rx="2" fill="#c9ced6"/><path d="m38 7-9.500 22M27 7l9.500 22" stroke="#7d8794" stroke-width="3.400" stroke-linecap="round"/><circle cx="27" cy="34.500" r="4.800" fill="none" stroke="#d8473d" stroke-width="3"/><circle cx="38" cy="34.500" r="4.800" fill="none" stroke="#d8473d" stroke-width="3"/>`),
  fotokopi: art(`<path d="M15 5h18v13H15z" fill="#fff"/><path d="M18 9h12M18 12.500h9" stroke="#9fb0c6" stroke-width="1.800" stroke-linecap="round"/><rect x="5" y="17" width="38" height="18" rx="4" fill="#4a79b5"/><rect x="5" y="17" width="38" height="6" rx="3" fill="#6d99d1"/><circle cx="37.500" cy="27.500" r="1.800" fill="#8ff0a8"/><path d="M12 28h20v15H12z" fill="#fff8e6"/><path d="M15.500 32.500h13M15.500 36h13M15.500 39.500h8" stroke="#b9a983" stroke-width="1.800" stroke-linecap="round"/>`),
  bengkel: art(`<circle cx="18" cy="30" r="14" fill="#26292f"/><circle cx="18" cy="30" r="8" fill="#b8c0c9"/><circle cx="18" cy="30" r="3" fill="#565d68"/><path d="M18 22.500v5M18 32.500v5M10.500 30h5M20.500 30h5" stroke="#7a838f" stroke-width="2"/><path d="M43.500 9.500a8 8 0 0 1-10.700 9.800L24 30.500a3.300 3.300 0 0 1-5-4.300l10.300-10A8 8 0 0 1 38.500 5l-4 5 3.600 3.600z" fill="#e2703a"/>`),
};
