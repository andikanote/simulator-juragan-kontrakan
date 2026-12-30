import * as THREE from 'three';
import { U } from './materials';

/** Pantulan planar: kampung dirender sekali lagi dari kamera yang dicerminkan di permukaan jalan. */
export class PlanarReflection {
  readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  private cam = new THREE.PerspectiveCamera();
  private look = new THREE.Vector3(); private rot = new THREE.Matrix4(); private plane = new THREE.Plane(); private clip = new THREE.Vector4(); private q = new THREE.Vector4();

  /** Pengganti pantulan selama pantulannya sendiri digambar. GPU menolak benda yang membaca gambar yang sedang ditulis. */
  private blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);

  constructor(private y: number) { U.uReflect.value = this.target.texture; this.blank.needsUpdate = true; }

  resize(w: number, h: number, scale: number) { this.target.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))); }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, main: THREE.PerspectiveCamera, hide: THREE.Object3D[]) {
    const { cam, look, rot, y } = this;
    main.updateMatrixWorld();
    rot.extractRotation(main.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(main.position);
    cam.position.set(main.position.x, 2 * y - main.position.y, main.position.z);
    cam.up.set(0, 1, 0).applyMatrix4(rot); cam.up.y *= -1;
    cam.lookAt(look.x, 2 * y - look.y, look.z);
    cam.near = main.near; cam.far = main.far;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(main.projectionMatrix);
    U.uReflectM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // Potong semua yang ada di bawah jalan supaya tidak ikut terpantul.
    const e = cam.projectionMatrix.elements;
    this.plane.set(new THREE.Vector3(0, 1, 0), -y).applyMatrix4(cam.matrixWorldInverse);
    this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    this.q.set((Math.sign(this.clip.x) + e[8]) / e[0], (Math.sign(this.clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    this.clip.multiplyScalar(2 / this.clip.dot(this.q));
    e[2] = this.clip.x; e[6] = this.clip.y; e[10] = this.clip.z + 1; e[14] = this.clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    const was = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; });
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    const on = U.uReflectOn.value;
    U.uReflect.value = this.blank; U.uReflectOn.value = 0;
    renderer.render(scene, cam);
    U.uReflect.value = this.target.texture; U.uReflectOn.value = on;
    renderer.setRenderTarget(old);
    hide.forEach((o, i) => { o.visible = was[i]; });
  }
}
