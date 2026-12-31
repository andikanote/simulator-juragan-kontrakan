import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxGeo, paint, signTexture } from './build';
import { enhance } from './materials';

// Gerobak bakso dari model 3D karya PandhuWibowo (CC BY 4.0), diringankan oleh scripts/gerobak.mjs.
// Kedua gerobak memakai satu berkas. Gerobak kedua dicat, lalu atap, papan nama, dan perlengkapannya dibuat di sini.
/** Jarak palang gagang di belakang titik tengah, dan tingginya saat gerobak diparkir di atas kakinya. */
const BAR = 1.137, UP = 0.83;
/** Letak tangan penjual di palang: setengah jarak kedua tangan, tinggi, dan jarak di depan badannya. */
export const GRIP: [number, number, number] = [0.27, 0.95, 0.42];
const RADIUS = 0.33;
/** Kayu: seperti model aslinya. Terpal: cat biru toska dan krem, atap terpal melengkung. */
type Style = 'kayu' | 'terpal';

/** Cat di atas kayu: bodi bawah dan rangka atas beda warna. Bagian kayu yang sudah aus tetap terlihat, isi etalase tidak ikut dicat. */
function painted<T extends THREE.Material>(mat: T): T {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh = position.y * length(modelMatrix[1].xyz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb; float rg = c.r / max(c.g, 0.002), gb = c.g / max(c.b, 0.002), shade = dot(c, vec3(0.3, 0.6, 0.1));
          float wood = smoothstep(2.1, 2.7, rg) * (1.0 - smoothstep(5.0, 7.0, rg)) * smoothstep(1.5, 2.1, gb);
          vec3 coat = vHigh < 0.86 ? vec3(0.025, 0.21, 0.23) : vec3(0.62, 0.46, 0.22);
          diffuseColor.rgb = mix(c, coat * clamp(shade / 0.085, 0.45, 1.35), wood * 0.94); }`);
  };
  mat.customProgramCacheKey = () => `${key}cat`;
  return mat;
}

/** Atap terpal melengkung bergaris dengan rumbai di tepinya. Panjangnya searah z. */
function canopy(): THREE.BufferGeometry {
  const L = 0.9, W = 0.45, LOW = 1.875, TALL = 0.3, STRIPES = 12, ARC = 14, parts: THREE.BufferGeometry[] = [], cols = ['#1f5fa8', '#ece6d6'];
  const at = (a: number, k = 0): [number, number] => [-Math.cos(a) * (W + k), LOW + Math.sin(a) * (TALL + k)];
  const quads = (list: number[][][], color: string) => {
    const pos = list.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flat()), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); parts.push(paint(g, color));
  };
  for (let s = 0; s < STRIPES; s++) {
    const z0 = -L + (2 * L * s) / STRIPES, z1 = z0 + (2 * L) / STRIPES, top: number[][][] = [];
    for (let i = 0; i < ARC; i++) {
      const [x0, y0] = at((Math.PI * i) / ARC), [x1, y1] = at((Math.PI * (i + 1)) / ARC);
      top.push([[x0, y0, z0], [x0, y0, z1], [x1, y1, z1], [x1, y1, z0]]);
    }
    // Rumbai: tiap garis punya satu lengkung di kedua sisi.
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
      const u0 = i / 6, u1 = (i + 1) / 6, d = (u: number) => LOW - 0.015 - Math.sin(Math.PI * u) * 0.045, z = (u: number) => z0 + (z1 - z0) * u, x = side * W;
      const q = [[x, LOW, z(u0)], [x, d(u0), z(u0)], [x, d(u1), z(u1)], [x, LOW, z(u1)]]; top.push(side < 0 ? q : q.reverse());
    }
    quads(top, cols[s % 2]);
  }
  for (const side of [-1, 1]) {
    // Penutup setengah lingkaran di kedua ujung, sedikit masuk ke dalam.
    const z = side * (L - 0.1), fan: number[][][] = [];
    for (let i = 0; i < ARC; i++) { const [x0, y0] = at((Math.PI * i) / ARC, -0.012), [x1, y1] = at((Math.PI * (i + 1)) / ARC, -0.012), q = [[0, LOW, z], [x0, y0, z], [x1, y1, z], [0, LOW, z]]; fan.push(side < 0 ? q : q.reverse()); }
    quads(fan, cols[0]);
    // Rangka besi melengkung di tepi terpal.
    const rib = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const [x, y] = at((Math.PI * i) / 12, 0.004); return new THREE.Vector3(x, y, side * L); })), 24, 0.012, 6);
    parts.push(paint(rib.toNonIndexed(), '#c9ccd0'));
  }
  return bare(parts);
}
/** Satukan bentuk berwarna yang tidak memakai tekstur. */
function bare(parts: THREE.BufferGeometry[]) {
  return mergeGeometries(parts.map((p) => { const g = p.index ? p.toNonIndexed() : p; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; }))!;
}
/** Spatbor roda dan dua kursi plastik di depan. */
function extras(axle: THREE.Vector3, wheelX: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const fender = new THREE.CylinderGeometry(RADIUS + 0.045, RADIUS + 0.045, 0.09, 18, 1, true, -Math.PI * 0.42, Math.PI * 0.84).toNonIndexed();
    // Lengkungnya dihadapkan ke atas, di sekeliling poros roda.
    fender.rotateZ(Math.PI / 2); fender.computeBoundingBox();
    const b = fender.boundingBox!; if (b.max.y + b.min.y < 0.01) fender.rotateX(Math.abs(b.max.z + b.min.z) > 0.05 ? (b.max.z + b.min.z > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.PI);
    fender.translate(side * wheelX, axle.y, axle.z); parts.push(paint(fender, '#c8402c'));
  }
  // Kursi plastik ditumpuk miring dan diikat di muka gerobak.
  for (let i = 0; i < 2; i++) {
    const z = 0.755 + i * 0.05, y = 0.62 + i * 0.012;
    parts.push(boxGeo(0, y, z, 0.29, 0.29, 0.022, '#c22a22'));
    for (const x of [-1, 1]) for (const h of [-1, 1]) parts.push(boxGeo(x * 0.125, y + h * 0.125, z + 0.11, 0.03, 0.03, 0.22, '#b0241d'));
  }
  return bare(parts);
}

export class Cart {
  readonly root = new THREE.Group();
  /** Lampu di bawah atapnya, menyala saat gelap. */
  readonly lamp = new THREE.Vector4(0, -50, 0, 0);
  /** Jarak titik tengah gerobak di depan pendorongnya. */
  readonly ahead = BAR + GRIP[2];
  private tip = new THREE.Group(); private levels: THREE.Object3D[] = []; private wheels: THREE.Object3D[] = []; private bulb = new THREE.Vector3();
  private lift = 0; private most: number; private glow!: THREE.MeshStandardMaterial;

  constructor(model: THREE.Object3D, style: Style) {
    const ready = new Map<THREE.Material, THREE.Material>(), take = (from: THREE.MeshStandardMaterial) => {
      if (!ready.has(from)) {
        const m = from.clone();
        // Celah gelap sudah dibaca dari peta kekasaran, jadi peta AO yang sama tidak dipakai dua kali.
        m.aoMap = null; if (m.map) m.map.anisotropy = 4;
        if (m.name === 'kaca') m.depthWrite = false;
        if (m.name === 'lampu') this.glow = m; else enhance(m, m.name === 'badan' ? { wet: true } : {});
        ready.set(from, m.name === 'badan' && style === 'terpal' ? painted(m) : m);
      }
      return ready.get(from)!;
    };
    const axle = new THREE.Vector3(); let wheelX = 0;
    for (const level of ['dekat', 'jauh']) {
      const g = new THREE.Group();
      for (const part of model.children.filter((o) => o.name.startsWith(level)).map((o) => o.clone()) as THREE.Mesh[]) {
        if (style === 'terpal' && /atap|papan/.test(part.name)) continue;
        part.material = take(part.material as THREE.MeshStandardMaterial);
        part.castShadow = !/kaca|lampu|papan/.test(part.name); part.receiveShadow = true;
        if (part.name.includes('roda')) { this.wheels.push(part); axle.copy(part.position).setX(0); wheelX = Math.abs(part.position.x); }
        if (part.name.endsWith('lampu')) { part.geometry.computeBoundingBox(); part.geometry.boundingBox!.getCenter(this.bulb).multiply(part.scale); }
        g.add(part);
      }
      this.levels.push(g);
    }
    // Gerobak miring di poros rodanya, supaya kakinya terangkat saat didorong.
    this.tip.position.copy(axle);
    for (const g of this.levels) { g.position.copy(axle).negate(); this.tip.add(g); }
    if (style === 'terpal') {
      const own = new THREE.Group(), body = new THREE.Mesh(bare([canopy(), extras(axle, wheelX)]), enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }), { wet: true }));
      body.castShadow = body.receiveShadow = true; own.add(body);
      const board = (lines: string[], w: number, x: number, z: number, ry: number, map: THREE.Texture) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.21), enhance(new THREE.MeshStandardMaterial({ map, roughness: 0.55 })));
        m.name = lines[0]; m.position.set(x, 1.735, z); m.rotation.y = ry; m.receiveShadow = true; own.add(m);
      };
      const paper = { bg: '#f3c53a', fg: '#a3201a', border: '#1f5fa8', h: 0.21, radius: 0.01 }, long = signTexture(['BAKSO MALANG'], { ...paper, w: 1.32 }), short = signTexture(['BAKSO'], { ...paper, w: 0.56 });
      for (const side of [-1, 1]) { board(['BAKSO MALANG'], 1.32, side * 0.3235, 0, (side * Math.PI) / 2, long); board(['BAKSO'], 0.56, 0, side * 0.7435, side < 0 ? Math.PI : 0, short); }
      own.position.copy(axle).negate(); this.tip.add(own);
    }
    this.root.add(this.tip);
    this.most = Math.asin((GRIP[1] - 0.01 - UP) / (BAR + axle.z));
  }
  /** `moved` jarak yang baru ditempuh, `pushed` sedang didorong, `near` cukup dekat untuk model rapat. */
  update(dt: number, moved: number, pushed: boolean, near: boolean, dark: number) {
    this.lift = THREE.MathUtils.damp(this.lift, pushed ? this.most : 0, 7, dt);
    this.tip.rotation.x = this.lift;
    for (const w of this.wheels) w.rotation.x = (w.rotation.x + moved / RADIUS) % (Math.PI * 2);
    this.levels[0].visible = near; this.levels[1].visible = !near;
    this.glow.emissiveIntensity = 0.3 + dark * 5;
    this.root.updateMatrixWorld();
    const p = this.root.localToWorld(new THREE.Vector3().copy(this.bulb));
    this.lamp.set(p.x, p.y, p.z, this.root.visible ? dark * 1.5 : 0);
  }
}

/** Muat modelnya sekali untuk dua gerobak. Kalau gagal, hasilnya null dan permainan memakai gerobak bentuk lama. */
export async function loadCarts(): Promise<(Cart | null)[]> {
  try {
    const model = (await new GLTFLoader().loadAsync('/gerobak.glb')).scene;
    return [new Cart(model, 'kayu'), new Cart(model, 'terpal')];
  } catch (e) { console.warn('Model gerobak gagal dimuat, memakai bentuk lama.', e); return [null, null]; }
}
