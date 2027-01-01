import * as THREE from 'three';
import { callName } from '../sim/owner';
import type { GameState, ShopId } from '../sim/types';
import { shopIds, shopOf } from '../sim/usaha';
import { sign } from './build';

/** Letak tiap toko di seberang jalan, sama dengan kios di kampung.ts. */
export const SHOP_X: Record<ShopId, number> = { fotokopi: 8.6, bengkel: 17.2, pulsa: -25.8, pangkas: -34.4 };
/** Papan kecil di bawah nama toko: dijual, atau milik juragan. */
export class OwnedShops {
  private signs = new Map<ShopId, { mesh: THREE.Mesh; text: string }>();
  constructor(private scene: THREE.Scene) {}
  sync(s: GameState) {
    for (const id of shopIds) {
      const mine = !!shopOf(s, id), text = mine ? `Milik ${callName(s.owner)}` : 'Dijual, cek Kontrak.in', was = this.signs.get(id);
      if (was?.text === text) continue;
      if (was) { this.scene.remove(was.mesh); was.mesh.geometry.dispose(); const m = was.mesh.material as THREE.MeshLambertMaterial; m.map?.dispose(); m.dispose(); }
      const mesh = sign([text], { w: 1.9, h: 0.3, bg: mine ? '#1f6b46' : '#e2b53a', fg: mine ? '#fff' : '#3a2a10', border: '#fff' });
      mesh.position.set(SHOP_X[id], 2.2, 37.13); mesh.rotation.y = Math.PI; this.scene.add(mesh); this.signs.set(id, { mesh, text });
    }
  }
}
