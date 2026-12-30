import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { MAX_LAMPS, U } from './materials';

const vert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines = {}) =>
  new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: true });
const target = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });

/** Kabut volumetrik, bloom, tone mapping, gradasi warna, dan vinyet. */
export class Post {
  readonly scene: THREE.WebGLRenderTarget;
  private fog = target(); private fogBlur = target();
  private mips = [target(), target(), target(), target()];
  private quad = new FullScreenQuad();
  private volume; private blur; private down; private up; private final;

  constructor(samples: number, steps: number) {
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.volume = pass(`
      precision highp sampler2DShadow;
      varying vec2 vUv;
      uniform sampler2D tDepth; uniform sampler2DShadow tShadow;
      uniform mat4 invProj, camWorld, shadowM; uniform vec3 eye, sunDir, sunColor, skyColor, uLampColor; uniform vec4 uLamps[${MAX_LAMPS}];
      uniform float uTime, density;
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() {
        float z = texture2D(tDepth, vUv).r;
        vec4 v = invProj * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
        vec3 end = (camWorld * vec4(v.xyz / v.w, 1.0)).xyz;
        vec3 ray = end - eye; float full = length(ray); ray /= full;
        float len = min(full, 62.0), dt = len / float(STEPS), t = dt * ign(gl_FragCoord.xy);
        float g = 0.72, mu = dot(ray, sunDir), hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.16 + 0.1;
        float T = 1.0; vec3 L = vec3(0.0);
        for (int i = 0; i < STEPS; i++) {
          vec3 p = eye + ray * t; t += dt;
          // Lebih tebal di dekat tanah, dan bergerak pelan seperti asap warung.
          float wisp = 0.72 + 0.28 * sin(p.x * 0.31 + uTime * 0.23 + sin(p.z * 0.27 - uTime * 0.17) * 1.6) * sin(p.z * 0.23 + p.y * 0.6);
          float d = density * exp(-max(p.y, 0.0) * 0.16) * wisp;
          vec4 s = shadowM * vec4(p, 1.0); s.xyz /= s.w;
          float lit = all(greaterThan(s.xyz, vec3(0.0))) && all(lessThan(s.xyz, vec3(1.0))) ? texture(tShadow, vec3(s.xy, s.z - 0.001)) : 1.0;
          float a = exp(-d * dt);
          L += T * (1.0 - a) * (sunColor * hg * lit + skyColor);
          T *= a;
        }
        // Sisa jarak di luar jangkauan langkah, dan halo hangat di sekitar lampu.
        if (z < 1.0) { float a = exp(-density * 0.33 * max(0.0, full - 62.0)); L += T * (1.0 - a) * skyColor * 1.1; T *= a; }
        for (int i = 0; i < ${MAX_LAMPS}; i++) {
          if (uLamps[i].w <= 0.0) continue;
          vec3 q = eye - uLamps[i].xyz; float b = dot(ray, q), h = sqrt(max(dot(q, q) - b * b, 0.02));
          L += uLampColor * uLamps[i].w * min(density * 1.6, 0.045) * (atan((min(full, 90.0) + b) / h) - atan(b / h)) / h * 0.5;
        }
        gl_FragColor = vec4(L, T);
      }`, {
      tDepth: { value: this.scene.depthTexture }, tShadow: { value: null }, invProj: { value: new THREE.Matrix4() }, camWorld: { value: new THREE.Matrix4() }, shadowM: { value: new THREE.Matrix4() },
      eye: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3() }, sunColor: { value: new THREE.Color() }, skyColor: { value: new THREE.Color() }, density: { value: 0.01 },
      uLamps: U.uLamps, uLampColor: U.uLampColor, uTime: U.uTime,
    }, { STEPS: steps });
    this.blur = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      void main() { vec4 s = vec4(0.0); for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) s += texture2D(t, vUv + (vec2(x, y) - 0.5) * px); gl_FragColor = s / 16.0; }`, { t: { value: this.fog.texture }, px: { value: new THREE.Vector2() } });
    this.down = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float cut;
      vec3 f(vec2 o) { vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); return c * max(0.0, l - cut) / max(l, 0.001); }
      void main() { gl_FragColor = vec4((f(vec2(-1, -1)) + f(vec2(1, -1)) + f(vec2(-1, 1)) + f(vec2(1, 1))) * 0.25, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } });
    this.up = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      vec3 f(float x, float y) { return texture2D(t, vUv + vec2(x, y) * px).rgb; }
      void main() { gl_FragColor = vec4((f(-1.,0.) + f(1.,0.) + f(0.,-1.) + f(0.,1.)) * 0.166 + (f(-1.,-1.) + f(1.,-1.) + f(-1.,1.) + f(1.,1.)) * 0.084, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.final = pass(`varying vec2 vUv; uniform sampler2D tScene, tFog, tBloom; uniform float uTime;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec4 fog = texture2D(tFog, vUv);
        vec3 c = texture2D(tScene, vUv).rgb * fog.a + fog.rgb + texture2D(tBloom, vUv).rgb * 0.16;
        // Bayangan sedikit kebiruan, sorotan hangat.
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c *= mix(vec3(0.94, 0.99, 1.07), vec3(1.05, 1.0, 0.93), smoothstep(0.0, 0.7, l));
        c = mix(vec3(l), c, 1.1);
        vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.55;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (h(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.016;
      }`, { tScene: { value: this.scene.texture }, tFog: { value: this.fogBlur.texture }, tBloom: { value: this.mips[0].texture }, uTime: U.uTime });
  }

  resize(w: number, h: number, fogScale: number) {
    this.scene.setSize(w, h);
    const s = (t: THREE.WebGLRenderTarget, k: number) => t.setSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    s(this.fog, fogScale); s(this.fogBlur, fogScale);
    this.mips.forEach((m, i) => s(m, 0.25 / 2 ** i));
  }

  render(renderer: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, dir: THREE.Vector3, sky: THREE.Color, density: number) {
    const run = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => { this.quad.material = m; renderer.setRenderTarget(to); this.quad.render(renderer); };
    const px = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => { m.uniforms.t.value = t.texture; m.uniforms.px.value.set(1 / t.width, 1 / t.height); };
    const u = this.volume.uniforms;
    u.tShadow.value = sun.shadow.map?.depthTexture ?? null;
    u.invProj.value.copy(cam.projectionMatrixInverse); u.camWorld.value.copy(cam.matrixWorld); u.eye.value.copy(cam.position);
    u.shadowM.value.copy(sun.shadow.matrix); u.sunDir.value.copy(dir);
    u.sunColor.value.copy(sun.color).lerp(new THREE.Color('#fff'), 0.12).multiplyScalar(sun.intensity); u.skyColor.value.copy(sky).multiplyScalar(0.5); u.density.value = density;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    run(this.volume, this.fog);
    px(this.blur, this.fog); run(this.blur, this.fogBlur);
    this.down.uniforms.cut.value = 1.05; px(this.down, this.scene); run(this.down, this.mips[0]);
    this.down.uniforms.cut.value = 0;
    for (let i = 1; i < this.mips.length; i++) { px(this.down, this.mips[i - 1]); run(this.down, this.mips[i]); }
    for (let i = this.mips.length - 1; i > 0; i--) { px(this.up, this.mips[i]); run(this.up, this.mips[i - 1]); }
    run(this.final, null);
    renderer.autoClear = auto;
  }
  dispose() {
    for (const t of [this.scene, this.fog, this.fogBlur, ...this.mips]) t.dispose();
    this.scene.depthTexture?.dispose();
    for (const m of [this.volume, this.blur, this.down, this.up, this.final]) m.dispose();
  }
}
