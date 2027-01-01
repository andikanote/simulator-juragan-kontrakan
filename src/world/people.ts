import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxGeo, paint } from './build';
import { BONES, PAK_JUNED, makeCharacter, pack, personGeometry, plantFeet, pourAt, reachHand, townClips, type Character, type Look } from './character';
import { GRIP } from './cart';
import { CUP, JAM, TITIR, sip } from './ketuk';
import { SALAT, keyAt } from './gerak-salat';
import { enhance } from './materials';

// Warga kampung: tulang dan animasi yang sama dengan karakter utama, tapi posenya dibaca GPU dari satu tekstur.
// Satu jenis badan hanya dua draw call (dekat dan jauh), berapa pun orangnya.
const BASE = { skin: '#a56e4b', hair: '#1f1a18', shirt: '#ffffff', collar: '#ffffff', bottom: '#ffffff' };
const BODIES: Record<string, Look> = {
  bapak: { ...BASE, shoes: '#3a2f28', sandal: true, kumis: true, belly: 0.05 }, pemuda: { ...BASE, shoes: '#d5d2ca' },
  sarung: { ...BASE, bottom2: '#c9c2b0', shoes: '#4a3a2c', sarung: true, peci: true, sandal: true }, hijab: { ...BASE, shoes: '#6d5547', hijab: '#ffffff', sandal: true },
  mbak: { ...BASE, shoes: '#8a5b4a', long: true }, pengendara: { ...BASE, shoes: '#2a2624', helm: '#ffffff' },
};
export type Body = keyof typeof BODIES;
export type Act = 'jalan' | 'lari' | 'dorong' | 'payung' | 'bawa' | 'diam' | 'bicara' | 'duduk' | 'sapu' | 'siram' | 'naik' | 'sapa' | 'sapaduduk'
  | 'pegang' | 'pungut' | 'serok' | 'buang' | 'tendang' | 'hitung' | 'jongkok' | 'sentil' | 'engklek' | 'sorak' | 'minum'
  | 'siaga' | 'patroli' | 'kentong' | 'pukul' | 'senter' | 'sorot' | 'ngopi' | 'obrolduduk' | 'regang'
  | 'takbir' | 'azan' | 'sedekap' | 'rukuk' | 'bangkit' | 'tahiyat' | 'tasyahud' | 'salam' | 'berdiri';
export type Prop = 'payung' | 'sapu' | 'gembor' | 'belanja' | 'kentongan' | 'senter' | 'pengki' | 'botol' | 'pemukul' | 'gelas';

export interface Person {
  body: Body; act: Act; /** 0-1 dalam satu putaran animasi. */ phase: number; x: number; y: number; z: number; rot: number; scale: number;
  shirt: THREE.Color; bottom: THREE.Color; head: THREE.Color; tone: number; prop?: Prop; propColor?: THREE.Color; visible: boolean;
  /** Barang di tangan kiri. */ left?: Prop; /** Barang yang sementara menggantikan `prop`, misalnya payung saat hujan. */ over?: Prop;
  /** Gerakan sebelumnya, untuk berpindah pose dengan halus. */ was?: Act; row?: number; last?: number; mix?: number;
}
const ROWS = 3, HAND = BONES.findIndex(([n]) => n === 'tangan_R'), PALM = new THREE.Vector3(-0.247, 0.72, 0.01);
const HAND_L = BONES.findIndex(([n]) => n === 'tangan_L'), PALM_L = new THREE.Vector3(0.247, 0.72, 0.01);
/** Bagian putaran sapu yang menyentuh tanah. Sisanya sapu diangkat dan kembali. */
export const TOUCH = [0.08, 0.5] as const;
/** Pegangan dan ujung sapu di ruang badan. Ujungnya mendorong ke depan di tanah, lalu kembali di udara. */
function sweepAt(t: number) {
  const push = t < TOUCH[1], k = push ? Math.max(0, (t - TOUCH[0]) / (TOUCH[1] - TOUCH[0])) : 1 - (t - TOUCH[1]) / (1 - TOUCH[1]), e = k * k * (3 - 2 * k), lift = push ? 0 : Math.sin(k * Math.PI) * 0.14;
  const tip = new THREE.Vector3(-0.06 + e * 0.14, 0.1 + lift, 0.55 + e * 0.42), way = new THREE.Vector3(0.13, -0.86, 0.38 + e * 0.14).normalize();
  return { tip, way, grip: tip.clone().addScaledVector(way, -1.02) };
}

interface Batch { solid: [THREE.BufferAttribute | null, Map<string, THREE.BufferAttribute>]; split?: Map<string, THREE.BufferAttribute>; mesh: THREE.InstancedMesh; pose: THREE.InstancedBufferAttribute; a: THREE.InstancedBufferAttribute; b: THREE.InstancedBufferAttribute; c: THREE.InstancedBufferAttribute; n: number }

export class People {
  private clips = new Map<string, { start: number; frames: number }>();
  private near = new Map<string, Batch>(); private far = new Map<string, Batch>(); private dots = new Map<string, Batch>(); private props = new Map<string, Batch>();
  /** Ujung corong gembor saat menyiram, dan jalur ujung sapu sepanjang satu ayunan, di ruang badan. */
  /** Letak kaca senter dan arah cahayanya di tiap frame gerakan yang memakai senter, di ruang badan. */
  readonly beams = new Map<string, { at: THREE.Vector3; way: THREE.Vector3 }[]>();
  readonly spout = new THREE.Vector3(); readonly tips: THREE.Vector3[] = [];
  private o = new THREE.Object3D();

  constructor(scene: THREE.Scene, private max: number) {
    const { texture, first } = this.bake();
    const tex = { value: texture };
    const vertex = (s: string, face = true) => s.replace('#include <common>', `#include <common>
      attribute vec4 skinIndex, skinWeight; attribute vec3 talk, wink; attribute vec4 pose; attribute vec4 dressA; attribute vec3 dressB, dressC;
      uniform sampler2D uPoses;
      mat4 poseOf(float bone, float row) { int x = int(bone) * 3, y = int(row); return transpose(mat4(texelFetch(uPoses, ivec2(x, y), 0), texelFetch(uPoses, ivec2(x + 1, y), 0), texelFetch(uPoses, ivec2(x + 2, y), 0), vec4(0.0, 0.0, 0.0, 1.0))); }
      mat4 personPose() {
        float start = floor(pose.x / 256.0), frames = pose.x - start * 256.0, blend = floor(pose.y) / 250.0, f = fract(pose.y) * frames, r0 = start + floor(f), r1 = start + mod(floor(f) + 1.0, frames), w = skinWeight.x / max(0.001, skinWeight.x + skinWeight.y);
        mat4 m = poseOf(skinIndex.x, r0) * (1.0 - fract(f)) + poseOf(skinIndex.x, r1) * fract(f);
        if (w < 0.99) m = m * w + (poseOf(skinIndex.y, r0) * (1.0 - fract(f)) + poseOf(skinIndex.y, r1) * fract(f)) * (1.0 - w);
        // Berpindah gerakan: pose terakhir sebelumnya memudar ke pose yang baru.
        if (blend < 0.99) { mat4 old = poseOf(skinIndex.x, pose.z) * w; if (w < 0.99) old += poseOf(skinIndex.y, pose.z) * (1.0 - w); m = old * (1.0 - blend) + m * blend; }
        return m;
      }`)
      .replace('#include <beginnormal_vertex>', 'mat4 posed = personPose();\n vec3 objectNormal = mat3(posed) * normal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = (posed * vec4(position' + (face ? ` + wink * (1.0 - smoothstep(0.0, 0.022, abs(fract(uTime * (0.2 + fract(pose.w) * 0.12) + fract(pose.w) * 7.0) - 0.5)))
        + talk * step(1.5, pose.w) * (0.5 + 0.5 * sin(uTime * 13.0 + pose.w * 40.0)) * smoothstep(-0.2, 0.4, sin(uTime * 1.7 + pose.w * 25.0))` : '') + ', 1.0)).xyz;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n float slot = skinWeight.w;\n vColor.rgb *= slot > 2.5 ? dressC : slot > 1.5 ? dressB : slot > 0.5 ? dressA.rgb : vec3(skinWeight.z < 0.5 ? dressA.a : 1.0);');
    const mat = enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { person: true, packed: true, vertex: (s) => vertex(s), key: 'warga' });
    const lit = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => { lit.call(mat, sh, r); sh.uniforms.uPoses = tex; };
    const depth = new THREE.MeshDepthMaterial();
    depth.onBeforeCompile = (sh) => { sh.uniforms.uPoses = tex; sh.vertexShader = vertex(sh.vertexShader, false).replace('#include <begin_vertex>', '').replace('vec3 transformed = (posed', 'mat4 posed = personPose();\n vec3 transformed = (posed'); };
    const batch = (g: THREE.BufferGeometry, name: string, shadow: boolean): Batch => {
      const geo = g.clone(), solid: Batch['solid'] = [geo.index, new Map(Object.entries(geo.attributes) as [string, THREE.BufferAttribute][])], at = (k: string, n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a; };
      const mesh = new THREE.InstancedMesh(geo, mat, max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.customDepthMaterial = depth; mesh.name = `warga ${name}`;
      scene.add(mesh);
      return { solid, mesh, pose: at('pose', 4), a: at('dressA', 4), b: at('dressB', 3), c: at('dressC', 3), n: 0 };
    };
    for (const [name, look] of Object.entries(BODIES)) { this.near.set(name, batch(personGeometry(look, 0.72), name, true)); this.far.set(name, batch(personGeometry(look, 0.3), name, true)); this.dots.set(name, batch(personGeometry(look, 0.12), name, false)); }
    for (const [name, geo] of Object.entries(propShapes(first))) this.props.set(name, batch(geo, name, true));
  }

  /** Matriks tulang tiap frame, 3 texel per tulang. Kaki sudah ditapakkan ke tanah sebelum disimpan. */
  private bake() {
    const ch = makeCharacter({ ...PAK_JUNED, sarung: false }), clips = townClips(), mixer = new THREE.AnimationMixer(ch.root), names = Object.keys(clips);
    let rows = 0;
    for (const n of names) { const frames = Math.round(clips[n].duration * 24); this.clips.set(n, { start: rows, frames }); rows += frames; }
    const w = BONES.length * ROWS, data = new Float32Array(w * rows * 4), first = new Map<string, THREE.Matrix4[]>(), m = new THREE.Matrix4();
    for (const n of names) {
      const { start, frames } = this.clips.get(n)!, action = mixer.clipAction(clips[n]).reset().play();
      for (let f = 0; f < frames; f++) {
        ch.root.position.set(0, 0, 0); mixer.setTime(f / 24);
        if (SALAT.includes(n)) { ch.root.position.z = keyAt(n, f).z; ch.root.updateMatrixWorld(true); }
        else if (n === 'duduk' || n === 'naik' || n === 'sapaduduk' || n === 'ngopi' || n === 'obrolduduk') ch.root.updateMatrixWorld(true); else plantFeet(ch, () => 0, n === 'lari' ? 0.13 : 0);
        this.hands(ch, n, f);
        ch.skeleton.bones.forEach((b, i) => {
          m.multiplyMatrices(b.matrixWorld, ch.skeleton.boneInverses[i]);
          if (f === 0) { if (!first.has(n)) first.set(n, []); first.get(n)!.push(m.clone()); }
          const e = m.elements, at = ((start + f) * w + i * ROWS) * 4;
          for (let r = 0; r < 3; r++) data.set([e[r], e[4 + r], e[8 + r], e[12 + r]], at + r * 4);
        });
      }
      action.stop();
    }
    ch.root.traverse((x) => { if ((x as THREE.Mesh).isMesh) (x as THREE.Mesh).geometry.dispose(); });
    const texture = new THREE.DataTexture(data, w, rows, THREE.RGBAFormat, THREE.FloatType); texture.needsUpdate = true;
    return { texture, first };
  }

  /** Tangan memegang barangnya dengan IK dua tulang: gagang sapu, gagang gerobak, dan setang motor. */
  private hands(ch: Character, clip: string, frame: number) {
    if (clip === 'dorong') for (const [s, k] of [['L', 1], ['R', -1]] as const) reachHand(ch, s, new THREE.Vector3(GRIP[0] * k, GRIP[1], GRIP[2]));
    if (SALAT.includes(clip)) { const k = keyAt(clip, frame); reachHand(ch, 'R', new THREE.Vector3(...k.r)); reachHand(ch, 'L', new THREE.Vector3(...k.l)); return; }
    if (clip === 'naik') for (const [s, k] of [['L', 1], ['R', -1]] as const) reachHand(ch, s, new THREE.Vector3(0.27 * k, 1.15, 0.62));
    const now = (i: number) => new THREE.Matrix4().multiplyMatrices(ch.skeleton.bones[i].matrixWorld, ch.skeleton.boneInverses[i]);
    if (clip === 'sapu' || clip === 'serok') {
      const { grip, tip, way } = sweepAt(frame / this.clips.get(clip)!.frames);
      if (!frame) { reachHand(ch, 'R', grip); this.rest.setFromRotationMatrix(ch.skeleton.bones[HAND].matrixWorld); }
      // Gagangnya kaku, jadi telapak ikut berputar searah gagang dan ujung sapu tetap di tanah.
      const turn = new THREE.Quaternion().setFromUnitVectors(sweepAt(0).way, way);
      this.hold(ch, grip, turn);
      reachHand(ch, 'L', grip.clone().addScaledVector(way, 0.34));
      if (clip === 'sapu') this.tips.push(tip);
    }
    const total = this.clips.get(clip)!.frames, t = frame / total, turnY = (a: number, pitch = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, a, 0, 'YXZ'));
    // Kentongan dipegang tetap di tangan kiri, dan pemukulnya mengenai sisinya tepat di detik ketukan.
    if (clip === 'siaga' || clip === 'patroli' || clip === 'kentong') {
      if (clip === 'siaga' && !frame) { reachHand(ch, 'L', BAMBOO); this.restL.setFromRotationMatrix(ch.skeleton.bones[HAND_L].matrixWorld); reachHand(ch, 'R', READY.palm); this.ready.setFromRotationMatrix(ch.skeleton.bones[HAND].matrixWorld); }
      this.hold(ch, BAMBOO, new THREE.Quaternion(), 'L', this.restL);
      if (clip !== 'patroli') this.swing(ch, clip === 'kentong' ? knockAt(t * total / 24, TITIR) : 0, READY, HIT);
    }
    if (clip === 'pukul') this.swing(ch, knockAt(t * total / 24, JAM), HIGH, GONG_HIT);
    if (clip === 'senter' || clip === 'sorot') {
      const a = Math.sin(t * Math.PI * 2) * (clip === 'senter' ? 0.42 : 0.7), pitch = clip === 'senter' ? 0.2 : 0.1 + Math.sin(t * Math.PI * 4) * 0.06, palm = new THREE.Vector3(-0.17, 1.1, 0.34).applyAxisAngle(new THREE.Vector3(0, 1, 0), a * 0.35);
      if (clip === 'senter' && !frame) { reachHand(ch, 'R', palm); this.lamp.setFromRotationMatrix(ch.skeleton.bones[HAND].matrixWorld); }
      this.hold(ch, palm, turnY(a, pitch), 'R', this.lamp);
      const list = this.beams.get(clip) ?? []; this.beams.set(clip, list);
      const way = new THREE.Vector3(0, 0, 1).applyQuaternion(turnY(a, pitch)); list.push({ at: PALM.clone().applyMatrix4(now(HAND)).addScaledVector(way, 0.19), way });
    }
    if (clip === 'ngopi') {
      // Tangan meraih gelas di meja, membawanya ke mulut, lalu menaruhnya di tempat semula.
      const { out, up: e } = sip(t), at = new THREE.Vector3(-0.16, 0.7, 0.34).lerp(new THREE.Vector3(CUP.x - 0.02, 0.645, CUP.z - 0.02), out).lerp(new THREE.Vector3(-0.07, 1.07, 0.27), e);
      if (!frame) { reachHand(ch, 'R', at); this.cup.setFromRotationMatrix(ch.skeleton.bones[HAND].matrixWorld); }
      this.hold(ch, at, turnY(0, -0.55 * e), 'R', this.cup);
    }
    // Kedua telapak menutup mata.
    if (clip === 'hitung') for (const [s, k] of [['L', 1], ['R', -1]] as const) reachHand(ch, s, new THREE.Vector3(0.05 * k, 1.53, 0.27));
    if (clip === 'siram') {
      const k = pourAt(frame / this.clips.get(clip)!.frames);
      if (!frame) { this.rest.setFromRotationMatrix(ch.skeleton.bones[HAND].matrixWorld); this.first.copy(now(HAND)); this.from.copy(PALM).applyMatrix4(this.first); return; }
      if (k > 0.001) this.hold(ch, this.from.clone().lerp(new THREE.Vector3(-0.13, 0.98, 0.36), k), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.62 * k));
      if (k > 0.999) this.spout.copy(ROSE).add(this.from).applyMatrix4(this.first.clone().invert()).applyMatrix4(now(HAND));
    }
  }
  private rest = new THREE.Quaternion(); private first = new THREE.Matrix4(); private from = new THREE.Vector3();
  private restL = new THREE.Quaternion(); private ready = new THREE.Quaternion(); private lamp = new THREE.Quaternion(); private cup = new THREE.Quaternion();
  /** Ayunkan pemukul dari siap (0) sampai kena (1). */
  private swing(ch: Character, k: number, from: Stick, to: Stick) {
    const way = from.way.clone().lerp(to.way, k).normalize();
    this.hold(ch, from.palm.clone().lerp(to.palm, k), new THREE.Quaternion().setFromUnitVectors(READY.way, way), 'R', this.ready);
  }
  /** Telapak di satu titik dengan putaran tertentu dari pose awal klipnya. */
  private hold(ch: Character, at: THREE.Vector3, turn: THREE.Quaternion, side: 'L' | 'R' = 'R', base = this.rest) {
    const hand = ch.keep(`tangan_${side}`);
    for (let i = 0; i < 4; i++) { reachHand(ch, side, at); hand.quaternion.copy(hand.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn.clone().multiply(base))); hand.updateMatrixWorld(true); }
  }
  private carried = CARRIED;
  private view = new THREE.Frustum(); private ball = new THREE.Sphere();
  /** Wireframe butuh segitiga yang terpisah, jadi atributnya dipecah hanya saat tampilan itu dipakai. */
  wire(on: boolean) {
    for (const b of [...this.near.values(), ...this.far.values(), ...this.dots.values(), ...this.props.values()]) {
      const g = b.mesh.geometry, [index, whole] = b.solid;
      if (on && !b.split && index) { const plain = new THREE.BufferGeometry(); whole.forEach((a, k) => plain.setAttribute(k, a)); plain.setIndex(index); b.split = new Map(Object.entries(plain.toNonIndexed().attributes) as [string, THREE.BufferAttribute][]); }
      g.setIndex(on && b.split ? null : index); (on && b.split ? b.split : whole).forEach((a, k) => g.setAttribute(k, a));
    }
  }
  private put(b: Batch, p: Person, color?: THREE.Color) {
    if (b.n >= this.max) return;
    const i = b.n++, clip = this.clips.get(p.act)!, shirt = color ?? p.shirt;
    b.mesh.setMatrixAt(i, this.o.matrix); b.pose.setXYZW(i, clip.start * 256 + clip.frames, Math.floor((p.mix ?? 1) * 250) + (p.phase - Math.floor(p.phase)) * 0.998, p.row ?? 0, (p.tone * 7.3) % 1 * 0.98 + (p.act === 'bicara' ? 2 : 0));
    b.a.setXYZW(i, shirt.r, shirt.g, shirt.b, p.tone); b.b.setXYZ(i, p.bottom.r, p.bottom.g, p.bottom.b); b.c.setXYZ(i, p.head.r, p.head.g, p.head.b);
  }
  /** Orang jauh, tidak perlu ikut digambar di pantulan. */
  get distant() { return [...this.dots.values()].map((b) => b.mesh); }
  /** Gambar semua orang. `sharp` jarak model rapat dalam meter. */
  update(list: Person[], cam: THREE.PerspectiveCamera, sharp: number, reach: number, dt = 0) {
    const eye = cam.position, view = this.view.setFromProjectionMatrix(this.o.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const all = [...this.near.values(), ...this.far.values(), ...this.dots.values(), ...this.props.values()], { o } = this;
    for (const b of all) b.n = 0;
    for (const p of list) {
      if (!p.visible) continue;
      if (p.act !== p.was) { if (p.was) { const c = this.clips.get(p.was)!; p.row = c.start + Math.floor((p.last ?? 0) * c.frames) % c.frames; p.mix = 0; } p.was = p.act; }
      p.mix = Math.min(1, (p.mix ?? 1) + dt / 0.22); p.last = p.phase - Math.floor(p.phase);
      const d = Math.hypot(p.x - eye.x, p.z - eye.z);
      // Orang yang menempel di kamera disembunyikan supaya tidak menutupi layar.
      if (d > reach || (d < 1.1 && Math.abs(p.y + 1.4 - eye.y) < 1.2)) continue;
      // Yang jauh tidak punya bayangan dan tidak ikut terpantul, jadi di luar layar tidak perlu digambar. Dilonggarkan 4 m untuk putaran kamera.
      if (d >= 34 && !view.intersectsSphere(this.ball.set(o.position.set(p.x, p.y + 1, p.z), 4))) continue;
      o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.rot, 0); o.scale.setScalar(p.scale); o.updateMatrix();
      this.put((d < sharp ? this.near : d < 34 ? this.far : this.dots).get(p.body as string)!, p);
      const held = p.over ?? p.prop;
      if (held && d < 60) this.put(this.props.get(held + (SWING.has(p.act) ? '' : (`${held}Bawa` as string) in this.carried ? 'Bawa' : ''))!, p, p.propColor);
      if (p.left && d < 60) this.put(this.props.get(p.left)!, p, p.propColor);
    }
    for (const b of all) { b.mesh.count = b.n; b.mesh.visible = b.n > 0; if (b.n) for (const a of [b.mesh.instanceMatrix, b.pose, b.a, b.b, b.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, b.n * a.itemSize); a.needsUpdate = true; } }
  }
  /** Lama satu putaran animasi dalam detik. */
  length(act: Act) { return this.clips.get(act)!.frames / 24; }
}

interface Stick { palm: THREE.Vector3; way: THREE.Vector3 }
/** Kentongan di tangan kiri, lalu pemukul saat siap dan saat kena. Ujung pemukul 0,25 m dari telapak. */
const BAMBOO = new THREE.Vector3(0.13, 1.12, 0.34), v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize(), stick = (tip: THREE.Vector3, way: THREE.Vector3): Stick => ({ palm: tip.clone().addScaledVector(way, -0.25), way });
const HIT = stick(new THREE.Vector3(0.075, 1.16, 0.35), v3(0.84, 0.05, 0.36)), READY: Stick = { palm: HIT.palm.clone().add(new THREE.Vector3(-0.07, 0.04, 0.02)), way: v3(0.3, 0.8, 0.45) };
const GONG_HIT = stick(new THREE.Vector3(-0.03, 1.72, 0.52), v3(0.2, 0.35, 0.9)), HIGH: Stick = { palm: GONG_HIT.palm.clone().add(new THREE.Vector3(-0.05, 0.02, -0.1)), way: v3(-0.1, 0.95, -0.1) };
/** 1 tepat di detik ketukan, turun ke 0 di antaranya. Turunnya cepat, mundurnya lebih pelan. */
const knockAt = (t: number, times: number[]) => Math.max(0, ...times.map((h) => { const d = t - h, k = d < 0 ? 1 + d / 0.12 : 1 - d / 0.17; return k <= 0 ? 0 : k * k * (3 - 2 * k); }));

/** Gerakan yang memakai alatnya. Di gerakan lain alat yang sama dibawa menggantung. */
const SWING = new Set<Act>(['sapu', 'serok', 'siram']);
const CARRIED: Record<string, true> = { sapuBawa: true, gemborBawa: true };
/** Kepala corong gembor dari telapak tangan. */
const ROSE = new THREE.Vector3(0, -0.05, 0.38);

/** Barang yang dipegang, ditulis di ruang dunia pada frame pertama lalu dipasang ke tulang tangan kanan. */
function propShapes(first: Map<string, THREE.Matrix4[]>): Record<string, THREE.BufferGeometry> {
  const cyl = (r0: number, r1: number, h: number, n = 8, open = false) => new THREE.CylinderGeometry(r0, r1, h, n, 1, open);
  const held = (act: Act, make: (at: THREE.Vector3) => THREE.BufferGeometry[], hand = HAND) => {
    const m = first.get(act)![hand], at = (hand === HAND ? PALM : PALM_L).clone().applyMatrix4(m), g = mergeGeometries(make(at))!;
    g.applyMatrix4(m.clone().invert());
    const n = g.attributes.position.count, col = g.attributes.color, fill = (k: string, size: number, v: number[]) => { const a = new Float32Array(n * size); for (let i = 0; i < n; i++) a.set(v, i * size); g.setAttribute(k, new THREE.BufferAttribute(a, size)); };
    fill('skinIndex', 4, [hand, 0, 0, 0]); fill('skinWeight', 4, [1, 0, 0, 0]); fill('kind', 1, [1]);
    // Bagian putih ikut warna orangnya.
    const slot = new Float32Array(n); for (let i = 0; i < n; i++) slot[i] = col.getX(i) > 0.99 && col.getZ(i) > 0.99 ? 1 : 0;
    g.setAttribute('slot', new THREE.BufferAttribute(slot, 1));
    return pack(mergeVertices(g, 1e-4));
  };
  const canopy = (p: THREE.Vector3) => { const g = new THREE.SphereGeometry(0.62, 8, 4, 0, Math.PI * 2, 0, 1.05).scale(1, 0.62, 1), under = g.clone().scale(0.985, 0.985, 0.985); under.index!.array.reverse(); under.computeVertexNormals(); return [paint(g.translate(p.x * 0.5, 1.82, p.z - 0.12), '#ffffff'), paint(under.translate(p.x * 0.5, 1.82, p.z - 0.12), '#8d8d88')]; };
  const broom = (p: THREE.Vector3, d: THREE.Vector3, len = 1.02) => { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d); return [paint(cyl(0.012, 0.012, len + 0.3, 6).translate(0, -(len - 0.3) / 2, 0).applyQuaternion(q).translate(p.x, p.y, p.z), '#9a7245'), paint(cyl(0.035, 0.12, 0.34, 9).translate(0, -len + 0.08, 0).applyQuaternion(q).translate(p.x, p.y, p.z), '#8b7443')]; };
  const can = (p: THREE.Vector3) => canShape().map((g) => g.translate(p.x, p.y, p.z));
  return {
    payung: held('payung', (p) => [...canopy(p), paint(cyl(0.009, 0.009, 1.15, 5).translate(p.x, p.y + 0.45, p.z), '#3c3d40')]),
    sapu: held('sapu', (p) => broom(p, sweepAt(0).way)),
    // Dibawa berjalan: gagang tegak, kepala sapu di dekat kaki.
    sapuBawa: held('bawa', (p) => broom(p, new THREE.Vector3(-0.12, -1, 0.1).normalize(), 0.42)),
    gembor: held('siram', can), gemborBawa: held('bawa', can),
    pengki: held('bawa', (p) => panShape().map((g) => g.rotateX(0.5).translate(p.x, p.y - 0.1, p.z + 0.1)), HAND_L),
    botol: held('minum', (p) => [paint(cyl(0.03, 0.03, 0.17, 8).rotateX(0.5).translate(p.x, p.y + 0.02, p.z + 0.03), '#bfe0ea'), paint(cyl(0.014, 0.014, 0.03, 6).rotateX(0.5).translate(p.x, p.y + 0.11, p.z + 0.08), '#2f6fb0')]),
    // Kentongan bambu dengan celah di tengahnya, dan senter yang menghadap ke depan.
    kentongan: held('siaga', (p) => [paint(cyl(0.055, 0.055, 0.36, 12).translate(p.x, p.y + 0.03, p.z + 0.015), '#a67f42'), boxGeo(p.x - 0.02, p.y + 0.05, p.z + 0.067, 0.02, 0.2, 0.012, '#2a1d10', { ry: -0.35 }), ...[0.2, -0.14].map((y) => paint(cyl(0.058, 0.058, 0.022, 12).translate(p.x, p.y + y, p.z + 0.015), '#6e5226'))], HAND_L),
    pemukul: held('siaga', (p) => { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), READY.way); return [paint(cyl(0.011, 0.009, 0.3, 7).translate(0, 0.09, 0).applyQuaternion(q).translate(p.x, p.y, p.z), '#7a5630'), paint(cyl(0.017, 0.017, 0.05, 8).translate(0, 0.235, 0).applyQuaternion(q).translate(p.x, p.y, p.z), '#5a3d22')]; }),
    // Badan senter, kepala, dan kaca yang menyala. Tegak lurus ke depan, sama dengan arah cahayanya.
    senter: held('senter', (p) => [paint(cyl(0.02, 0.02, 0.18, 10).rotateX(Math.PI / 2 + 0.2).translate(p.x, p.y - 0.01, p.z + 0.05), '#2b2d30'), paint(cyl(0.036, 0.022, 0.05, 12).rotateX(Math.PI / 2 + 0.2).translate(p.x, p.y - 0.03, p.z + 0.16), '#c9cdd0')]),
    gelas: held('ngopi', (p) => [paint(cyl(0.034, 0.028, 0.09, 12).translate(p.x + 0.02, p.y + 0.02, p.z + 0.02), '#d8dfe0'), paint(cyl(0.03, 0.03, 0.004, 12).translate(p.x + 0.02, p.y + 0.064, p.z + 0.02), '#3a2214')]),
    belanja: held('bawa', (p) => [paint(new THREE.SphereGeometry(0.14, 9, 7).scale(0.75, 1.15, 1).translate(p.x, p.y - 0.27, p.z), '#ffffff'), boxGeo(p.x, p.y - 0.07, p.z, 0.02, 0.14, 0.1, '#ffffff')]),
  };
}

/** Gembor dari titik pegangannya, dan pengki dengan mulut ke arah +z. Dipakai juga saat alatnya tergeletak. */
export const canShape = () => { const cyl = (a: number, b: number, h: number, n: number) => new THREE.CylinderGeometry(a, b, h, n); return [paint(cyl(0.095, 0.11, 0.2, 12).translate(0, -0.17, 0), '#ffffff'), paint(cyl(0.014, 0.024, 0.32, 7).rotateX(1.05).translate(0, -0.13, 0.22), '#ffffff'), paint(cyl(0.05, 0.02, 0.05, 10).rotateX(1.05).translate(0, -0.05, 0.36), '#dadada'), paint(new THREE.TorusGeometry(0.08, 0.011, 5, 10, Math.PI).rotateY(Math.PI / 2).translate(0, -0.07, 0), '#ffffff')]; };
export const panShape = () => [boxGeo(0, 0.012, 0, 0.3, 0.012, 0.24, '#c2413a'), boxGeo(-0.15, 0.045, -0.02, 0.012, 0.08, 0.2, '#a83630'), boxGeo(0.15, 0.045, -0.02, 0.012, 0.08, 0.2, '#a83630'), boxGeo(0, 0.05, -0.12, 0.3, 0.09, 0.012, '#a83630'), boxGeo(0, 0.08, -0.22, 0.03, 0.025, 0.22, '#8f2d28')];

// ---------- Kucing kampung ----------
interface Cat { x: number; z: number; rot: number; phase: number; to: [number, number]; rest: number; speed: number; coat: THREE.Color; size: number }
const SPOTS: [number, number][] = [[-13.8, 9], [-13.7, 3], [-9, -5], [-3, -12], [5, -22.3], [6, 16.2], [-0.6, 3], [-14.9, 14.9], [-12.4, 16.6], [12.8, -14], [-3.4, 13.4], [-0.6, -9]];
/** Kucing berjalan dari tempat ke tempat, duduk sebentar, dan menyingkir kalau didekati. */
export class Cats {
  private mesh; private gait; private cats: Cat[] = []; private o = new THREE.Object3D();
  constructor(scene: THREE.Scene, private free: (p: { x: number; z: number }) => void) {
    const parts: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, color: string, leg = 0, tail = 0) => { const p = paint(g, color); const n = p.attributes.position.count; p.setAttribute('leg', new THREE.BufferAttribute(new Float32Array(n).fill(leg), 1)); p.setAttribute('tail', new THREE.BufferAttribute(new Float32Array(n).fill(tail), 1)); parts.push(p); };
    const ball = (x: number, y: number, z: number, a: number, b: number, c: number, w = 10, h = 8) => new THREE.SphereGeometry(1, w, h).scale(a, b, c).translate(x, y, z), W = '#ffffff';
    add(ball(0, 0.2, 0, 0.062, 0.07, 0.17), W); add(ball(0, 0.21, 0.1, 0.055, 0.062, 0.08), W); add(ball(0, 0.275, 0.2, 0.05, 0.046, 0.05), W); add(ball(0, 0.262, 0.243, 0.022, 0.017, 0.018, 7, 5), '#d9cfc0');
    for (const s of [-1, 1]) { add(new THREE.ConeGeometry(0.02, 0.045, 4).translate(s * 0.03, 0.328, 0.195), W); add(ball(s * 0.021, 0.283, 0.243, 0.007, 0.008, 0.005, 6, 4), '#a8a03c'); }
    for (const s of [-1, 1]) for (const f of [-1, 1]) add(new THREE.CapsuleGeometry(0.016, 0.13, 2, 6).translate(s * 0.036, 0.092, f * 0.105), f > 0 && s > 0 ? '#e2dacd' : W, s * f);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.22, -0.15], [0, 0.26, -0.23], [0, 0.34, -0.27], [0, 0.42, -0.25]].map((p) => new THREE.Vector3(...p))), 8, 0.013, 6), W, 0, 1);
    const g = mergeGeometries(parts)!, n = 5;
    this.gait = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('gait', this.gait);
    const vertex = (s: string) => s.replace('#include <common>', '#include <common>\n attribute float leg, tail; attribute vec2 gait;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float walk = gait.y; if (leg != 0.0) { float a = sin(gait.x + (leg > 0.0 ? 0.0 : 3.1416)) * 0.6 * walk, h = 0.18 - position.y; transformed.z += sin(a) * h; transformed.y += (1.0 - cos(a)) * h; if (position.z < 0.0) transformed.y = mix(0.035 + transformed.y * 0.3, transformed.y, max(walk, gait.y > 0.01 ? 1.0 : 0.0)); }
        // Duduk: bagian belakang turun, badan depan tetap tegak.
        else if (walk < 0.01) { float back = smoothstep(0.09, -0.12, position.z); transformed.y -= back * 0.1; transformed.z += back * 0.05; }
        if (tail > 0.0) transformed.x += sin(gait.x * 0.4 + position.y * 9.0) * (position.y - 0.2) * 0.4; }`);
    this.mesh = new THREE.InstancedMesh(g, enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { tint: true, vertex, key: 'kucing' }), n);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = true;
    ['#b8743a', '#4a4540', '#cfc7b8', '#8a7d6c', '#a5622f'].forEach((c, i) => { const coat = new THREE.Color(c); this.mesh.setColorAt(i, coat); const [x, z] = SPOTS[i * 2]; this.cats.push({ x, z, rot: i, phase: 0, to: SPOTS[i * 2 + 1], rest: 2 + i * 3, speed: 0, coat, size: 1 + (i % 3) * 0.12 }); });
    scene.add(this.mesh);
  }
  get spots(): [number, number][] { return this.cats.map((c) => [c.x, c.z]); }
  update(dt: number, player: { x: number; z: number }, height: (z: number, x?: number) => number, rain: number) {
    const { o } = this;
    this.cats.forEach((c, i) => {
      const scare = Math.hypot(player.x - c.x, player.z - c.z) < 1.5;
      if (scare && c.rest > 0) { c.rest = 0; const s = SPOTS.filter(([x, z]) => Math.hypot(x - player.x, z - player.z) > 4); c.to = s[Math.floor(Math.random() * s.length)]; }
      c.rest -= dt;
      const dx = c.to[0] - c.x, dz = c.to[1] - c.z, d = Math.hypot(dx, dz);
      let want = c.rest > 0 ? 0 : scare || rain > 0.3 ? 2.6 : 0.75;
      if (d < 0.25) { want = 0; if (c.rest <= 0) { c.rest = 5 + Math.random() * 16; c.to = SPOTS[Math.floor(Math.random() * SPOTS.length)]; } }
      c.speed = THREE.MathUtils.damp(c.speed, want, 5, dt);
      if (c.speed > 0.05) { const to = Math.atan2(dx, dz); c.rot += Math.atan2(Math.sin(to - c.rot), Math.cos(to - c.rot)) * Math.min(1, dt * 5); c.x += Math.sin(c.rot) * c.speed * dt; c.z += Math.cos(c.rot) * c.speed * dt; this.free(c); }
      c.phase += dt * (c.speed > 0.05 ? c.speed * 11 : 2);
      this.gait.setXY(i, c.phase, c.speed > 0.05 ? Math.min(1, 0.3 + c.speed) : 0);
      o.position.set(c.x, height(c.z, c.x), c.z); o.rotation.y = c.rot; o.scale.setScalar(c.size); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix);

    });
    this.gait.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
