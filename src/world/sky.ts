import * as THREE from 'three';
import { U } from './materials';

// jam, puncak langit, kaki langit, matahari, kuat matahari, kuat langit
type Key = [number, string, string, string, number, number];
const KEYS: Key[] = [
  [0, '#0a1022', '#232637', '#8fa6d8', 0.32, 0.42], [4.7, '#10182f', '#3a3644', '#8fa6d8', 0.32, 0.45], [5.6, '#48638f', '#e8b08a', '#ffb27a', 0.7, 0.8], [6.6, '#6f93b8', '#f2d9b8', '#ffd2a0', 2.6, 1.05],
  [8.5, '#5b93c4', '#dfe6e4', '#ffeccf', 4.2, 1.3], [12.5, '#3f82c0', '#c9dbe4', '#fff6ea', 5.2, 1.5], [15, '#5089bd', '#e2dcc8', '#ffe9c6', 4.6, 1.35],
  [16.5, '#4f80b8', '#efd2ab', '#ffca8c', 4.4, 1.15], [17.4, '#4c6ea6', '#f3b886', '#ffa862', 3.7, 1.0], [18.05, '#46588a', '#ee9a6a', '#ff9458', 1.6, 0.9], [18.6, '#2a3c6c', '#8a6f7c', '#93a0d0', 0.4, 0.78], [19.6, '#121c3a', '#343650', '#8fa6d8', 0.32, 0.52], [24, '#0a1022', '#232637', '#8fa6d8', 0.32, 0.42],
];
const tmp = new THREE.Color();

/** Kubah langit, matahari, dan cahaya sekitar menurut jam dan hujan. */
/** Setengah lebar daerah bayangan rapat, dalam meter. */
const NEAR = 7.5;
// Matahari memakai peta bayangan rapat di dekat pemain, lalu beralih halus ke peta yang mencakup seluruh kampung.
{
  const chunk = THREE.ShaderChunk as Record<string, string>, src = chunk.lights_fragment_begin, wide = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]', at = src.indexOf(wide), end = src.indexOf(';', at) + 1;
  const pick = (n: number) => `getShadow( directionalShadowMap[ ${n} ], directionalLightShadows[ ${n} ].shadowMapSize, directionalLightShadows[ ${n} ].shadowIntensity, directionalLightShadows[ ${n} ].shadowBias, directionalLightShadows[ ${n} ].shadowRadius, vDirectionalShadowCoord[ ${n} ] )`;
  const add = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', last = src.indexOf(add, end);
  if (at < 0 || last < 0) console.warn('Potongan shader bayangan berubah, bayangan rapat tidak dipakai.');
  else chunk.lights_fragment_begin = `${src.slice(0, at)}
    #if NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX == 0
    if ( directLight.visible && receiveShadow ) {
      vec2 rim = abs( vDirectionalShadowCoord[ 1 ].xy / vDirectionalShadowCoord[ 1 ].w - 0.5 ) * 2.0; float away = smoothstep( 0.82, 0.98, max( rim.x, rim.y ) );
      directLight.color *= mix( away < 1.0 ? ${pick(1)} : 1.0, away > 0.0 ? ${pick(0)} : 1.0, away );
    }
    #elif NUM_DIR_LIGHT_SHADOWS < 2
    ${src.slice(at, end)}
    #endif${src.slice(end, last)}
    #if NUM_DIR_LIGHT_SHADOWS < 2 || UNROLLED_LOOP_INDEX != 1
    ${add}
    #endif${src.slice(last + add.length)}`;
}

export class Sky {
  readonly top = new THREE.Color(); readonly horizon = new THREE.Color();
  readonly dir = new THREE.Vector3(0, 1, 0);
  readonly sun = new THREE.DirectionalLight('#fff', 3);
  readonly hemi = new THREE.HemisphereLight('#fff', '#8a6a4c', 1);
  readonly dome: THREE.Mesh;
  /** Kilat sesaat saat hujan deras. */
  readonly flash = { value: 0 };
  /** Bayangan rapat di sekitar pemain. Tidak menambah cahaya, hanya peta bayangannya yang dipakai oleh matahari. */
  readonly near = new THREE.DirectionalLight('#fff', 0);
  private drawn = new THREE.Vector3();

  constructor(private scene: THREE.Scene) {
    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048);
    Object.assign(s.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 10, far: 170 });
    s.shadow.radius = 1.6; s.shadow.normalBias = 0.09; s.shadow.bias = -0.0004;
    s.target.position.set(0, 0, 8);
    const n = this.near;
    n.castShadow = true; n.shadow.mapSize.set(1536, 1536);
    Object.assign(n.shadow.camera, { left: -NEAR, right: NEAR, top: NEAR, bottom: -NEAR, near: 1, far: 90 });
    n.shadow.radius = 1.8; n.shadow.normalBias = 0.018; n.shadow.bias = -0.0005; n.target.position.y = -500;
    s.shadow.autoUpdate = n.shadow.autoUpdate = false;
    scene.fog = new THREE.Fog('#fff', 55, 230);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(230, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: this.top }, horizon: { value: this.horizon }, dir: { value: this.dir }, glow: { value: new THREE.Color() }, uTime: U.uTime, uRain: U.uRain, uNight: U.uNight, uCloud: U.uCloud, uFlash: this.flash },
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vDir; uniform vec3 top, horizon, dir, glow; uniform float uTime, uRain, uNight, uCloud, uFlash;
        float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
        void main() {
          vec3 d = normalize(vDir); float y = max(d.y, 0.0);
          vec3 c = mix(horizon, top, pow(smoothstep(-0.02, 0.6, y), 0.55));
          float s = max(dot(d, dir), 0.0);
          c += glow * (pow(s, 6.0) * 0.22 + pow(s, 60.0) * 0.5) * (1.0 - uCloud * 0.85);
          c += glow * smoothstep(0.9992, 0.9996, s) * 9.0 * (1.0 - smoothstep(0.3, 0.8, uCloud)) * step(0.0, d.y);
          vec2 p = d.xz / (y + 0.16) * 1.7 + uTime * 0.012;
          float cl = n(p) * 0.5 + n(p * 2.1 + 4.0) * 0.27 + n(p * 4.3) * 0.15 + n(p * 9.1) * 0.08;
          float cover = smoothstep(0.56 - uCloud * 0.56, 0.84 - uCloud * 0.5, cl) * smoothstep(0.0, 0.2, y);
          // Tepi awan yang menghadap matahari terang, perutnya lebih gelap.
          float edge = n(p * 2.1 + d.xz * 2.0 + dir.xz * 0.35 + 4.0) - n(p * 2.1 + 4.0);
          vec3 lit = mix(horizon * 1.1 + glow * 0.22, mix(top, horizon, 0.45) * 0.82, smoothstep(0.45, 0.95, cl)) * (1.0 - uRain * 0.24) * (1.0 - edge * 0.25);
          c = mix(c, lit, cover * 0.9) + uFlash * vec3(0.5, 0.55, 0.7) * (0.4 + cl);
          c += step(0.9975, h(floor(d.xz / (y + 0.3) * 160.0))) * uNight * (1.0 - cover) * smoothstep(0.1, 0.4, y) * 0.7;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.renderOrder = 8;
    this.dome.frustumCulled = false;
    scene.add(s, s.target, n, n.target, this.hemi, this.dome);
  }

  /** Mengembalikan true kalau bayangan perlu digambar ulang. */
  update(hour: number, rain: number, cloud: number, eye: THREE.Vector3): boolean {
    let i = 0;
    while (i < KEYS.length - 2 && hour >= KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = (hour - a[0]) / (b[0] - a[0]);
    this.top.set(a[1]).lerp(tmp.set(b[1]), t);
    this.horizon.set(a[2]).lerp(tmp.set(b[2]), t);
    // Mendung mengurangi warna langit, hujan deras menggelapkannya.
    const mid = tmp.copy(this.horizon).lerp(this.top, 0.5).clone(), l = mid.r * 0.25 + mid.g * 0.65 + mid.b * 0.1, grey = new THREE.Color(l * 0.95, l * 0.99, l * 1.06).lerp(mid, 0.25).multiplyScalar(0.86 - rain * 0.3);
    this.top.lerp(grey, cloud * 0.85); this.horizon.lerp(grey, cloud * 0.62);
    this.sun.color.set(a[3]).lerp(tmp.set(b[3]), t);
    const power = a[4] + (b[4] - a[4]) * t;
    (this.dome.material as THREE.ShaderMaterial).uniforms.glow.value.copy(this.sun.color).multiplyScalar(Math.min(1, power / 2.4) * (hour > 5.4 && hour < 18.6 ? 1 : 0.12));
    this.sun.color.lerp(tmp.set('#e4e8ee'), cloud * 0.6);
    this.sun.intensity = power * (1 - cloud * 0.78) + this.flash.value * 3;
    // Langit memberi bayangan yang lebih sejuk, dan tanah yang kena matahari memantulkan cahaya hangat ke atas.
    const day01 = Math.min(1, power / 2.4), high = Math.max(0, this.dir.y);
    this.hemi.color.copy(this.top).lerp(this.horizon, 0.3).lerp(tmp.set('#dfe6f2').multiplyScalar(0.3 + 0.7 * day01), 0.42);
    this.hemi.groundColor.copy(this.horizon).multiplyScalar(0.2).add(tmp.copy(this.sun.color).multiply(new THREE.Color('#b59f86')).multiplyScalar(this.sun.intensity * (0.05 + high * 0.1)));
    this.hemi.intensity = (a[5] + (b[5] - a[5]) * t) * (1.6 + cloud * 0.35) * (1 - rain * 0.12) + this.flash.value;
    this.scene.fog!.color.copy(this.horizon).lerp(this.top, 0.3);
    U.uSkyRefl.value.copy(this.horizon).lerp(this.top, 0.25); U.uSkyTop.value.copy(this.top); U.uGround.value.copy(this.hemi.groundColor).multiplyScalar(0.8);
    U.uNight.value = 1 - THREE.MathUtils.smoothstep(hour, 5, 6.4) * (1 - THREE.MathUtils.smoothstep(hour, 17.3, 18.9));
    this.dome.position.set(eye.x, 0, eye.z);
    // Pagi dari kanan depan, sore terbenam di belakang deret pintu.
    const day = hour > 5.5 && hour < 18.6 ? (hour - 5.5) / 13.1 : 0.4;
    const ang = Math.PI * (0.06 + day * 0.87);
    this.dir.set(Math.cos(ang), Math.sin(ang) * 0.95 + 0.06, 0.62 - day * 1.05).normalize();
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, 85);
    this.sun.updateMatrixWorld();
    // Mataharinya bergerak halus tiap gambar. Peta yang jauh cukup digambar ulang setelah bergeser sedikit.
    if (this.dir.distanceToSquared(this.drawn) < 1e-5) return false;
    this.drawn.copy(this.dir);
    return true;
  }

  /** Letakkan bayangan rapat di sekitar satu titik, digeser per piksel supaya tepinya tidak bergetar. `null` berarti tidak dipakai. */
  focus(at: { x: number; y: number; z: number } | null) {
    const { near, dir } = this, to = near.target.position;
    if (!at) to.set(0, -500, 0);
    else {
      const x = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), y = dir.clone().cross(x), step = (NEAR * 2) / near.shadow.mapSize.x, snap = (v: number) => Math.round(v / step) * step;
      to.set(at.x, at.y, at.z);
      const a = to.dot(x), b = to.dot(y);
      to.addScaledVector(x, snap(a) - a).addScaledVector(y, snap(b) - b);
    }
    near.position.copy(to).addScaledVector(dir, 45);
    near.updateMatrixWorld(); near.target.updateMatrixWorld();
  }
}
