import * as THREE from 'three';
import type { Builder } from './build';
import { FLAG } from './layout';
import { U, enhance } from './materials';

// Bendera merah putih di tiang. Kainnya dihitung di vertex shader dari angin yang sama dengan daun,
// dan bayangannya memakai rumus yang sama, jadi ikut berkibar.
const LONG = 1.8, HIGH = 1.2, TOP = 6.95;
const CLOTH = `vec3 flagAt(vec2 p) {
  float w = length(uWind.xz), gust = 0.8 + 0.2 * sin(uTime * 0.7) * sin(uTime * 0.31 + 1.0), blow = smoothstep(0.03, 0.42, w * gust);
  // Angin di halaman berbelok karena tembok dan bangunan. Arahnya melintang dari matahari, jadi bentuk kainnya terbaca di bayangan.
  vec2 e = normalize(uWind.xz + vec2(1e-4, 0.0)), dir = vec2(e.x * 0.3153 + e.y * 0.949, e.y * 0.3153 - e.x * 0.949);
  // Saat angin pelan kainnya menggantung, saat kencang mendatar.
  float sag = mix(1.15, 0.13, blow), u = p.x, hold = smoothstep(0.0, 0.3, u) * (0.35 + 0.65 * u), amp = (0.05 + 0.13 * blow) * hold;
  float ph = u * 7.6 - uTime * 6.2 + p.y * 1.1, side = sin(ph) * amp + sin(ph * 1.7 + 1.3 - p.y * 2.4) * amp * 0.38;
  float along = u * ${LONG.toFixed(2)} * cos(sag) * (1.0 - amp * 0.4), drop = -sin(sag) * u * ${LONG.toFixed(2)} * 0.82 - u * (1.0 - u) * (1.0 - p.y) * 0.1 + sin(ph * 0.8 + p.y * 2.0) * 0.03 * u;
  return vec3(dir.x * along - dir.y * side, p.y * ${HIGH.toFixed(2)} + drop, dir.y * along + dir.x * side);
}
void main() {`;

function cloth(): THREE.CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 384; c.height = 256;
  g.fillStyle = '#c3151d'; g.fillRect(0, 0, 384, 128); g.fillStyle = '#f3f0ea'; g.fillRect(0, 128, 384, 128);
  // Benang tenun, jahitan tengah, kelim, dan selongsong tali di sisi tiang.
  for (let i = 0; i < 256; i += 2) { g.fillStyle = `rgba(0,0,0,${0.02 + ((i * 7) % 5) * 0.006})`; g.fillRect(0, i, 384, 1); }
  for (let i = 0; i < 384; i += 2) { g.fillStyle = `rgba(255,255,255,${0.015 + ((i * 11) % 7) * 0.005})`; g.fillRect(i, 0, 1, 256); }
  g.fillStyle = 'rgba(40,0,0,.22)'; g.fillRect(0, 126, 384, 1.5); g.fillRect(0, 7, 384, 1); g.fillRect(376, 0, 1, 256); g.fillStyle = 'rgba(60,50,40,.16)'; g.fillRect(0, 248, 384, 1);
  g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(0, 0, 7, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Tiang, alas bertangga, tali, dan bola emas di puncaknya. */
export function flagPole(b: Builder) {
  const { x, z } = FLAG;
  b.use('concrete').box(x, 0.04, z, 1.3, 0.16, 1.1, '#b9b3a6').box(x, 0.2, z, 0.86, 0.18, 0.74, '#cbc5b8').box(x, 0.38, z, 0.44, 0.26, 0.44, '#d8d3c8').guard(x, z, 1.3, 1.1, 0.6);
  b.use('plain').add(new THREE.CylinderGeometry(0.035, 0.05, TOP - 0.5, 14).translate(x, 0.6 + (TOP - 0.5) / 2, z), '#eceae4').add(new THREE.CylinderGeometry(0.075, 0.085, 0.14, 14).translate(x, 0.71, z), '#8f959a');
  b.add(new THREE.SphereGeometry(0.075, 14, 10).translate(x, TOP + 0.17, z), '#d9a92f').add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12).translate(x, TOP + 0.09, z), '#8f959a');
  b.add(new THREE.CylinderGeometry(0.007, 0.007, TOP - 1.4, 5).translate(x + 0.075, 1.4 + (TOP - 1.4) / 2, z), '#e6e0cf').box(x + 0.07, 1.32, z, 0.1, 0.03, 0.03, '#8f959a').guard(x, z, 0.2, 0.2, TOP);
}

export class Flag {
  readonly mesh: THREE.Mesh;
  constructor(scene: THREE.Scene) {
    const bend = (s: string) => s.replace('void main() {', CLOTH).replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = flagAt(uv);');
    const mat = enhance(new THREE.MeshLambertMaterial({ map: cloth(), side: THREE.DoubleSide }), { leaf: true, key: 'bendera', vertex: (s) => bend(s).replace('#include <beginnormal_vertex>', 'vec3 flagP = flagAt(uv), objectNormal = normalize(cross(flagAt(uv + vec2(0.02, 0.0)) - flagP, flagAt(uv + vec2(0.0, 0.02)) - flagP));') });
    const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uTime: U.uTime, uWind: U.uWind }); sh.vertexShader = bend(sh.vertexShader).replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uWind;'); };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 30, 12), mat);
    Object.assign(this.mesh, { customDepthMaterial: depth, castShadow: true, receiveShadow: true, frustumCulled: false, name: 'bendera' });
    this.mesh.position.set(FLAG.x + 0.05, TOP - HIGH - 0.05, FLAG.z);
    scene.add(this.mesh);
  }
}
