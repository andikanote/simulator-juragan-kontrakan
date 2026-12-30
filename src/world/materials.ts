import * as THREE from 'three';
import { TEXTURES } from './textures';

export const MAX_LAMPS = 16;
/** Warna benda hitam 2700 K, untuk semua lampu di kampung. */
export const LAMP_2700K = new THREE.Color().setRGB(1, 0.663, 0.341, THREE.SRGBColorSpace);

/** Nilai bersama untuk semua shader. */
export const U = {
  uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uNight: { value: 0 },
  uLamps: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4(0, -99, 0, 0)) },
  uLampCount: { value: 0 },
  uLampColor: { value: LAMP_2700K },
  uReflect: { value: null as THREE.Texture | null }, uReflectM: { value: new THREE.Matrix4() }, uReflectOn: { value: 0 },
  uStep: { value: null as THREE.Texture | null }, uStepC: { value: new THREE.Vector2() }, uStepOn: { value: 0 },
  uSkyRefl: { value: new THREE.Color('#d99a63') },
};

interface Opts { wet?: boolean; ground?: boolean; water?: boolean; windows?: boolean; tower?: boolean; sway?: number; tint?: boolean }

/** Tambahkan lampu 2700K, basah, pantulan, jendela menyala, dan goyangan angin ke material bawaan Three.js. */
export function enhance<T extends THREE.Material>(mat: T, o: Opts = {}): T {
  const standard = (mat as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nuniform float uTime, uRain;')
      // Warna instance hanya mengenai bagian putih, jadi ban, kaca, dan kulit tetap warnanya.
      .replace('#include <color_vertex>', `#include <color_vertex>
        ${o.tint ? '#ifdef USE_INSTANCING_COLOR\n if (!(color.r == color.g && color.g == color.b && color.r > 0.5)) vColor.rgb = color.rgb;\n#endif' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${o.sway ? `{ float k = ${o.sway.toFixed(3)} * (0.6 + uRain); vec3 p = position;
          transformed.x += sin(uTime * 1.7 + p.x * 1.3 + p.z * 0.9 + p.y * 1.5) * k; transformed.z += sin(uTime * 2.3 + p.x * 1.7 + p.y * 2.1) * k; }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vWPos = (modelMatrix * wp).xyz; }`);
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWPos;
      uniform float uTime, uWet, uRain, uNight, uReflectOn;
      uniform vec4 uLamps[${MAX_LAMPS}];
      uniform int uLampCount;
      uniform vec3 uLampColor, uSkyRefl;
      uniform sampler2D uReflect;
      uniform mat4 uReflectM;
      uniform sampler2D uStep; uniform vec2 uStepC; uniform float uStepOn;
      vec4 stepped = vec4(0.0); float pool = 0.0;
      float puddle = 0.0;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      // Riak tetes hujan: cincin yang melebar di tiap kotak kecil.
      vec2 ripple(vec2 p, float t) {
        vec2 id = floor(p), g = fract(p) - 0.5; float r = h21(id); float k = fract(t * (0.8 + r * 0.6) + r * 7.0);
        vec2 c = (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.5; vec2 d = g - c; float l = length(d);
        float w = sin((l - k * 0.45) * 60.0) * smoothstep(0.07, 0.0, abs(l - k * 0.45)) * (1.0 - k);
        return d / max(l, 0.01) * w;
      }`);
    if (standard && (o.wet || o.ground)) {
      f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec3 geoUp = inverseTransformDirection(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), viewMatrix);
        float up = smoothstep(0.35, 0.8, abs(geoUp.y));
        ${o.ground ? `
        // Air berkumpul di cekungan: gabungan noda besar dan tinggi kerikil.
        float stain = texture2D(roughnessMap, vWPos.xz * 0.043 + 0.17).b * 0.62 + texture2D(roughnessMap, vWPos.zx * 0.117).b * 0.38;
        puddle = smoothstep(0.5 - uWet * 0.08, 0.57 - uWet * 0.07, 1.0 - stain - texelRoughness.r * 0.05 + 0.03) * uWet * up;
        pool = puddle;
        // Air yang terinjak menyibak, sehingga dasar jalannya terlihat sebentar.
        vec2 stepUv = (vWPos.xz - uStepC) / 36.0 + 0.5;
        if (uStepOn > 0.5 && all(greaterThan(stepUv, vec2(0.0))) && all(lessThan(stepUv, vec2(1.0)))) { stepped = texture2D(uStep, stepUv); puddle *= 1.0 - min(stepped.b, 1.0) * 0.95; }
        float film = uWet * up;
        diffuseColor.rgb *= 1.0 - film * 0.42 - puddle * 0.22;
        roughnessFactor = mix(roughnessFactor, 0.34, film);
        roughnessFactor = mix(roughnessFactor, 0.04, puddle);` : `
        diffuseColor.rgb *= 1.0 - uWet * (0.12 + up * 0.22);
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.45, uWet * up);`}`);
    }
    if (o.ground) f = f.replace('#include <normal_fragment_maps>', `vec3 flatN = normal;
        #include <normal_fragment_maps>
        normal = normalize(mix(normal, flatN, max(puddle * 0.95, uWet * 0.45)));
        normal = normalize(normal + (viewMatrix * vec4(stepped.r, 0.0, stepped.g, 0.0)).xyz * pool * 0.55);`);
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 nW = inverseTransformDirection(normal, viewMatrix);
      vec3 lampSum = vec3(0.0);
      for (int i = 0; i < ${MAX_LAMPS}; i++) {
        if (i >= uLampCount) break;
        vec3 d = uLamps[i].xyz - vWPos; float r2 = dot(d, d);
        if (uLamps[i].w > 0.0 && r2 < 200.0) { float w = 1.0 - r2 / 200.0; lampSum += uLamps[i].w * w * w * max(0.0, dot(nW, d * inversesqrt(r2)) * 0.8 + 0.2) / (1.0 + r2 * 0.32); }
      }
      totalEmissiveRadiance += diffuseColor.rgb * uLampColor * lampSum;
      ${o.windows ? `{ float r = h21(floor(vWPos.xz * 0.7) + floor(vWPos.y * 0.5) * 3.7); totalEmissiveRadiance += uLampColor * uNight * step(0.42, r) * (0.6 + r * 1.4); }` : ''}
      ${o.tower ? `{ vec2 q = vec2(abs(nW.x) > 0.5 ? vWPos.z : vWPos.x, vWPos.y) * vec2(0.9, 0.62); vec2 c = floor(q), g = fract(q);
        float w = step(0.18, g.x) * step(g.x, 0.82) * step(0.3, g.y) * step(g.y, 0.8) * (1.0 - step(0.5, abs(nW.y)));
        diffuseColor.rgb *= 1.0 - w * 0.38; totalEmissiveRadiance += uLampColor * w * uNight * step(0.55, h21(c + 11.0)) * 1.3; }` : ''}`);
    if (o.ground || o.water) f = f.replace('#include <opaque_fragment>', `{
        vec3 V = normalize(cameraPosition - vWPos);
        float dist = distance(cameraPosition, vWPos);
        // Pantulan bergoyang: gelombang pelan, riak hujan, dan sisa kasar permukaan.
        vec2 wob = vec2(sin(vWPos.x * 2.1 + vWPos.z * 3.3 + uTime * 1.6), sin(vWPos.z * 2.7 - vWPos.x * 1.9 + uTime * 1.9)) * ${o.water ? '0.02' : '0.006'};
        wob += vec2(sin(vWPos.z * 9.0 + uTime * 3.1), sin(vWPos.x * 8.0 - uTime * 2.7)) * ${o.water ? '0.008' : '0.0025'};
        if (uRain > 0.02 && dist < 28.0) wob += (ripple(vWPos.xz * 2.2, uTime) + ripple(vWPos.xz * 3.7 + 5.3, uTime * 1.2)) * 0.03 * uRain * (1.0 - dist / 28.0);
        ${o.ground ? 'wob += nW.xz * 0.05 * (1.0 - puddle) + clamp(stepped.rg, -1.5, 1.5) * 0.06 * pool;' : ''}
        vec4 rp = uReflectM * vec4(vWPos, 1.0);
        vec2 ruv = rp.xy / rp.w + wob / (0.6 + dist * 0.06);
        vec3 refl = uSkyRefl;
        if (uReflectOn > 0.5) {
          float blur = ${o.ground ? '(1.0 - puddle) * 0.05' : '0.006'};
          refl = texture2D(uReflect, ruv).rgb * 0.34;
          refl += (texture2D(uReflect, ruv + vec2(0.0, blur)).rgb + texture2D(uReflect, ruv - vec2(0.0, blur)).rgb) * 0.21;
          refl += (texture2D(uReflect, ruv + vec2(blur * 0.25, blur * 2.0)).rgb + texture2D(uReflect, ruv - vec2(blur * 0.25, blur * 2.0)).rgb) * 0.12;
        }
        float fres = pow(1.0 - saturate(V.y), 3.0);
        float k = ${o.water ? '0.25 + 0.6 * fres' : 'uWet * mix(0.1 + 0.55 * fres, 0.3 + 0.65 * fres, puddle) * smoothstep(0.6, 0.92, nW.y + puddle)'};
        outgoingLight = mix(outgoingLight, refl, k);
        ${o.ground ? 'outgoingLight += (uSkyRefl + 0.04) * min(stepped.a, 1.2) * pool * 0.55;' : ''}
      }
      #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => JSON.stringify(o) + standard;
  return mat;
}

export type Layer = 'plain' | 'plaster' | 'tile' | 'metal' | 'wood' | 'soil' | 'paving' | 'asphalt' | 'foliage' | 'cloth' | 'window' | 'tower' | 'water' | 'glow';
/** Ukuran satu ubin tekstur dalam meter. */
export const TILE_SIZE: Partial<Record<Layer, number>> = { plaster: 3, tile: 1.3, metal: 1.6, wood: 1.5, soil: 3.5, paving: 2, asphalt: 3.2 };

export const glowMaterial = new THREE.MeshBasicMaterial({ color: '#3a3632' });
export function layerMaterials(): Record<Layer, THREE.Material> {
  const textured = (k: keyof typeof TEXTURES, normal: number, o: Opts, extra: THREE.MeshStandardMaterialParameters = {}) =>
    enhance(new THREE.MeshStandardMaterial({ vertexColors: true, ...TEXTURES[k](), normalScale: new THREE.Vector2(normal, normal), roughness: 1, ...extra }), o);
  return {
    plain: enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { wet: true }),
    plaster: textured('plaster', 0.7, { wet: true }), tile: textured('tile', 1.1, { wet: true }),
    metal: textured('metal', 1, { wet: true }, { metalness: 0.15 }), wood: textured('wood', 0.6, { wet: true }), soil: textured('soil', 1.1, { wet: true }),
    paving: textured('paving', 0.9, { ground: true }), asphalt: textured('asphalt', 1.5, { ground: true }),
    foliage: enhance(new THREE.MeshLambertMaterial({ vertexColors: true }), { sway: 0.045 }),
    cloth: enhance(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 0.07 }),
    window: enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15 }), { windows: true }),
    tower: enhance(new THREE.MeshLambertMaterial({ vertexColors: true }), { tower: true }),
    water: enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2 }), { water: true }),
    glow: glowMaterial,
  };
}
