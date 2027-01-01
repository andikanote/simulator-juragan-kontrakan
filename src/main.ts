import { berikutnya, jadwal, jamText } from './sim/sholat';
import { SHOPS, shopIds, shopOf } from './sim/usaha';
import { Burung } from './world/burung';
import { ownerCar } from './world/garasi';
import { OwnedShops, SHOP_X } from './world/toko';
import * as THREE from 'three';
import economy from './data/economy.json';
import { load, save } from './save';
import { person } from './world/build';
import { isWoman } from './sim/interview';
import { Commute } from './world/commute';
import { Flag } from './world/flag';
import { Dialog, fileOf, speakAt, voiceOf, type Turn } from './world/dialog';
import { Ronda } from './world/ronda';
import { DESIGNS, PHASES, PLOT_INFO, activeBuild, buildOn, phaseAt, progress } from './sim/build';
import * as kontrakin from './sim/kontrakin';
import * as sim from './sim/sim';
import { callName, withName } from './sim/owner';
import type { GameState, Tenant } from './sim/types';
import { UI } from './ui/ui';
import { Crowd, type Busy } from './world/crowd';
import { Life } from './world/life';
import { Inspector } from './world/npc';
import { TOUCH } from './world/people';
import { Beam } from './world/beam';
import { newOrder } from './sim/bakso';
import { DoorViews } from './world/doors';
import { buildKampung } from './world/kampung';
import { LAMP_2700K, MAX_LAMPS, U, glowMaterial } from './world/materials';
import { Post } from './world/post';
import { Lot } from './world/lot';
import { Probe } from './world/probe';
import { PlanarReflection } from './world/reflection';
import { Splash } from './world/splash';
import { Sky } from './world/sky';
import { Vegetation } from './world/vegetation';
import { Weather, type WeatherMode } from './world/weather';
import { HOME, MASJID, PLOTS, START, STREET, at as pointAt, doorSpots, evidenceAt, height, knockAt } from './world/layout';
import { Ambient } from './world/audio';
import { Player, VIEWS, pushOut, slab, type View } from './world/player';
import { designPhoto, itemPhoto, roomPhoto } from './world/room';
import { Governor, ladder } from './world/governor';
import { CREW, TENANTS, makeCharacter } from './world/character';
import { lampLit } from './world/doors';
import { Prepass } from './world/prepass';
import { Shelter } from './world/shelter';
import { Sites } from './world/sites';
import { VIEWS as CHAR_VIEWS } from './world/inspect';
import { OwnerMood } from './world/mood';
import { reveal, step as tahap } from './loading';
import { loadCarts } from './world/cart';
import { loadJuned } from './world/juned';
import { loadHouse } from './world/house';
import { loadMosque } from './world/mosque';
import { Visitors, lookOf, portrait, type Label } from './world/visitors';

const mosque = loadMosque(), house = loadHouse();
await tahap(0.12, 'Menyiapkan huruf');
await document.fonts.load('700 40px "Baloo 2 Variable"').catch(() => []);

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
/** Alat pengembang hanya muncul dengan ?debug di alamatnya. */
const debug = new URLSearchParams(location.search).has('debug');
/** Kas untuk mencoba-coba, lewat ?uang atau ?uang=5000000000 di alamatnya. Tidak ada di versi rilis. */
const purse = import.meta.env.DEV && new URLSearchParams(location.search).has('uang') ? Number(new URLSearchParams(location.search).get('uang')) || 1e9 : 0;
const PICKS = ['semua', 'juragan', 'penyewa', 'tukang', 'warga'], PICK_ID = [-1, 0, 1, 2, 99];
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.25;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(55, 1, 0.12, 300);
const sky = new Sky(scene);

await tahap(0.2, 'Membangun kampung');
const before = new Set(scene.children);
const kampung = buildKampung(scene, await mosque, await house);
/** Bangunan tetap, untuk peta teduh. */
const fixed = scene.children.filter((o) => !before.has(o));
const prepass = new Prepass(scene, fixed, kampung.ground);
await tahap(0.4, 'Menanam pohon');
const plants = new Vegetation(scene, kampung.busy);
kampung.colliders.push(...plants.solids);
const shelter = new Shelter(plants.crowns);
let shelterFor = '-';
/** Rumput di lahan hilang begitu pembangunan dimulai. */
const cleared = (x: number, z: number) => state.builds.some((b) => { const p = PLOTS[b.plot]; return Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2; });
let clearedCount = -1;
const doors = new DoorViews(scene, kampung.colliders);
await tahap(0.5, 'Memanggil warga');
const crowd = new Crowd(scene, (p) => pushOut(p, kampung.colliders, 0.15), (p) => pushOut(p, kampung.colliders, 0.22));
const [juned, carts] = await Promise.all([loadJuned(), loadCarts()]);
crowd.useCarts(scene, carts);
/** Warga dengan kegiatan yang punya tujuan. Titik kosong dibaca dari daftar tabrakan yang sama dengan pemain. */
const life = new Life({
  free: (x, z, r) => !kampung.colliders.some((c) => !c.y0 && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r), push: (p) => pushOut(p, kampung.colliders, 0.2), height, solid: () => kampung.colliders.filter((c) => !c.y0),
  length: (a) => crowd.people.length(a), spout: crowd.people.spout, tips: crowd.people.tips, touch: TOUCH,
}, plants.list);
crowd.live(scene, life);
const inspector = debug ? new Inspector(scene, life, () => player.pos) : null;
const player = new Player(juned, scene, canvas, kampung.colliders, height);
await tahap(0.62, 'Menyiapkan cuaca');
const weather = new Weather(scene);
const mirror = new PlanarReflection(-0.03), probe = new Probe();
const water = new Splash(scene, kampung.ground, kampung.plots, shelter.top);
const ambient = new Ambient();
player.onStep = (...a) => { water.foot(...a); ambient.step(a[5]); };
weather.onThunder = (d) => ambient.thunder(d);
crowd.onShout = (x, z) => ambient.ting(x, z);
crowd.onHorn = (x, z, kind, long) => { if (ui.panel?.kind !== 'title' && !fast) ambient.horn(x, z, kind, long); };
/** Burung di kabel, tiang, dan halaman. Yang di tanah kaget kalau didekati. */
const birds = new Burung(scene, life.world.free, height);
birds.onCall = (x, z, big, loud) => { if (ui.panel?.kind !== 'title' && !fast) ambient.bird(x, z, big, loud); };
ownerCar(scene);
const owned = new OwnedShops(scene);
life.onAzan = (j) => { ambient.adzan(MASJID.x, MASJID.z); ui.toast(`Adzan ${j.name}, ${jamText(j.hour)}. Warga berangkat ke Musala Al-Ikhlas.`); };
const visitors = new Visitors(scene, kampung.colliders, height);
visitors.onStep = (...a) => water.foot(...a);
const sites = new Sites(scene, kampung.mats, kampung.colliders);
sites.onStep = visitors.onStep;
// Yang sudah ditolak masih pamit, jadi penyewanya diingat sampai dia pergi.
const guests = new Map<number, Tenant>();
// Selama juragan mengobrol, calon lain cukup terlihat tulisannya supaya suaranya tidak bertabrakan.
visitors.onSay = (id, text, at) => { const t = guests.get(id); if (t && ui.panel?.kind !== 'visit' && !chatId()) speakAt(t, text, at, ambient); };
const lot = new Lot(scene, kampung.colliders);
const commute = new Commute(scene, kampung.colliders, crowd);
const flag = new Flag(scene), ronda = new Ronda(), dialog = new Dialog();
/** Pendar kecil di kaca senter, dan berkas cahayanya. */
const torch = new THREE.Vector4(0, 0.6, 0, 0), earRight = new THREE.Vector3(), beamAt = new THREE.Vector3(), beamWay = new THREE.Vector3(0, 0, 1), beam = new Beam(scene);
sites.onDoors = () => doors.sync();
sites.onNews = (text) => ui.toast(text);
visitors.onViewed = (id) => {
  const r = sim.finishViewing(state, id);
  if (r) { ui.toast(r.text, r.fits ? 'good' : ''); persist(); }
};
const photos = new Map<string, string>();
const photo = (key: string, make: () => string) => { if (!photos.has(key)) photos.set(key, make()); return photos.get(key)!; };
const chatId = () => (ui.panel?.kind === 'interview' ? ui.panel.id : 0);
/** Posisi label calon penyewa di layar. */
function project(list: Label[]) {
  const v = new THREE.Vector3();
  cam.updateMatrixWorld();
  return list.flatMap((l) => {
    const far = cam.position.distanceTo(v.set(l.x, l.y, l.z));
    v.project(cam);
    return far > 32 || v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05 ? [] : [{ ...l, left: (v.x * 0.5 + 0.5) * innerWidth, top: (0.5 - v.y * 0.5) * innerHeight, far }];
  });
}
/** Cahaya lembut di antara dua orang yang mengobrol, supaya wajahnya terbaca di malam hari. */
const chatLamp = new THREE.Vector4(0, 2.5, 0, 0);
/** Shader hanya menghitung lampu menyala yang terdekat, jadi siang hari tidak ada biayanya. */
function pickLamps() {
  const d = (l: THREE.Vector4) => (l.x - cam.position.x) ** 2 + (l.z - cam.position.z) ** 2;
  const lit = [...kampung.lamps, ...doors.lamps, ...crowd.lamps, chatLamp, torch].filter((l) => l.w > 0.01).sort((a, b) => d(a) - d(b)).slice(0, MAX_LAMPS);
  U.uLamps.value.forEach((u, i) => { if (lit[i]) u.copy(lit[i]); else u.w = 0; });
  U.uLampCount.value = lit.length;
}
// Gambar yang murah dan dekat dulu, supaya tanah yang mahal hanya dihitung di piksel yang terlihat.
kampung.ground.forEach((m) => { m.renderOrder = 5; });
const lampPower = kampung.lamps.map((l) => l.w);

let state: GameState = sim.newGame();
/** Saat terakhir untuk pembangunan. Tidak pernah mundur walau waktu dipercepat dari sore hari. */
let built = 0;
/** Kecepatan jam: berapa detik di permainan yang lewat dalam satu detik sungguhan. Di x1, satu menit permainan lewat tiap dua detik. */
type Pace = keyof typeof economy.clockSpeed;
let clockPace: Pace = (localStorage.getItem('juragan-jam') as Pace | null) ?? 'x1';
if (!(clockPace in economy.clockSpeed)) clockPace = 'x1';
/** Sedang menunggu sampai hari ditambah jam ini, 0 kalau tidak. */
let waiting = 0;
let fast = false, fastClock = 0, time = 0, frozen = 15.5;
/** Jarak paling dekat antar gambar dalam milidetik. Hemat jatuh di 40 fps pada layar 120 Hz dan 30 fps pada 60 Hz, jadi jaraknya selalu rata. */
const LIMITS = { hemat: 25, '60': 1000 / 60, maks: 0 };
type Limit = keyof typeof LIMITS;
let limit: Limit = (localStorage.getItem('juragan-batas') as Limit | null) ?? '60';
if (!(limit in LIMITS)) limit = '60';
let saving: Promise<unknown> = Promise.resolve();
const persist = () => { state.life = life.save(); saving = saving.then(() => save('utama', state)).catch(() => ui.toast('Simpanan gagal ditulis di browser ini.', 'bad')); };
const nearHome = () => player.pos.z > STREET.z1 - 0.5 && Math.abs(player.pos.x - HOME.x) < 7;

const ui = new UI(document.querySelector('#ui')!, {
  state: () => state,
  start(fresh, owner) {
    if (fresh) state = sim.newGame(); else life.restore(state.life);
    if (state.cash < purse) state.cash = purse;
    if (owner) state.owner = owner;
    if (owner || purse) persist();
    kampung.nameHome(callName(state.owner));
    player.teleport(START.x, START.z, 0.75);
    weather.settle(state.day, state.hour);
    if (fresh) ui.toast('Selamat datang, {juragan}! Ketiga pintu masih kosong. Buka handphone (P) dan pasang iklan di Kontrak.in.');
  },
  changed: persist,
  photo(a) {
    const look = lookOf(a);
    return photo(JSON.stringify(look), () => portrait(renderer, look));
  },
  itemPhoto: (id) => photo(`barang ${id}`, () => itemPhoto(renderer, id)),
  roomPhoto: (d) => photo(`kamar ${[...d.facilities].sort()}`, () => roomPhoto(renderer, d)),
  designPhoto: (id, rooms) => photo(`desain ${id} ${rooms}`, () => designPhoto(renderer, kampung.mats, id, rooms)),
  now: () => built,
  tester: import.meta.env.DEV || debug,
  options: () => ({ jam: clockPace, batas: limit, grafis: choice, cuaca: weather.mode, kamera: player.view, suara: ambient.on ? 'nyala' : 'mati', ramai: crowd.busy, karakter: debug ? CHAR_VIEWS[U.uView.value] : '', sorot: PICKS[PICK_ID.indexOf(U.uPick.value)] }),
  setOption(key, value) {
    if (key === 'jam') clockPace = value as Pace;
    else if (key === 'batas') { limit = value as Limit; governor.reset(); localStorage.removeItem(`juragan-beban-${level}`); resize(); }
    else if (key === 'cuaca') weather.mode = value as WeatherMode;
    else if (key === 'kamera') { player.setView(value as View); return; }
    else if (key === 'karakter') { U.uView.value = Math.max(0, CHAR_VIEWS.indexOf(value)); crowd.people.wire(U.uView.value === 1); return; }
    else if (key === 'sorot') { U.uPick.value = PICK_ID[Math.max(0, PICKS.indexOf(value))]; return; }
    else if (key === 'ramai') crowd.busy = value as Busy;
    else if (key === 'suara') ambient.set(value === 'nyala');
    else setQuality(value as Choice);
    localStorage.setItem(`juragan-${key}`, value);
  },
  fast(on) {
    if (fast && !on) state.hour = 16; // Berhenti sore hari, saat penyewa ada di kamar.
    if (on) frozen = 14;
    fast = on; fastClock = 0; endWait();
  },
  wait(until) { waiting = until; },
  eat() { player.stamina.left = 1; player.stamina.tired = false; ambient.ting(player.pos.x, player.pos.z); },
  travel() {
    ui.close();
    if (ui.panel) return;
    if (nearHome()) player.teleport(START.x, 11, 0.75);
    else player.teleport(kampung.door.x, kampung.door.z - 1.2, Math.PI + 0.35);
  },
  async restoreSafe() {
    const { owner } = state;
    state = (await load('aman')) ?? sim.newGame();
    state.owner ||= owner;
    life.restore(state.life);
    persist();
    ui.toast(`Kembali ke ${sim.dateText(state.day)}.`);
  },
});

function endWait() { if (waiting) { waiting = 0; persist(); } }
addEventListener('visibilitychange', () => { if (document.hidden && ui.panel?.kind !== 'title') persist(); });

function nextDay(): boolean {
  let stop = false;
  for (const e of sim.advanceDay(state)) {
    ui.event(e);
    // Saat menunggu, yang menghentikan adalah calon yang benar-benar tiba, bukan kabar bahwa dia akan datang.
    if (e.kind === 'calon' && waiting) continue;
    if ((e.kind === 'pesan' || e.kind === 'pulang') && state.stopOn.calon) stop = true;
    if (e.kind === 'selesai' || (e.kind in state.stopOn && state.stopOn[e.kind as keyof GameState['stopOn']])) stop = true;
    if (e.kind === 'bulan') {
      stop = true;
      if (state.cash >= 0) void save('aman', state).catch(() => {});
      ui.enqueue({ kind: 'report', report: state.reports.at(-1)! });
      if (sim.isBankrupt(state)) ui.enqueue({ kind: 'broke' });
    }
  }
  persist();
  return stop;
}

interface Target { text: string; go: () => void }
function target(): Target | null {
  if (ui.panel || fast) return null;
  const { x, z } = player.pos;
  let best: Target | null = null, bestD = 1.9;
  const consider = (tx: number, tz: number, reach: number, t: Target) => {
    const d = Math.hypot(x - tx, z - tz) / reach * 1.9;
    if (d < bestD) { best = t; bestD = d; }
  };
  for (const d of doorSpots) {
    const door = state.doors.find((x) => x.id === d.id), k = knockAt(d);
    if (!door) continue;
    consider(k.x, k.z, 2.4, { text: door.lease ? `Ketuk pintu ${door.name}${d.y ? ' di lantai atas' : ''}` : `Periksa ${door.name}${d.y ? ' di lantai atas' : ''}`, go: () => ui.open({ kind: 'door', id: d.id, at: true }) });
    const l = door.lease;
    if (l?.arrears && !l.arrears.evidenceFound && sim.daysLate(state, l) >= 31) {
      const e = evidenceAt(d);
      consider(e.x, e.z, 1.5, { text: 'Periksa barang di depan kamar', go: () => { ui.toast(sim.findEvidence(state, d.id)); persist(); } });
    }
  }
  for (const a of state.applicants) {
    const b = visitors.body(a.id);
    if (b && a.stage !== 'lihat') consider(b.pos.x, b.pos.z, 3, { text: `${a.stage === 'bicara' ? 'Lanjut bicara dengan' : 'Ngobrol dengan'} ${a.tenant.name}`, go: () => ui.interview(a.id) });
  }
  for (const s of crowd.sellers) if (s.free) consider(s.x, s.z, 3, { text: `Panggil ${s.name}, tukang bakso`, go: () => ui.open({ kind: 'bakso', order: newOrder(s.id as 0 | 1, state.day + Math.floor(state.hour)) }) });
  PLOTS.forEach((p, i) => {
    const b = buildOn(state, i);
    if (b?.done) return;
    // Selama renovasi lahannya tetap dihuni, jadi yang dibuka dari dekat papannya saja.
    if (b?.from) { const q = pointAt(p, PLOT_INFO[i].rooms * 2 - 1.5, 3.3); consider(q.x, q.z, 1.6, { text: 'Lihat renovasi', go: () => ui.openPlot(i) }); return; }
    const cx = THREE.MathUtils.clamp(x, p.x - p.w / 2, p.x + p.w / 2), cz = THREE.MathUtils.clamp(z, p.z - p.d / 2, p.z + p.d / 2);
    consider(cx, cz, 1.7, { text: b ? 'Lihat pembangunan' : 'Bangun kontrakan di sini', go: () => ui.openPlot(i) });
  });
  consider(MASJID.x, 37.6, 1.6, { text: 'Lihat jadwal salat', go: () => { const next = berikutnya(state.day, state.hour); ui.toast(`${jadwal(state.day).map((j) => `${j.name} ${jamText(j.hour)}`).join(', ')}. Berikutnya ${next.name}.`); } });
  for (const id of shopIds) consider(SHOP_X[id], 36.1, 2, { text: shopOf(state, id) ? `Cek usaha ${SHOPS[id].name}` : `Lihat ${SHOPS[id].name}, dijual`, go: () => ui.open({ kind: 'phone', app: 'usaha' }) });
  consider(kampung.door.x, kampung.door.z, 2.6, { text: 'Masuk rumah', go: () => ui.open({ kind: 'home' }) });
  return best;
}

addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || ui.panel?.kind === 'title') return;
  // Saat dijeda, tombol main yang biasa juga melanjutkan permainan.
  if (ui.panel?.kind === 'pause') { if (/^(Escape|Space|Enter|Key[WASD]|Arrow\w+)$/.test(e.code)) { e.preventDefault(); ui.close(); } return; }
  if (e.code === 'Escape') { if (fast || waiting) ui.act('stopfast'); else if (ui.panel) ui.close(); else ui.act('pause'); }
  else if (e.code === 'KeyI' && inspector) { inspector.toggle(e.shiftKey); }
  // B, M, T, dan P juga berpindah antar aplikasi selama handphone terbuka.
  else if (/^Key[BMTP]$/.test(e.code) && (!ui.panel || (ui.live && ui.panel.kind !== 'door'))) { const app = { KeyB: 'book', KeyM: 'map', KeyT: 'shop', KeyP: 'phone' }[e.code]!; if (ui.panel?.kind === app) ui.close(); else ui.act(app); }
  else if (e.code === 'KeyF') ui.act('full');
  else if (e.code === 'KeyN' && (!ui.panel || ui.panel.kind === 'wait')) { if (ui.panel) ui.close(); else ui.act('wait'); }
  else if (ui.panel) { if (/^Digit[1-9]$/.test(e.code)) ui.pick(+e.code.slice(5)); return; }
  else if (e.code === 'KeyC') { if (!fast) player.setView(VIEWS[(VIEWS.indexOf(player.view) + 1) % VIEWS.length]); }
  else if (e.code === 'KeyH') ui.act('travel');
  else if (e.code === 'KeyX') { const paces = Object.keys(economy.clockSpeed); ui.act('option', `jam:${paces[(paces.indexOf(clockPace) + 1) % paces.length]}`); ui.toast(`Kecepatan waktu ${clockPace}`); }
  else if (e.code === 'KeyE') target()?.go();
});

// ---------- Lahan bisa diklik ----------
let studio = 0;
const mood = new OwnerMood(), doorHand = new THREE.Vector3();
/** Kalimat terakhir yang sudah diucapkan karakter, supaya bibirnya bergerak sekali per kalimat. */
let spoken: Turn | null = null;
let hover = -1, press = { x: 0, y: 0, t: 0 };
/** Lahan di bawah kursor, kalau tidak terhalang bangunan. */
function plotAt(px: number, py: number): number {
  const d = new THREE.Vector3((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, 0.5).unproject(cam).sub(cam.position).normalize();
  let best = -1, near = 90;
  PLOTS.forEach((p, i) => {
    const b = buildOn(state, i), t = slab(cam.position, d, { x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2, h: b ? (DESIGNS[b.design].floors * 3) : 0.1 });
    // Papannya juga bisa diklik.
    const sign = b ? -1 : slab(cam.position, d, { x0: p.x - 2.2, x1: p.x + 2.2, z0: p.z - 2.2, z1: p.z + 2.2, h: 1.9 });
    for (const hit of [t, sign]) if (hit > 0 && hit < near) { near = hit; best = i; }
  });
  if (best < 0) return -1;
  const p = PLOTS[best], own = (c: { x0: number; x1: number; z0: number; z1: number }) => c.x0 > p.x - p.w / 2 - 1 && c.x1 < p.x + p.w / 2 + 1 && c.z0 > p.z - p.d / 2 - 1 && c.z1 < p.z + p.d / 2 + 1;
  return kampung.colliders.some((c) => !own(c) && !c.y0 && !c.body && (hits(c, d) > 0 && hits(c, d) < near)) ? -1 : best;
}
const hits = (c: Parameters<typeof slab>[2], d: THREE.Vector3) => slab(cam.position, d, c);
canvas.addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointermove', (e) => {
  hover = ui.panel || e.buttons ? -1 : plotAt(e.clientX, e.clientY);
  canvas.style.cursor = hover >= 0 ? 'pointer' : '';
});
canvas.addEventListener('pointerleave', () => { hover = -1; });
// Geseran memutar kamera, jadi hanya tekan singkat di tempat yang dihitung sebagai klik.
canvas.addEventListener('pointerup', (e) => {
  if (ui.panel || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 7 || performance.now() - press.t > 500) return;
  const i = plotAt(e.clientX, e.clientY);
  if (i >= 0) { hover = -1; canvas.style.cursor = ''; ui.openPlot(i); }
});

// ---------- Kualitas grafis ----------
type Level = 'ultra' | 'tinggi' | 'sedang' | 'rendah';
type Choice = Level | 'otomatis';
const LEVELS = {
  // probe: jarak antar sisi kubus dalam frame, kelipatan 8. shadow: bayangan jauh digambar tiap sekian frame (genap), 0 berarti hanya saat berubah.
  ultra: { dpr: 1.5, samples: 4, steps: 20, fog: 0.5, mirror: 0.75, ao: 14, probe: 8, shadow: 2, map: 4096, near: 2048, far: 1, detail: 1 },
  tinggi: { dpr: 1.25, samples: 4, steps: 12, fog: 0.35, mirror: 0.5, ao: 8, probe: 8, shadow: 4, map: 2048, near: 1536, far: 0.75, detail: 1 },
  sedang: { dpr: 1, samples: 2, steps: 8, fog: 0.25, mirror: 0.3, ao: 0, probe: 24, shadow: 8, map: 2048, near: 1024, far: 0.5, detail: 0 },
  rendah: { dpr: 0.8, samples: 0, steps: 0, fog: 0, mirror: 0, ao: 0, probe: 0, shadow: 0, map: 1024, near: 1024, far: 0.3, detail: 0 },
};
let tick = 0, mirrorAge = 0;
/** Peta bayangan seluruh kampung perlu digambar ulang di giliran berikutnya. `fresh` berarti sekarang juga, karena petanya baru dibuat. */
let shade = true, fresh = true;
let choice: Choice = 'otomatis', level: Level = 'tinggi', post: Post | null = null;
/** Menjaga fps di semua tingkat grafis, lihat governor.ts. */
const governor = new Governor();
let rungs = ladder(4);
/** Ukuran gambar diganti tepat sebelum menggambar, supaya layar tidak sempat kosong. */
let refit = false;
function setQuality(c: Choice, to: Level = c === 'otomatis' ? 'tinggi' : c) {
  choice = c; level = to;
  post?.dispose();
  const q = LEVELS[level];
  rungs = ladder(q.samples); governor.reset(rungs.length, Number(localStorage.getItem(`juragan-beban-${level}`)) || 0);
  post = new Post(q);
  U.uDetail.value = q.detail;
  for (const [l, size] of [[sky.sun, q.map], [sky.near, q.near]] as const) if (l.shadow.mapSize.x !== size) { l.shadow.mapSize.set(size, size); l.shadow.map?.dispose(); l.shadow.map = null; }
  fresh = true;
  resize();
}
function resize() {
  const q = LEVELS[level];
  // Kanvasnya selalu penuh. Kalau perlu hanya adegannya yang mengecil, lalu ditajamkan lagi ke ukuran layar.
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.dpr));
  renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  fit(canvas.width, canvas.height);
}
function fit(w: number, h: number) {
  const { scale, samples } = rungs[governor.rung];
  w = Math.round(w * scale); h = Math.round(h * scale);
  post?.resize(w, h, LEVELS[level].fog, samples);
  mirror.resize(w, h, LEVELS[level].mirror || 0.01);
  mirrorAge = 0;
}
addEventListener('resize', resize);
weather.mode = (localStorage.getItem('juragan-cuaca') as WeatherMode | null) ?? 'otomatis';
ambient.on = localStorage.getItem('juragan-suara') !== 'mati';
crowd.busy = (localStorage.getItem('juragan-ramai') as Busy | null) ?? 'jam ramai';
setQuality((localStorage.getItem('juragan-grafis') as Choice | null) ?? 'otomatis');

function draw() {
  const q = LEVELS[level], wet = Math.max(U.uWet.value, U.uPool.value);
  if (refit) { refit = false; fit(canvas.width, canvas.height); }
  U.uReflectOn.value = q.mirror && wet > 0.03 ? 1 : 0;
  // Kerja berat dibagi ke empat frame bergiliran, supaya tiap frame bebannya mirip dan fps tidak naik turun:
  // bayangan dekat di frame genap, pantulan di frame ganjil, bayangan jauh dan probe di sisanya.
  const t = ++tick, odd = t % 2 === 1, mirrored = U.uReflectOn.value > 0, probing = q.probe > 0 && t % q.probe === (mirrored ? 2 : 3);
  if (q.shadow && t % q.shadow < 2) shade = true;
  const far = fresh || (shade && !probing && (mirrored ? t % 4 === 0 : odd));
  cam.updateMatrixWorld();
  if (shelterFor !== sites.roofKey) { shelterFor = sites.roofKey; shelter.render(renderer, scene, [...fixed, ...sites.roofs]); }
  pickLamps();
  water.render(renderer);
  plants.update(cam.position, q.far, cleared, clearedCount !== (clearedCount = state.builds.length));
  probe.render(renderer, scene, player.pos, q.probe > 0, probing, [...doors.labels, weather.drops, water.drops, player.figure.root, ...crowd.people.distant]);
  // Pantulan digambar dua frame sekali. Letaknya tetap pas karena matriksnya ikut disimpan sampai gambar berikutnya.
  if (!mirrored) mirrorAge = 0;
  else if (mirrorAge++ === 0 || odd) mirror.render(renderer, scene, cam, [...kampung.ground, ...prepass.ground, ...doors.labels, weather.drops, ...crowd.people.distant]);
  // Bayangan hanya digambar di sini, saat semua benda terlihat. Probe dan pantulan di atas menyembunyikan juragan sebentar, jadi bayangannya dulu ikut hilang sekejap.
  if (fresh || !odd) { sky.focus(ui.panel?.kind === 'title' || fast ? null : player.pos); sky.near.shadow.needsUpdate = true; }
  if (far) { shade = fresh = false; sky.sun.shadow.needsUpdate = true; }
  if (!post) return;
  renderer.setRenderTarget(post.scene);
  renderer.render(scene, cam);
  // Kabut paling tebal saat pagi, senja, dan hujan.
  const h = state.hour, haze = 0.0016 + 0.006 * Math.exp(-(((h - 6) / 1.4) ** 2)) + 0.0016 * Math.exp(-(((h - 17.6) / 1.6) ** 2)) + weather.rain * 0.0045 + weather.cloud * 0.001;
  post.render(renderer, cam, sky.sun, sky.dir, scene.fog!.color, haze);
}

// ---------- Putaran utama ----------
const frames: number[] = [];
let last = performance.now(), fpsAt = 0;
/** Kapan pemain terakhir menggerakkan mouse atau menekan tombol. */
let touched = performance.now();
for (const n of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'focus', 'blur']) addEventListener(n, () => { touched = performance.now(); }, { passive: true, capture: true });
/** Jarak antar gambar saat ini. Lebih jarang saat jendela tidak dipakai atau adegannya tertutup panel, supaya perangkat tidak panas. */
function pace(now: number) {
  const away = now - touched, kind = ui.panel?.kind;
  // Jendela lain sedang dipakai: cukup satu gambar per detik, jam permainan tetap jalan. Menunggu dan mempercepat hari tidak ikut diperlambat.
  if (!document.hasFocus()) return away > 3000 && !fast && !waiting ? 1000 : 50;
  if (away > 60000) return 50;
  if (!kind) return LIMITS[limit];
  return Math.max(LIMITS[limit], kind === 'title' || kind === 'interview' ? 1000 / 30 : 50);
}
/** Sudah menggambar satu kali sejak dijeda. Setelah itu tidak ada yang dihitung sampai dilanjutkan. */
let held = false;
for (const n of ['resize', 'focus', 'visibilitychange']) addEventListener(n, () => { held = false; });
function frame(now: number) {
  const paused = ui.panel?.kind === 'pause';
  ambient.hold(paused);
  if (paused) { if (!held) { held = true; step(0); } last = touched = now; return; }
  held = false;
  // Tombol yang ditahan tidak selalu mengirim kejadian baru, jadi berjalan juga dihitung sedang bermain.
  if (player.moving) touched = now;
  const gap = pace(now);
  // Kelonggaran 4 ms menampung waktu layar yang tidak persis sama.
  if (now - last < gap - 4) return;
  const raw = now - last;
  last = now;
  // Gerakan dibatasi per gambar, tetapi jam ikut waktu sungguhan supaya tidak tertinggal saat gambar tersendat.
  step(Math.min(0.05, raw / 1000), Math.min(2, raw / 1000));
  // Hanya dicatat saat digambar secepat batasnya. Panel dan istirahat sengaja lebih jarang.
  const resting = gap !== LIMITS[limit];
  if (raw < 1000 && !resting) frames.push(raw);
  // Kalau komputer tidak sanggup menjaga batas fps, bebannya dikurangi sedikit demi sedikit dan dikembalikan saat sudah longgar. Mode otomatis juga boleh menurunkan kualitasnya.
  if (!resting && document.hasFocus() && raw < 250 && time > 6) {
    const act = governor.add(raw, limit === 'hemat' ? 1000 / 30 : 1000 / 60);
    if (act === 'habis') { if (choice === 'otomatis' && level !== 'rendah') setQuality('otomatis', level === 'tinggi' ? 'sedang' : 'rendah'); }
    else if (act) { refit = true; localStorage.setItem(`juragan-beban-${level}`, String(governor.rung)); }
  }
  if (frames.length > 240) frames.shift();
  speed.rest = resting;
  if (now - fpsAt > 500 && frames.length && !resting) {
    fpsAt = now;
    const sorted = [...frames].sort((a, b) => b - a);
    const recent = frames.slice(-45), avg = recent.reduce((a, b) => a + b, 0) / recent.length;
    Object.assign(speed, { now: Math.round(1000 / avg), low: Math.round(1000 / sorted[Math.floor(sorted.length * 0.01)]), goal: limit === 'hemat' ? 30 : 60 });
  }
}

/** Angka fps di HUD. */
const speed = { now: 0, low: 0, goal: 30, rest: false };
function step(dt: number, real = dt) {
  time += dt;
  const title = ui.panel?.kind === 'title';
  // Membuka handphone tidak menghentikan waktu. Panel lain, misalnya obrolan dan jeda, tetap menahannya.
  const running = !ui.panel || ui.live;
  if (ui.panel) endWait();
  if (!ui.panel && fast) {
    fastClock += dt;
    if (fastClock >= economy.secondsPerDayFast) {
      fastClock = 0;
      if (nextDay()) { state.hour = 16; fast = false; }
    }
  } else if (running) {
    const left = (waiting - state.day) * 24 - state.hour;
    const { arrived, midnight } = sim.advanceClock(state, waiting ? Math.max(0, Math.min(left, dt / economy.waitSecondsPerHour)) : (real * Math.min(life.jamaah.clockLimit, economy.clockSpeed[clockPace])) / 3600);
    const stop = midnight && nextDay();
    let news = false;
    for (const e of kontrakin.tick(state)) { ui.event(e); news = true; }
    if (news) persist();
    if (waiting && (stop || (news && state.stopOn.calon) || left <= dt / economy.waitSecondsPerHour || (arrived && state.stopOn.calon))) endWait();
  }
  const hour = title ? 17.35 : fast ? frozen : state.hour, clock = state.day + (fast ? fastClock / economy.secondsPerDayFast : state.hour / 24);
  const now = built = built - clock < 1 ? Math.max(built, clock) : clock;
  if (!title && running) {
    const e = sim.tickBuild(state, now);
    if (e) { ui.event(e); persist(); if (e.kind === 'selesai') endWait(); if (e.kind === 'selesai' && fast) { fast = false; state.hour = 16; } }
  }
  weather.update(dt, title ? 1 : fast ? 0 : state.day, hour, scene.fog!.color);
  if (sites.update(dt, state, now, hour, player.pos, !title && !fast, hover, (x, z, d) => crowd.gapAhead(x, z, d))) shade = true;
  // Truk material dan kendaraan penyewa bergantian memakai jalur satu arah.
  sites.hold = commute.trips.some((t) => t.stage === 'kendara'); commute.hold = sites.queued || sites.truck.mode !== 'jauh';
  const tenants = title ? [] : state.doors.filter((d) => d.lease && d.loc === 'melati').map((d) => ({ id: d.id, name: d.lease!.tenant.name, female: isWoman(d.lease!.tenant), type: d.lease!.tenant.type, home: sim.isHome(state, d) }));
  commute.busy = life.busy;
  if (commute.update(dt, tenants, hour, player.pos, [...visitors.bodies.map((b) => b.pos), ...sites.men, ...crowd.walking], !title && !fast)) shade = true;
  crowd.traffic = commute.traffic;
  if (lot.update(dt, [...commute.moving, player.pos, ...visitors.bodies.map((b) => b.pos), ...sites.men, sites.truck.pos, ...crowd.walking])) shade = true;
  crowd.truck = sites.truck.mode === 'jauh' ? null : sites.truck.pos;
  sky.flash.value = weather.flash;
  if (sky.update(hour, weather.rain, weather.cloud, cam.position)) shade = true;
  // Lampu jalan menyala saat gelap atau hujan deras.
  const dark = U.uNight.value, lamps = Math.max(THREE.MathUtils.smoothstep(dark, 0.12, 0.5), weather.rain * 0.7);
  // Tiap lampu menyala di saatnya sendiri, seperti sensor yang tidak sama peka.
  kampung.lamps.forEach((l, i) => { l.w = lampPower[i] * THREE.MathUtils.smoothstep(lamps, (i * 0.37 % 1) * 0.6, (i * 0.37 % 1) * 0.6 + 0.35); });
  glowMaterial.color.set('#6b645a').lerp(new THREE.Color(LAMP_2700K).multiplyScalar(14), lamps);
  water.update(dt, player.pos.x, player.pos.z);
  // Saat mengurus satu pintu dari dekat, tangan kanannya menyentuh daun pintu itu.
  const at = ui.panel?.kind === 'visit' ? ui.panel.visit.doorId : ui.panel?.kind === 'door' && ui.panel.at ? ui.panel.id : 0, spot = at ? doorSpots.find((d) => d.id === at) : undefined;
  player.reach = spot && !spot.y ? doorHand.set(...doorPoint(spot)) : null;
  if (!title) mood.update(state, player.figure, dt);
  // Calon penyewa juga lewat samping gerobak.
  for (const b of visitors.bodies) crowd.shove(b.pos);
  player.movers = [...crowd.solids(player.pos), ...commute.solids(player.pos), ...[...visitors.bodies.map((b) => b.pos), ...sites.men.filter((m) => m.y < 1)].map((p) => person(p.x, p.z))];
  player.update(dt, !ui.panel && !fast);
  crowd.residents = commute.inside; crowd.talking = ui.panel?.kind === 'bakso' ? ui.panel.order.seller : -1;
  crowd.quick = title || fast || !!waiting; crowd.pace = economy.clockSpeed[clockPace] / economy.clockSpeed.x1; if (crowd.quick && ambient.azanOn) ambient.stopAdzan();
  const ibadah = life.jamaah.tahap !== 'sepi' || Math.abs(player.pos.x - MASJID.x) < 3.6 && player.pos.z > 38;
  if (kampung.room?.update(dt, (hour > 3.8 && hour < 21) || ibadah)) shade = true;
  birds.update(dt, hour, weather.rain, player.pos, [...visitors.bodies.map((b) => b.pos), ...crowd.walking]);
  owned.sync(state);
  crowd.update(dt, hour, player.pos, height, weather.rain, water, cam, LEVELS[level].far, title ? 1 : state.day);
  inspector?.update(cam, crowd.people);
  if (weather.rain > 0.02) shelter.move([...crowd.covers(cam.position), ...commute.covers(cam.position)], cam.position);
  const night = crowd.watch();
  // Senter menyala saat gelap. Cahayanya keluar dari kaca senter dan ikut ayunan tangan.
  const on = dark > 0.25 && crowd.beam(beamAt, beamWay);
  U.uTorch.value.set(beamAt.x, beamAt.y, beamAt.z, on ? 5 : 0); U.uTorchWay.value.copy(beamWay); beam.show(on, beamAt, beamWay, cam.position); torch.set(beamAt.x, beamAt.y, beamAt.z, on ? 0.22 : 0);
  life.speaker = ronda.speaker;
  for (const k of life.knocks) for (const t of k.times) ambient.kentong(k.x, k.z, t);
  if (!title && !fast && !ui.panel) ronda.update(dt, night.post, night.patrol, ambient, crowd.greet, state.owner, () => life.strike());
  doors.update(state, dark);
  const chat = chatId();
  if (title || fast) { visitors.clear(); dialog.update(null, 0, ambient); }
  else {
    // Giliran bicara mengikuti lamanya rekaman, dan bibirnya bergerak sekali per kalimat.
    const talk = chat ? state.applicants.find((a) => a.id === chat) : undefined;
    // Menagih memakai obrolan yang sama, dengan nomor minus supaya tidak tertukar dengan calon.
    const visit = ui.panel?.kind === 'visit' ? ui.panel.visit : undefined, debtor = visit && state.doors.find((d) => d.id === visit.doorId)?.lease?.tenant;
    for (const a of state.applicants) guests.set(a.id, a.tenant);
    if (guests.size > 40) for (const id of guests.keys()) if (!visitors.bodies.some((b) => b.id === id)) guests.delete(id);
    // Hanya suara yang sebentar lagi terdengar yang disimpan di memori.
    const near = [...state.applicants.map((a) => a.tenant), ...visitors.bodies.flatMap((b) => guests.get(b.id) ?? []), ...state.doors.flatMap((d) => (d.lease?.arrears ? [d.lease.tenant] : [])), ...(debtor ? [debtor] : [])];
    const files = near.length ? [fileOf('juragan'), ...new Set(near.map((t) => voiceOf(t).file))] : [];
    ambient.load(files); ambient.drop('dialog/', files);
    const turn = dialog.update(talk ? { id: talk.id, lines: talk.lines, voice: voiceOf(talk.tenant) } : visit && debtor ? { id: -visit.doorId, lines: visit.lines, voice: voiceOf(debtor) } : null, performance.now() / 1000, ambient);
    const juned = turn?.who === 'juned', tenant = turn?.who === 'tenant';
    if (turn && turn !== spoken) (juned ? player.figure : visitors.body(chat)?.ch)?.face.say(withName(turn.text, state.owner));
    spoken = turn;
    player.acting = chat || visit ? (juned ? 'bicara' : 'diam') : null;
    visitors.update(dt, state, player.pos, chat, tenant ? 'bicara' : 'diam');
    crowd.others = visitors.bodies.map((b) => b.pos);
  }
  earRight.setFromMatrixColumn(cam.matrixWorld, 0);
  ambient.update(dt, { ear: { x: cam.position.x, z: cam.position.z, rx: earRight.x, rz: earRight.z }, engine: title || fast ? null : commute.nearest(cam.position), hour, rain: weather.rain, wind: weather.wind, night: dark, road: title ? 30 : Math.abs(player.pos.z - 28.5), wet: U.uWet.value });
  const cine = player.view === 'sinematik' && !title && !fast && !ui.panel, talking = !!chat && !title && !fast;
  if (post) { post.dof = THREE.MathUtils.damp(post.dof, cine ? 0.7 : talking ? 0.5 : 0, 3, dt); post.focus = cam.position.distanceTo(player.pos); }
  // Tiga lampu karakter: saat bermain lampu utamanya matahari, saat ngobrol ditambah lampu depan yang lembut.
  studio = THREE.MathUtils.damp(studio, talking || cine ? 1 : 0, 4, dt);
  const day = 1 - dark * 0.82;
  U.uKeyLight.value.set('#ffe2c0').multiplyScalar(studio * (0.5 + 0.35 * day));
  U.uFillLight.value.copy(U.uSkyTop.value).lerp(new THREE.Color('#ffffff'), 0.35).multiplyScalar((0.16 + studio * 0.3) * day);
  U.uRimLight.value.copy(U.uSkyRefl.value).lerp(new THREE.Color(LAMP_2700K), dark * 0.6).multiplyScalar((0.55 + studio * 0.7) * (0.35 + 0.65 * day));
  if (title || fast) {
    if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
    const a = 0.32 + Math.sin(time * 0.06) * 0.22;
    cam.position.set(Math.sin(a) * 44 - 4, 25, Math.cos(a) * 44 + 2);
    cam.lookAt(title ? -3 : -4, 0, title ? 2 : 6);
  } else if (chat && visitors.body(chat)) {
    const b = visitors.body(chat)!;
    player.faceTo(b.pos.x, b.pos.z, dt);
    player.twoShot(cam, b.pos, dt);
    chatLamp.set((player.pos.x + b.pos.x) / 2 + (cam.position.x - player.pos.x) * 0.35, 2.3, (player.pos.z + b.pos.z) / 2 + (cam.position.z - player.pos.z) * 0.35, 1.9 * dark);
  } else { player.endShot(); chatLamp.w = 0; player.camera(cam, dt); }
  if (title || fast) U.uFocus.value.set(0, 300, 0); else U.uFocus.value.set(player.pos.x, player.pos.y + 1, player.pos.z);
  // Calon penyewa yang menempel di kamera juga disembunyikan.
  for (const b of visitors.bodies) b.ch.root.visible = !!chat || Math.hypot(b.pos.x - cam.position.x, b.pos.z - cam.position.z) > 1 || cam.position.y > b.pos.y + 2.4;
  ui.labels(title || fast || ui.panel ? [] : project([...visitors.labels(state, player.pos), ...siteLabel(now), ...greetLabels()]));
  ui.update({ prompt: waiting ? '' : target()?.text ?? '', fps: { ...speed, level }, stamina: player.stamina, fast, wait: waiting, nearHome: nearHome() });
  draw();
}

/** Balon sapaan tetangga dan obrolan ronda, hanya yang cukup dekat untuk didengar. */
function greetLabels() {
  return crowd.greet.shown.flatMap((b) => { const p = b.at(); return Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < 17 ? [{ id: -100 - b.id, name: '', text: b.text, kind: 'sapa' as const, ...p }] : []; });
}
/** Titik di daun pintu setinggi dada, di sisi kanan orang yang menghadapnya. */
function doorPoint(d: (typeof doorSpots)[number]): [number, number, number] { const p = pointAt(d, 0.18, 0.06); return [p.x, height(p.z, p.x) + 1.12, p.z]; }
/** Kemajuan di atas bangunan yang sedang dikerjakan. */
function siteLabel(now: number) {
  const b = activeBuild(state);
  if (!b) return [];
  const p = PLOTS[b.plot], k = progress(b, now);
  return [{ id: -1, name: `${PHASES[phaseAt(k)].name} ${Math.floor(k * 100)}%`, text: '', kind: 'proyek' as const, x: p.x, y: DESIGNS[b.design].floors * 3 + 2, z: p.z }];
}

const saved = await load('utama').catch(() => null);
if (saved) { state = saved; life.restore(state.life); }
weather.settle(1, 17.35);
ui.open({ kind: 'title', hasSave: !!saved });
// Shader dan bayangan disiapkan di balik layar pembuka, supaya menu langsung lancar saat terlihat.
await tahap(0.72, 'Menyalakan lampu');
// Calon dan tukang belum ada di layar, jadi satu contoh ikut disiapkan supaya kedatangan yang pertama tidak tersendat.
const samples = [TENANTS.male[0], CREW[0]].map((look, i) => { const ch = makeCharacter(look), { root } = ch; lampLit(ch, i + 1); root.position.set(0, 0, 8); scene.add(root); return root; });
renderer.setRenderTarget((post as Post | null)?.scene ?? null);
await renderer.compileAsync(scene, cam).catch(() => {});
renderer.setRenderTarget(null);
await tahap(0.86, 'Menata cahaya sore');
for (let i = 0; i < 3; i++) { step(1 / 30); await tahap(0.9 + i * 0.04, 'Menata cahaya sore'); }
for (const root of samples) { scene.remove(root); root.traverse((o: THREE.Object3D) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); }
time = 0;
step(1 / 60);
await tahap(1, 'Siap');
last = performance.now();
renderer.setAnimationLoop(frame);
reveal();

// Pegangan untuk menguji di browser saat pengembangan, tidak ikut ke versi rilis.
if (import.meta.env.DEV) Object.assign(window, { game: { get state() { return state; }, sim, ui, player, renderer, step, frames, setQuality, fit, U, weather, water, visitors, sites, crowd, life, inspector, commute, flag, doors, doorSpots, ambient, plants, sky, birds, kampung, set time(v: number) { time = v; }, plotAt, scene, cam, prepass, governor } });
