import * as THREE from 'three';
import '@fontsource-variable/baloo-2';
import '@fontsource-variable/plus-jakarta-sans';
import economy from './data/economy.json';
import { load, save } from './save';
import { DESIGNS, PHASES, activeBuild, buildOn, phaseAt, progress } from './sim/build';
import * as sim from './sim/sim';
import type { GameState } from './sim/types';
import { UI } from './ui/ui';
import { Crowd } from './world/crowd';
import { DoorViews } from './world/doors';
import { buildKampung } from './world/kampung';
import { LAMP_2700K, MAX_LAMPS, U, glowMaterial } from './world/materials';
import { Post } from './world/post';
import { PlanarReflection } from './world/reflection';
import { Splash } from './world/splash';
import { Sky } from './world/sky';
import { Weather, type WeatherMode } from './world/weather';
import { HOME, PLOTS, START, STREET, doorSpots, evidenceAt, height, knockAt } from './world/layout';
import { Player, slab } from './world/player';
import { designPhoto, itemPhoto, roomPhoto } from './world/room';
import { Sites } from './world/sites';
import { Visitors, lookOf, portrait, type Label } from './world/visitors';

await document.fonts.load('700 40px "Baloo 2 Variable"').catch(() => []);

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(55, 1, 0.12, 300);
const sky = new Sky(scene);

const kampung = buildKampung(scene);
const doors = new DoorViews(scene);
const crowd = new Crowd(scene);
const player = new Player(scene, canvas, kampung.colliders, height);
const weather = new Weather(scene);
const mirror = new PlanarReflection(-0.03);
const water = new Splash(scene, kampung.ground, kampung.plots);
player.onStep = (...a) => water.foot(...a);
const visitors = new Visitors(scene, kampung.colliders, height);
visitors.onStep = player.onStep;
const sites = new Sites(scene, kampung.mats, kampung.colliders);
sites.onStep = player.onStep;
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
  const lit = [...kampung.lamps, ...doors.lamps, chatLamp].filter((l) => l.w > 0.01).sort((a, b) => d(a) - d(b)).slice(0, MAX_LAMPS);
  U.uLamps.value.forEach((u, i) => { if (lit[i]) u.copy(lit[i]); else u.w = 0; });
  U.uLampCount.value = lit.length;
}
// Gambar yang murah dan dekat dulu, supaya tanah yang mahal hanya dihitung di piksel yang terlihat.
kampung.ground.forEach((m) => { m.renderOrder = 5; });
const lampPower = kampung.lamps.map((l) => l.w);

let state: GameState = sim.newGame();
/** Saat terakhir untuk pembangunan. Tidak pernah mundur walau waktu dipercepat dari sore hari. */
let built = 0;
let fast = false, fastClock = 0, time = 0, frozen = 15.5;
let showFps = localStorage.getItem('juragan-fps') === 'tampil';
let saving: Promise<unknown> = Promise.resolve();
const persist = () => { saving = saving.then(() => save('utama', state)).catch(() => ui.toast('Simpanan gagal ditulis di browser ini.', 'bad')); };
const nearHome = () => player.pos.z > STREET.z1 - 0.5 && Math.abs(player.pos.x - HOME.x) < 7;

const ui = new UI(document.querySelector('#ui')!, {
  state: () => state,
  start(fresh) {
    if (fresh) { state = sim.newGame(); persist(); }
    player.teleport(START.x, START.z, 0.75);
    weather.settle(state.day, state.hour);
    if (fresh) ui.toast('Ketiga pintu masih kosong. Calon penyewa sedang di jalan, santai saja dulu.');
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
  options: () => ({ grafis: choice, cuaca: weather.mode, fps: showFps ? 'tampil' : 'sembunyi' }),
  setOption(key, value) {
    if (key === 'fps') showFps = value === 'tampil';
    else if (key === 'cuaca') weather.mode = value as WeatherMode;
    else setQuality(value as Choice);
    localStorage.setItem(`juragan-${key}`, value);
  },
  fast(on) {
    if (fast && !on) state.hour = 16; // Berhenti sore hari, saat penyewa ada di kamar.
    if (on) frozen = 14;
    fast = on; fastClock = 0;
  },
  travel() {
    ui.close();
    if (ui.panel) return;
    if (nearHome()) player.teleport(-7.6, 9, 1.1);
    else player.teleport(HOME.x, HOME.z - 0.6, Math.PI + 0.35);
  },
  async restoreSafe() {
    state = (await load('aman')) ?? sim.newGame();
    persist();
    ui.toast(`Kembali ke ${sim.dateText(state.day)}.`);
  },
});

function nextDay(): boolean {
  let stop = false;
  for (const e of sim.advanceDay(state)) {
    ui.event(e);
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
  PLOTS.forEach((p, i) => {
    const b = buildOn(state, i);
    if (b?.done) return;
    const cx = THREE.MathUtils.clamp(x, p.x - p.w / 2, p.x + p.w / 2), cz = THREE.MathUtils.clamp(z, p.z - p.d / 2, p.z + p.d / 2);
    consider(cx, cz, 1.7, { text: b ? 'Lihat pembangunan' : 'Bangun kontrakan di sini', go: () => ui.openPlot(i) });
  });
  consider(HOME.x, HOME.z + 0.6, 2.6, { text: 'Masuk rumah', go: () => ui.open({ kind: 'home' }) });
  return best;
}

addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || ui.panel?.kind === 'title') return;
  if (e.code === 'Escape') { if (fast) ui.act('stopfast'); else if (ui.panel) ui.close(); else ui.act('pause'); }
  else if (e.code === 'KeyB') { if (ui.panel?.kind === 'book') ui.close(); else if (!ui.panel) ui.act('book'); }
  else if (e.code === 'KeyM' && (!ui.panel || ui.panel.kind === 'map')) { if (ui.panel) ui.close(); else ui.act('map'); }
  else if (e.code === 'KeyT' && (!ui.panel || ui.panel.kind === 'shop')) { if (ui.panel) ui.close(); else ui.act('shop'); }
  else if (ui.panel) { if (/^Digit[1-9]$/.test(e.code)) ui.pick(+e.code.slice(5)); return; }
  else if (e.code === 'KeyH') ui.act('travel');
  else if (e.code === 'KeyE') target()?.go();
});

// ---------- Lahan bisa diklik ----------
let hover = -1, press = { x: 0, y: 0, t: 0 };
/** Lahan di bawah kursor, kalau tidak terhalang bangunan. */
function plotAt(px: number, py: number): number {
  const d = new THREE.Vector3((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, 0.5).unproject(cam).sub(cam.position).normalize();
  let best = -1, near = 90;
  PLOTS.forEach((p, i) => {
    const b = buildOn(state, i), t = slab(cam.position, d, { x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2, h: b ? (b.design === 'susun' ? 6 : 3) : 0.1 });
    // Papannya juga bisa diklik.
    const sign = b ? -1 : slab(cam.position, d, { x0: p.x - 2.2, x1: p.x + 2.2, z0: p.z - 2.2, z1: p.z + 2.2, h: 1.9 });
    for (const hit of [t, sign]) if (hit > 0 && hit < near) { near = hit; best = i; }
  });
  if (best < 0) return -1;
  const p = PLOTS[best], own = (c: { x0: number; x1: number; z0: number; z1: number }) => c.x0 > p.x - p.w / 2 - 1 && c.x1 < p.x + p.w / 2 + 1 && c.z0 > p.z - p.d / 2 - 1 && c.z1 < p.z + p.d / 2 + 1;
  return kampung.colliders.some((c) => !own(c) && !c.y0 && (hits(c, d) > 0 && hits(c, d) < near)) ? -1 : best;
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
type Level = 'tinggi' | 'sedang' | 'rendah';
type Choice = Level | 'otomatis';
const LEVELS = {
  tinggi: { dpr: 1.25, samples: 4, steps: 14, fog: 0.4, mirror: 0.5 },
  sedang: { dpr: 1, samples: 2, steps: 8, fog: 0.25, mirror: 0.3 },
  rendah: { dpr: 0.8, samples: 0, steps: 0, fog: 0, mirror: 0 },
};
let choice: Choice = 'otomatis', level: Level = 'tinggi', post: Post | null = null, slow = 0;
function setQuality(c: Choice, to: Level = c === 'otomatis' ? 'tinggi' : c) {
  choice = c; level = to; slow = 0;
  post?.dispose();
  const q = LEVELS[level];
  post = q.steps ? new Post(q.samples, q.steps) : null;
  resize();
}
function resize() {
  const q = LEVELS[level];
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.dpr));
  renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  fit(canvas.width, canvas.height);
}
function fit(w: number, h: number) {
  post?.resize(w, h, LEVELS[level].fog);
  mirror.resize(w, h, LEVELS[level].mirror || 0.01);
}
addEventListener('resize', resize);
weather.mode = (localStorage.getItem('juragan-cuaca') as WeatherMode | null) ?? 'otomatis';
setQuality((localStorage.getItem('juragan-grafis') as Choice | null) ?? 'otomatis');

function draw() {
  const wet = U.uWet.value;
  U.uReflectOn.value = post && wet > 0.03 ? 1 : 0;
  cam.updateMatrixWorld();
  pickLamps();
  water.render(renderer);
  if (U.uReflectOn.value) mirror.render(renderer, scene, cam, [...kampung.ground, ...doors.labels, weather.drops]);
  if (!post) { renderer.setRenderTarget(null); renderer.render(scene, cam); return; }
  renderer.setRenderTarget(post.scene);
  renderer.render(scene, cam);
  // Kabut paling tebal saat pagi, senja, dan hujan.
  const h = state.hour, haze = 0.0035 + 0.0065 * Math.exp(-(((h - 6) / 1.4) ** 2)) + 0.0035 * Math.exp(-(((h - 17.6) / 1.8) ** 2)) + weather.rain * 0.0045;
  post.render(renderer, cam, sky.sun, sky.dir, scene.fog!.color, haze);
}

// ---------- Putaran utama ----------
const frames: number[] = [];
let last = performance.now(), fpsText = '', fpsAt = 0;
function frame(now: number) {
  const raw = now - last;
  last = now;
  step(Math.min(0.05, raw / 1000));
  if (raw < 1000) frames.push(raw);
  // Mode otomatis menurunkan kualitas kalau laptop tidak sanggup 30 fps.
  if (choice === 'otomatis' && level !== 'rendah' && document.hasFocus() && raw < 250) {
    slow = Math.max(0, slow + (raw > 36 ? raw : -raw * 1.5));
    if (slow > 3500) setQuality('otomatis', level === 'tinggi' ? 'sedang' : 'rendah');
  }
  if (frames.length > 240) frames.shift();
  if (now - fpsAt > 500 && frames.length) {
    fpsAt = now;
    const sorted = [...frames].sort((a, b) => b - a);
    const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
    fpsText = `${Math.round(1000 / avg)} fps, terendah ${Math.round(1000 / sorted[Math.floor(sorted.length * 0.01)])}, grafis ${level}`;
  }
}

function step(dt: number) {
  time += dt;
  const title = ui.panel?.kind === 'title';
  if (!ui.panel && fast) {
    fastClock += dt;
    if (fastClock >= economy.secondsPerDayFast) {
      fastClock = 0;
      if (nextDay()) { state.hour = 16; fast = false; }
    }
  } else if (!ui.panel) {
    state.hour += (dt * 24) / economy.secondsPerDayExplore;
    if (state.hour >= 24) { state.hour -= 24; nextDay(); }
  }
  const hour = title ? 17.35 : fast ? frozen : state.hour, clock = state.day + (fast ? fastClock / economy.secondsPerDayFast : state.hour / 24);
  const now = built = built - clock < 1 ? Math.max(built, clock) : clock;
  if (!title && !ui.panel) {
    const e = sim.tickBuild(state, now);
    if (e) { ui.event(e); persist(); if (e.kind === 'selesai' && fast) { fast = false; state.hour = 16; } }
  }
  weather.update(dt, title ? 1 : fast ? 0 : state.day, hour, scene.fog!.color);
  if (sites.update(dt, state, now, hour, player.pos, !title && !fast, hover, (x, z, d) => crowd.gapAhead(x, z, d))) renderer.shadowMap.needsUpdate = true;
  crowd.truck = sites.truck.mode === 'jauh' ? null : sites.truck.pos;
  if (sky.update(hour, weather.rain, cam.position)) renderer.shadowMap.needsUpdate = true;
  // Lampu jalan menyala saat gelap atau hujan deras.
  const dark = U.uNight.value, lamps = Math.max(THREE.MathUtils.smoothstep(dark, 0.12, 0.5), weather.rain * 0.7);
  kampung.lamps.forEach((l, i) => { l.w = lampPower[i] * lamps; });
  glowMaterial.color.set('#6b645a').lerp(new THREE.Color(LAMP_2700K).multiplyScalar(14), lamps);
  water.update(dt, player.pos.x, player.pos.z);
  player.update(dt, !ui.panel && !fast);
  crowd.update(dt, hour, player.pos, height, weather.rain, water);
  doors.update(state, dark);
  const chat = chatId();
  if (title || fast) visitors.clear();
  else {
    const said = (performance.now() - ui.spokeAt) / 1000, last = chat ? state.applicants.find((a) => a.id === chat)?.lines.at(-1) : undefined;
    const juned = said < 1.3 && !!chat, tenant = !juned && said < 4.2 && last?.who !== 'juned';
    player.acting = chat ? (juned ? 'bicara' : 'diam') : null;
    visitors.update(dt, state, player.pos, chat, tenant ? 'bicara' : 'diam');
    crowd.others = visitors.bodies.map((b) => b.pos);
  }
  if (title || fast) {
    const a = 0.32 + Math.sin(time * 0.06) * 0.22;
    cam.position.set(Math.sin(a) * 44 - 4, 25, Math.cos(a) * 44 + 2);
    cam.lookAt(title ? -3 : -4, 0, title ? 2 : 6);
  } else if (chat && visitors.body(chat)) {
    const b = visitors.body(chat)!;
    player.faceTo(b.pos.x, b.pos.z, dt);
    player.twoShot(cam, b.pos, dt);
    chatLamp.set((player.pos.x + b.pos.x) / 2 + (cam.position.x - player.pos.x) * 0.35, 2.3, (player.pos.z + b.pos.z) / 2 + (cam.position.z - player.pos.z) * 0.35, 1.9 * dark);
  } else { player.endShot(); chatLamp.w = 0; player.camera(cam, dt); }
  ui.labels(title || fast || ui.panel ? [] : project([...visitors.labels(state, player.pos), ...siteLabel(now)]));
  ui.update({ prompt: target()?.text ?? '', fps: showFps ? fpsText : '', fast, nearHome: nearHome() });
  draw();
}

/** Kemajuan di atas bangunan yang sedang dikerjakan. */
function siteLabel(now: number) {
  const b = activeBuild(state);
  if (!b) return [];
  const p = PLOTS[b.plot], k = progress(b, now);
  return [{ id: -1, name: `${PHASES[phaseAt(k)].name} ${Math.floor(k * 100)}%`, text: '', kind: 'proyek' as const, x: p.x, y: DESIGNS[b.design].floors * 3 + 2, z: p.z }];
}

const saved = await load('utama').catch(() => null);
if (saved) state = saved;
weather.settle(1, 17.35);
ui.open({ kind: 'title', hasSave: !!saved });
renderer.setAnimationLoop(frame);

// Pegangan untuk menguji di browser saat pengembangan, tidak ikut ke versi rilis.
if (import.meta.env.DEV) Object.assign(window, { game: { get state() { return state; }, sim, ui, player, renderer, step, frames, setQuality, fit, U, weather, water, visitors, sites, crowd, doors, doorSpots, plotAt, scene, cam } });
