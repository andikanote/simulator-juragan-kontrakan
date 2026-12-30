import tenantData from '../data/tenants.json';
import * as talkWith from '../sim/interview';
import { interest, weigh } from '../sim/offer';
import { askingPrice, furnitureOf, isFull, leaseTotal, surcharge } from '../sim/rent';
import { LOCATIONS } from '../sim/expansion';
import * as sim from '../sim/sim';
import type { Applicant, ClaimId, DocId, Door, FacilityId, GameState, QuestionId } from '../sim/types';

const { rupiah } = sim;
const questionIds = Object.keys(talkWith.QUESTIONS) as QuestionId[];
const docIds = Object.keys(talkWith.DOCS) as DocId[];
const stars = (n: number) => `<span class="stars" role="img" aria-label="${String(n).replace('.', ',')} dari 5 bintang"><span style="width:${n * 20}%">★★★★★</span>★★★★★</span>`;

/** HUD wawancara: obrolan dan pilihan di bawah, berkas calon di kanan, dokumen di tengah. */
export function interviewView(s: GameState, a: Applicant, photo: string, doc?: DocId, log = false): string {
  const door = sim.getDoor(s, a.doorId), block = sim.blocker(s, a);
  const lacking = talkWith.missingDocs(a).length > 0, step = !a.papers ? 1 : lacking ? 2 : 3;
  let n = 0;
  const offers = !block && !a.refused && (!a.deal || a.countered) ? `<div class="offers">${[false, true].map((f) => offerCard(s, a, door, f, ++n)).join('')}</div>` : '';
  const choice = (action: string, v: string, text: string, cls = '') => `<button class="choice ${cls}" data-do="${action}" data-v="${v}"><kbd>${++n}</kbd>${text}</button>`;
  // Soal perabot selalu bisa ditanya. Setelah calon menjawab tawaran, tidak ada lagi yang perlu ditanya.
  const left = a.deal || a.refused ? [] : questionIds.filter((q) => !a.asked.includes(q) && (a.patience > 0 || q === 'perabot'));
  const docs = a.papers && !a.refused ? docIds.filter((d) => !a.docs.includes(d) && (d !== 'kk' || talkWith.knowsMarried(a)))
    .map((d) => choice('doc', d, { ktp: 'Minta KTP', kk: 'Minta kartu keluarga', rating: 'Telepon pemilik lama' }[d], 'paper')).join('') : '';
  // Berkas dulu, karena nomornya mengikuti urutan di layar.
  const ask = left.map((q) => choice('question', q, talkWith.QUESTIONS[q].short, q === 'perabot' && !lacking && a.papers ? 'must' : '')).join('');
  const deal = a.deal ? `Terima ${rupiah(leaseTotal(a.deal.monthly, a.tenor))} di muka` : '';
  const verdict = a.refused ? '<b class="verdict no">Menolak</b>' : a.deal ? `<b class="verdict">${a.countered ? 'Menawar' : 'Setuju'} ${rupiah(a.deal.monthly)} per bulan, ${a.deal.furnished ? 'dengan perabot' : 'kosongan'}</b>` : '';
  return `<div class="chat" role="dialog" aria-label="Ngobrol dengan ${a.tenant.name}" tabindex="-1">
    ${doc && a.docs.includes(doc) ? `<div class="doc-wrap"><div class="doc ${doc}">${docView(a, doc, photo)}<button class="close" data-do="hidedoc">Tutup</button></div></div>` : ''}
    ${fileView(a, door.loc === 'melati' ? door.name : `${door.name} ${LOCATIONS[door.loc].name}`, photo)}
    <section class="say">
      <header><b>${a.tenant.name}</b>
        <span class="dots" role="img" aria-label="Sisa ${a.patience} pertanyaan" title="Sisa ${a.patience} pertanyaan">${Array.from({ length: a.patience + a.asked.filter((q) => q !== 'perabot').length }, (_, i) => `<i class="${i < a.patience ? 'on' : ''}"></i>`).join('')}</span>
        <ol class="steps">${['Ngobrol', 'Berkas', 'Tawaran'].map((t, i) => `<li ${i + 1 === step ? 'aria-current="step"' : ''} class="${i + 1 < step ? 'past' : ''}">${t}</li>`).join('')}</ol>
        <button class="quiet" data-do="log" aria-expanded="${log}">${log ? 'Tutup riwayat' : 'Riwayat'}</button></header>
      ${log ? `<div class="log">${a.lines.map((l) => `<p class="${l.who}">${l.who === 'juned' ? '<b>{juragan}:</b> ' : ''}${l.text}</p>`).join('')}</div>` : `<div class="now" aria-live="polite">${current(a).map((l) => `<p class="${l.who}">${l.text}</p>`).join('')}</div>`}
      ${offers}<div class="choices">${docs}${ask}</div>
      <div class="row decide">
        ${verdict}${a.refused ? '<button class="main" data-do="close">Baik, hati-hati di jalan</button>' : `${deal ? `<button class="main" data-do="accept">${deal}</button>` : a.papers ? '' : '<button class="main" data-do="papers">Oke, minta berkas</button>'}
        <button data-do="close">Nanti dulu</button><button class="risky" data-do="reject">Tolak</button>`}
        ${a.papers && block && !a.refused ? `<span class="soft">${block}</span>` : ''}
      </div>
    </section></div>`;
}

/** Satu pilihan tawaran, dengan perkiraan minat dari yang sudah diketahui pemain. */
function offerCard(s: GameState, a: Applicant, door: Door, furnished: boolean, n: number) {
  const own = furnitureOf(door);
  if (furnished && !own.length) return `<button class="offer-card choice empty" data-do="shop"><kbd>${n}</kbd><b>Dengan perabot</b><span>${door.name} belum ada isinya. Beli perabot di toko.</span></button>`;
  const f = weigh(s, a, door, furnished), p = interest(f), mood = p > 0.75 ? ['high', 'Minat tinggi'] : p > 0.45 ? ['mid', 'Minat sedang'] : ['low', 'Minat rendah'];
  const worry = f.filter((x) => x.tone !== 'good').sort((x, y) => x.weight - y.weight).slice(0, 2);
  return `<button class="offer-card choice" data-do="offer" data-v="${furnished ? 'isi' : 'kosong'}"><kbd>${n}</kbd><b>${furnished ? 'Dengan perabot' : 'Kosongan'}</b><strong>${rupiah(askingPrice(door, furnished))}<small> per bulan</small></strong>
    <span>${furnished ? `${isFull(door) ? 'Isi lengkap' : `${own.length} perabot`}, tambah ${rupiah(surcharge(door))}` : 'Penyewa membawa perabot sendiri'}</span><em class="${mood[0]}">${mood[1]}</em><span>${worry.length ? worry.map((x) => x.text).join('. ') : 'Tidak ada yang mengganjal'}.</span></button>`;
}

/** Hanya percakapan terakhir yang tampil besar, sisanya ada di riwayat. */
function current(a: Applicant) {
  const last = a.lines.map((l) => l.who).lastIndexOf('juned');
  return a.lines.slice(last === a.lines.length - 1 ? Math.max(0, last - 1) : Math.max(0, last));
}

/** Kartu calon: hanya berisi yang sudah diketahui, jadi tumbuh pelan-pelan. */
function fileView(a: Applicant, doorName: string, photo: string) {
  const p = a.tenant.profile!, has = (q: QuestionId) => a.asked.includes(q), ktp = a.docs.includes('ktp');
  const row = (label: string, q: QuestionId, value: string, claim?: ClaimId) => {
    if (!has(q)) return '';
    const pair = claim && ktp ? talkWith.claimPair(p, claim).written : '';
    return `<div><dt>${label}</dt><dd>${value}${pair ? `<small>KTP: ${pair}${claim && talkWith.canConfront(a, claim) ? `<button class="quiet" data-do="confront" data-v="${claim}">Tanyakan</button>` : ''}</small>` : ''}</dd></div>`;
  };
  const answer = (q: QuestionId) => { const i = a.lines.findIndex((l) => l.text === talkWith.QUESTIONS[q].ask); return i < 0 ? '' : a.lines[i + 1].text; };
  const wants = tenantData.types[a.tenant.type].wants.map((w) => talkWith.facilityWord(w as FacilityId)).join(' dan ');
  return `<aside class="file" aria-label="Catatan calon penyewa">
    <header><img src="${photo}" alt=""><div><h2>${has('kenalan') || ktp ? p.fullName : a.tenant.name}</h2><p>${doorName}, ${a.tenor} bulan</p></div></header>
        <p class="soft seek">Mencari ${wants}.</p>
    ${a.asked.length ? `<dl>
      ${row('Perabot', 'perabot', a.tenant.own ? 'Sudah punya sendiri' : 'Belum punya')}
      ${row('Asal', 'kenalan', `${p.city}, ${p.age} tahun. Tinggal di ${p.claimedDistrict}`, 'asal')}
      ${row('Kerja', 'kerja', `${p.job}, ${p.place}`, 'kerja')}
      ${row('Pemasukan', 'penghasilan', `${rupiah(p.income)} per bulan`)}
      ${row('Status', 'status', talkWith.claimPair(p, 'status').said, 'status')}
      ${row('Sebelumnya', 'alasan', p.stars === null ? 'Pertama kali mengontrak' : `Tempat ${p.owner}`)}
      ${row('Kebiasaan', 'kebiasaan', answer('kebiasaan'))}
      ${row('Bayar', 'bayar', answer('bayar'))}
    </dl>` : ''}
    ${a.docs.length ? `<div class="papers">${docIds.filter((d) => a.docs.includes(d)).map((d) => `<button data-do="showdoc" data-v="${d}">${d === 'rating' && p.stars !== null ? stars(p.stars) : { ktp: 'KTP', kk: 'KK', rating: 'Rating' }[d]}</button>`).join('')}</div>` : ''}
  </aside>`;
}

function docView(a: Applicant, d: DocId, photo: string) {
  const t = a.tenant, p = t.profile!;
  if (d === 'ktp') return `<h3>Kartu Tanda Penduduk</h3><div class="ktp-body"><table><tbody>
    ${[['NIK', `3175 •••• •••• ${p.serial}`], ['Nama', p.fullName], ['Lahir', `${p.city}, ${p.birth}, umur ${p.age}`], ['Kelamin', talkWith.isWoman(t) ? 'Perempuan' : 'Laki-laki'], ['Alamat', p.address], ['Status', p.married ? 'Kawin' : 'Belum kawin'], ['Pekerjaan', p.ktpJob]].map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}
    </tbody></table><img src="${photo}" alt="Foto ${p.fullName}"></div>`;
  if (d === 'kk') {
    const woman = talkWith.isWoman(t), head = { name: p.fullName, relation: woman ? 'Istri' : 'Kepala keluarga', age: p.age };
    const rows = [head, ...p.family.map((f) => ({ ...f, relation: f.relation === 'Suami' ? 'Kepala keluarga' : f.relation }))].sort((x, y) => +(y.relation === 'Kepala keluarga') - +(x.relation === 'Kepala keluarga'));
    return `<h3>Kartu Keluarga</h3><p>No. 3175 •••• •••• ${p.serial.split('').reverse().join('')}<br>${p.address}</p>
      <table><thead><tr><th>Nama</th><th>Hubungan</th><th class="num">Umur</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.name}</td><td>${r.relation}</td><td class="num">${r.age}</td></tr>`).join('')}</tbody></table>
      <p>${rows.length} orang akan tinggal di kamar ini.</p>`;
  }
  return `<h3>Rating pemilik lama</h3>${p.stars === null ? '' : `<p class="score"><b>${String(p.stars).replace('.', ',')}</b>${stars(p.stars)}</p>`}
    <blockquote>${talkWith.reviewText(t)}</blockquote><p class="soft">${p.stars === null ? 'Andalkan hasil obrolan dan KTP-nya.' : `${p.owner}, pemilik kontrakan sebelumnya`}</p>`;
}

/** Jam 24 jam, 00:00 sampai 23:59. */
export const clockText = (h: number) => { const m = Math.floor(h * 60 + 1e-6) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const STAGE = { lihat: 'melihat kamar', cari: 'menunggu {juragan}', bicara: 'menunggu jawaban' };
/** Daftar calon di kiri layar. Yang sedang tidak di tempat diringkas jadi satu baris berisi jam datangnya. */
export function guestCards(s: GameState, room: number): string {
  const here = s.applicants.filter((a) => sim.isAround(s, a)), rank = { cari: 0, bicara: 1, lihat: 2 };
  here.sort((a, b) => rank[a.stage] - rank[b.stage]);
  const out = here.slice(0, room).map((a) => `<button data-do="door" data-v="${a.doorId}" class="line guest ${a.stage}"><i>${a.tenant.name[0]}</i><b>${a.tenant.name}</b><small>${STAGE[a.stage]}${a.stage === 'cari' && a.waitUntil ? ` sampai ${clockText((a.waitUntil % 1) * 24)}` : ''}</small><em>${sim.getDoor(s, a.doorId).name}</em></button>`);
  if (here.length > room) out.push(`<button data-do="book" class="line more"><b>${here.length - room} calon lain sudah datang</b></button>`);
  const away = s.applicants.length - here.length, next = sim.nextArrival(s);
  if (away) out.push(`<button data-do="wait" class="line guest away"><i>${away}</i><b>Calon berikutnya</b><small>${next ? 'datang hari ini' : 'datang besok pagi'}</small><em>${clockText(next || 8)}</em></button>`);
  return out.join('');
}
