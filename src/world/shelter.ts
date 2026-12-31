import * as THREE from 'three';
import { MAX_COVERS, ROOF_TOP, U } from './materials';

export interface Cover { x: number; z: number; hx: number; hz: number; top: number }

/** Lapisan khusus untuk benda yang bisa meneduhi. */
const LAYER = 5, SIZE = 768;
/** Daerah yang dipetakan: seluruh kampung yang bisa didatangi. Di luar ini semuanya dianggap kena hujan. */
const BOX = { x0: -46, z0: -34, w: 92, d: 92 };

/**
 * Peta tinggi atap dari atas, supaya lantai teras, bawah kanopi, dan dinding di bawah teritisan tetap kering saat hujan.
 * Hujan yang turun juga berhenti di sini. Saluran merah untuk bangunan, hijau untuk tajuk pohon yang masih meneteskan sebagian hujan.
 * Dibuat sekali, lalu dibuat ulang hanya kalau ada bangunan yang berubah.
 */
export class Shelter {
  private cam = new THREE.OrthographicCamera(-BOX.w / 2, BOX.w / 2, BOX.d / 2, -BOX.d / 2, 1, 80);
  private mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: `varying float vY; void main() { vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      p = modelMatrix * p; vY = p.y; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying float vY; void main() { gl_FragColor = vec4(vec3(clamp(vY / ${ROOF_TOP.toFixed(2)}, 0.0, 1.0)), 1.0); }`,
  });
  private data = new Uint8Array(SIZE * SIZE * 2);
  private map = new THREE.DataTexture(this.data, SIZE, SIZE, THREE.RGFormat);
  private count = 0;

  constructor(crowns: { x: number; z: number; r: number; top: number }[]) {
    // Atas gambar adalah z kecil, jadi baris pertama yang dibaca adalah z terbesar.
    this.cam.position.set(BOX.x0 + BOX.w / 2, 60, BOX.z0 + BOX.d / 2);
    this.cam.up.set(0, 0, -1); this.cam.lookAt(this.cam.position.x, 0, this.cam.position.z);
    this.cam.layers.set(LAYER); this.cam.updateMatrixWorld();
    this.map.minFilter = this.map.magFilter = THREE.LinearFilter;
    for (const t of crowns) {
      const k = SIZE / BOX.w, cx = (t.x - BOX.x0) * k, cy = (BOX.z0 + BOX.d - t.z) * k, r = t.r * k, h = Math.min(255, (t.top / ROOF_TOP) * 255);
      for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(SIZE - 1, cy + r); y++) for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(SIZE - 1, cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) { const i = (y * SIZE + x) * 2 + 1; this.data[i] = Math.max(this.data[i], h); }
    }
    U.uRoof.value = this.map; U.uRoofBox.value.set(BOX.x0, BOX.z0 + BOX.d, 1 / BOX.w, -1 / BOX.d);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, roots: THREE.Object3D[]) {
    for (const r of roots) r.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.layers.enable(LAYER); });
    const target = new THREE.WebGLRenderTarget(SIZE, SIZE), px = new Uint8Array(SIZE * SIZE * 4), old = renderer.getRenderTarget();
    const was = { back: scene.background, alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color()) };
    scene.background = null; scene.overrideMaterial = this.mat; renderer.setClearColor(0, 1);
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, this.cam);
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, px);
    scene.background = was.back; scene.overrideMaterial = null; renderer.setClearColor(was.color, was.alpha);
    renderer.setRenderTarget(old); target.dispose();
    // Kabel, tiang, dan ranting lebih sempit dari setengah meter tidak dihitung sebagai atap.
    let a = new Uint8Array(SIZE * SIZE); for (let i = 0; i < a.length; i++) a[i] = px[i * 4];
    for (const pick of [Math.min, Math.max]) for (const step of [1, SIZE]) {
      const b = a.slice();
      for (let i = 2 * step; i < a.length - 2 * step; i++) b[i] = pick(a[i - 2 * step], a[i - step], a[i], a[i + step], a[i + 2 * step]);
      a = b;
    }
    for (let i = 0; i < a.length; i++) this.data[i * 2] = a[i];
    this.map.needsUpdate = true;
  }

  /** Peneduh yang bergerak, yang terdekat lebih dulu. */
  move(covers: Cover[], at: { x: number; z: number }) {
    const near = covers.map((c) => ({ c, d: (c.x - at.x) ** 2 + (c.z - at.z) ** 2 })).sort((a, b) => a.d - b.d).slice(0, MAX_COVERS), now = Math.max(near.length, this.count);
    for (let i = 0; i < now; i++) { const c = near[i]?.c; if (c) U.uCovers.value[i].set(c.x, c.z, c.hx, c.hz); else U.uCovers.value[i].set(0, 0, -1, -1); U.uCoverTop.value[i] = c?.top ?? 0; }
    this.count = near.length;
  }

  /** Tinggi benda pertama yang dikenai hujan di titik ini, 0 kalau langsung ke tanah. */
  top = (x: number, z: number) => {
    const c = Math.floor(((x - BOX.x0) / BOX.w) * SIZE), r = Math.floor(((BOX.z0 + BOX.d - z) / BOX.d) * SIZE);
    let h = c < 0 || r < 0 || c >= SIZE || r >= SIZE ? 0 : (this.data[(r * SIZE + c) * 2] / 255) * ROOF_TOP;
    for (let i = 0; i < this.count; i++) { const v = U.uCovers.value[i]; if (Math.abs(x - v.x) < v.z && Math.abs(z - v.y) < v.w) h = Math.max(h, U.uCoverTop.value[i]); }
    return h;
  };
}
