import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PAK_JUNED, TENANTS, makeCharacter, type ClipName } from './world/character';

// Halaman untuk melihat karakter dari dekat: /karakter.html
const canvas = document.querySelector('canvas')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const scene = new THREE.Scene();
scene.background = new THREE.Color('#efece4');
scene.add(new THREE.HemisphereLight('#ffffff', '#b9a98c', 1.7));
const sun = new THREE.DirectionalLight('#fff1dc', 2.2);
sun.position.set(2, 4, 4);
scene.add(sun);
const cam = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
cam.position.set(0, 1.35, 5.4);
const orbit = new OrbitControls(cam, canvas);
orbit.target.set(0, 0.95, 0);

const cast = [makeCharacter(PAK_JUNED, true), ...[TENANTS.male[0], TENANTS.female[0], TENANTS.male[1], TENANTS.female[1]].map((l) => makeCharacter(l))];
[0, -0.95, 0.95, -1.85, 1.85].forEach((x, i) => { cast[i].root.position.set(x, 0, x ? -0.35 : 0); scene.add(cast[i].root); });
const bones = new THREE.SkeletonHelper(cast[0].root);
bones.visible = false;
(bones.material as THREE.LineBasicMaterial).depthTest = false;
scene.add(bones);

const nav = document.querySelector('nav')!;
let clip: ClipName = 'ekspresi_120', playing = true, t = 0;
nav.innerHTML = `${[['ekspresi_120', 'Ekspresi'], ['diam', 'Diam'], ['jalan', 'Jalan'], ['lari', 'Lari'], ['bicara', 'Bicara'], ['lihat', 'Lihat'], ['kerja', 'Kerja'], ['aduk', 'Aduk'], ['angkut', 'Angkut'], ['duduk', 'Duduk']].map(([k, n]) => `<button data-clip="${k}">${n}</button>`).join('')}<button data-bones>Tulang</button><button data-play>Berhenti</button><input type="range" min="0" step="1" aria-label="Frame"><output></output>`;
const slider = nav.querySelector('input')!, out = nav.querySelector('output')!;
const frames = () => Math.round(cast[0].clips[clip].duration * 24);
function choose(k: ClipName) {
  clip = k; t = 0; slider.max = String(frames());
  cast.forEach((p) => p.play(k, 0));
  nav.querySelectorAll<HTMLElement>('[data-clip]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.clip === k)));
}
nav.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (b.dataset.clip) choose(b.dataset.clip as ClipName);
  if ('bones' in b.dataset) { bones.visible = !bones.visible; b.setAttribute('aria-pressed', String(bones.visible)); }
  if ('play' in b.dataset) { playing = !playing; b.textContent = playing ? 'Berhenti' : 'Putar'; }
});
slider.addEventListener('input', () => { playing = false; nav.querySelector('[data-play]')!.textContent = 'Putar'; seek(+slider.value / 24); });
function seek(to: number) { cast.forEach((p) => p.update(to - t)); t = to; }
choose(clip);

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (playing) { const d = cast[0].clips[clip].duration; seek(t + dt); if (t >= d) t -= d; }
  slider.value = String(Math.round(t * 24)); out.textContent = `Frame ${slider.value}`;
  orbit.update(); renderer.render(scene, cam);
});
if (import.meta.env.DEV) Object.assign(window, { cast, seek, cam, orbit, stop: () => { playing = false; } });
