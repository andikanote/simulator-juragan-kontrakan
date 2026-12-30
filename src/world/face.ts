import * as THREE from 'three';

// Wajah semua karakter: blendshape bernama ARKit, dua belas ekspresi, dan gerak bibir dari teks.
// Left adalah kiri karakter (+x), sama seperti ARKit.
type Vec = [number, number, number];

export const SHAPES = [
  'eyeBlinkLeft', 'eyeBlinkRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight',
  'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight',
  'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight', 'noseSneerLeft', 'noseSneerRight',
  'jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthRollLower', 'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight',
  'mouthStretchLeft', 'mouthStretchRight', 'mouthPressLeft', 'mouthPressRight', 'mouthUpperUpLeft', 'mouthUpperUpRight',
] as const;
export type Shape = (typeof SHAPES)[number];
export type Weights = Partial<Record<Shape, number>>;
const AT = new Map(SHAPES.map((s, i) => [s, i])), MOUTH = SHAPES.map((s) => /^(mouth|jaw)/.test(s));

/** Bagian wajah. Tiap bagian ikut bergerak dengan caranya sendiri, tetapi memakai nama bentuk yang sama. */
export type Part = 'kulit' | 'bibirAtas' | 'bibirBawah' | 'rongga' | 'gigi' | 'mata' | 'buluAtas' | 'buluBawah' | 'kelopak' | 'alis' | 'kumis';
const ease = THREE.MathUtils.smoothstep, hill = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
/** Bibir ada di tinggi ini, mata di `EYE`. Satuannya sebelum kepala dikecilkan. */
export const LIPS = 1.511, EYE: [number, number] = [0.054, 1.61];
const HALF = 0.033;
export const LID = { rx: 0.0268, ry: 0.0165, rz: 0.0128, open: 0.74, shut: -0.74 };

/** Pergeseran satu titik wajah untuk satu bentuk. */
export function move(shape: Shape, part: Part, x: number, y: number, z: number): Vec {
  const left = shape.endsWith('Left'), right = shape.endsWith('Right'), k = left ? 1 : right ? -1 : 0, base = left ? shape.slice(0, -4) : right ? shape.slice(0, -5) : shape;
  const on = k ? ease(x * k, -0.008, 0.008) : 1, ax = Math.abs(x);
  if (!on) return [0, 0, 0];
  if (part === 'kulit') return skin(base, x, y, z, on);
  const u = Math.min(1, ax / HALF), side = u * u * on, arch = Math.sqrt(1 - u * u);
  if (part === 'mata' || part === 'buluAtas' || part === 'buluBawah' || part === 'kelopak') {
    const lid = LID.ry * Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(ax - EYE[0]) / LID.rx) ** 2)), close = EYE[1] + LID.shut * lid - y;
    if (base === 'eyeBlink') return part === 'mata' ? [0, 0, -0.01 * on] : part === 'buluAtas' ? [0, close * on, 0.006 * on] : [0, 0, 0];
    if (base === 'eyeSquint') return part === 'buluAtas' ? [0, close * 0.2 * on, 0] : part === 'buluBawah' ? [0, 0.0045 * on, 0.001 * on] : part === 'mata' ? [0, 0, -0.002 * on] : [0, 0, 0];
    if (base === 'eyeWide') return part === 'buluAtas' ? [0, 0.003 * on, 0] : part === 'buluBawah' ? [0, -0.0012 * on, 0] : part === 'mata' ? [0, (y - EYE[1]) * 0.12 * on, 0] : [0, 0, 0];
    return [0, 0, 0];
  }
  if (part === 'alis') {
    const inner = 1 - ease(ax, 0.034, 0.076);
    if (base === 'browDown') return [-k * 0.004 * on, (-0.0045 - 0.008 * inner) * on, 0.0015 * inner * on];
    if (base === 'browInnerUp') return [0, 0.012 * inner - 0.002 * (1 - inner), 0];
    if (base === 'browOuterUp') return [0, (0.004 + 0.009 * (1 - inner)) * on, -0.001 * on];
    return [0, 0, 0];
  }
  if (part === 'kumis') {
    if (base === 'mouthSmile') return [k * 0.003 * side, 0.004 * side, -0.001 * side];
    if (base === 'mouthFrown') return [0, -0.003 * side, 0];
    if (base === 'mouthPucker' || base === 'mouthFunnel') return [-x * 0.14, 0.001, 0.003];
    if (base === 'mouthUpperUp') return [0, 0.0035 * on, 0.0005];
    if (base === 'noseSneer') return [0, 0.0025 * on, 0];
    return [0, 0, 0];
  }
  // Mulut. `low` 0 di tepi atas rongga, 1 di tepi bawahnya.
  const low = part === 'bibirAtas' ? 0 : part === 'bibirBawah' ? 1 : THREE.MathUtils.clamp(0.5 - (y - LIPS) / 0.0016, 0, 1), teeth = part === 'gigi';
  switch (base) {
    case 'jawOpen': return [-x * 0.08 * low, teeth ? -0.0048 * low * arch : (0.0016 * (1 - low) - 0.0225 * low) * arch, -0.0035 * low];
    case 'mouthSmile': return [k * 0.0085 * side, 0.0095 * side, -0.005 * side];
    case 'mouthFrown': return [k * 0.001 * side, -0.0085 * side, -0.002 * side];
    case 'mouthStretch': return [k * 0.007 * side, -0.0025 * side, -0.004 * side];
    case 'mouthPress': return [-k * 0.002 * side, 0.0006 * (0.5 - low), -0.0012 * on];
    case 'mouthFunnel': return [-x * 0.38, teeth ? 0 : (0.0035 * (1 - low) - 0.0055 * low) * arch, 0.004];
    case 'mouthPucker': return [-x * 0.5, teeth ? 0 : (0.0015 * (1 - low) - 0.0015 * low) * arch, 0.0055];
    case 'mouthRollLower': return part === 'bibirBawah' ? [0, 0.0018 * arch, -0.002] : [0, 0, 0];
    case 'mouthUpperUp': return [0, 0.0045 * (1 - low) * arch * on, 0.0005 * (1 - low)];
  }
  return [0, 0, 0];
}
/** Kulit wajah bergerak lebar di sekitar bagian yang menariknya. */
function skin(base: string, x: number, y: number, z: number, on: number): Vec {
  const front = ease(z, 0.03, 0.12) * on, ax = Math.abs(x), s = Math.sign(x);
  if (!front) return [0, 0, 0];
  const at = (cx: number, cy: number, sx: number, sy: number) => hill(ax, y, cx, cy, sx, sy) * front;
  switch (base) {
    // Lubang mata maju sedikit, kelopaknya sendiri yang menutup.
    case 'eyeBlink': { const h = at(0.054, 1.628, 0.028, 0.01); return [0, -0.003 * h, 0.002 * h]; }
    case 'eyeSquint': { const h = at(0.054, 1.592, 0.03, 0.01); return [0, 0.0045 * h, 0.003 * h]; }
    case 'eyeWide': { const h = at(0.054, 1.632, 0.03, 0.01); return [0, 0.003 * h, 0]; }
    case 'browDown': { const i = at(0.028, 1.645, 0.02, 0.016), b = at(0.054, 1.65, 0.045, 0.016); return [-s * 0.004 * i, -0.006 * i - 0.004 * b, 0.005 * i + 0.001 * b]; }
    case 'browInnerUp': { const i = at(0.026, 1.652, 0.026, 0.02); return [0, 0.01 * i, 0.002 * i]; }
    case 'browOuterUp': { const o = at(0.076, 1.655, 0.03, 0.02); return [0, 0.01 * o, 0]; }
    case 'cheekPuff': { const h = at(0.085, 1.525, 0.034, 0.026); return [s * 0.008 * h, 0, 0.009 * h]; }
    case 'cheekSquint': { const h = at(0.075, 1.575, 0.032, 0.02); return [0, 0.006 * h, 0.006 * h]; }
    case 'noseSneer': { const h = at(0.024, 1.562, 0.016, 0.018); return [0, 0.005 * h, 0.002 * h]; }
    case 'jawOpen': { const j = ease(1.516 - y, 0, 0.022) * front; return [0, -0.021 * j, -0.007 * j]; }
    case 'mouthSmile': { const c = at(0.037, 1.512, 0.02, 0.014), h = at(0.08, 1.558, 0.03, 0.024); return [s * 0.0085 * c, 0.0095 * c + 0.006 * h, 0.007 * h - 0.004 * c]; }
    case 'mouthFrown': { const c = at(0.037, 1.508, 0.02, 0.014); return [0, -0.0085 * c, 0.001 * c]; }
    case 'mouthStretch': { const c = at(0.04, 1.508, 0.024, 0.016); return [s * 0.007 * c, -0.003 * c, -0.002 * c]; }
    case 'mouthPress': { const c = at(0.036, 1.512, 0.016, 0.012); return [-s * 0.002 * c, 0, 0.003 * c]; }
    case 'mouthFunnel': case 'mouthPucker': { const m = hill(x, y, 0, 1.512, 0.04, 0.018) * front; return [-x * 0.35 * m, 0, 0.006 * m]; }
    case 'mouthRollLower': { const m = hill(x, y, 0, 1.502, 0.028, 0.008) * front; return [0, 0.002 * m, -0.003 * m]; }
    case 'mouthUpperUp': { const c = at(0.018, 1.525, 0.02, 0.01); return [0, 0.004 * c, 0.002 * c]; }
  }
  return [0, 0, 0];
}

/** Pasang semua bentuk pada satu geometri. `shut` posisi kelopak saat tertutup penuh. */
export function addShapes(g: THREE.BufferGeometry, part: Part, off: Vec = [0, 0, 0], shut?: THREE.BufferGeometry) {
  const p = g.attributes.position, q = shut?.attributes.position;
  g.morphTargetsRelative = true;
  g.morphAttributes.position = SHAPES.map((s) => {
    const a = new Float32Array(p.count * 3), lid = q && s === (off[0] > 0 ? 'eyeBlinkLeft' : 'eyeBlinkRight') ? 1 : q && s === (off[0] > 0 ? 'eyeSquintLeft' : 'eyeSquintRight') ? 0.2 : 0;
    for (let i = 0; i < p.count; i++) a.set(lid ? [(q!.getX(i) - p.getX(i)) * lid, (q!.getY(i) - p.getY(i)) * lid, (q!.getZ(i) - p.getZ(i)) * lid] : move(s, part, p.getX(i) + off[0], p.getY(i) + off[1], p.getZ(i) + off[2]), i * 3);
    return new THREE.BufferAttribute(a, 3);
  });
  return nameShapes(g, SHAPES);
}
/** `mergeGeometries` membuang nama bentuk, jadi dipasang lagi sesudahnya. */
export function nameShapes(g: THREE.BufferGeometry, names: readonly string[]) {
  for (const list of Object.values(g.morphAttributes)) list?.forEach((a, i) => { a.name = names[i]; });
  return g;
}

const both = (name: string, v: number): Weights => ({ [`${name}Left`]: v, [`${name}Right`]: v });
/** Dua belas ekspresi, ditulis sebagai campuran bentuk di atas. */
export const EXPRESSIONS = {
  netral: {},
  bahagia: { ...both('mouthSmile', 0.75), ...both('cheekSquint', 0.5), browInnerUp: 0.15 },
  senyum: both('mouthSmile', 0.5),
  tertawa: { jawOpen: 0.6, ...both('mouthSmile', 1), ...both('cheekSquint', 0.9), ...both('eyeSquint', 0.8), ...both('mouthUpperUp', 0.5), browInnerUp: 0.45, ...both('browOuterUp', 0.25) },
  sedih: { ...both('mouthFrown', 0.85), browInnerUp: 0.95, ...both('eyeSquint', 0.3) },
  marah: { ...both('browDown', 1), ...both('noseSneer', 0.6), ...both('mouthPress', 0.6), ...both('mouthFrown', 0.4), ...both('eyeSquint', 0.45) },
  khawatir: { browInnerUp: 0.8, ...both('mouthStretch', 0.4), ...both('mouthFrown', 0.35), ...both('eyeWide', 0.25) },
  kaget: { jawOpen: 0.6, mouthFunnel: 0.35, browInnerUp: 0.8, ...both('eyeWide', 1), ...both('browOuterUp', 0.9) },
  bingung: { browDownLeft: 0.75, browOuterUpRight: 1, browInnerUp: 0.2, mouthPressLeft: 0.5, mouthFrownRight: 0.4, eyeSquintLeft: 0.4 },
  kecewa: { ...both('mouthFrown', 0.6), browInnerUp: 0.5, ...both('eyeBlink', 0.25), ...both('mouthPress', 0.4) },
  lelah: { ...both('eyeBlink', 0.45), browInnerUp: 0.25, ...both('mouthFrown', 0.25), jawOpen: 0.05 },
  bersemangat: { jawOpen: 0.35, ...both('mouthSmile', 0.95), ...both('eyeWide', 0.6), ...both('browOuterUp', 0.7), ...both('cheekSquint', 0.3) },
} satisfies Record<string, Weights>;
export type Expression = keyof typeof EXPRESSIONS;

/** Bentuk mulut per bunyi. */
const VISEMES: Record<string, Weights> = {
  diam: {}, aa: { jawOpen: 0.7 }, E: { jawOpen: 0.38, ...both('mouthStretch', 0.4) }, I: { jawOpen: 0.2, ...both('mouthSmile', 0.4), ...both('mouthStretch', 0.3) },
  O: { jawOpen: 0.45, mouthFunnel: 0.75 }, U: { jawOpen: 0.18, mouthPucker: 0.8 }, PP: { ...both('mouthPress', 0.8) }, FF: { jawOpen: 0.08, mouthRollLower: 0.9, ...both('mouthUpperUp', 0.4) },
  SS: { jawOpen: 0.1, ...both('mouthStretch', 0.45), ...both('mouthUpperUp', 0.3) }, DD: { jawOpen: 0.24 }, kk: { jawOpen: 0.3 },
};
const SOUND: Record<string, string> = { a: 'aa', e: 'E', é: 'E', i: 'I', y: 'I', o: 'O', u: 'U', w: 'U', m: 'PP', b: 'PP', p: 'PP', f: 'FF', v: 'FF', s: 'SS', c: 'SS', j: 'SS', z: 'SS', t: 'DD', d: 'DD', n: 'DD', l: 'DD', r: 'DD', k: 'kk', g: 'kk', h: 'kk', q: 'kk', x: 'kk' };
/** Urutan bentuk mulut untuk satu kalimat, lengkap dengan lamanya dalam detik. */
export function visemes(text: string): { shape: string; end: number }[] {
  const out: { shape: string; end: number }[] = []; let t = 0;
  for (const ch of text.toLowerCase()) {
    const shape = SOUND[ch] ?? (/\d/.test(ch) ? 'aa' : 'diam'), long = /[.,!?;:]/.test(ch) ? 0.22 : ch === ' ' ? 0.035 : /[aiueoé\d]/.test(ch) ? 0.1 : 0.055;
    t += long;
    if (out.at(-1)?.shape === shape) out.at(-1)!.end = t; else out.push({ shape, end: t });
  }
  return out;
}

/** Pengendali wajah satu karakter. `out` dipakai bersama oleh semua mesh wajahnya. */
export class Face {
  readonly out: number[] = SHAPES.map(() => 0);
  /** Bentuk yang ditahan manual, misalnya dari penggeser di studio. */
  readonly manual: Weights = {};
  private expr = SHAPES.map(() => 0); private lips = SHAPES.map(() => 0);
  private goal: Weights = {}; private level = 0; private full = 0; private left = Infinity;
  private line: { shape: string; end: number }[] = []; private t = 0; private wink = 2; private now: Expression | '' = '';
  private seed: number;
  constructor(seed = 0.37) { this.seed = seed; this.wink = 1 + seed * 4; }
  get talking() { return this.t < (this.line.at(-1)?.end ?? 0); }
  get expression() { return this.now; }
  /** Tunjukkan ekspresi. Tanpa `hold` ekspresinya bertahan sampai diganti, dan '' mengembalikan wajah ke animasi badan. */
  show(name: Expression | '', strength = 1, hold = Infinity) { if (name === this.now && this.full === (name ? strength : 0)) return; this.now = name; if (name) this.goal = EXPRESSIONS[name]; this.full = name ? strength : 0; this.left = hold; }
  say(text: string) { this.line = visemes(text); this.t = 0; }
  hush() { this.line = []; }
  update(dt: number, base: ArrayLike<number>) {
    if ((this.left -= dt) <= 0) { this.full = 0; this.now = ''; this.left = Infinity; }
    const slow = 1 - Math.exp(-8 * dt), fast = 1 - Math.exp(-24 * dt), talk = this.talking;
    this.t += dt; this.level += ((this.full ? 1 : 0) - this.level) * slow;
    const sound = VISEMES[talk ? this.line.find((v) => v.end > this.t)?.shape ?? 'diam' : 'diam'] as Weights;
    // Berkedip sendiri dengan jarak acak yang tetap per karakter.
    if ((this.wink -= dt) < -0.16) { this.seed = (this.seed * 7.13 + 0.317) % 1; this.wink = 1.6 + this.seed * 3.6; }
    const blink = this.wink < 0 ? 1 - Math.abs(this.wink / 0.08 + 1) : 0;
    SHAPES.forEach((s, i) => {
      this.expr[i] += ((this.goal[s] ?? 0) * this.full - this.expr[i]) * slow;
      this.lips[i] += ((sound[s] ?? 0) - this.lips[i]) * fast;
      const lid = i < 2, calm = talk && MOUTH[i] ? (s === 'jawOpen' ? 0 : 0.55) : 1;
      let v = (lid ? Math.max(base[i], this.expr[i]) : base[i] * (1 - this.level) + this.expr[i]) * calm + this.lips[i];
      if (lid) v = Math.max(v, blink);
      this.out[i] = THREE.MathUtils.clamp(this.manual[s] ? Math.max(v, this.manual[s]!) : v, 0, 1);
    });
  }
}

/** Terjemahan ekspresi lama di klip badan ke bentuk wajah. */
export function fromFrame(mouth: number, open: number, blink: number, brow: number, angry: number): number[] {
  const out = SHAPES.map(() => 0), set = (w: Weights, v: number) => { for (const [k, x] of Object.entries(w)) out[AT.get(k as Shape)!] = Math.min(1, out[AT.get(k as Shape)!] + x * v); };
  set(both('mouthSmile', 0.6), mouth); set({ jawOpen: 0.55 }, open); set(both('eyeBlink', 1), blink);
  if (brow > 0) set({ browInnerUp: 0.7, ...both('browOuterUp', 0.75) }, brow); else set(both('browDown', 0.5), -brow);
  if (angry > 0) set({ ...both('browDown', 0.8), ...both('noseSneer', 0.4), ...both('eyeSquint', 0.3) }, angry); else set({ browInnerUp: 0.7, ...both('mouthFrown', 0.3) }, -angry);
  return out;
}
