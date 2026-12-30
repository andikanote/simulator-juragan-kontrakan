import * as THREE from 'three';
import { NO_PROBE, U } from './materials';

/** Probe pantulan yang mengikuti pemain. Satu sisi kubus digambar tiap beberapa frame, jadi biayanya tersebar. */
export class Probe {
  private target = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private cube = new THREE.CubeCamera(0.4, 160, this.target);
  private face = 0; private wait = 0; private ready = false;

  /** `every` adalah jarak antar sisi dalam frame, 0 berarti mati. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, every: number, hide: THREE.Object3D[]) {
    if (!every) { U.uProbeOn.value = 0; return; }
    if (this.ready && ++this.wait < every) return;
    this.wait = 0;
    const { cube } = this;
    if (cube.coordinateSystem !== renderer.coordinateSystem) { cube.coordinateSystem = renderer.coordinateSystem; cube.updateCoordinateSystem(); }
    if (this.face === 0) { cube.position.set(at.x, at.y + 1.7, at.z); cube.updateMatrixWorld(true); }
    const was = hide.map((o) => o.visible), old = renderer.getRenderTarget();
    hide.forEach((o) => { o.visible = false; });
    U.uProbe.value = NO_PROBE; U.uProbeOn.value = 0;
    do {
      this.target.texture.mipmapsAutoUpdate = this.face === 5;
      renderer.setRenderTarget(this.target, this.face);
      renderer.clear();
      renderer.render(scene, cube.children[this.face] as THREE.PerspectiveCamera);
      if (this.face === 5) this.ready = true;
      this.face = (this.face + 1) % 6;
    } while (!this.ready);
    renderer.setRenderTarget(old);
    hide.forEach((o, i) => { o.visible = was[i]; });
    U.uProbe.value = this.target.texture; U.uProbeOn.value = 1;
  }
}
