import * as THREE from 'three';

// Pemeriksaan mesh dan UV karakter untuk pengembang.
export const VIEWS = ['biasa', 'wireframe', 'UV checker', 'regangan UV', 'normal', 'kekasaran'];

export interface MeshReport {
  triangles: number; vertices: number; meshes: number; bones: number; shapes: number;
  /** Segitiga tanpa luas, segitiga yang bertumpuk persis, dan sisi yang dipakai lebih dari dua segitiga. */
  thin: number; doubled: number; crowded: number;
  /** Titik dengan bobot tulang yang jumlahnya bukan satu, dan banyaknya tulang terbanyak per titik. */
  badWeights: number; influences: number;
  /** Persen luas yang kerapatan texel-nya lebih dari dua kali atau kurang dari setengah sasaran, dan segitiga UV yang terbalik. */
  stretched: number; flipped: number; density: number;
}
export function inspect(meshes: THREE.Mesh[]): MeshReport {
  const out: MeshReport = { triangles: 0, vertices: 0, meshes: meshes.length, bones: 0, shapes: 0, thin: 0, doubled: 0, crowded: 0, badWeights: 0, influences: 0, stretched: 0, flipped: 0, density: 0 };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  let area = 0, off = 0, sum = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry, p = g.attributes.position, uv = g.attributes.uv, nor = g.attributes.normal, w = g.attributes.skinWeight, idx = g.index, count = (idx ?? p).count, seen = new Set<string>(), edges = new Map<string, number>(), points = new Set<string>();
    const at = (i: number) => (idx ? idx.getX(i) : i), key = (v: THREE.Vector3) => `${Math.round(v.x * 2e4)},${Math.round(v.y * 2e4)},${Math.round(v.z * 2e4)}`;
    out.shapes = Math.max(out.shapes, g.morphAttributes.position?.length ?? 0);
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) out.bones = (mesh as THREE.SkinnedMesh).skeleton.bones.length;
    let up = 0, back = 0;
    for (let i = 0; i < count; i += 3) {
      const [i0, i1, i2] = [at(i), at(i + 1), at(i + 2)];
      a.fromBufferAttribute(p, i0); b.fromBufferAttribute(p, i1); c.fromBufferAttribute(p, i2); out.triangles++;
      const k = [key(a), key(b), key(c)]; k.forEach((x) => points.add(x));
      const size = n.subVectors(b, a).cross(m.subVectors(c, a)).length() / 2;
      if (size < 1e-9) { out.thin++; continue; }
      const id = [...k].sort().join('|'); if (seen.has(id)) out.doubled++; seen.add(id);
      for (let e = 0; e < 3; e++) { const s = [k[e], k[(e + 1) % 3]].sort().join('|'); edges.set(s, (edges.get(s) ?? 0) + 1); }
      const [x0, y0] = [uv.getX(i0), uv.getY(i0)], flat = ((uv.getX(i1) - x0) * (uv.getY(i2) - y0) - (uv.getX(i2) - x0) * (uv.getY(i1) - y0)) / 2, d = Math.sqrt(Math.abs(flat) / size) * 0.1;
      if (n.dot(m.fromBufferAttribute(nor, i0)) > 0) { if (flat < 0) back++; else up++; }
      area += size; sum += d * size; if (d < 0.5 || d > 2) off += size;
    }
    // Arah UV dalam satu mesh harus seragam. Sisi yang minoritas dianggap terbalik.
    out.flipped += Math.min(up, back); out.vertices += points.size;
    for (const v of edges.values()) if (v > 2) out.crowded++;
    if (w) for (let i = 0; i < w.count; i++) { const l = [w.getX(i), w.getY(i), w.getZ(i), w.getW(i)]; if (Math.abs(l.reduce((x, y) => x + y) - 1) > 1e-3) out.badWeights++; out.influences = Math.max(out.influences, l.filter((x) => x > 0).length); }
  }
  out.stretched = (off / area) * 100; out.density = sum / area;
  return out;
}
