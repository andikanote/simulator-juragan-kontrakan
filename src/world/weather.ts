import * as THREE from 'three';
import { MAX_COVERS, ROOF_TOP, U } from './materials';

export type WeatherMode = 'otomatis' | 'cerah' | 'berawan' | 'gerimis' | 'hujan';
/** Awan, hujan, dan angin yang dituju tiap cuaca. */
const STATES: Record<Exclude<WeatherMode, 'otomatis'>, [number, number, number]> = { cerah: [0.12, 0, 0.3], berawan: [0.72, 0, 0.5], gerimis: [0.86, 0.36, 0.55], hujan: [1, 1, 1] };
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** Hujan sore, sekitar dua dari lima hari. Hari pertama selalu hujan supaya langsung terlihat. */
export function rainAt(day: number, hour: number): number {
  if (day !== 1 && hash(day) > 0.42) return 0;
  const start = day === 1 ? 16.4 : 13.5 + hash(day + 31) * 5, length = 3.5 + hash(day + 57) * 2.5;
  return THREE.MathUtils.smoothstep(hour, start, start + 0.6) * (1 - THREE.MathUtils.smoothstep(hour, start + length - 0.7, start + length));
}

/** Awan mendahului hujan dan bertahan sebentar sesudahnya. Sebagian hari hanya mendung atau gerimis. */
export function skyAt(day: number, hour: number): { cloud: number; rain: number } {
  const strength = day === 1 ? 1 : hash(day + 83) > 0.45 ? 1 : 0.38, rain = rainAt(day, hour) * strength;
  const near = Math.max(rainAt(day, Math.min(23.9, hour + 0.9)), rainAt(day, Math.max(0, hour - 0.8)), rainAt(day, hour));
  const drift = Math.max(0, hash(day + 11) - 0.45) * 1.3 * (0.6 + 0.4 * Math.sin(hour * 0.9 + day));
  return { cloud: Math.min(1, Math.max(0.1 + drift, near * (0.7 + strength * 0.3))), rain };
}

/** Garis hujan yang mengikuti kamera, digambar dalam satu draw call. */
export class Weather {
  mode: WeatherMode = 'otomatis';
  rain = 0; cloud = 0.12; wind = 0.3;
  /** Kekuatan kilat sesaat, dan saat guntur sesudahnya. */
  flash = 0;
  onThunder?: (delay: number) => void;
  private nextFlash = 9; private windTime = 0; private lean = 0;
  readonly drops: THREE.LineSegments;
  private mat: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene) {
    const n = 4200, pos = new Float32Array(n * 6), end = new Float32Array(n * 2), seed = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const p = [Math.random(), Math.random(), Math.random()], s = Math.random();
      pos.set([...p, ...p], i * 6); end.set([0, 1], i * 2); seed.set([s, s], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('end', new THREE.BufferAttribute(end, 1));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uRain: U.uRain, uColor: { value: new THREE.Color() }, uLean: { value: 1.2 }, uShift: { value: 0 }, uRoof: U.uRoof, uRoofBox: U.uRoofBox, uCovers: U.uCovers, uCoverTop: U.uCoverTop },
      vertexShader: `attribute float end, seed; uniform float uTime, uRain, uLean, uShift; varying float vA;
        uniform sampler2D uRoof; uniform vec4 uRoofBox, uCovers[${MAX_COVERS}]; uniform float uCoverTop[${MAX_COVERS}];
        // Tinggi benda pertama yang dikenai hujan di titik ini. Tajuk pohon masih meloloskan sebagian tetes.
        float stopAt(vec2 at) {
          vec2 q = (at - uRoofBox.xy) * uRoofBox.zw; float h = 0.0;
          if (all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0)))) { vec2 t = textureLod(uRoof, q, 0.0).rg * ${ROOF_TOP.toFixed(2)}; h = fract(seed * 57.3) < 0.75 ? max(t.r, t.g) : t.r; }
          for (int i = 0; i < ${MAX_COVERS}; i++) if (abs(at.x - uCovers[i].x) < uCovers[i].z && abs(at.y - uCovers[i].y) < uCovers[i].w) h = max(h, uCoverTop[i]);
          return h;
        }
        void main() {
          vec3 box = vec3(30.0, 15.0, 30.0), base = cameraPosition - box * vec3(0.5, 0.45, 0.5);
          vec3 p = position * box; p.y -= uTime * (13.0 + seed * 5.0); p.x += uShift;
          p = base + mod(p - base, box);
          float stop = stopAt(p.xz), len = 0.7 + seed * 0.5, open = step(stop, p.y + 0.55 * len);
          p += vec3(-0.036 * uLean, 0.55, 0.0) * end * len;
          vA = (seed < uRain ? 1.0 : 0.0) * (0.35 + 0.65 * (1.0 - end)) * step(0.0, p.y) * open;
          p.y = max(p.y, stop);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main() { if (vA < 0.01) discard; gl_FragColor = vec4(uColor, vA * 0.34); }',
    });
    this.drops = new THREE.LineSegments(g, this.mat);
    this.drops.frustumCulled = false;
    this.drops.renderOrder = 4;
    scene.add(this.drops);
  }

  update(dt: number, day: number, hour: number, light: THREE.Color) {
    const auto = skyAt(day, hour), [cloud, rain, wind] = this.mode === 'otomatis' ? [auto.cloud, auto.rain, 0.25 + auto.cloud * 0.25 + auto.rain * 0.5] : STATES[this.mode];
    this.cloud = THREE.MathUtils.damp(this.cloud, cloud, 0.45, dt);
    // Hujan baru turun setelah langit cukup mendung.
    this.rain = THREE.MathUtils.damp(this.rain, rain * THREE.MathUtils.smoothstep(this.cloud, 0.35, 0.75), rain > this.rain ? 0.5 : 0.35, dt);
    if (rain === 0 && this.rain < 0.004) this.rain = 0;
    this.wind = THREE.MathUtils.damp(this.wind, wind, 0.4, dt);
    this.windTime += dt;
    const turn = 0.45 + Math.sin(this.windTime * 0.05) * 0.5;
    U.uWind.value.set(Math.cos(turn) * this.wind, this.windTime, Math.sin(turn) * this.wind);
    // Permukaan basah dulu, lalu genangan terisi. Setelah reda permukaan mengering lebih dulu daripada genangan.
    const sunny = (1 - this.cloud * 0.6) * (1 - U.uNight.value * 0.5), raining = this.rain > 0.06;
    U.uWet.value = THREE.MathUtils.clamp(U.uWet.value + dt * (raining ? 0.05 + 0.16 * this.rain : -0.02 * sunny), 0, 1);
    const full = Math.min(1, this.rain * 1.6);
    U.uPool.value = THREE.MathUtils.clamp(U.uPool.value + dt * (raining && U.uWet.value > 0.35 && U.uPool.value < full ? 0.012 + 0.07 * this.rain : raining ? 0 : -0.011 * sunny), 0, 1);
    U.uRain.value = this.rain; U.uCloud.value = this.cloud;
    // Kilat jarang-jarang, hanya saat hujan deras.
    this.flash = Math.max(0, this.flash - dt * 5);
    if (this.rain > 0.8 && (this.nextFlash -= dt) < 0) { this.nextFlash = 14 + Math.random() * 30; this.flash = 0.8; this.onThunder?.(0.8 + Math.random() * 2.5); }
    // Kemiringan hujan ikut angin. Berubah pelan supaya garisnya tidak melompat.
    this.lean += U.uWind.value.x * 2.6 * dt; this.mat.uniforms.uShift.value = this.lean; this.mat.uniforms.uLean.value = U.uWind.value.x * 2.6;
    U.uTime.value += dt;
    this.drops.visible = this.rain > 0.02;
    this.mat.uniforms.uColor.value.copy(light).lerp(new THREE.Color('#ffffff'), 0.35);
  }
  /** Langsung basah, dipakai di layar judul dan saat memuat simpanan. */
  settle(day: number, hour: number) {
    const s = this.mode === 'otomatis' ? skyAt(day, hour) : { cloud: STATES[this.mode][0], rain: STATES[this.mode][1] };
    this.rain = s.rain; this.cloud = s.cloud;
    U.uWet.value = this.rain > 0.06 ? 1 : 0; U.uPool.value = this.rain > 0.06 ? Math.min(1, this.rain * 1.6) : 0;
  }
}
