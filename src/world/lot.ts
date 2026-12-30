import * as THREE from 'three';
import { Builder, guard, type Collider } from './build';
import { IN_X, LANE, OUT_X } from './layout';
import { enhance } from './materials';

type P = { x: number; z: number };
const OPEN = 1.32, NEAR_Z = 3;

/** Palang di kedua gerbang. Kendaraannya ada di commute.ts. */
export class Lot {
  private bars: { x: number; arm: THREE.Object3D; angle: number }[] = [];

  constructor(scene: THREE.Scene, colliders: Collider[]) {
    const plain = enhance(new THREE.MeshLambertMaterial({ vertexColors: true }));
    for (const x of [IN_X, OUT_X]) {
      const px = x - LANE + 0.16, box = new Builder().box(px, 0, 19.72, 0.26, 0.95, 0.26, '#d8a52a').box(px, 0.95, 19.72, 0.3, 0.05, 0.3, '#2b2b2d').mesh(plain);
      colliders.push(guard(px, 19.72, 0.26, 0.26, 1));
      const b = new Builder(), len = LANE * 2 - 0.5;
      for (let i = 0; i < 9; i++) b.box(((i + 0.5) * len) / 9, -0.05, 0, len / 9, 0.1, 0.05, i % 2 ? '#f2efe8' : '#c62a22');
      const arm = new THREE.Group(), stick = b.mesh(plain);
      arm.position.set(px, 0.98, 19.72); arm.add(stick); scene.add(box, arm);
      this.bars.push({ x, arm, angle: 0 });
    }
  }

  /** Palang terangkat selagi ada orang atau truk di dekatnya, lalu turun lagi. */
  update(dt: number, around: P[]): boolean {
    let moved = false;
    for (const b of this.bars) {
      const want = around.some((p) => Math.abs(p.x - b.x) < LANE + 0.6 && Math.abs(p.z - 19.72) < NEAR_Z) ? OPEN : 0, was = b.angle;
      b.angle += THREE.MathUtils.clamp(want - b.angle, -dt * 1.3, dt * 4.2);
      if (b.angle !== was) { b.arm.rotation.z = b.angle; moved = true; }
    }
    return moved;
  }
}
