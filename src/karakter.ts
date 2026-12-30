import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CREW, PAK_JUNED, TENANTS, makeCharacter, plantFeet, reachHand, type ClipName } from './world/character';
import { lampLit } from './world/doors';
import { EXPRESSIONS, SHAPES, type Expression, type Shape } from './world/face';
import { VIEWS, inspect } from './world/inspect';
import { U } from './world/materials';

// Studio untuk memeriksa semua karakter dari dekat: /karakter.html
const canvas = document.querySelector('canvas')!, panel = document.querySelector('aside')!;
const renderer = new THREE.WebGLRenderer({ canvas });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.35;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#8f979e');
const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 40), orbit = new OrbitControls(cam, canvas);
orbit.enableDamping = true; orbit.minDistance = 0.45; orbit.maxDistance = 14;

// Tiga lampu: utama yang hangat dan berbayangan PCF, pengisi yang sejuk, dan tepi dari belakang.
const light = (color: string, x: number, y: number, z: number) => { const l = new THREE.DirectionalLight(color); l.position.set(x, y, z); scene.add(l, l.target); return l; };
const lights = { utama: light('#ffe3c4', 3.2, 4.6, 4.2), pengisi: light('#c4d8ff', -4.5, 2.2, 3.5), tepi: light('#ffffff', -2.2, 4.2, -5) };
scene.add(new THREE.HemisphereLight('#dfe8f2', '#6d6358', 0.55));
Object.assign(lights.utama.shadow.camera, { left: -4.5, right: 4.5, top: 3.5, bottom: -3.5, near: 0.5, far: 16 });
lights.utama.castShadow = true; lights.utama.shadow.mapSize.set(2048, 2048); lights.utama.shadow.radius = 2.5; lights.utama.shadow.normalBias = 0.015;
const power = { utama: 3.1, pengisi: 0.9, tepi: 2.6 }, key = { arah: 37, tinggi: 41 };
const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8d9297', roughness: 0.95 }));
floor.receiveShadow = true; scene.add(floor);

const looks = [PAK_JUNED, TENANTS.male[0], TENANTS.female[0], TENANTS.male[1], TENANTS.female[1], ...CREW];
const names = ['Pak Juned', 'Penyewa pria 1', 'Penyewa wanita 1', 'Penyewa pria 2', 'Penyewa wanita 2', 'Tukang 1', 'Tukang 2', 'Tukang 3', 'Pengantar'];
const spots: [number, number][] = [[0, 0.5], [-0.95, 0.15], [0.95, 0.15], [-1.9, 0], [1.9, 0], [-1.45, -1.2], [-0.48, -1.35], [0.48, -1.35], [1.45, -1.2]];
const cast = looks.map((l, i) => makeCharacter(l, i === 0));
cast.forEach((p, i) => { lampLit(p, i); scene.add(p.root); });
// Undakan, bidang miring, dan bola untuk menguji IK.
const wood = new THREE.MeshStandardMaterial({ color: '#b26a3c', roughness: 0.8 }), step = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.5).translate(0, 0.08, 0), wood);
const TILT = 0.3, ramp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.02, 1.2).translate(0, -0.01, 0).rotateX(-TILT), wood), goal = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffb340', emissive: '#a05a00' }));
for (const m of [step, ramp, goal]) { m.castShadow = m.receiveShadow = true; m.visible = false; scene.add(m); }
step.position.set(-0.11, 0, 0.55); ramp.position.set(-0.95, 0.18, 0.15);
const bones = cast.map((p) => { const h = new THREE.SkeletonHelper(p.root); h.visible = false; (h.material as THREE.LineBasicMaterial).depthTest = false; scene.add(h); return h; });

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })), bokeh = new BokehPass(scene, cam, { focus: 5, aperture: 0.0016, maxblur: 0.008 });
composer.addPass(new RenderPass(scene, cam)); composer.addPass(bokeh); composer.addPass(new OutputPass()); bokeh.enabled = false;

let clip: ClipName = 'diam', playing = true, ik = false, t = 0, pick = -1;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1), button = (data: string, name: string, on = false) => `<button data-${data} aria-pressed="${on}">${name}</button>`;
const slide = (data: string, name: string, min: number, max: number, v: number, s = 0.01) => `<label>${name}<input type="range" data-${data} min="${min}" max="${max}" step="${s}" value="${v}"></label>`;
panel.innerHTML = `<h1>Studio karakter</h1>
  <label>Karakter<select data-who><option value="-1">Semua</option>${names.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select></label>
  <details open><summary>Tampilan</summary><div class="row">${VIEWS.map((n, i) => button(`view="${i}"`, cap(n), !i)).join('')}${button('bones', 'Tulang')}${button('dof', 'Depth of field')}</div>
    <label>Warna garis<input type="color" data-wire value="#26c4e0"></label>${slide('opacity', 'Opasitas garis', 0.05, 1, 1)}${slide('checker', 'Skala checker', 0.25, 4, 1)}</details>
  <details open><summary>Ekspresi</summary><div class="row">${Object.keys(EXPRESSIONS).map((k) => button(`mood="${k}"`, cap(k))).join('')}</div>
    <label>Kalimat<input type="text" data-text value="Selamat pagi, kamarnya masih kosong."></label><div class="row"><button data-say>Ucapkan</button><button data-clear>Kembalikan wajah</button></div></details>
  <details><summary>Blendshape ARKit</summary>${SHAPES.map((s) => slide(`shape="${s}"`, s, 0, 1, 0)).join('')}</details>
  <details open><summary>Gerakan</summary><div class="row">${[['diam', 'Diam'], ['ekspresi_120', 'Ekspresi'], ['jalan', 'Jalan'], ['lari', 'Lari'], ['bicara', 'Bicara'], ['lihat', 'Lihat'], ['kerja', 'Kerja'], ['aduk', 'Aduk'], ['angkut', 'Angkut'], ['duduk', 'Duduk']].map(([k, n]) => button(`clip="${k}"`, n)).join('')}${button('ik', 'Uji IK')}</div>
    <div class="row"><button data-play>Berhenti</button><output></output></div>${slide('time', 'Frame', 0, 72, 0, 1)}</details>
  <details><summary>Tiga lampu</summary>${(['utama', 'pengisi', 'tepi'] as const).map((k) => slide(`light="${k}"`, `Lampu ${k}`, 0, 6, power[k], 0.05)).join('')}${slide('key="arah"', 'Arah lampu utama', -180, 180, key.arah, 1)}${slide('key="tinggi"', 'Tinggi lampu utama', 5, 85, key.tinggi, 1)}</details>
  <details open><summary>Statistik mesh</summary><table></table></details>`;
const $ = <T extends HTMLElement>(q: string) => panel.querySelector<T>(q)!, slider = $<HTMLInputElement>('[data-time]'), out = $('output'), press = (b: Element, on: boolean) => b.setAttribute('aria-pressed', String(on));
const chosen = () => (pick < 0 ? cast : [cast[pick]]);

function choose(k: ClipName) {
  clip = k; t = 0; slider.max = String(Math.round(cast[0].clips[clip].duration * 24));
  cast.forEach((p) => p.play(k, 0));
  panel.querySelectorAll<HTMLElement>('[data-clip]').forEach((b) => press(b, b.dataset.clip === k));
}
function pause(stop: boolean) { playing = !stop; $('[data-play]').textContent = playing ? 'Berhenti' : 'Putar'; }
function frame() {
  const [x, z] = pick < 0 ? [0, 0] : spots[pick], s = pick < 0 ? 1 : looks[pick].scale ?? 1;
  if (pick < 0) { cam.position.set(0, 1.5, 7.4); orbit.target.set(0, 0.88, 0); } else { cam.position.set(x + 0.35, 1.45 * s, z + 1.7); orbit.target.set(x, 1.36 * s, z); }
  cast.forEach((p, i) => { p.root.visible = pick < 0 || i === pick; });
}
function stats() {
  const r = inspect(chosen().flatMap((p) => p.meshes())), n = (v: number, d = 0) => v.toLocaleString('id-ID', { maximumFractionDigits: d });
  $('table').innerHTML = ([['Segitiga', n(r.triangles)], ['Titik unik', n(r.vertices)], ['Mesh', n(r.meshes)], ['Tulang', n(r.bones)], ['Blendshape wajah', n(r.shapes)], ['Tulang per titik, terbanyak', n(r.influences)], ['Bobot tidak genap 1', n(r.badWeights)], ['Segitiga tanpa luas', n(r.thin)], ['Segitiga bertumpuk', n(r.doubled)], ['Sisi dipakai lebih dari 2', n(r.crowded)], ['Kerapatan texel, 1 = sasaran', n(r.density, 2)], ['Luas dengan UV meregang', `${n(r.stretched, 1)}%`], ['UV berlawanan arah', n(r.flipped)]] as const).map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
}
function lamps() {
  for (const k of ['utama', 'pengisi', 'tepi'] as const) { lights[k].intensity = power[k]; }
  const a = THREE.MathUtils.degToRad(key.arah), h = THREE.MathUtils.degToRad(key.tinggi);
  lights.utama.position.set(Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h)).multiplyScalar(7);
}
panel.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button'), d = b?.dataset;
  if (!b || !d) return;
  if (d.clip) choose(d.clip as ClipName);
  if (d.view) { U.uView.value = +d.view; panel.querySelectorAll('[data-view]').forEach((x) => press(x, x === b)); }
  if (d.mood) { chosen().forEach((p) => p.face.show(d.mood as Expression)); panel.querySelectorAll('[data-mood]').forEach((x) => press(x, x === b)); }
  if ('say' in d) chosen().forEach((p) => p.face.say($<HTMLInputElement>('[data-text]').value));
  if ('clear' in d) { cast.forEach((p) => { p.face.show(''); p.face.hush(); for (const s of SHAPES) delete p.face.manual[s]; }); panel.querySelectorAll<HTMLInputElement>('[data-shape]').forEach((x) => { x.value = '0'; }); panel.querySelectorAll('[data-mood]').forEach((x) => press(x, false)); }
  if ('bones' in d) { const on = !bones[0].visible; bones.forEach((h) => { h.visible = on; }); press(b, on); }
  if ('ik' in d) { ik = step.visible = ramp.visible = goal.visible = !ik; press(b, ik); if (ik) choose('diam'); }
  if ('dof' in d) { bokeh.enabled = !bokeh.enabled; press(b, bokeh.enabled); }
  if ('play' in d) pause(playing);
});
panel.addEventListener('input', (e) => {
  const x = e.target as HTMLInputElement, d = x.dataset, v = +x.value;
  if ('time' in d) { pause(true); seek(v / 24); }
  if (d.shape) chosen().forEach((p) => { p.face.manual[d.shape as Shape] = v; });
  if (d.light) { power[d.light as keyof typeof power] = v; lamps(); }
  if (d.key) { key[d.key as keyof typeof key] = v; lamps(); }
  if ('wire' in d) { const c = new THREE.Color(x.value); U.uWire.value.set(c.r, c.g, c.b, U.uWire.value.w); }
  if ('opacity' in d) U.uWire.value.w = v;
  if ('checker' in d) U.uChecker.value = v;
  if ('who' in d) { pick = v; U.uPick.value = v; frame(); stats(); }
});
/** Geser animasi ke detik tertentu. Wajah tetap berjalan sendiri lewat `dt`. */
function seek(to: number, dt = 0) { cast.forEach((p) => { p.update(to - t); }); t = to; pose(dt); }
function pose(dt: number) {
  cast.forEach((p, i) => {
    p.root.position.set(spots[i][0], 0, spots[i][1]);
    const ground = (z: number, x: number) => (!ik ? 0 : i === 0 && Math.abs(x - step.position.x) < 0.1 && Math.abs(z - step.position.z) < 0.25 ? 0.16 : i === 1 && Math.abs(z - 0.15) < 0.58 ? 0.18 + Math.tan(TILT) * (z - 0.15) : 0);
    if (clip !== 'duduk') { if (ik && i === 1) p.root.position.y = 0.18; plantFeet(p, ground, clip === 'lari' ? 0.12 : 0, clip === 'jalan' || clip === 'angkut' || clip === 'lari' ? 0 : dt); }
    if (ik) { const a = performance.now() / 900, at = new THREE.Vector3(spots[i][0] + 0.26 + Math.sin(a) * 0.12, 1.2 + Math.cos(a * 1.3) * 0.16, spots[i][1] + 0.4); if (i === Math.max(0, pick)) goal.position.copy(at); reachHand(p, 'L', at); }
  });
}
choose(clip); frame(); lamps(); stats();

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(r); renderer.setSize(w, h, false); composer.setPixelRatio(r); composer.setSize(w, h);
  cam.aspect = w / h; cam.fov = cam.aspect < 1 ? 46 : 30; cam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (playing) { const d = cast[0].clips[clip].duration; seek(t + dt, dt); if (t >= d) t -= d; slider.value = String(Math.round(t * 24)); }
  // Saat dijeda badannya diam, tetapi wajahnya tetap hidup.
  else { cast.forEach((p) => p.update(0, dt)); pose(dt); }
  out.textContent = `Frame ${slider.value}`;
  orbit.update(); (bokeh.uniforms as Record<string, THREE.IUniform>).focus.value = cam.position.distanceTo(orbit.target); composer.render();
});
if (import.meta.env.DEV) Object.assign(window, { cast, seek, cam, orbit, panel, U, stop: () => pause(true) });
