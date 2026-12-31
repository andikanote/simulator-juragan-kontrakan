import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { MAX_LAMPS, U } from './materials';

const vert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines = {}) =>
  new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: true });
const target = (w = 4, h = 4) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
/** Warna adegan 32 bit per piksel, separuh dari half float. Rentang terangnya tetap cukup untuk bloom, dan penghalus tepi jadi jauh lebih ringan. */
const PACKED = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' } as const;
const v = <T>(value: T) => ({ value });

export interface PostOptions { samples: number; /** Langkah kabut. 0 berarti tanpa efek akhir sama sekali, hanya tone mapping. */ steps: number; /** Jumlah titik AO, 0 berarti mati. */ ao: number }

/** AO dan bayangan kontak, kabut volumetrik, bloom, adaptasi cahaya, tone mapping, gradasi, dan penajaman. */
export class Post {
  readonly scene: THREE.WebGLRenderTarget;
  /** Kekuatan blur jarak, hanya untuk kamera sinematik. */
  dof = 0; focus = 8;
  private fog = target(); private fogBlur = target(); private ao = target(); private aoBlur = target();
  private mips = [target(), target(), target(), target()];
  private eyes = [target(1, 1), target(1, 1)]; private fresh = true; private cold = true;
  private quad = new FullScreenQuad();
  private volume; private occlusion; private aoSmooth; private adapt; private blur; private down; private up; private final; private plain;

  constructor(private o: PostOptions) {
    this.scene = new THREE.WebGLRenderTarget(4, 4, { ...PACKED, samples: o.samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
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
          L += uLampColor * uLamps[i].w * min(density * 1.6, 0.045) * (atan((min(full, 90.0) + b) / h) - atan(b / h)) / h * 0.4;
        }
        gl_FragColor = vec4(L, T);
      }`, {
      tDepth: v(this.scene.depthTexture), tShadow: v(null), invProj: v(new THREE.Matrix4()), camWorld: v(new THREE.Matrix4()), shadowM: v(new THREE.Matrix4()),
      eye: v(new THREE.Vector3()), sunDir: v(new THREE.Vector3()), sunColor: v(new THREE.Color()), skyColor: v(new THREE.Color()), density: v(0.01),
      uLamps: U.uLamps, uLampColor: U.uLampColor, uTime: U.uTime,
    }, { STEPS: o.steps });
    // R: AO dari kedalaman. G: bayangan kontak pendek ke arah matahari, supaya kaki dan pot menempel di tanah. B: jarak untuk blur.
    this.occlusion = pass(`varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 invProj, proj; uniform vec3 sunView; uniform vec2 px;
      vec3 at(vec2 uv) { vec4 p = invProj * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).r * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main() {
        vec3 p = at(vUv); float dist = -p.z;
        if (dist > 60.0) { gl_FragColor = vec4(1.0, 1.0, dist, 1.0); return; }
        vec3 l = p - at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)) - p, d = p - at(vUv - vec2(0.0, px.y)), u = at(vUv + vec2(0.0, px.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
        vec2 cell = mod(floor(gl_FragCoord.xy), 4.0); float turn = (cell.x * 4.0 + cell.y + 0.5) / 16.0, sum = 0.0, R = 0.75;
        vec2 scale = vec2(proj[0][0], proj[1][1]) * 0.5 * R / dist; scale = min(scale, vec2(0.18));
        for (int i = 0; i < AO; i++) {
          float k = (float(i) + turn) / float(AO), a = float(i) * 2.39996 + turn * 6.2832;
          vec3 q = at(vUv + vec2(cos(a), sin(a)) * scale * k) - p; float d2 = dot(q, q);
          sum += max(0.0, dot(q, n) - 0.012 * dist * 0.2 - 0.01) / (d2 + 0.02) * max(0.0, 1.0 - d2 / (R * R)) * 0.55;
        }
        // Celah sempit tetap lebih gelap, tapi tidak pernah jadi noda hitam.
        float ao = mix(0.45, 1.0, exp(-sum * 4.4 / float(AO))), sun = 1.0;
        if (dist < 32.0) {
          vec3 s = p + n * 0.012 * (1.0 + dist * 0.12);
          for (int i = 0; i < 9; i++) {
            vec3 q = s + sunView * 0.4 * (float(i) + turn) / 9.0; vec4 c = proj * vec4(q, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5;
            if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break;
            float gap = at(uv).z - q.z; if (gap > 0.012 + dist * 0.0015 && gap < 0.28) { sun = 0.0; break; }
          }
          sun = mix(sun, 1.0, smoothstep(22.0, 32.0, dist));
        }
        gl_FragColor = vec4(mix(ao, 1.0, smoothstep(40.0, 60.0, dist)), sun, dist, 1.0);
      }`, { tDepth: v(this.scene.depthTexture), invProj: v(new THREE.Matrix4()), proj: v(new THREE.Matrix4()), sunView: v(new THREE.Vector3()), px: v(new THREE.Vector2()) }, { AO: Math.max(1, o.ao) });
    this.aoSmooth = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      void main() { float z = texture2D(t, vUv).b, w = 0.0; vec2 s = vec2(0.0);
        for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) { vec3 q = texture2D(t, vUv + (vec2(x, y) - 0.5) * px).rgb; float k = max(0.001, 1.0 - abs(q.b - z) / (0.06 + z * 0.035)); s += q.rg * k; w += k; }
        gl_FragColor = vec4(s / w, z, 1.0); }`, { t: v(null), px: v(new THREE.Vector2()) });
    // Mata menyesuaikan diri: rata-rata terang adegan, bergerak pelan dari frame ke frame.
    this.adapt = pass(`uniform sampler2D tScene, tOld; uniform float speed;
      void main() { float s = 0.0; for (int x = 0; x < 6; x++) for (int y = 0; y < 5; y++) { vec3 c = texture2D(tScene, (vec2(x, y) + 0.5) / vec2(6.0, 5.0)).rgb; s += log(clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.004, 6.0)); }
        gl_FragColor = vec4(mix(texture2D(tOld, vec2(0.5)).r, exp(s / 30.0), speed), 0.0, 0.0, 1.0); }`, { tScene: v(this.scene.texture), tOld: v(null), speed: v(1) });
    this.blur = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      void main() { vec4 s = vec4(0.0); for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) s += texture2D(t, vUv + (vec2(x, y) - 0.5) * px); gl_FragColor = s / 16.0; }`, { t: v(null), px: v(new THREE.Vector2()) });
    this.down = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float cut;
      vec3 f(vec2 o) { vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); return c * max(0.0, l - cut) / max(l, 0.001); }
      void main() { gl_FragColor = vec4((f(vec2(-1, -1)) + f(vec2(1, -1)) + f(vec2(-1, 1)) + f(vec2(1, 1))) * 0.25, 1.0); }`, { t: v(null), px: v(new THREE.Vector2()), cut: v(0) });
    this.up = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      vec3 f(float x, float y) { return texture2D(t, vUv + vec2(x, y) * px).rgb; }
      void main() { gl_FragColor = vec4((f(-1.,0.) + f(1.,0.) + f(0.,-1.) + f(0.,1.)) * 0.166 + (f(-1.,-1.) + f(1.,-1.) + f(-1.,1.) + f(1.,1.)) * 0.084, 1.0); }`, { t: v(null), px: v(new THREE.Vector2()) });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    const finals = (defines: Record<string, number>) => pass(`varying vec2 vUv; uniform sampler2D tScene, tFog, tBloom, tAo, tEye, tDepth; uniform float uTime, sunShare, night, dof, focus; uniform vec2 px; uniform mat4 invProj;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 near(vec2 uv) { return min(texture2D(tScene, uv).rgb, vec3(12.0)); }
      float far(vec2 uv) { vec4 p = invProj * vec4(0.0, 0.0, texture2D(tDepth, uv).r * 2.0 - 1.0, 1.0); return -p.z / p.w; }
      void main() {
        vec4 fog = texture2D(tFog, vUv);
        vec3 c = texture2D(tScene, vUv).rgb;
        #ifdef DOF
          float z = far(vUv), coc = clamp(abs(z - focus) / max(z, 1.0) - 0.12, 0.0, 1.0) * dof; vec3 sum = near(vUv); float w = 1.0;
          for (int i = 1; i < 22; i++) { float a = float(i) * 2.39996, r = sqrt(float(i) / 22.0); vec2 uv = vUv + vec2(cos(a), sin(a) * px.y / px.x) * r * coc * 0.011; float k = far(uv) > z - 0.6 || coc > 0.3 ? 1.0 : 0.15; sum += near(uv) * k; w += k; }
          c = sum / w;
        #else
          // Penajaman halus yang dibatasi, supaya tepinya tidak bercahaya.
          vec3 a = near(vUv + vec2(px.x, 0.0)), b = near(vUv - vec2(px.x, 0.0)), d = near(vUv + vec2(0.0, px.y)), e = near(vUv - vec2(0.0, px.y));
          vec3 lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e)));
          c = clamp(c + (c - (a + b + d + e) * 0.25) * 0.32, lo, hi);
        #endif
        #ifdef AO
          vec2 o = texture2D(tAo, vUv).rg; float bright = dot(c, vec3(0.2126, 0.7152, 0.0722));
          // Benda yang bercahaya sendiri tidak ikut digelapkan.
          c *= mix(1.0, o.r * mix(1.0, o.g, sunShare), 1.0 - smoothstep(1.2, 3.0, bright));
        #endif
        c = c * fog.a + fog.rgb + texture2D(tBloom, vUv).rgb * 0.09;
        // Siang sedikit diredam dan malam sedikit dibuka, tapi malam tetap terasa malam.
        c *= clamp(pow(mix(0.2, 0.1, night) / max(texture2D(tEye, vec2(0.5)).r, 0.01), 0.45), 0.72, 1.45);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        vec3 g = gl_FragColor.rgb; float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
        // Bayangan sedikit kebiruan, sorotan sedikit hangat.
        g *= mix(vec3(0.95, 0.995, 1.06), vec3(1.025, 1.0, 0.965), smoothstep(0.02, 0.45, l));
        g = max(mix(vec3(l), g, 1.22), 0.0);
        vec2 q = vUv - 0.5; g *= 1.0 - dot(q, q) * 0.28;
        gl_FragColor = vec4(g, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, smoothstep(0.0, 1.0, gl_FragColor.rgb), 0.38);
        gl_FragColor.rgb += (h(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.01;
      }`, { tScene: v(this.scene.texture), tFog: v(this.fogBlur.texture), tBloom: v(this.mips[0].texture), tAo: v(this.aoBlur.texture), tEye: v(null), tDepth: v(this.scene.depthTexture), uTime: U.uTime, night: U.uNight, sunShare: v(0), dof: v(0), focus: v(8), px: v(new THREE.Vector2()), invProj: v(new THREE.Matrix4()) }, defines);
    this.plain = pass(`varying vec2 vUv; uniform sampler2D t; void main() { gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`, { t: v(this.scene.texture) });
    const ao = o.ao ? { AO: 1 } : {} as Record<string, number>;
    this.final = [finals(ao), finals({ ...ao, DOF: 1 })];
  }

  resize(w: number, h: number, fogScale: number, samples = this.scene.samples) {
    if (this.scene.samples !== samples) { this.scene.samples = samples; this.scene.dispose(); }
    this.scene.setSize(w, h);
    const s = (t: THREE.WebGLRenderTarget, k: number) => t.setSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    s(this.fog, fogScale); s(this.fogBlur, fogScale);
    if (this.o.ao) { s(this.ao, 0.5); s(this.aoBlur, 0.5); }
    this.mips.forEach((m, i) => s(m, 0.25 / 2 ** i));
  }

  render(renderer: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, dir: THREE.Vector3, sky: THREE.Color, density: number) {
    const run = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => { this.quad.material = m; renderer.setRenderTarget(to); this.quad.render(renderer); };
    const px = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => { m.uniforms.t.value = t.texture; m.uniforms.px.value.set(1 / t.width, 1 / t.height); };
    if (!this.o.steps) { run(this.plain, null); return; }
    const u = this.volume.uniforms;
    u.tShadow.value = sun.shadow.map?.depthTexture ?? null;
    u.invProj.value.copy(cam.projectionMatrixInverse); u.camWorld.value.copy(cam.matrixWorld); u.eye.value.copy(cam.position);
    u.shadowM.value.copy(sun.shadow.matrix); u.sunDir.value.copy(dir);
    u.sunColor.value.copy(sun.color).lerp(new THREE.Color('#fff'), 0.12).multiplyScalar(sun.intensity * 0.8); u.skyColor.value.copy(sky).multiplyScalar(0.5); u.density.value = density;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    if (this.o.ao) {
      const a = this.occlusion.uniforms;
      a.invProj.value.copy(cam.projectionMatrixInverse); a.proj.value.copy(cam.projectionMatrix); a.px.value.set(1 / this.scene.width, 1 / this.scene.height);
      a.sunView.value.copy(dir).transformDirection(cam.matrixWorldInverse);
      run(this.occlusion, this.ao); px(this.aoSmooth, this.ao); run(this.aoSmooth, this.aoBlur);
    }
    run(this.volume, this.fog);
    px(this.blur, this.fog); run(this.blur, this.fogBlur);
    this.adapt.uniforms.tOld.value = this.eyes[0].texture; this.adapt.uniforms.speed.value = this.fresh ? 1 : 0.03; this.fresh = false;
    run(this.adapt, this.eyes[1]); this.eyes.reverse();
    this.down.uniforms.cut.value = 1.3; px(this.down, this.scene); run(this.down, this.mips[0]);
    this.down.uniforms.cut.value = 0;
    for (let i = 1; i < this.mips.length; i++) { px(this.down, this.mips[i - 1]); run(this.down, this.mips[i]); }
    for (let i = this.mips.length - 1; i > 0; i--) { px(this.up, this.mips[i]); run(this.up, this.mips[i - 1]); }
    const f = this.final[this.dof > 0.02 ? 1 : 0], w = f.uniforms;
    w.tEye.value = this.eyes[0].texture; w.sunShare.value = Math.min(0.62, sun.intensity * 0.2); w.dof.value = this.dof; w.focus.value = this.focus;
    w.px.value.set(1 / this.scene.width, 1 / this.scene.height); w.invProj.value.copy(cam.projectionMatrixInverse);
    // Shader blur jarak disiapkan sekali di awal, tertutup gambar sesudahnya, supaya obrolan pertama tidak tersendat.
    if (this.cold) { this.cold = false; run(this.final[1], null); }
    run(f, null);
    renderer.autoClear = auto;
  }
  dispose() {
    for (const t of [this.scene, this.fog, this.fogBlur, this.ao, this.aoBlur, ...this.eyes, ...this.mips]) t.dispose();
    this.scene.depthTexture?.dispose();
    for (const m of [this.volume, this.occlusion, this.aoSmooth, this.adapt, this.blur, this.down, this.up, this.plain, ...this.final]) m.dispose();
  }
}
