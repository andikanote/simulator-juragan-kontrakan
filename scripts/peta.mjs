// Menyusun peta Jakarta untuk game dari data OpenStreetMap (lisensi ODbL).
// Pakai: node scripts/peta.mjs <folder berisi batas.json, jalan.json, lain.json dari Overpass API>
import { readFileSync, writeFileSync } from 'node:fs';
const dir = process.argv[2];
const read = (f) => JSON.parse(readFileSync(`${dir}/${f}.json`, 'utf8')).elements;
const W = 1000, LON0 = 106.675, LON1 = 106.985, LAT0 = -6.055, K = Math.cos((6.2 * Math.PI) / 180);
const S = W / ((LON1 - LON0) * K), H = Math.round((6.385 - 6.055) * S);
const xy = (g) => [(g.lon - LON0) * K * S, (LAT0 - g.lat) * S];
// Douglas-Peucker
function thin(p, e) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = len ? Math.abs((p[i][0] - a[0]) * dy - (p[i][1] - a[1]) * dx) / len : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]);
    if (d > far) { far = d; at = i; }
  }
  return far <= e ? [a, b] : [...thin(p.slice(0, at + 1), e).slice(0, -1), ...thin(p.slice(at), e)];
}
const key = (p) => p.map((v) => v.toFixed(2)).join();
/** Menyambung potongan garis yang ujungnya bertemu. */
function join(list, reverse) {
  const left = list.map((l) => [...l]), out = [];
  while (left.length) {
    let l = left.pop(), again = true;
    while (again) {
      again = false;
      for (let i = 0; i < left.length; i++) {
        const o = left[i], end = key(l.at(-1)), start = key(l[0]);
        if (key(o[0]) === end) l = [...l, ...o.slice(1)];
        else if (key(o.at(-1)) === start) l = [...o.slice(0, -1), ...l];
        else if (reverse && key(o.at(-1)) === end) l = [...l, ...o.toReversed().slice(1)];
        else if (reverse && key(o[0]) === start) l = [...o.toReversed().slice(0, -1), ...l];
        else continue;
        left.splice(i, 1); again = true; break;
      }
    }
    out.push(l);
  }
  return out;
}
const size = (l) => l.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
const path = (l, close = '') => 'M' + l.map((p) => p.map((v) => +v.toFixed(1)).join(' ')).join('L') + close;
const lines = (els, e, min) => join(els.map((w) => w.geometry.map(xy)), true).filter((l) => size(l) > min).map((l) => path(thin(l, e))).join('');
const kota = Object.fromEntries(read('batas').filter((r) => !/Seribu/.test(r.tags.name)).map((r) => {
  const ways = r.members.filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => thin(m.geometry.map(xy), 0.7));
  return [r.tags.name.replace('Jakarta ', '').toLowerCase(), join(ways, true).map((l) => path(l, 'Z')).join('')];
}));
const roads = read('jalan'), other = read('lain'), is = (...h) => roads.filter((w) => h.includes(w.tags.highway) && !/_link/.test(w.tags.highway));
const out = {
  sumber: '© Kontributor OpenStreetMap, lisensi ODbL', w: W, h: H, lon0: LON0, lat0: LAT0, sx: +(K * S).toFixed(3), sy: +S.toFixed(3), kota,
  tol: lines(is('motorway'), 0.8, 14), jalan: lines(is('trunk', 'primary'), 0.8, 14),
  rel: lines(other.filter((w) => w.tags.railway), 0.8, 20), sungai: lines(other.filter((w) => w.tags.waterway), 1.3, 70),
  pantai: lines(other.filter((w) => w.tags.natural === 'coastline'), 0.6, 10),
};
const coast = join(other.filter((w) => w.tags.natural === 'coastline').map((w) => w.geometry.map(xy)), true).filter((l) => size(l) > 10).map((l) => thin(l, 0.6));
const main = coast.reduce((a, b) => (size(a) > size(b) ? a : b));
if (main[0][0] > main.at(-1)[0]) main.reverse();
// Daratan: garis pantai ditutup lewat tepi bawah peta. Pulau berdiri sendiri.
out.darat = path([...main, [W + 900, main.at(-1)[1]], [W + 900, H + 900], [-900, H + 900], [-900, -200], [main[0][0], -200]], 'Z') + coast.filter((l) => l !== main).map((l) => path(l, 'Z')).join('');
delete out.pantai;
writeFileSync('src/data/jakarta.json', JSON.stringify(out));
for (const [k, v] of Object.entries(out)) if (typeof v === 'string') console.log(k, v.length); else if (k === 'kota') for (const n in v) console.log(n, v[n].length, v[n].split('M').length - 1);
console.log(W, H);
