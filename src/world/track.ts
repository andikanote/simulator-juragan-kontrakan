// Lintasan kendaraan: garis dengan sudut membulat, dicuplik rata supaya bisa ditempuh menurut jarak.
/** Titik belok: x, z, dan jari-jari sudutnya. */
export type Bend = [number, number, number?];
export interface Leg { pts: Bend[]; /** Kendaraan mundur di bagian ini. */ back?: boolean }
export interface Spot { x: number; z: number; /** Arah hidung kendaraan, sudut y untuk model yang menghadap +x. */ dir: number; back: boolean }
const STEP = 0.2;
const near = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Track {
  private list: Spot[] = [];
  /** Jarak tempat arahnya berganti maju atau mundur. */
  readonly turns: number[] = [];
  get length() { return (this.list.length - 1) * STEP; }

  constructor(legs: Leg[]) {
    legs.forEach((leg, n) => {
      const line: [number, number][] = [];
      leg.pts.forEach(([x, z, r = 0], i) => {
        const a = leg.pts[i - 1], b = leg.pts[i + 1];
        if (!r || !a || !b) { line.push([x, z]); return; }
        const la = Math.hypot(a[0] - x, a[1] - z), lb = Math.hypot(b[0] - x, b[1] - z), p = [x + ((a[0] - x) / la) * r, z + ((a[1] - z) / la) * r], q = [x + ((b[0] - x) / lb) * r, z + ((b[1] - z) / lb) * r];
        for (let k = 0; k <= 10; k++) { const t = k / 10, u = 1 - t; line.push([u * u * p[0] + 2 * u * t * x + t * t * q[0], u * u * p[1] + 2 * u * t * z + t * t * q[1]]); }
      });
      const from = this.list.length;
      let left = 0;
      for (let i = 1; i < line.length; i++) {
        const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, l = Math.hypot(dx, dz);
        if (l < 1e-6) continue;
        for (; left <= l; left += STEP) this.list.push({ x: ax + (dx * left) / l, z: az + (dz * left) / l, dir: Math.atan2(-dz, dx) + (leg.back ? Math.PI : 0), back: !!leg.back });
        left -= l;
      }
      if (n) this.turns.push(from * STEP);
    });
  }
  at(s: number): Spot {
    const k = Math.min(this.list.length - 1.001, Math.max(0, s / STEP)), i = Math.floor(k), t = k - i, a = this.list[i], b = this.list[i + 1];
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dir: a.dir + near(a.dir, b.dir) * t, back: a.back };
  }
  /** Seberapa tajam beloknya di sekitar `s`, dalam radian per meter. */
  bend(s: number) { return Math.abs(near(this.at(s).dir, this.at(s + 1).dir)); }
  /** Jarak pertama yang memenuhi syarat. */
  find(ok: (p: Spot) => boolean) { const i = this.list.findIndex(ok); return i < 0 ? Infinity : i * STEP; }
}
