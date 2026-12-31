import * as THREE from 'three';
import { STREET } from './layout';
import { U } from './materials';

const STAMPS = 192, DROPS = 3000;
/** Lebar daerah riak di sekitar pemain, dalam meter. */
const SIZE = 36, RES = 512;

/** Genangan yang terinjak: air terbelah, riak melebar, dan percikan dari kaki serta roda. */
export class Splash {
  /** Tetesan yang melayang, satu draw call. */
  readonly drops: THREE.Mesh;
  /** Jumlah pijakan di genangan sejak mulai, untuk pengujian. */
  hits = 0;
  private target = new THREE.WebGLRenderTarget(RES, RES, { type: THREE.HalfFloatType, depthBuffer: false });
  private stage = new THREE.Scene();
  private cam = new THREE.Camera();
  private stamp; private born; private from; private vel;
  private nextStamp = 0; private nextDrop = 0; private alive = 0; private rainDebt = 0;
  private maps;
  private center = new THREE.Vector2();
  private clear = new THREE.Color();

  constructor(scene: THREE.Scene, ground: THREE.Object3D[], private dry: number[][], private top: (x: number, z: number) => number) {
    U.uStep.value = this.target.texture;
    // Peta yang sama dengan shader, supaya percikan tepat di genangan yang terlihat. Urutannya aspal lalu paving.
    this.maps = ground.slice(0, 2).map((m) => ((m as THREE.Mesh).material as THREE.MeshStandardMaterial).roughnessMap!.image as { data: Uint8Array; width: number });

    const quad = (n: number, attrs: [string, number][]) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.instanceCount = n;
      return [g, ...attrs.map(([name, k]) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(name, a);
        return a;
      })] as [THREE.InstancedBufferGeometry, ...THREE.InstancedBufferAttribute[]];
    };

    const [sg, stamp, born] = quad(STAMPS, [['stamp', 4], ['born', 1]]);
    this.stamp = stamp; this.born = born;
    born.array.fill(-99);
    const ripples = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uTime: U.uTime, uStepC: U.uStepC },
      vertexShader: `attribute vec4 stamp; attribute float born; uniform float uTime; uniform vec2 uStepC; varying vec2 vP; varying float vAge, vPow, vLife;
        void main() {
          vAge = uTime - born; vPow = stamp.z; vLife = stamp.w;
          float r = vAge < vLife ? 0.5 + vAge * 1.0 : 0.0;
          vP = position.xy * r;
          gl_Position = vec4((stamp.xy + vP - uStepC) / ${(SIZE / 2).toFixed(1)}, 0.0, 1.0);
        }`,
      // RG arah riak, B air yang terbelah, A buih di bibirnya.
      fragmentShader: `varying vec2 vP; varying float vAge, vPow, vLife;
        void main() {
          float l = length(vP), k = 1.0 - vAge / vLife, r = 0.1 + vAge * 0.85;
          float x = (l - r) * 7.0, ring = sin((l - r) * 34.0) * exp(-x * x) * k * k * vPow;
          // Air menyibak cepat, lalu menutup lagi.
          float hole = 0.27 * sqrt(vPow) * smoothstep(0.0, 0.09, vAge) * (1.0 - smoothstep(0.22, 0.75, vAge));
          float part = hole > 0.01 ? 1.0 - smoothstep(hole * 0.72, hole, l) : 0.0;
          float rim = hole > 0.01 ? smoothstep(hole * 0.7, hole, l) * (1.0 - smoothstep(hole, hole + 0.07, l)) : 0.0;
          vec2 d = vP / max(l, 0.001);
          gl_FragColor = vec4(d * (ring + rim * 0.8), part, rim * (1.0 - smoothstep(0.1, 0.6, vAge)) + max(0.0, ring) * 0.22);
        }`,
    }));
    ripples.frustumCulled = false;
    this.stage.add(ripples);

    const [dg, from, vel] = quad(DROPS, [['origin', 4], ['vel', 4]]);
    this.from = from; this.vel = vel;
    for (let i = 0; i < DROPS; i++) from.setW(i, -99);
    this.drops = new THREE.Mesh(dg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uSkyRefl: U.uSkyRefl },
      vertexShader: `attribute vec4 origin, vel; uniform float uTime; varying vec2 vQ; varying float vA;
        void main() {
          float t = uTime - origin.w; vec3 v = vel.xyz; v.y -= 9.8 * t;
          vec3 p = origin.xyz + vel.xyz * t; p.y -= 4.9 * t * t;
          float on = step(0.0, t) * step(t, 1.2) * step(origin.y - 0.02, p.y);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          // Tetes memanjang searah geraknya.
          vec2 dir = (viewMatrix * vec4(v, 0.0)).xy; float s = length(dir); dir = s > 0.01 ? dir / s : vec2(0.0, 1.0);
          float w = vel.w * on; mv.xy += (vec2(dir.y, -dir.x) * position.x + dir * position.y * (1.0 + min(s, 4.0) * 0.55)) * w;
          vQ = position.xy; vA = on * (1.0 - smoothstep(0.25, 0.75, t));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 uSkyRefl; varying vec2 vQ; varying float vA;
        void main() {
          float r = dot(vQ, vQ); if (r > 1.0 || vA < 0.01) discard;
          float shine = smoothstep(0.5, 0.0, length(vQ - vec2(-0.25, 0.35)));
          gl_FragColor = vec4(uSkyRefl * (0.85 + shine * 1.5) + 0.05, vA * (1.0 - r * r) * 0.75);
        }`,
    }));
    this.drops.frustumCulled = false;
    this.drops.renderOrder = 3;
    scene.add(this.drops);
  }

  /** Seberapa dalam genangan di satu titik, 0-1. Rumusnya sama dengan `puddle` di materials.ts. */
  puddle(x: number, z: number): number {
    const wet = U.uPool.value;
    if (wet < 0.05) return 0;
    for (const [px, pz, w, d] of this.dry) if (Math.abs(x - px) < w / 2 && Math.abs(z - pz) < d / 2) return 0;
    const { data, width: n } = this.maps[z > STREET.z0 && z < STREET.z1 ? 0 : 1];
    const at = (u: number, v: number) => data[((Math.floor((v - Math.floor(v)) * n) % n) * n + (Math.floor((u - Math.floor(u)) * n) % n)) * 4 + 2] / 255;
    const stain = at(x * 0.043 + 0.17, z * 0.043 + 0.17) * 0.62 + at(z * 0.117, x * 0.117) * 0.38;
    return THREE.MathUtils.smoothstep(1.01 - stain, 0.5 - wet * 0.08, 0.57 - wet * 0.07) * wet;
  }

  /** Kaki menginjak tanah. `dx, dz` arah jalan, `power` 1 untuk langkah biasa. */
  foot(x: number, y: number, z: number, dx: number, dz: number, power: number) {
    const p = this.near(x, z) ? this.puddle(x, z) : 0;
    if (p < 0.3) return;
    this.hits++;
    this.ring(x, z, Math.min(1.6, power) * p, 1.5);
    const n = Math.round(9 + power * 9);
    for (let i = 0; i < n; i++) {
      // Mahkota air: menyebar ke segala arah, sedikit terdorong ke depan.
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, out = (0.5 + Math.random() * 0.8) * Math.sqrt(power);
      this.drop(x + Math.cos(a) * 0.1, y + 0.02, z + Math.sin(a) * 0.1, Math.cos(a) * out + dx * 0.5 * power, (1 + Math.random() * 1.3) * Math.sqrt(power), Math.sin(a) * out + dz * 0.5 * power, 0.011 + Math.random() * 0.016);
    }
  }

  /** Roda membelah genangan: air terlempar ke samping, makin kencang makin lebar. */
  wheel(x: number, z: number, dir: number, side: number, speed: number) {
    const p = this.near(x, z) ? this.puddle(x, z) : 0;
    if (p < 0.3) return;
    this.hits++;
    this.ring(x, z, Math.min(2.4, 0.9 + speed * 0.28) * p, 1.2);
    for (let i = 0; i < 7 + speed * 2; i++) {
      const s = side || (Math.random() < 0.5 ? -1 : 1), f = Math.random();
      this.drop(x + (Math.random() - 0.5) * 0.3, -0.04, z + s * 0.1, dir * speed * (0.1 + f * 0.25), 0.8 + speed * 0.26 * (0.4 + Math.random()), s * (0.5 + speed * 0.32 * (0.4 + f)), 0.012 + Math.random() * 0.024);
    }
  }

  private near(x: number, z: number) { return Math.abs(x - this.center.x) < SIZE / 2 - 1.5 && Math.abs(z - this.center.y) < SIZE / 2 - 1.5; }

  private ring(x: number, z: number, power: number, life: number) {
    const i = this.nextStamp = (this.nextStamp + 1) % STAMPS;
    this.stamp.setXYZW(i, x, z, power, life); this.born.setX(i, U.uTime.value);
    this.stamp.needsUpdate = this.born.needsUpdate = true;
    this.alive = Math.max(this.alive, U.uTime.value + life);
  }
  private drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number) {
    const i = this.nextDrop = (this.nextDrop + 1) % DROPS;
    this.from.setXYZW(i, x, y, z, U.uTime.value); this.vel.setXYZW(i, vx, vy, vz, size);
    this.from.needsUpdate = this.vel.needsUpdate = true;
  }

  /** Titik hujan yang memercik di genangan sekitar pemain. */
  update(dt: number, x: number, z: number) {
    const texel = SIZE / RES;
    this.center.set(Math.round(x / texel) * texel, Math.round(z / texel) * texel);
    U.uStepC.value.copy(this.center);
    this.rainDebt = Math.min(20, this.rainDebt + dt * U.uRain.value * 130);
    for (; this.rainDebt > 1; this.rainDebt--) {
      const px = x + (Math.random() - 0.5) * 18, pz = z + (Math.random() - 0.5) * 18;
      // Di atap, kanopi, mobil, dan payung, tetesnya memercik di atas benda itu.
      const top = this.top(px, pz);
      if (top > 0.3) { if (top < 6) for (let i = 0; i < 2; i++) this.drop(px, top + 0.02, pz, (Math.random() - 0.5) * 1.1, 0.5 + Math.random() * 0.7, (Math.random() - 0.5) * 1.1, 0.004 + Math.random() * 0.005); continue; }
      if (this.puddle(px, pz) < 0.3) continue;
      const y = pz > STREET.z0 && pz < STREET.z1 ? -0.05 : 0.03;
      for (let i = 0; i < 3; i++) this.drop(px, y, pz, (Math.random() - 0.5) * 0.9, 0.7 + Math.random() * 0.6, (Math.random() - 0.5) * 0.9, 0.005 + Math.random() * 0.005);
    }
  }

  /** Gambar peta riak sebelum dunia digambar. Dilewati kalau tidak ada air yang bergerak. */
  render(renderer: THREE.WebGLRenderer) {
    const on = U.uTime.value < this.alive;
    U.uStepOn.value = on ? 1 : 0;
    this.drops.visible = U.uWet.value > 0.05;
    if (!on) return;
    const old = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.stage, this.cam);
    renderer.setRenderTarget(old);
    renderer.setClearColor(this.clear, alpha);
  }
}
