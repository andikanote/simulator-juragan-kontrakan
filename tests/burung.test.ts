import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Burung } from '../src/world/burung';
const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
const fly = (b: Burung, s: number, hour: number, p = { x: 20, z: 22 }, rain = 0) => { for (let t = 0; t < s; t += 1 / 20) b.update(1 / 20, hour, rain, p, []); };
describe('burung', () => {
  it('pagi bertengger dan mencari makan, lalu terbang kalau didekati', () => {
    const b = new Burung(new THREE.Scene(), () => true, () => 0, seeded(3)); let calls = 0; b.onCall = () => calls++; fly(b, 90, 8);
    const rest = b.list.filter((x) => x.mode === 'hinggap'), ground = rest.filter((x) => x.to.ground); expect(rest.length).toBeGreaterThan(6); expect(rest.some((x) => x.y > 4)).toBe(true); expect(ground.length).toBeGreaterThan(0); expect(calls).toBeGreaterThan(3); expect(calls).toBeLessThan(150);
    const g = ground[0]; b.update(1 / 20, 8, 0, { x: g.x + 1, z: g.z }, []); expect(g.mode).toBe('terbang');
  });
  it('malam dan hujan tidak ada burung', () => { const b = new Burung(new THREE.Scene(), () => true, () => 0, seeded(3)); fly(b, 60, 9); fly(b, 40, 19); expect(b.list).toHaveLength(0); fly(b, 20, 9, undefined, 0.8); expect(b.list).toHaveLength(0); });
});
