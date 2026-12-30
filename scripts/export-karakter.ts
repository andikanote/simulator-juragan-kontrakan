// Ekspor karakter ke models/*.glb supaya bisa dibuka di Blender. Jalankan: npm run model
import { mkdirSync, writeFileSync } from 'node:fs';
import { Group, type Object3D } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { BONES, PAK_JUNED, TENANTS, makeCharacter, type Look } from '../src/world/character.ts';

// GLTFExporter memakai FileReader milik browser.
class Reader {
  result: ArrayBuffer | null = null;
  onloadend: (() => void) | null = null;
  readAsArrayBuffer(b: Blob) { void b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); }
}
Object.assign(globalThis, { FileReader: Reader });

mkdirSync('models', { recursive: true });
const looks: [string, Look][] = [['pak-juned', PAK_JUNED], ['penyewa-pria', TENANTS.male[0]], ['penyewa-wanita', TENANTS.female[0]]];
for (const [name, look] of looks) {
  const ch = makeCharacter(look, true, true);
  const scene = new Group();
  scene.name = name;
  scene.add(ch.root);
  const glb = (await new GLTFExporter().parseAsync(scene, { binary: true, animations: Object.values(ch.clips), onlyVisible: false })) as ArrayBuffer;
  writeFileSync(`models/${name}.glb`, Buffer.from(glb));
  let meshes = 0, tris = 0;
  ch.root.traverse((o: Object3D & { isMesh?: boolean; geometry?: { attributes: { position: { count: number } } } }) => { if (o.isMesh) { meshes++; tris += o.geometry!.attributes.position.count / 3; } });
  let inGame = 0;
  makeCharacter(look, name === 'pak-juned').root.traverse((o: Object3D & { isMesh?: boolean; geometry?: { attributes: { position: { count: number } } } }) => { if (o.isMesh) inGame += o.geometry!.attributes.position.count / 3; });
  console.log(`${name}.glb: ${BONES.length} tulang, ${meshes} mesh, ${tris} segitiga (${inGame} di game), ${(glb.byteLength / 1024).toFixed(0)} KB`);
}
