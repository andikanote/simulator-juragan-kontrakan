import * as THREE from 'three';
import { U } from './materials';

// jam, puncak langit, kaki langit, matahari, kuat matahari, kuat langit
type Key = [number, string, string, string, number, number];
const KEYS: Key[] = [
  [0, '#0d1530', '#2d2c44', '#7f97d6', 0.4, 0.58], [4.6, '#141d3d', '#4a3a4c', '#7f97d6', 0.4, 0.6], [6, '#5d7fae', '#ffa45c', '#ff9a4d', 2.4, 0.95],
  [8, '#5c9ccf', '#f6d3a4', '#ffdca8', 3.6, 1.35], [12.5, '#4a90cc', '#cfe0e6', '#fff0d8', 4, 1.6], [15, '#5a8fc0', '#ffd092', '#ffd298', 3.7, 1.35],
  [16.6, '#6484b8', '#ffb468', '#ffae66', 3.4, 1.25], [17.9, '#54568c', '#ff8a45', '#ff8440', 2.5, 1.05], [18.8, '#262f5e', '#8a5560', '#8d90cc', 0.45, 0.75], [20, '#121b3e', '#3a3550', '#7f97d6', 0.4, 0.62], [24, '#0d1530', '#2d2c44', '#7f97d6', 0.4, 0.58],
];
const tmp = new THREE.Color();

/** Kubah langit, matahari, dan cahaya sekitar menurut jam dan hujan. */
export class Sky {
  readonly top = new THREE.Color(); readonly horizon = new THREE.Color();
  readonly dir = new THREE.Vector3(0, 1, 0);
  readonly sun = new THREE.DirectionalLight('#fff', 3);
  readonly hemi = new THREE.HemisphereLight('#fff', '#8a6a4c', 1);
  readonly dome: THREE.Mesh;
  private shadowHour = -9;

  constructor(private scene: THREE.Scene) {
    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048);
    Object.assign(s.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 10, far: 170 });
    s.shadow.normalBias = 0.09; s.shadow.bias = -0.0004;
    s.target.position.set(0, 0, 8);
    scene.fog = new THREE.Fog('#fff', 45, 190);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(230, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: this.top }, horizon: { value: this.horizon }, dir: { value: this.dir }, glow: { value: new THREE.Color() }, uTime: U.uTime, uRain: U.uRain, uNight: U.uNight },
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vDir; uniform vec3 top, horizon, dir, glow; uniform float uTime, uRain, uNight;
        float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
        void main() {
          vec3 d = normalize(vDir); float y = max(d.y, 0.0);
          vec3 c = mix(horizon, top, pow(smoothstep(0.0, 0.75, y), 0.62));
          float s = max(dot(d, dir), 0.0);
          c += glow * (pow(s, 6.0) * 0.22 + pow(s, 60.0) * 0.5) * (1.0 - uRain * 0.6);
          c += glow * smoothstep(0.9992, 0.9996, s) * 9.0 * (1.0 - uRain) * step(0.0, d.y);
          vec2 p = d.xz / (y + 0.16) * 1.7 + uTime * 0.012;
          float cl = n(p) * 0.5 + n(p * 2.1 + 4.0) * 0.27 + n(p * 4.3) * 0.15 + n(p * 9.1) * 0.08;
          float cover = smoothstep(0.52 - uRain * 0.3, 0.8 - uRain * 0.2, cl) * smoothstep(0.02, 0.2, y);
          vec3 lit = mix(horizon * 1.12 + glow * 0.16, top * 0.75, smoothstep(0.5, 0.95, cl)) * (1.0 - uRain * 0.22);
          c = mix(c, lit, cover * 0.85);
          c += step(0.9975, h(floor(d.xz / (y + 0.3) * 160.0))) * uNight * (1.0 - cover) * smoothstep(0.1, 0.4, y) * 0.7;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.renderOrder = 8;
    this.dome.frustumCulled = false;
    scene.add(s, s.target, this.hemi, this.dome);
  }

  /** Mengembalikan true kalau bayangan perlu digambar ulang. */
  update(hour: number, rain: number, eye: THREE.Vector3): boolean {
    let i = 0;
    while (i < KEYS.length - 2 && hour >= KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = (hour - a[0]) / (b[0] - a[0]);
    this.top.set(a[1]).lerp(tmp.set(b[1]), t);
    this.horizon.set(a[2]).lerp(tmp.set(b[2]), t);
    // Saat hujan langit meredup, tapi jingganya tetap terasa.
    const grey = tmp.copy(this.horizon).lerp(this.top, 0.55).multiplyScalar(0.72).clone();
    this.top.lerp(grey, rain * 0.62); this.horizon.lerp(grey, rain * 0.28);
    this.sun.color.set(a[3]).lerp(tmp.set(b[3]), t);
    const power = a[4] + (b[4] - a[4]) * t;
    (this.dome.material as THREE.ShaderMaterial).uniforms.glow.value.copy(this.sun.color).multiplyScalar(Math.min(1, power / 2.4) * (hour > 5.4 && hour < 18.6 ? 1 : 0.12));
    this.sun.intensity = power * (1 - rain * 0.55);
    this.hemi.color.copy(this.top).lerp(this.horizon, 0.4).lerp(tmp.set('#e8e4ee').multiplyScalar(0.35 + 0.65 * Math.min(1, power / 2.4)), 0.45);
    this.hemi.groundColor.copy(this.horizon).multiplyScalar(0.42);
    this.hemi.intensity = (a[5] + (b[5] - a[5]) * t) * 1.75;
    this.scene.fog!.color.copy(this.horizon).lerp(this.top, 0.25);
    U.uSkyRefl.value.copy(this.horizon).lerp(this.top, 0.35);
    U.uNight.value = 1 - THREE.MathUtils.smoothstep(hour, 5, 6.4) * (1 - THREE.MathUtils.smoothstep(hour, 16.9, 18.4) * 1) ;
    this.dome.position.set(eye.x, 0, eye.z);
    if (Math.abs(hour - this.shadowHour) < 0.1) return false;
    this.shadowHour = hour;
    // Pagi dari kanan depan, sore terbenam di belakang deret pintu.
    const day = hour > 5.5 && hour < 18.6 ? (hour - 5.5) / 13.1 : 0.4;
    const ang = Math.PI * (0.06 + day * 0.87);
    this.dir.set(Math.cos(ang), Math.sin(ang) * 0.95 + 0.06, 0.62 - day * 1.05).normalize();
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, 85);
    this.sun.updateMatrixWorld();
    return true;
  }
}
