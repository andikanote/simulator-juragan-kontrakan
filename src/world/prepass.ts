import * as THREE from 'three';

/** Sisi satu petak dalam meter. Petak di luar pandangan tidak digambar. */
const CELL = 24;

/**
 * Kedalaman bangunan tetap digambar lebih dulu tanpa warna. Setelah itu piksel yang tertutup tembok langsung dilewati kartu grafis,
 * sehingga bahan yang mahal (hujan, lampu, bayangan) hanya dihitung untuk permukaan yang benar-benar terlihat.
 */
export class Prepass {
  /** Bagian jalan, disembunyikan saat pantulan digambar karena jalannya sendiri juga disembunyikan. */
  readonly ground: THREE.Mesh[] = [];
  readonly all: THREE.Mesh[] = [];
  /** Digeser sedikit ke belakang supaya permukaan aslinya selalu lolos. */
  private material = new THREE.MeshBasicMaterial({ colorWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });

  constructor(scene: THREE.Scene, roots: THREE.Object3D[], ground: THREE.Object3D[]) {
    const cells = { jalan: new Map<string, number[]>(), lain: new Map<string, number[]>() }, p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const root of roots) root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!Prepass.fits(mesh)) return;
      mesh.updateWorldMatrix(true, false);
      const pos = mesh.geometry.attributes.position, index = mesh.geometry.index, to = ground.includes(mesh) ? cells.jalan : cells.lain;
      for (let i = 0, n = index?.count ?? pos.count; i < n; i += 3) {
        p.forEach((v, k) => v.fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
        const key = `${Math.floor((p[0].x + p[1].x + p[2].x) / 3 / CELL)},${Math.floor((p[0].z + p[1].z + p[2].z) / 3 / CELL)}`;
        let list = to.get(key); if (!list) to.set(key, list = []);
        for (const v of p) list.push(v.x, v.y, v.z);
      }
    });
    for (const [name, map] of Object.entries(cells)) for (const list of map.values()) {
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list, 3)), m = new THREE.Mesh(g, this.material);
      g.computeBoundingSphere();
      m.renderOrder = -1; m.matrixAutoUpdate = false; m.name = 'kedalaman';
      scene.add(m); this.all.push(m); if (name === 'jalan') this.ground.push(m);
    }
  }

  /** Hanya benda padat yang diam: tidak tembus, tidak berlubang, tidak bergoyang, dan tidak digambar berulang. */
  static fits(mesh: THREE.Mesh): boolean {
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(mesh.material) || !mesh.visible) return false;
    const m = mesh.material as THREE.MeshStandardMaterial;
    return m.isMeshStandardMaterial && m.side === THREE.FrontSide && !m.transparent && m.alphaTest === 0 && m.depthWrite && !m.userData.sway && !m.userData.hole && mesh.matrixWorld.determinant() > 0;
  }
}
