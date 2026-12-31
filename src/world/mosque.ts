import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { enhance } from './materials';

// Musala dari model 3D karya PandhuWibowo (CC BY 4.0), diringankan oleh scripts/musala.mjs.
/** Titik tengah bangunannya. Pas di antara Rumah Juragan dan rumah sebelahnya, pintunya menghadap jalan. */
export const MOSQUE = { x: -16.5, z: 42.2 };

/** Kaca di model ini satu tekstur dengan pintu dan pengeras suara, jadi dikenali dari warnanya yang gelap kebiruan. */
function lit<T extends THREE.Material>(mat: T): T {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 c = diffuseColor.rgb; totalEmissiveRadiance += uLampColor * (1.0 - smoothstep(0.03, 0.06, max(c.r, max(c.g, c.b)))) * step(c.r, c.b) * smoothstep(0.3, 0.6, uNight) * 0.55; }`);
  };
  mat.customProgramCacheKey = () => `${key}kaca`;
  return mat;
}

/** Muat model musala. Kalau gagal, hasilnya null dan kampung memakai musala bentuk lama. */
export async function loadMosque(): Promise<THREE.Object3D | null> {
  try {
    const root = (await new GLTFLoader().loadAsync('/musala.glb')).scene;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      if (m.map) m.map.anisotropy = 4;
      enhance(m, { wet: true }); if (m.name === 'small_mosque_main') lit(m);
      mesh.castShadow = mesh.receiveShadow = true;
    });
    root.position.set(MOSQUE.x, 0, MOSQUE.z);
    root.updateMatrixWorld(true); root.traverse((o) => { o.matrixAutoUpdate = false; });
    return root;
  } catch (e) { console.warn('Model musala gagal dimuat, memakai bentuk lama.', e); return null; }
}
