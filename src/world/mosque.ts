import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { enhance } from './materials';

// Musala dari model 3D karya PandhuWibowo (CC BY 4.0), diringankan oleh scripts/bangunan.mjs.
/** Titik tengah bangunannya. Pas di antara Rumah Juragan dan rumah sebelahnya, pintunya menghadap jalan. */
export const MOSQUE = { x: -16.5, z: 42.2 };

/** Kaca di model ini satu tekstur dengan pintu, kusen, dan pengeras suara, jadi dikenali dari warnanya: gelap kebiruan di musala, dan jauh lebih biru daripada merah di rumah. */
const DARK = 'step(c.r, c.b) * (1.0 - smoothstep(0.03, 0.06, max(c.r, max(c.g, c.b))))';
export const BLUE = 'smoothstep(1.2, 1.5, c.b / max(c.r, 0.002))';
function lit<T extends THREE.Material>(mat: T, pane: string): T {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 c = diffuseColor.rgb; totalEmissiveRadiance += uLampColor * ${pane} * smoothstep(0.3, 0.6, uNight) * 0.55; }`);
  };
  mat.customProgramCacheKey = () => `${key}kaca${pane}`;
  return mat;
}

/** Muat model musala. Kalau gagal, hasilnya null dan kampung memakai musala bentuk lama. */
export const loadMosque = () => loadBuilding('musala', 'small_mosque_main', DARK, MOSQUE);

/** `glass` nama bahan yang memuat kaca jendela dan `pane` cara mengenali kacanya, supaya menyala saat malam. */
export async function loadBuilding(file: string, glass: string, pane: string, at: { x: number; z: number }): Promise<THREE.Object3D | null> {
  try {
    const root = (await new GLTFLoader().loadAsync(`/${file}.glb`)).scene;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      if (m.map) m.map.anisotropy = 4;
      enhance(m, { matte: m.alphaTest > 0 }); if (m.name === glass) lit(m, pane);
      mesh.castShadow = mesh.receiveShadow = true;
    });
    root.position.set(at.x, 0, at.z);
    root.updateMatrixWorld(true); root.traverse((o) => { o.matrixAutoUpdate = false; });
    return root;
  } catch (e) { console.warn(`Model ${file} gagal dimuat, memakai bentuk lama.`, e); return null; }
}
