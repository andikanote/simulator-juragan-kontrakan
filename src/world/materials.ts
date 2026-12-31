import * as THREE from 'three';
import { TEXTURES, characterTexture, noiseTexture } from './textures';

export const MAX_LAMPS = 16;
/** Tinggi atap tertinggi di peta teduh, dalam meter. */
export const ROOF_TOP = 12.75;
/** Peneduh yang bergerak di sekitar pemain: gerobak, kendaraan, dan payung. */
export const MAX_COVERS = 24;
/** Warna benda hitam 2700 K, untuk semua lampu di kampung. */
export const LAMP_2700K = new THREE.Color().setRGB(1, 0.663, 0.341, THREE.SRGBColorSpace);
/** Pengganti saat probe sedang digambar, karena tekstur tidak boleh dibaca sambil ditulis. */
export const NO_PROBE = new THREE.CubeTexture();

/** Nilai bersama untuk semua shader. */
export const U = {
  uTime: { value: 0 }, uWet: { value: 0 }, uPool: { value: 0 }, uRain: { value: 0 }, uNight: { value: 0 }, uCloud: { value: 0 },
  /** x dan z arah angin kali kuatnya, y waktu angin. */
  uWind: { value: new THREE.Vector3(0.3, 0, 0.15) },
  uLamps: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4(0, -99, 0, 0)) },
  uLampCount: { value: 0 },
  /** Senter: letak dan kuatnya, lalu arah cahayanya. */
  uTorch: { value: new THREE.Vector4(0, -99, 0, 0) }, uTorchWay: { value: new THREE.Vector3(0, 0, 1) },
  uLampColor: { value: LAMP_2700K },
  uReflect: { value: null as THREE.Texture | null }, uReflectM: { value: new THREE.Matrix4() }, uReflectOn: { value: 0 },
  uStep: { value: null as THREE.Texture | null }, uStepC: { value: new THREE.Vector2() }, uStepOn: { value: 0 },
  uSkyRefl: { value: new THREE.Color('#d99a63') }, uSkyTop: { value: new THREE.Color('#5a7aa8') }, uGround: { value: new THREE.Color('#5a5048') },
  uNoise: { value: noiseTexture() as THREE.Texture },
  /** Permukaan karakter, dan cara menampilkannya: 0 biasa, 1 wireframe, 2 UV checker, 3 regangan UV, 4 normal, 5 kekasaran. */
  uChar: { value: characterTexture() as THREE.Texture }, uView: { value: 0 },
  /** Karakter yang disorot tampilan itu, -1 berarti semuanya. */
  uPick: { value: -1 }, uWire: { value: new THREE.Vector4(0.02, 0.75, 0.95, 1) }, uChecker: { value: 1 },
  /** Tiga lampu khusus karakter, arahnya mengikuti kamera: utama, pengisi, dan tepi. */
  uKeyLight: { value: new THREE.Color(0, 0, 0) }, uFillLight: { value: new THREE.Color(0, 0, 0) }, uRimLight: { value: new THREE.Color(0, 0, 0) },
  uProbe: { value: NO_PROBE as THREE.Texture }, uProbeOn: { value: 0 },
  /** Tinggi atap dilihat dari atas, dan letaknya: x dan z awal, lalu satu per lebar dan panjangnya. Diisi oleh shelter.ts. */
  uRoof: { value: null as THREE.Texture | null }, uRoofBox: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** x, z, setengah lebar, dan setengah panjang tiap peneduh yang bergerak, lalu tingginya. */
  uCovers: { value: Array.from({ length: MAX_COVERS }, () => new THREE.Vector4(0, 0, -1, -1)) }, uCoverTop: { value: new Float32Array(MAX_COVERS) },
  /** 1 kalau detail dekat dan lapuk halus digambar. */
  uFocus: { value: new THREE.Vector3(0, -99, 0) }, uDetail: { value: 1 },
};

/** Jenis lapuk yang melintasi ubin tekstur. */
type Age = 'dinding' | 'atap' | 'logam' | 'jalan' | 'lantai' | 'tanah';
interface Opts { ground?: boolean; water?: boolean; windows?: boolean; tower?: boolean; sway?: number; tint?: boolean; age?: Age; env?: boolean; leaf?: boolean; /** Daun di model bangunan: basahnya tidak semengkilap benda lain. */ matte?: boolean; person?: boolean; /** Model bertekstur: hanya memakai tiga lampu karakter dan efek kehujanan. */ model?: boolean; packed?: boolean; self?: number; vertex?: (s: string) => string; key?: string }

/** Angin yang sama untuk daun, kain, dan rumput: ayunan besar, lalu getar kecil. */
export const WIND = `vec3 windAt(vec3 p, float flex) {
  float t = uTime, gust = 0.55 + 0.45 * sin(t * 0.43 + p.x * 0.07 + p.z * 0.05) * sin(t * 0.27 + p.z * 0.09);
  float a = sin(t * 1.5 + p.x * 0.5 + p.z * 0.35) * 0.6 + 0.5, b = sin(t * 5.3 + p.x * 3.1 + p.y * 2.3 + p.z * 2.7);
  return (vec3(uWind.x, 0.0, uWind.z) * a * gust + vec3(b, 0.6 * sin(t * 4.1 + p.z * 3.7 + p.x), b * 0.7) * length(uWind.xz) * 0.16) * flex;
}`;

const AGE: Record<Age, string> = {
  // Cipratan tanah di kaki tembok, aliran air dari atas, dan cat yang mengelupas sampai ke semen.
  dinding: `
    float along = abs(geoN.x) > abs(geoN.z) ? vWPos.z : vWPos.x, wall = 1.0 - smoothstep(0.3, 0.7, abs(geoN.y));
    vec4 n1 = texture2D(uNoise, vec2(along, vWPos.y) * 0.11 + 0.3), n2 = texture2D(uNoise, vec2(along * 0.55, vWPos.y * 0.045 + 0.4));
    diffuseColor.rgb *= 0.88 + n1.r * 0.22;
    float peel = smoothstep(0.79, 0.82, n1.r * 0.72 + n1.b * 0.28 + (1.0 - smoothstep(0.0, 1.6, vWPos.y)) * 0.09) * wall;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.31, 0.295, 0.27) * (0.75 + n1.b * 0.5), peel * 0.85);
    diffuseColor.rgb *= 1.0 - smoothstep(0.55, 0.9, n2.g) * 0.2 * wall;
    float splash = (1.0 - smoothstep(0.05, 0.42 + n1.g * 0.55, vWPos.y)) * wall;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.5, 0.41), splash * 0.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.095, 0.045), splash * smoothstep(0.55, 0.8, n1.g) * 0.55);`,
  atap: `
    vec4 n1 = texture2D(uNoise, vWPos.xz * 0.09), n2 = texture2D(uNoise, vWPos.xz * 0.31 + 0.5);
    diffuseColor.rgb *= 0.68 + n1.r * 0.5 + (n2.b - 0.5) * 0.25;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.055, 0.045), smoothstep(0.52, 0.85, n2.g) * 0.42);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.115, 0.05), smoothstep(0.62, 0.85, n1.g) * 0.55);`,
  logam: `
    float along = abs(geoN.x) > abs(geoN.z) ? vWPos.z : vWPos.x;
    vec4 n1 = texture2D(uNoise, vec2(along, vWPos.y + vWPos.z * 0.6) * 0.16), n2 = texture2D(uNoise, vec2(along * 0.6, vWPos.y * 0.07));
    float rust = smoothstep(0.6, 0.78, n1.r * 0.6 + n1.b * 0.2 + n2.g * 0.25);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.85 + n1.g * 0.2), mix(vec3(0.2, 0.065, 0.02), vec3(0.09, 0.035, 0.018), n1.b), rust * 0.85);`,
  // Debu di tepi, jejak ban yang licin, dan lumut dekat selokan.
  jalan: `
    vec4 n1 = texture2D(uNoise, vWPos.xz * 0.045), n2 = texture2D(uNoise, vWPos.xz * 0.21 + 0.3);
    float edge = smoothstep(3.1, 4.4, abs(vWPos.z - 28.5) + (n2.g - 0.5) * 1.2), lane = min(abs(abs(vWPos.z - 28.5) - 0.95), abs(abs(vWPos.z - 28.5) - 2.35));
    diffuseColor.rgb *= 0.78 + n1.r * 0.36 + (n2.r - 0.5) * 0.18;
    diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.1, 0.5, lane)) * 0.13;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.205, 0.15), (edge * 0.55 + smoothstep(0.62, 0.9, n1.g) * 0.22) * (1.0 - uWet * 0.7));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.075, 0.025), smoothstep(4.0, 4.4, abs(vWPos.z - 28.5)) * smoothstep(0.45, 0.7, n2.g) * 0.75);
    diffuseColor.rgb *= 1.0 - smoothstep(0.62, 0.92, n2.a) * smoothstep(0.45, 0.62, n1.r) * 0.45;`,
  lantai: `
    vec4 n1 = texture2D(uNoise, vWPos.xz * 0.06), n2 = texture2D(uNoise, vWPos.xz * 0.27 + 0.3);
    diffuseColor.rgb *= 0.76 + n1.r * 0.38 + (n2.r - 0.5) * 0.16;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.175, 0.125), smoothstep(0.5, 0.85, n1.g) * 0.38 * (1.0 - uWet * 0.6));
    float corner = smoothstep(23.0, 23.7, vWPos.z) * step(vWPos.z, 24.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.08, 0.03), smoothstep(0.4, 0.75, n2.g + corner * 0.35) * (corner * 0.7 + 0.12));`,
  tanah: `
    vec4 n1 = texture2D(uNoise, vWPos.xz * 0.07);
    diffuseColor.rgb *= 0.7 + n1.r * 0.5;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.105, 0.035), smoothstep(0.55, 0.8, n1.g) * 0.5);`,
};

/** Tambahkan lampu 2700K, basah, lapuk, pantulan, jendela menyala, dan goyangan angin ke material bawaan Three.js. */
export function enhance<T extends THREE.Material>(mat: T, o: Opts = {}): T {
  /** Semua benda ikut basah. Jalan dan air punya rumus sendiri, orang memakai efek kehujanan, dan gedung jauh tidak perlu. */
  const wets = !o.ground && !o.water && !o.person && !o.model && !o.tower;
  const standard = (mat as unknown as THREE.MeshStandardMaterial).isMeshStandardMaterial;
  if (o.sway || o.water) mat.userData.sway = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    if (o.person) sh.uniforms.uSelf = { value: o.self ?? 99 };
    if (o.vertex) sh.vertexShader = o.vertex(sh.vertexShader);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\nuniform float uTime, uRain; uniform vec3 uWind;
        ${o.sway ? WIND : ''}
        ${o.person ? `${o.packed ? '' : 'attribute float kind;'} varying float vKind; varying vec3 vRest, vBary; varying vec2 vCharUv;` : ''}`)
      // Warna instance hanya mengenai bagian putih, jadi ban, kaca, dan kulit tetap warnanya.
      .replace('#include <color_vertex>', `#include <color_vertex>
        ${o.person ? `vKind = ${o.packed ? 'skinWeight.z' : 'kind'}; vRest = position; vCharUv = uv; vBary = vec3(equal(ivec3(gl_VertexID % 3), ivec3(0, 1, 2)));` : ''}
        ${o.tint ? '#ifdef USE_INSTANCING_COLOR\n if (!(color.r == color.g && color.g == color.b && color.r > 0.5)) vColor.rgb = color.rgb;\n#endif' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${o.sway ? `transformed += windAt(position, ${o.sway.toFixed(3)});` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vWPos = (modelMatrix * wp).xyz; }`);
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWPos;
      ${o.person ? `varying float vKind; varying vec3 vRest, vBary; varying vec2 vCharUv; float clothFold = 0.0; vec4 charTex = vec4(0.5);
      uniform sampler2DArray uChar; uniform int uView, uPick, uSelf; uniform vec4 uWire; uniform float uChecker; uniform vec3 uKeyLight, uFillLight, uRimLight;` : ''}
      ${o.model ? 'uniform vec3 uKeyLight, uFillLight, uRimLight;' : ''}
      uniform float uTime, uWet, uPool, uRain, uNight, uReflectOn, uProbeOn, uDetail;
      uniform vec4 uLamps[${MAX_LAMPS}];
      uniform int uLampCount;
      uniform vec4 uTorch; uniform vec3 uTorchWay;
      uniform vec3 uLampColor, uSkyRefl, uSkyTop, uGround;
      uniform sampler2D uReflect, uNoise;
      uniform samplerCube uProbe;
      uniform mat4 uReflectM;
      uniform vec3 uFocus;
      uniform sampler2D uStep; uniform vec2 uStepC; uniform float uStepOn;
      uniform sampler2D uRoof; uniform vec4 uRoofBox;
      vec4 stepped = vec4(0.0); float pool = 0.0;
      // Basah di titik ini, dan alur air yang sedang turun di dinding.
      float soak = 0.0, runs = 0.0, pan = 0.0;
      float puddle = 0.0, cavity = 1.0;
      vec3 geoN = vec3(0.0, 1.0, 0.0);
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      // Pantulan sekitar: langit menurut arahnya, ditimpa probe yang mengikuti pemain.
      vec3 around(vec3 R, float rough) {
        vec3 sky = mix(uSkyRefl, uSkyTop, smoothstep(0.0, 0.7, R.y)), c = mix(uGround, sky, smoothstep(-0.12 - rough * 0.4, 0.1 + rough * 0.4, R.y));
        if (uProbeOn > 0.5 && rough < 0.62) c = mix(textureLod(uProbe, R, rough * 7.0).rgb, c, smoothstep(0.4, 0.62, rough));
        return c;
      }
      float roofAt(vec2 p) { vec2 q = (p - uRoofBox.xy) * uRoofBox.zw; return any(lessThan(q, vec2(0.0))) || any(greaterThan(q, vec2(1.0))) ? 0.0 : textureLod(uRoof, q, 0.0).r * ${ROOF_TOP.toFixed(2)}; }
      // 1 kalau titik ini kena hujan. Dinding dilihat miring ke luar, jadi bagian atas di bawah teritisan kering dan bagian bawahnya kena tempias.
      float openSky(vec3 p, vec3 n) {
        vec2 side = n.xz / max(length(n.xz), 0.001);
        float up = smoothstep(0.35, 0.8, abs(n.y)), top = 1.0, wall = 1.0;
        if (up > 0.0) top = 1.0 - smoothstep(0.2, 0.45, roofAt(p.xz) - p.y);
        if (up < 1.0) for (int i = uDetail > 0.5 ? 0 : 1; i < (uDetail > 0.5 ? 3 : 2); i++) { float d = 0.25 + float(i) * 0.4; wall *= 1.0 - smoothstep(0.1, 0.6, roofAt(p.xz + side * d) - p.y - d * 3.2); }
        return mix(wall, top, up) * smoothstep(-0.6, -0.3, n.y);
      }
      /** Air meresap: benda berpori menggelap, benda licin mengkilap, dan di sisi tegak airnya mengalir turun. */
      void soakIn(vec3 n, inout vec3 color, inout float rough) {
        if (uWet < 0.01) return;
        float up = smoothstep(0.35, 0.8, n.y), along = abs(n.x) > abs(n.z) ? vWPos.z : vWPos.x;
        float late = texture2D(uNoise, up > 0.5 ? vWPos.xz * 0.21 : vec2(along * 0.21, vWPos.y * 0.13)).r;
        soak = openSky(vWPos, n) * smoothstep(late - 0.25, late + 0.25, uWet * 1.5 - 0.25);
        runs = soak * (1.0 - up) * smoothstep(0.44, 0.66, texture2D(uNoise, vec2(along * 1.3, vWPos.y * 0.09 + uTime * 0.045 * step(0.02, uRain))).g);
        // Lantai dan atap yang benar-benar datar menahan genangan tipis di beberapa tempat.
        pan = soak * uPool * smoothstep(0.96, 0.99, n.y) * smoothstep(0.47, 0.6, texture2D(uNoise, vWPos.xz * 0.17 + 0.4).r);
        float porous = smoothstep(0.4, 0.85, rough);
        color *= 1.0 - soak * mix(0.2, 0.46 + 0.16 * up, porous) - runs * 0.2;
        // Warna benda basah lebih pekat.
        color = max(mix(vec3(dot(color, vec3(0.3, 0.59, 0.11))), color, 1.0 + soak * 0.22), 0.0);
        rough = mix(rough, mix(0.34, 0.16, max(up, runs)), soak * (0.6 + 0.3 * max(up, runs))); rough = mix(rough, 0.06, pan);
      }
      // Riak tetes hujan: cincin yang melebar di tiap kotak kecil.
      vec2 ripple(vec2 p, float t) {
        vec2 id = floor(p), g = fract(p) - 0.5; float r = h21(id); float k = fract(t * (0.8 + r * 0.6) + r * 7.0);
        vec2 c = (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.5; vec2 d = g - c; float l = length(d);
        float w = sin((l - k * 0.45) * 60.0) * smoothstep(0.07, 0.0, abs(l - k * 0.45)) * (1.0 - k);
        return d / max(l, 0.01) * w;
      }`);
    if (standard) {
      f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        geoN = inverseTransformDirection(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), viewMatrix);
        float up = smoothstep(0.35, 0.8, abs(geoN.y));
        #if defined(USE_ROUGHNESSMAP) && ${o.model ? 0 : 1}
          cavity = smoothstep(0.02, 0.5, texelRoughness.r);
          diffuseColor.rgb *= 0.78 + cavity * 0.22;
        #endif
        ${o.model ? 'roughnessFactor = max(0.32, roughnessFactor * (1.0 - uRain * 0.2)); diffuseColor.rgb *= 1.0 - uRain * 0.18;' : ''}
        ${o.age ? `{ ${AGE[o.age]} ${o.age === 'logam' ? 'roughnessFactor = mix(roughnessFactor, 0.95, rust);' : ''} }` : ''}
        ${o.person ? `{
          // 0 kulit, 1 kain, 2 rambut, 3 sepatu. Pola tenun dan pori hanya terlihat dari dekat.
          float near = 1.0 - smoothstep(4.0, 11.0, length(vViewPosition)), cloth = step(0.5, vKind) * step(vKind, 1.5), hair = step(1.5, vKind) * step(vKind, 2.5);
          vec4 fold = texture2D(uNoise, vec2(vRest.x + vRest.z, vRest.y * 0.55) * 0.9);
          float kind = floor(vKind + 0.5), eye = float(kind == 4.0), metal = float(kind == 6.0), plastic = float(kind == 7.0);
          charTex = texture(uChar, vec3(vCharUv, kind < 4.0 ? kind : kind == 5.0 ? 4.0 : kind == 6.0 ? 5.0 : 3.0));
          diffuseColor.rgb *= 1.0 + cloth * ((fold.r - 0.5) * 0.34 + (charTex.b - 0.55) * 0.5 * near) + hair * (texture2D(uNoise, vec2((vRest.x + vRest.z) * 6.0, vRest.y * 0.8)).b - 0.5) * 0.7 * near;
          diffuseColor.rgb *= 1.0 + (1.0 - cloth) * (1.0 - hair) * (1.0 - eye) * (charTex.b - 0.5) * 0.35 * near;
          // Kekasaran per texel, dipakai langsung oleh GGX bawaan MeshStandardMaterial.
          roughnessFactor = eye > 0.5 ? 0.14 : plastic > 0.5 ? 0.42 : clamp(charTex.a, 0.05, 1.0);
          // Kehujanan: kain menggelap, permukaan lain sedikit lebih licin, tetapi tidak sampai seperti plastik.
          roughnessFactor *= 1.0 - uRain * (cloth * 0.16 + (1.0 - cloth) * (1.0 - eye) * 0.24);
          cavity = eye > 0.5 ? 1.0 : clamp(charTex.b * 1.9, 0.35, 1.0);
          diffuseColor.rgb *= 1.0 - uRain * cloth * 0.25;
          clothFold = cloth * (fold.r * 0.02 + fold.g * 0.006 * near);
          // Jahitan mengikuti sambungan UV di setiap potong kain.
          float seam = cloth * near * (1.0 - smoothstep(0.03, 0.08, abs(vCharUv.x)));
          diffuseColor.rgb *= 1.0 - seam * 0.28 * step(0.35, fract(vCharUv.y * 6.0)); clothFold -= seam * 0.0016;
          // Garis halus di dahi dan sudut mata.
          if (kind == 0.0 && vRest.y > 1.5 && vRest.z > 0.06) {
            float brow = exp(-pow((vRest.y - 1.685) / 0.014, 2.0)) * (1.0 - smoothstep(0.05, 0.09, abs(vRest.x))), crow = exp(-pow((abs(vRest.x) - 0.095) / 0.012, 2.0) - pow((vRest.y - 1.608) / 0.014, 2.0));
            clothFold += near * 0.00022 * (brow * sin(vRest.y * 620.0 + sin(vRest.x * 30.0)) + crow * sin((vRest.y - 1.608) * 700.0 / (0.6 + abs(vRest.x) * 4.0)));
          }
        }` : ''}
        ${o.ground ? `
        // Air berkumpul di cekungan: gabungan noda besar dan tinggi kerikil.
        float stain = texture2D(roughnessMap, vWPos.xz * 0.043 + 0.17).b * 0.62 + texture2D(roughnessMap, vWPos.zx * 0.117).b * 0.38;
        float open = uWet > 0.01 ? openSky(vWPos, vec3(0.0, 1.0, 0.0)) : 1.0;
        puddle = open * smoothstep(0.5 - uPool * 0.08, 0.57 - uPool * 0.07, 1.0 - stain - texelRoughness.r * 0.05 + 0.03) * uPool * up;
        pool = puddle;
        // Air yang terinjak menyibak, sehingga dasar jalannya terlihat sebentar.
        vec2 stepUv = (vWPos.xz - uStepC) / 36.0 + 0.5;
        if (uStepOn > 0.5 && all(greaterThan(stepUv, vec2(0.0))) && all(lessThan(stepUv, vec2(1.0)))) { stepped = texture2D(uStep, stepUv); puddle *= 1.0 - min(stepped.b, 1.0) * 0.95; }
        // Tidak basah serentak: bagian tinggi dan berangin lebih dulu kering.
        float dryness = texture2D(uNoise, vWPos.xz * 0.083 + 0.6).r * 0.7 + texelRoughness.r * 0.3;
        float film = smoothstep(dryness - 0.25, dryness + 0.25, uWet * 1.5 - 0.25) * up * (0.2 + 0.8 * open);
        diffuseColor.rgb *= 1.0 - film * 0.42 - puddle * 0.22;
        roughnessFactor = mix(roughnessFactor, 0.42, film);
        roughnessFactor = mix(roughnessFactor, 0.04, puddle);` : wets ? 'soakIn(geoN, diffuseColor.rgb, roughnessFactor);' : ''}`);
    } else if (wets) f = f.replace('#include <specularmap_fragment>', `#include <specularmap_fragment>
      { float rough = 0.8; geoN = ${o.leaf ? 'vec3(0.0, 1.0, 0.0)' : 'inverseTransformDirection(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), viewMatrix)'}; soakIn(geoN, diffuseColor.rgb, rough); }`);
    if (o.person) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = abs(vKind - 6.0) < 0.5 ? 0.92 : 0.0;');
    if (o.ground) f = f.replace('#include <normal_fragment_maps>', `vec3 flatN = normal;
        #include <normal_fragment_maps>
        #ifdef USE_NORMALMAP_TANGENTSPACE
        if (uDetail > 0.5) { float close = 1.0 - smoothstep(5.0, 13.0, length(vViewPosition)); if (close > 0.0) { vec3 dn = texture2D(normalMap, vNormalMapUv * 3.7 + 0.31).xyz * 2.0 - 1.0; normal = normalize(normal + tbn * vec3(dn.xy * normalScale * 0.5 * close, 0.0)); } }
        #endif
        normal = normalize(mix(normal, flatN, max(puddle * 0.95, film * 0.4)));
        normal = normalize(normal + (viewMatrix * vec4(stepped.r, 0.0, stepped.g, 0.0)).xyz * pool * 0.55);`);
    // Daun yang berada di antara kamera dan Pak Juned dibuat berlubang halus, supaya Pak Juned tetap terlihat.
    if (o.leaf) f = f.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        { // Dihitung di layar: hanya daun yang lebih dekat ke kamera dan menutupi siluet badannya. Tanaman di samping atau di belakangnya tetap utuh.
          vec3 body = (viewMatrix * vec4(uFocus, 1.0)).xyz, leafAt = -vViewPosition; float ahead = leafAt.z - body.z;
          if (body.z < 0.0 && ahead > 0.25) {
            float off = length((leafAt.xy * (body.z / min(leafAt.z, -0.01)) - body.xy) / vec2(0.6, 1.15)), keep = max(smoothstep(0.8, 1.1, off), 1.0 - smoothstep(0.25, 0.6, ahead));
            // Tajuk pohon di antara kamera dan pemain memudar seluruhnya di sekitar garis pandang, jadi kamera tidak pernah terkurung daun.
            float wide = length(cross(leafAt, normalize(body))), crown = smoothstep(0.7, 1.4, vWPos.y - uFocus.y) * smoothstep(0.25, 0.9, ahead);
            keep = min(keep, max(smoothstep(2.2, 3.4, wide), 1.0 - crown));
            if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= keep) discard;
          } }`);
    // Lipatan kain memiringkan normal, bukan hanya menggelapkan warna.
    if (o.person) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // Normal map tangent-space: tangen dan bitangen diturunkan dari UV, jadi tetap benar setelah tulang dan blendshape bergerak.
        if (abs(vKind - 4.0) > 0.5) {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vCharUv), s1 = dFdy(vCharUv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float m = max(dot(T, T), dot(B, B));
          if (m > 1e-14) { vec2 t = charTex.rg * 2.0 - 1.0; mat3 frame = mat3(T * inversesqrt(m), B * inversesqrt(m), normal); normal = normalize(frame * vec3(t * (vKind < 0.5 ? 0.45 : vKind < 1.5 ? 0.8 : vKind > 6.5 ? 0.15 : vKind > 4.5 ? 0.6 : 1.0), sqrt(max(0.05, 1.0 - dot(t, t))))); }
        }
        { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(clothFold) * r1 + dFdy(clothFold) * r2) * 1.4 + normal * 1e-9); }`);
    // Daun tembus cahaya dan kulit yang sedikit menyebarkan cahaya merah.
    if (o.leaf) f = f.replace('#include <lights_lambert_pars_fragment>', THREE.ShaderChunk.lights_lambert_pars_fragment
      .replace('vec3 irradiance = dotNL * directLight.color;', `float back = saturate(dot(-geometryNormal, directLight.direction)) * 0.45 + pow(saturate(dot(-geometryViewDir, directLight.direction)), 4.0) * 0.55;
        vec3 irradiance = (dotNL * 0.8 + 0.14) * directLight.color + directLight.color * back * vec3(0.95, 1.0, 0.35);`));
    if (o.person) f = f.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment
      .replace(/reflectedLight\.directDiffuse \+= irradiance/, `float rawNL = dot(geometryNormal, directLight.direction);
        vec3 soft = (vKind < 0.5 ? mix(vec3(dotNL), saturate((vec3(rawNL) + vec3(0.32, 0.12, 0.06)) / vec3(1.32, 1.12, 1.06)), 0.8) : vec3(dotNL)) * directLight.color;
        reflectedLight.directDiffuse += soft`));
    if (o.person || o.model) f = f.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        { IncidentLight three; three.visible = true;
          three.direction = normalize(vec3(0.62, 0.5, 0.6)); three.color = uKeyLight; RE_Direct(three, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          three.direction = normalize(vec3(-0.8, 0.15, 0.6)); three.color = uFillLight; RE_Direct(three, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          three.direction = normalize(vec3(-0.45, 0.6, -0.75)); three.color = uRimLight; RE_Direct(three, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`);
    if (o.person) f = f.replace('#include <opaque_fragment>', `if (uView > 0 && (uPick < 0 || uPick == uSelf)) {
          if (uView == 1) {
            // Garis di sisi segitiga dan titik di sudutnya, di atas permukaan aslinya.
            vec3 w = fwidth(vBary), e = smoothstep(vec3(0.0), w * 1.05, vBary); float edge = 1.0 - min(e.x, min(e.y, e.z)), m = max(vBary.x, max(vBary.y, vBary.z)), dot3 = smoothstep(1.0 - max(w.x, max(w.y, w.z)) * 2.4, 1.0, m) * (1.0 - smoothstep(0.06, 0.16, max(w.x, max(w.y, w.z))));
            outgoingLight = mix(outgoingLight, mix(uWire.rgb, vec3(1.0), dot3 * 0.7), max(edge, dot3) * uWire.a);
          } else if (uView == 2) {
            // Satu petak 5 cm. Segitiga kecil di dalamnya menunjuk ke arah V.
            vec2 g = vCharUv * 2.0 / uChecker, c = floor(g), q = fract(g); float odd = mod(c.x + c.y, 2.0), line = step(0.95, max(q.x, q.y)), arrow = step(0.25, q.y) * step(q.y, 0.75) * step(abs(q.x - 0.5), (0.75 - q.y) * 0.45);
            vec3 hue = 0.5 + 0.5 * cos(6.2832 * vec3(c.x * 0.125, c.x * 0.125 + 0.33, c.y * 0.125 + 0.67)); outgoingLight = mix(mix(vec3(0.85), hue * 0.75, 0.55) * (odd > 0.5 ? 1.0 : 0.3), vec3(odd > 0.5 ? 0.05 : 0.9), max(line * 0.8, arrow * 0.7));
            if (!gl_FrontFacing) outgoingLight = vec3(1.0, 0.0, 0.6);
          } else if (uView == 3) {
            // Kerapatan texel dibanding sasaran 10 cm per ubin: hijau pas, merah meregang, biru terlalu rapat.
            vec3 px = dFdx(vRest), py = dFdy(vRest); vec2 tx = dFdx(vCharUv), ty = dFdy(vCharUv); float d = log2(sqrt(abs(tx.x * ty.y - tx.y * ty.x) / max(length(cross(px, py)), 1e-12)) * 0.1);
            outgoingLight = d < 0.0 ? mix(vec3(0.05, 0.6, 0.12), vec3(0.8, 0.03, 0.02), min(-d / 1.5, 1.0)) : mix(vec3(0.05, 0.6, 0.12), vec3(0.03, 0.12, 0.8), min(d / 1.5, 1.0));
          } else if (uView == 4) outgoingLight = pow(normal * 0.5 + 0.5, vec3(2.2));
          else outgoingLight = vec3(pow(roughnessFactor, 2.2));
        }
        #include <opaque_fragment>`);
    if (standard) f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= 0.6 + 0.4 * cavity;');
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 nW = inverseTransformDirection(normal, viewMatrix);
      vec3 lampSum = vec3(0.0);
      for (int i = 0; i < ${MAX_LAMPS}; i++) {
        if (i >= uLampCount) break;
        vec3 d = uLamps[i].xyz - vWPos; float r2 = dot(d, d);
        if (uLamps[i].w > 0.0 && r2 < 200.0) { float w = 1.0 - r2 / 200.0; lampSum += uLamps[i].w * w * w * max(0.0, dot(nW, d * inversesqrt(r2)) * 0.8 + 0.2) / (1.0 + r2 * 0.32); }
      }
      totalEmissiveRadiance += diffuseColor.rgb * uLampColor * lampSum;
      // Senter: lingkaran terang dengan pusat lebih kuat dan tepi yang memudar.
      if (uTorch.w > 0.0) {
        vec3 d = uTorch.xyz - vWPos; float r2 = dot(d, d);
        if (r2 < 324.0) { vec3 L = d * inversesqrt(max(r2, 1e-4)); float c = dot(-L, uTorchWay), spot = smoothstep(0.88, 0.955, c) * 0.55 + smoothstep(0.955, 0.985, c), w = 1.0 - r2 / 324.0;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.95, 0.82) * uTorch.w * spot * w * w * max(0.0, dot(nW, L) * 0.7 + 0.3) / (1.0 + r2 * 0.05); }
      }
      ${o.windows ? `{ float r = h21(floor(vWPos.xz * 0.7) + floor(vWPos.y * 0.5) * 3.7); totalEmissiveRadiance += uLampColor * smoothstep(0.25 + r * 0.5, 0.35 + r * 0.5, uNight) * step(0.42, r) * (0.5 + r * 1.2) * (0.75 + 0.25 * sin(vWPos.x * 9.0) * sin(vWPos.z * 9.0)); }` : ''}
      ${o.tower ? `{ vec2 q = vec2(abs(nW.x) > 0.5 ? vWPos.z : vWPos.x, vWPos.y) * vec2(0.9, 0.62); vec2 c = floor(q), g = fract(q);
        float w = step(0.18, g.x) * step(g.x, 0.82) * step(0.3, g.y) * step(g.y, 0.8) * (1.0 - step(0.5, abs(nW.y)));
        diffuseColor.rgb *= 1.0 - w * 0.38; float r = h21(c + 11.0); totalEmissiveRadiance += uLampColor * w * smoothstep(0.2 + r * 0.4, 0.4 + r * 0.4, uNight) * step(0.55, r) * 1.3; }` : ''}`);
    if (o.ground || o.water) f = f.replace('#include <opaque_fragment>', `{
        vec3 V = normalize(cameraPosition - vWPos);
        float dist = distance(cameraPosition, vWPos);
        // Pantulan bergoyang: gelombang pelan, riak hujan, dan sisa kasar permukaan.
        vec2 wob = vec2(sin(vWPos.x * 2.1 + vWPos.z * 3.3 + uTime * 1.6), sin(vWPos.z * 2.7 - vWPos.x * 1.9 + uTime * 1.9)) * ${o.water ? '0.02' : '0.004'} * (0.5 + length(vec2(uRain, 0.5)));
        wob += vec2(sin(vWPos.z * 9.0 + uTime * 3.1), sin(vWPos.x * 8.0 - uTime * 2.7)) * ${o.water ? '0.008' : '0.0015'};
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
        float fres = pow(1.0 - saturate(V.y), 4.0);
        float k = ${o.water ? '0.2 + 0.6 * fres' : 'mix(film * (0.04 + 0.5 * fres), 0.14 + 0.8 * fres, puddle) * smoothstep(0.6, 0.92, nW.y + puddle)'};
        outgoingLight = mix(outgoingLight, refl, k);
        ${o.ground ? 'outgoingLight += (uSkyRefl + 0.04) * min(stepped.a, 1.2) * pool * 0.55;' : ''}
      }
      #include <opaque_fragment>`);
    else if (standard && o.env) f = f.replace('#include <opaque_fragment>', `{
        vec3 V = normalize(cameraPosition - vWPos);
        vec3 F0 = mix(vec3(0.04), diffuseColor.rgb, metalnessFactor);
        float fr = pow(1.0 - saturate(dot(V, nW)), 5.0), g = 1.0 - roughnessFactor * 0.85;
        outgoingLight += around(reflect(-V, nW), roughnessFactor) * (F0 + (max(vec3(g), F0) - F0) * fr) * g * (0.5 + 0.5 * cavity);
      }
      #include <opaque_fragment>`);
    // Lapisan air tipis memantulkan sekitarnya, paling jelas di sisi atas dan dari sudut landai.
    if (wets) f = f.replace('#include <opaque_fragment>', `if (soak > 0.01) {
        vec3 V = normalize(cameraPosition - vWPos), N = normalize(mix(nW, ${o.leaf ? 'nW' : 'geoN'}, 0.6)); float up = smoothstep(0.35, 0.8, N.y), far = length(vViewPosition);
        if (uRain > 0.02 && up > 0.1 && far < 16.0) { vec2 r = ripple(vWPos.xz * 5.0, uTime * 1.1); N = normalize(N + vec3(r.x, 0.0, r.y) * 0.5 * uRain * up * (1.0 - far / 16.0)); }
        float away = 1.0 - saturate(dot(V, N)), fr = pow(away, 5.0);
        vec3 mirror = around(reflect(-V, N), mix(0.22, 0.05, pan));
        ${o.leaf || o.matte ? 'outgoingLight += mirror * soak * (0.01 + 0.1 * fr);' : `outgoingLight += mirror * soak * (0.022 + 0.05 * runs + mix(0.5 * fr, 0.6 * pow(away, 3.5), up));
        outgoingLight = mix(outgoingLight, mirror, pan * (0.12 + 0.6 * pow(away, 3.0)));`}
      }
      #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => JSON.stringify(o) + standard;
  return mat;
}

export type Layer = 'plain' | 'plaster' | 'concrete' | 'brick' | 'ceramic' | 'tile' | 'metal' | 'wood' | 'soil' | 'paving' | 'asphalt' | 'foliage' | 'cloth' | 'window' | 'tower' | 'water' | 'glow';
/** Ukuran satu ubin tekstur dalam meter. */
export const TILE_SIZE: Partial<Record<Layer, number>> = { plaster: 3, concrete: 2.6, brick: 1, ceramic: 1.6, tile: 1.3, metal: 1.6, wood: 1.5, soil: 3.5, paving: 2, asphalt: 3.2 };

export const glowMaterial = new THREE.MeshBasicMaterial({ color: '#3a3632' });
export function layerMaterials(): Record<Layer, THREE.Material> {
  const textured = (k: keyof typeof TEXTURES, normal: number, o: Opts, extra: THREE.MeshStandardMaterialParameters = {}) =>
    enhance(new THREE.MeshStandardMaterial({ vertexColors: true, ...TEXTURES[k](), normalScale: new THREE.Vector2(normal, normal), roughness: 1, ...extra }), o);
  return {
    plain: enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), { env: true }),
    plaster: textured('plaster', 0.55, { age: 'dinding' }), concrete: textured('concrete', 0.5, { age: 'dinding' }), brick: textured('brick', 1.1, { age: 'dinding' }),
    ceramic: textured('ceramic', 0.5, { env: true }), tile: textured('tile', 1.2, { age: 'atap' }),
    metal: textured('metal', 1, { age: 'logam', env: true }, { metalness: 0.35 }), wood: textured('wood', 0.8, {}), soil: textured('soil', 1.1, { age: 'tanah' }),
    paving: textured('paving', 0.9, { ground: true, age: 'lantai' }), asphalt: textured('asphalt', 1.2, { ground: true, age: 'jalan' }),
    foliage: enhance(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 0.1, leaf: true }),
    cloth: enhance(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 0.12, leaf: true }),
    window: enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08 }), { windows: true, env: true }),
    tower: enhance(new THREE.MeshLambertMaterial({ vertexColors: true }), { tower: true }),
    water: enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2 }), { water: true }),
    glow: glowMaterial,
  };
}
