// Gambar latar handphone: deretan kontrakan dengan langit yang mengikuti jam permainan.
interface Mood { sky: [string, string, string]; far: string; near: string; wall: string; roof: string; lamp: string; orb: string; leaf: string; at: [number, number]; night?: boolean }
const MOODS: Record<'pagi' | 'siang' | 'sore' | 'malam', Mood> = {
  pagi: { sky: ['#4a86b8', '#9cc4cf', '#f7d9a8'], far: '#8fb0b8', near: '#5f8a86', wall: '#f3dfc0', roof: '#b9573c', lamp: '#8fb7c9', orb: '#fff1c4', leaf: '#2f6658', at: [296, 352] },
  siang: { sky: ['#1f6fb0', '#5aa9d6', '#bfe3ea'], far: '#8fbccd', near: '#4f9488', wall: '#f7ead2', roof: '#c9603f', lamp: '#8cc3dc', orb: '#fff6d6', leaf: '#1f6a4e', at: [300, 300] },
  sore: { sky: ['#3d3b78', '#b8577c', '#ffb066'], far: '#8d5278', near: '#5d3a5f', wall: '#e9a877', roof: '#8f3a35', lamp: '#ffe09a', orb: '#ffe2a0', leaf: '#35223f', at: [66, 372] },
  malam: { sky: ['#0d1433', '#1f2f5e', '#40527f'], far: '#2b3a66', near: '#1c2848', wall: '#3d4468', roof: '#532f45', lamp: '#ffc969', orb: '#f4ecd2', leaf: '#0e1730', at: [292, 316], night: true },
};
export const moodAt = (hour: number) => (hour >= 5 && hour < 10 ? 'pagi' : hour >= 10 && hour < 16 ? 'siang' : hour >= 16 && hour < 18.5 ? 'sore' : 'malam');

export function wallpaper(hour: number): string {
  const m = MOODS[moodAt(hour)], [x, y] = m.at;
  const stars = m.night ? [[40, 70], [92, 236], [150, 48], [214, 262], [330, 60], [346, 214], [58, 330], [188, 348], [26, 210], [262, 90], [118, 392], [340, 400]].map(([a, b], i) => `<circle cx="${a}" cy="${b}" r="${i % 3 ? 1.1 : 1.8}"/>`).join('') : '';
  const city = [[0, 62, 30], [34, 96, 26], [64, 74, 34], [150, 88, 28], [182, 120, 24], [210, 70, 36], [250, 104, 26], [280, 80, 34], [318, 126, 24], [346, 78, 30]].map(([a, h, w]) => `<rect x="${a}" y="${560 - h}" width="${w}" height="${h + 30}" rx="2"/>`).join('');
  const house = (a: number, w: number, top: number, doors: number) => `<rect x="${a + 7}" y="${top}" width="${w - 14}" height="${742 - top}" fill="${m.wall}"/><path d="M${a} ${top + 5} ${a + 20} ${top - 27}H${a + w - 20}L${a + w} ${top + 5}z" fill="${m.roof}"/>`
    + Array.from({ length: doors }, (_, i) => { const q = a + 20 + i * ((w - 30) / doors); return `<rect x="${q}" y="${top + 19}" width="17" height="20" rx="2" fill="${m.lamp}"/><path d="M${q + 8.5} ${top + 19}v20M${q} ${top + 29}h17" stroke="${m.roof}" stroke-width="1.600"/><rect x="${q + 23}" y="${top + 17}" width="15" height="36" rx="1.500" fill="${m.roof}"/>`; }).join('');
  return `<svg class="ph-wall" viewBox="0 0 372 742" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="langit" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${m.sky[0]}"/><stop offset=".5" stop-color="${m.sky[1]}"/><stop offset=".8" stop-color="${m.sky[2]}"/></linearGradient>
    <radialGradient id="sinar"><stop stop-color="${m.orb}" stop-opacity=".55"/><stop offset="1" stop-color="${m.orb}" stop-opacity="0"/></radialGradient></defs>
    <rect width="372" height="742" fill="url(#langit)"/><g fill="#fff" opacity=".8">${stars}</g>
    <circle cx="${x}" cy="${y}" r="${m.night ? 70 : 120}" fill="url(#sinar)"/>${m.night ? `<path d="M${x + 4} ${y - 20}a20 20 0 1 0 16 27 16 16 0 0 1-16-27z" fill="${m.orb}"/>` : `<circle cx="${x}" cy="${y}" r="27" fill="${m.orb}"/>`}
    <g fill="#fff" opacity="${m.night ? 0.08 : 0.3}"><path d="M-10 404q12-20 34-14 12-20 38-10 24 0 26 24zM150 462q10-15 27-10 10-16 31-8 19 0 21 18z"/></g>
    <g transform="translate(0 -104)"><g fill="${m.far}">${city}<path d="M118 590v-118h-5v-7h4l3-34 3 34h4v7h-5v118z"/><circle cx="120" cy="430" r="3.500"/></g>
    <path d="M0 592q50-34 104-16t104-10 164 8v168H0z" fill="${m.near}"/>
    ${house(-22, 176, 606, 3)}${house(232, 168, 598, 3)}
    <g stroke="${m.roof}" stroke-width="5" stroke-linecap="round" fill="none"><path d="M196 690q5-50-4-92"/></g><g transform="translate(-76.800 -239.200) scale(1.400)" fill="${m.leaf}"><path d="M192 598q-34-22-50 6 26-12 50-6zM192 598q34-24 52 4-28-10-52-4zM192 598q-14-36-44-28 28 6 44 28zM192 598q12-38 42-30-28 8-42 30zM192 598q-26 4-30 32 14-22 30-32zM192 598q26 2 32 30-14-20-32-30z"/></g>
    <rect y="672" width="372" height="180" fill="${m.near}"/></g></svg>`;
}
