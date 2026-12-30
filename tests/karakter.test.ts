import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CREW, PAK_JUNED, TENANTS, makeCharacter, plantFeet, reachHand, type ClipName } from '../src/world/character';
import { EXPRESSIONS, Face, SHAPES, visemes } from '../src/world/face';
import { ELBOW, KNEE } from '../src/world/ik';
import { inspect } from '../src/world/inspect';

const looks = [PAK_JUNED, ...TENANTS.male, ...TENANTS.female, ...CREW], cast = looks.map((l) => makeCharacter(l));
const at = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
const bend = (ch: (typeof cast)[number], a: string, b: string, c: string) => { const [p, q, r] = [a, b, c].map((n) => at(ch.skeleton.getBoneByName(n)!)); return p.sub(q).angleTo(r.sub(q)); };

describe('skinning linear', () => {
  it('bobot tiap titik genap 1 dan paling banyak empat tulang, UV searah', () => {
    for (const ch of cast) {
      const r = inspect(ch.meshes());
      expect(r.badWeights).toBe(0); expect(r.influences).toBeLessThanOrEqual(4); expect(r.bones).toBe(35);
      expect(r.stretched).toBeLessThan(15);
    }
  });
  it('tidak ada segitiga yang melar atau sendi yang kempis di semua gerakan', () => {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), worst: Record<string, number> = {};
    for (const ch of [cast[0], cast[1], cast[3]]) for (const clip of Object.keys(ch.clips) as ClipName[]) {
      ch.play(clip, 0);
      for (let i = 0; i < 12; i++) {
        ch.update(ch.clips[clip].duration / 12); ch.root.updateMatrixWorld(true);
        for (const m of ch.meshes()) {
          const s = m as THREE.SkinnedMesh;
          if (!s.isSkinnedMesh || s.name === 'wajah') continue;
          (s.onBeforeRender as () => void)();
          const p = s.geometry.attributes.position, scale = ch.skeleton.bones[0].scale.y;
          for (let v = 0; v < p.count; v += 3 * 5) {
            const rest = a.fromBufferAttribute(p, v).distanceTo(b.fromBufferAttribute(p, v + 1)) * scale;
            if (rest < 0.02) continue;
            const now = s.getVertexPosition(v, a).applyMatrix4(s.skeleton.bones[0].matrixWorld.clone().identity()).distanceTo(s.getVertexPosition(v + 1, b));
            worst[`${s.name} ${clip}`] = Math.max(worst[`${s.name} ${clip}`] ?? 0, now / rest);
          }
        }
      }
    }
    const list = Object.entries(worst).sort((x, y) => y[1] - x[1]);
    console.log(list.slice(0, 8).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('\n'));
    expect(list[0][1]).toBeLessThan(3);
  });
});

describe('IK dua tulang', () => {
  it('telapak tangan sampai ke sasaran yang terjangkau dan siku tidak melewati batas', () => {
    for (const ch of cast) for (const [x, y, z] of [[0.3, 1.2, 0.4], [0.35, 1.5, 0.25], [0.2, 0.95, 0.35], [0.25, 1.3, 0.15]]) {
      const s = ch.skeleton.bones[0].scale.y, goal = new THREE.Vector3(x, y, z).multiplyScalar(s);
      ch.play('diam', 0); ch.update(0.01); reachHand(ch, 'L', goal);
      const palm = new THREE.Vector3(0, -0.08, 0.008).applyMatrix4(ch.skeleton.getBoneByName('tangan_L')!.matrixWorld), angle = bend(ch, 'lengan_atas_L', 'lengan_bawah_L', 'tangan_L');
      expect(palm.distanceTo(goal)).toBeLessThan(0.05);
      expect(angle).toBeGreaterThan(ELBOW.min - 0.01); expect(angle).toBeLessThan(ELBOW.max + 0.01);
    }
  });
  it('kaki tidak menembus undakan, lutut tetap ke depan, dan tidak ada lompatan', () => {
    for (const ch of cast) {
      ch.play('jalan', 0);
      let deep = 0, was: THREE.Vector3 | null = null, jump = 0;
      const ground = (z: number) => (z > 1 ? 0.15 : 0), speed = 1.9;
      for (let i = 0; i < 180; i++) {
        const z = (i / 60) * speed * 0.7; ch.speed(0.7); ch.update(1 / 60);
        ch.root.position.set(0, ground(z), z); plantFeet(ch, ground, 0, 1 / 60);
        for (const s of ['L', 'R']) {
          const foot = ch.skeleton.getBoneByName(`kaki_${s}`)!, knee = bend(ch, `paha_${s}`, `betis_${s}`, `kaki_${s}`);
          expect(knee).toBeGreaterThan(KNEE.min - 0.01);
          for (const p of [[0, -0.089, -0.06], [0, -0.089, 0.15]]) { const w = new THREE.Vector3(...p).applyMatrix4(foot.matrixWorld); if (Math.abs(w.z - 1) > 0.25) deep = Math.max(deep, ground(w.z) - w.y); }
        }
        const f = at(ch.skeleton.getBoneByName('kaki_L')!); if (was) jump = Math.max(jump, f.distanceTo(was)); was = f;
      }
      expect(deep).toBeLessThan(0.05); expect(jump).toBeLessThan(0.16);
    }
  });
});

describe('wajah', () => {
  it('semua mesh wajah punya blendshape ARKit yang sama', () => {
    for (const ch of cast) {
      const list = ch.meshes().filter((m) => m.morphTargetInfluences?.length === SHAPES.length);
      expect(list.length).toBeGreaterThanOrEqual(8);
      for (const m of list) expect(Object.keys(m.morphTargetDictionary!)).toEqual([...SHAPES]);
    }
  });
  it('dua belas ekspresi berpindah halus dan nilainya selalu 0 sampai 1', () => {
    expect(Object.keys(EXPRESSIONS)).toHaveLength(12);
    const f = new Face(), base = SHAPES.map(() => 0);
    let before = [...f.out], step = 0;
    for (const e of Object.keys(EXPRESSIONS) as (keyof typeof EXPRESSIONS)[]) {
      f.show(e);
      for (let i = 0; i < 90; i++) { f.update(1 / 60, base); f.out.forEach((v, k) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); if (k > 1) step = Math.max(step, Math.abs(v - before[k])); }); before = [...f.out]; }
      for (const [s, v] of Object.entries(EXPRESSIONS[e])) expect(f.out[SHAPES.indexOf(s as never)]).toBeGreaterThan((v as number) * 0.95);
    }
    expect(step).toBeLessThan(0.2);
  });
  it('kalimat diubah jadi gerak bibir', () => {
    expect(visemes('Pagi').map((v) => v.shape)).toEqual(['PP', 'aa', 'kk', 'I']);
  });
});
