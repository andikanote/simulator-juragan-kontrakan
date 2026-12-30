import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BONES } from '../src/world/character';

const file = readFileSync(new URL('../public/pak-juned.glb', import.meta.url)), size = file.readUInt32LE(12), doc = JSON.parse(file.subarray(20, 20 + size).toString()), bin = file.subarray(28 + size);
const read = (i: number) => { const a = doc.accessors[i], at = doc.bufferViews[a.bufferView].byteOffset, n = a.count * ({ VEC4: 4, VEC3: 3, SCALAR: 1 } as Record<string, number>)[a.type]; return Array.from({ length: n }, (_, k) => (a.componentType === 5121 ? bin.readUInt8(at + k) : a.componentType === 5123 ? bin.readUInt16LE(at + k * 2) : bin.readFloatLE(at + k * 4))); };

describe('model Pak Juned', () => {
  const { attributes, indices } = doc.meshes[0].primitives[0];
  it('tulangnya sama urutan dan induknya dengan rangka di game', () => {
    const joints: number[] = doc.skins[0].joints, parent = (n: number) => doc.nodes.find((x: { children?: number[] }) => x.children?.includes(n))?.name;
    expect(joints.map((j) => doc.nodes[j].name)).toEqual(BONES.map(([n]) => n));
    BONES.forEach(([, p], i) => { if (p) expect(parent(joints[i])).toBe(p); });
  });
  it('bobot tiap titik genap 1 dan memakai tulang yang ada', () => {
    const w = read(attributes.WEIGHTS_0), j = read(attributes.JOINTS_0);
    let bad = 0;
    for (let i = 0; i < w.length; i += 4) if (Math.abs(w[i] + w[i + 1] + w[i + 2] + w[i + 3] - 1) > 1e-3) bad++;
    expect(bad).toBe(0); expect(j.every((b) => b < BONES.length)).toBe(true);
  });
  it('cukup ringan untuk dimuat di browser', () => {
    expect(doc.accessors[indices].count / 3).toBeLessThanOrEqual(60000); expect(file.length).toBeLessThan(2.6e6);
  });
});
