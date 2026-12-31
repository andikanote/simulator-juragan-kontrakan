import type * as THREE from 'three';
import { YARD } from './layout';
import { BLUE, loadBuilding } from './mosque';

// Rumah Juragan dari model 3D karya PandhuWibowo (CC BY 4.0), diringankan oleh scripts/bangunan.mjs.
/** Titik nol modelnya. Tepi depan halamannya pas di belakang selokan, z 37. */
export const HOUSE = { x: (YARD.x0 + YARD.x1) / 2, z: 44.13 };
/** Tempat berdiri di depan pintu. */
export const HOUSE_DOOR = { x: HOUSE.x + 0.95, z: 41 };

/** Muat model rumah. Kalau gagal, hasilnya null dan kampung memakai rumah bentuk lama. */
export const loadHouse = (): Promise<THREE.Object3D | null> => loadBuilding('rumah', 'cluster_house_main', BLUE, HOUSE);
