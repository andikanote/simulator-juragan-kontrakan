import * as THREE from 'three';
import { U } from './materials';

export type WeatherMode = 'otomatis' | 'hujan' | 'cerah';
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** Hujan sore, sekitar dua dari lima hari. Hari pertama selalu hujan supaya langsung terlihat. */
export function rainAt(day: number, hour: number): number {
  if (day !== 1 && hash(day) > 0.42) return 0;
  const start = day === 1 ? 16.4 : 13.5 + hash(day + 31) * 5, length = 3.5 + hash(day + 57) * 2.5;
  return THREE.MathUtils.smoothstep(hour, start, start + 0.6) * (1 - THREE.MathUtils.smoothstep(hour, start + length - 0.7, start + length));
}

/** Garis hujan yang mengikuti kamera, digambar dalam satu draw call. */
export class Weather {
  mode: WeatherMode = 'otomatis';
  rain = 0;
  readonly drops: THREE.LineSegments;
  private mat: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene) {
    const n = 2600, pos = new Float32Array(n * 6), end = new Float32Array(n * 2), seed = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const p = [Math.random(), Math.random(), Math.random()], s = Math.random();
      pos.set([...p, ...p], i * 6); end.set([0, 1], i * 2); seed.set([s, s], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('end', new THREE.BufferAttribute(end, 1));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uRain: U.uRain, uColor: { value: new THREE.Color() } },
      vertexShader: `attribute float end, seed; uniform float uTime, uRain; varying float vA;
        void main() {
          vec3 box = vec3(30.0, 15.0, 30.0), base = cameraPosition - box * vec3(0.5, 0.45, 0.5);
          vec3 p = position * box; p.y -= uTime * (13.0 + seed * 5.0); p.x += uTime * 1.2;
          p = base + mod(p - base, box);
          p += vec3(-0.05, 0.55, 0.0) * end * (0.7 + seed * 0.5);
          vA = (seed < uRain ? 1.0 : 0.0) * (0.35 + 0.65 * (1.0 - end)) * step(0.0, p.y);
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
    const target = this.mode === 'hujan' ? 1 : this.mode === 'cerah' ? 0 : rainAt(day, hour);
    this.rain = THREE.MathUtils.damp(this.rain, target, 0.9, dt);
    // Aspal cepat basah, lalu kering pelan-pelan setelah hujan berhenti.
    const wet = U.uWet.value;
    U.uWet.value = THREE.MathUtils.clamp(wet + (this.rain > 0.1 ? dt * 0.22 * this.rain : -dt * 0.018), 0, 1);
    U.uRain.value = this.rain;
    U.uTime.value += dt;
    this.drops.visible = this.rain > 0.02;
    this.mat.uniforms.uColor.value.copy(light).lerp(new THREE.Color('#ffffff'), 0.35);
  }
  /** Langsung basah, dipakai di layar judul dan saat memuat simpanan. */
  settle(day: number, hour: number) { this.rain = rainAt(day, hour); U.uWet.value = this.rain > 0.1 ? 1 : 0; }
}
