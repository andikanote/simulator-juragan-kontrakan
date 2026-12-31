import { POS, IN_X, OUT_X, BACK_Z } from './layout';
import type { Agent, Life, Run } from './life';
import { CUP, JAM, SIP, TABLE, TITIR } from './ketuk';
import type { P } from './nav';

// Ronda malam: enam warga berdatangan jam delapan malam, empat jaga di pos dan dua keliling, lalu pulang jam setengah lima pagi.
export const START_JAGA = 20, END_JAGA = 4.5;
/** Jam yang sudah lewat sejak ronda dimulai. Di siang hari nilainya lebih dari lamanya ronda. */
export const sinceStart = (hour: number) => (hour - START_JAGA + 24) % 24;
export const LENGTH = (END_JAGA - START_JAGA + 24) % 24;
export interface Guard { name: string; a: Agent; update(a: Agent, dt: number): void; strike?(): boolean }
/** Kentongan yang digantung di tiang pos. */
export const GONG: P = { x: POS.x + 1.7, z: POS.z + 1.85 };
const GONG_SPOT: P = { x: GONG.x - 0.62, z: GONG.z + 0.12 };
/** Tiga pasang bergantian keliling, dua jam sekali. Yang pertama membawa kentongan, yang kedua senter. */
export const PAIRS = [['Jali', 'Ipul'], ['Dina', 'Udin'], ['Rini', 'Tomo']] as const;
const SHIFT = 2, LAST = Math.floor(LENGTH / SHIFT) - 1;
/** Giliran ke berapa malam itu. Giliran terakhir diteruskan sampai pulang. */
export const shiftAt = (hour: number) => Math.min(LAST, Math.floor(sinceStart(hour) / SHIFT));
/** Rute tiap giliran, berangkat dari pos. Pulangnya lewat jalan yang sama. */
export const ROUNDS: P[][] = [
  [{ x: -12.7, z: 13.6 }, { x: -12.7, z: 3 }, { x: -12.7, z: -7 }],
  [{ x: -6.5, z: 16.3 }, { x: 3, z: 16.2 }, { x: OUT_X - 0.9, z: 8 }],
  [{ x: IN_X, z: 22.8 }, { x: 0, z: 22.8 }, { x: OUT_X, z: 22.8 }],
  [{ x: -12.7, z: 13.6 }, { x: -12.7, z: -4 }, { x: -12.7, z: -15 }, { x: IN_X, z: BACK_Z }],
];
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z), angle = (a: P, b: P) => Math.atan2(b.x - a.x, b.z - a.z);

export function guardJobs(life: Life): Omit<Guard, 'a'>[] {
  const hour = () => life.now.hour, wet = () => life.now.rain > 0.3;
  /** Yang sedang meninggalkan bangku. Hanya satu orang bergantian, supaya posnya tidak kosong. */
  let away: string | null = null, lastHour = -1, ring = false, wanted = false, stopped = false;
  /** Siapa yang memegang kentongan dan senter, dan apakah ia sudah siap menyerahkannya di pos. */
  const held: [string, string] = [...PAIRS[0]], desk = [false, false], seats: (string | null)[] = [null, null, null, null];
  const crew = (name: string) => life.agents.find((a) => a.job === 'ronda' && a.name === name)!, turn = () => PAIRS[shiftAt(hour()) % PAIRS.length], roleOf = (a: Agent) => (PAIRS.some((p) => p[0] === a.name) ? 0 : 1), mate = (a: Agent) => crew(PAIRS.find((p) => (p as readonly string[]).includes(a.name))![1 - roleOf(a)]);
  const others = (a: Agent) => life.agents.some((o) => o !== a && o.job === 'ronda' && o.shown && dist(o, a) < 4);
  /** Tempat serah terima di samping pos: yang pulang keliling dan penggantinya berhadapan. */
  const back = (role: number): P => ({ x: POS.x + 4.05, z: POS.z - 0.6 + role * 1.3 }), next = (role: number): P => ({ x: POS.x + 3.1, z: POS.z - 0.6 + role * 1.3 });
  const equip = (a: Agent) => { const lead = held[0] === a.name, lamp = held[1] === a.name; a.tool = lead ? 'pemukul' : lamp ? 'senter' : undefined; a.left = lead ? 'kentongan' : undefined; };
  const due = (a: Agent) => { const r = roleOf(a), o = crew(held[r]); return turn()[r] === a.name && held[r] !== a.name && (desk[r] || !o.shown || dist(o, POS) < 7); };
  /** Detik sungguhan sampai giliran ini habis, dari laju jam yang teramati. */
  let rate = 1 / 25, seen = NaN;
  const pace = (dt: number) => { const d = hour() - seen; if (d > 0 && d < 0.2 && dt > 0) rate += (d / dt - rate) * 0.02; seen = hour(); };
  const remain = () => { const k = shiftAt(hour()); return ((k === LAST ? LENGTH : (k + 1) * SHIFT) - sinceStart(hour())) / Math.max(0.005, rate); };

  /** Datang dari jalan, atau langsung di tempat kalau permainan dibuka di tengah malam. */
  function duty(delay: number, k: number) {
    return (a: Agent, dt: number) => {
      const t = sinceStart(hour()), on = t >= delay && t < LENGTH;
      if (k === 0) { pace(dt); if (!PAIRS.flat().some((n) => crew(n).shown)) { [held[0], held[1]] = turn(); desk.fill(false); seats.fill(null); ring = false; away = null; } }
      const spot = held.includes(a.name) ? back(roleOf(a)) : { x: POS.x - 0.6 + (k % 2) * 1.1, z: POS.z + (k % 4 < 2 ? -1.5 : 1.5) };
      if (on && !a.shown) {
        const { player } = life.now;
        if (t - delay < 0.7 || dist(spot, player) < 20) life.comeFromStreet(a); else life.enter(a, spot);
        equip(a); life.rest(a);
        life.begin(a, 'ronda', 'Menjaga kampung semalaman', 'jam 04.30 pagi', 0, work(a));
      }
      if (!on && a.shown && a.activity !== 'pulang') {
        const { seat, x, z } = a, own = seats.indexOf(a.name), out = own < 0 ? spot : standOf(own);
        if (away === a.name) away = null; if (own >= 0) { seats[own] = null; life.cups[own].held = false; }
        life.finish(a, true); if (seat !== undefined) { a.seat = seat; a.x = x; a.z = z; } equip(a); life.begin(a, 'pulang', 'Pulang dari ronda', 'sampai di rumah', 0, homeward(a, out));
      }
      life.tick(a, dt);
      // Gagal berjalan bukan alasan berhenti jaga: kegiatannya dimulai lagi dari tempatnya sekarang.
      if (on && a.shown && !a.run) { equip(a); life.begin(a, 'ronda', 'Menjaga kampung semalaman', 'jam 04.30 pagi', 0, work(a)); }
    };
  }
  const sideOf = (k: number) => (k < 2 ? -1 : 1), seatAt = (k: number): P => ({ x: POS.x - 0.6 + (k % 2) * 1.1, z: POS.z + sideOf(k) * 0.95 }), standOf = (k: number): P => ({ x: seatAt(k).x, z: POS.z + sideOf(k) * 1.5 });
  // Satu gelas kopi di meja untuk tiap tempat duduk. Selama diminum gelasnya pindah ke tangan.
  life.cups = [0, 1, 2, 3].map((k) => { const s = seatAt(k), f = -sideOf(k); return { x: s.x + f * CUP.x, z: s.z + f * CUP.z, y: TABLE, held: false }; });
  /** Selama jaga: yang memegang alat berkeliling, yang lain duduk istirahat di pos sampai gilirannya. */
  function* work(a: Agent): Run {
    let first = true;
    for (;;) {
      if (held[0] === a.name) yield* leader(a, first); else if (held[1] === a.name) yield* torch(a); else if (!(yield* post(a, first))) return false;
      first = false; yield;
    }
  }
  function* hit(a: Agent, act: 'kentong' | 'pukul', times: number[], at: P): Run {
    a.step = 'memukul kentongan'; life.knocks.push({ x: at.x, z: at.z, times });
    return yield* life.once(a, act, life.world.length(act));
  }
  /** Bangun dari bangku dan melangkah keluar dari sela bangku. */
  function* rise(a: Agent, stand: P): Run {
    a.tool = undefined; a.act = 'diam'; a.seat = undefined; a.firm = true; const top = { x: a.x, z: a.z };
    for (let t = 0; t < 0.55; ) { const dt = yield; t += dt; const k = Math.min(1, t / 0.55); a.x = top.x + (stand.x - top.x) * k; a.z = top.z + (stand.z - top.z) * k; }
    a.firm = false; return true;
  }
  function* homeward(a: Agent, spot: P): Run { if (a.seat !== undefined || (Math.abs(a.x - POS.x) < 1.35 && Math.abs(a.z - POS.z) < 1.4)) { yield* rise(a, spot); life.rest(a); } return yield* life.leave(a); }
  /** Duduk di bangku pos. Hasilnya selesai saat ada alasan berdiri. */
  function* sitting(a: Agent, k: number): Run {
    const seat = seatAt(k), stand = standOf(k), rot = sideOf(k) < 0 ? 0 : Math.PI, cup = life.cups[k];
    yield* life.face(a, rot); a.step = 'duduk istirahat'; a.look = null;
    const from = { x: a.x, z: a.z }; a.seat = 0.38;
    let calm = 5 + Math.random() * 8, sip = 4 + Math.random() * 9, drink = 0;
    try {
      for (let t = 0; ; ) {
        const dt = yield; t += dt; calm -= dt; sip -= dt; drink -= dt;
        const m = Math.min(1, t / 0.5), e = m * m * (3 - 2 * m); a.x = from.x + (seat.x - from.x) * e; a.z = from.z + (seat.z - from.z) * e; life.turn(a, rot, dt);
        const talking = life.speaker === a.name.toLowerCase() && drink <= 0;
        // Kopinya diminum hanya saat tidak sedang bicara, dan gelasnya selalu dikembalikan ke meja dulu.
        if (!talking && drink <= 0 && sip < 0 && m === 1) { drink = life.world.length('ngopi'); sip = 11 + Math.random() * 16; a.phase = 0; a.act = 'ngopi'; }
        const act = drink > 0 ? 'ngopi' : talking ? 'obrolduduk' : 'duduk';
        if (a.act !== act) { a.act = act; a.phase = 0; }
        a.phase = act === 'ngopi' ? Math.min(0.999, 1 - drink / life.world.length(act)) : a.phase + dt / life.world.length(act);
        cup.held = act === 'ngopi' && a.phase > SIP[0] && a.phase < SIP[1]; a.tool = cup.held ? 'gelas' : undefined;
        if (m < 1 || drink > 0) continue;
        if (due(a)) break;
        if (!away && !life.speaker && (calm < 0 || Math.floor(hour()) !== lastHour || (wanted && !ring))) { away = a.name; break; }
      }
    } finally { cup.held = false; }
    return yield* rise(a, stand);
  }
  /** Mengambil alih alat dari yang baru pulang keliling. */
  function* takeOver(a: Agent): Run {
    const r = roleOf(a), at = next(r); a.step = 'menunggu serah terima'; if (!(yield* life.go(a, at, 0.12, 1.15))) return false;
    for (let t = 0; t < 45 && !desk[r] && crew(held[r]).shown; ) { const dt = yield; t += dt; life.turn(a, angle(a, crew(held[r])), dt); life.rest(a); a.phase += dt / life.world.length(a.act); if (!due(a) && turn()[r] !== a.name) return true; }
    const o = crew(held[r]); a.step = 'serah terima alat'; yield* life.face(a, angle(a, o));
    if (!r && o.shown) life.talk(a.id, ['Gantian ya. Istirahat dulu.', 'Sini, giliran kita keliling.', 'Ngopi dulu sana, kita yang jalan.'][Math.floor(Math.random() * 3)], () => a);
    yield* life.once(a, 'sapa', 1.1);
    held[r] = a.name; desk[r] = false; if (o.shown) equip(o); equip(a); yield* life.wait(a, 0.8);
    return true;
  }
  function* post(a: Agent, first: boolean): Run {
    let k = seats.indexOf(null); if (k < 0) { a.step = 'menunggu bangku'; yield* life.wait(a, 0.5); return true; }
    seats[k] = a.name; const stand = standOf(k), free = () => { if (seats[k] === a.name) seats[k] = null; if (away === a.name) away = null; };
    // Kalau terjepit di sela meja dan bangku, melangkah keluar dulu.
    if (Math.abs(a.x - POS.x) < 1.35 && Math.abs(a.z - POS.z) < 1.3) yield* rise(a, stand);
    a.step = 'berjalan ke pos'; if (!(yield* life.go(a, stand, 0.15, 1.15))) { free(); return false; }
    if (first && others(a)) { yield* life.face(a, angle(a, POS)); life.talk(a.id, ['Malam semua!', 'Malam. Sudah pada kumpul?', 'Maaf telat, habis nidurin anak.', 'Kopinya masih ada?'][k], () => a); a.step = 'menyapa'; yield* life.once(a, 'sapa', 1.6); }
    for (;;) {
      if (!due(a)) yield* sitting(a, k);
      if (due(a)) { free(); k = -1; return yield* takeOver(a); }
      if (Math.floor(hour()) !== lastHour || (wanted && !ring)) {
        // Tiap ganti jam kentongan pos dipukul.
        lastHour = Math.floor(hour()); wanted = false; a.step = 'ke kentongan';
        if (yield* life.go(a, GONG_SPOT, 0.1, 1)) {
          yield* life.face(a, angle(a, GONG)); a.tool = 'pemukul';
          // Berdiri sejauh jangkauan pemukulnya, sesuai tinggi badan.
          const from = { x: a.x, z: a.z }, far = (0.5 * a.scale + 0.085) / dist(GONG_SPOT, GONG), to = { x: GONG.x + (GONG_SPOT.x - GONG.x) * far, z: GONG.z + (GONG_SPOT.z - GONG.z) * far };
          for (let t = 0; t < 0.3; ) { t += yield; const m = Math.min(1, t / 0.3); a.x = from.x + (to.x - from.x) * m; a.z = from.z + (to.z - from.z) * m; }
          yield* life.face(a, angle(a, GONG)); yield* hit(a, 'pukul', JAM, GONG); a.tool = undefined;
        }
      } else if (Math.random() < 0.5) { a.step = 'meregangkan badan'; yield* life.once(a, 'regang', life.world.length('regang')); }
      else {
        a.step = 'memeriksa depan pos'; if (yield* life.go(a, { x: POS.x + 0.2 + k * 0.5, z: POS.z + 2.95 }, 0.2, 0.95)) { yield* life.face(a, k % 2 ? 0.7 : -0.7); yield* life.wait(a, 1.8); yield* life.face(a, k % 2 ? -0.6 : 0.6); yield* life.wait(a, 1.6); }
      }
      a.step = 'kembali duduk'; away = null; if (due(a)) continue; if (!(yield* life.go(a, stand, 0.12, 1))) { free(); return false; }
    }
  }
  /** Yang di depan membawa kentongan. Berhenti di tiap titik, dan memukul titir kalau diminta. */
  function* leader(a: Agent, first: boolean): Run {
    const friend = mate(a), home = back(0), mine = () => held[0] === a.name, over = () => turn()[0] !== a.name;
    if (first) { a.step = 'berjalan ke pos'; yield* life.go(a, home, 0.2, 1.15); yield* life.face(a, angle(a, POS)); if (others(a)) { life.talk(a.id, `Kentongan siap. Tinggal nunggu ${friend.name}.`, () => a); yield* life.wait(a, 2.2); } }
    let lap = shiftAt(hour());
    const walk = function* (to: P, speed: number, hurry: () => boolean): Run {
      stopped = false; const g = life.go(a, to, 0.4, speed);
      for (;;) { const dt = yield; if (wanted) { wanted = false; stopped = true; yield* hit(a, 'kentong', TITIR, a); stopped = false; continue; } if (hurry()) return false; if (g.next(dt).done) return true; }
    };
    while (mine() && !over()) {
      a.step = 'bersiap keliling'; stopped = true;
      for (let t = 0; t < 2.5 || !friend.shown || held[1] !== friend.name || dist(friend, a) > 3.2 || wet(); ) { const dt = yield; t += dt; life.rest(a); a.phase += dt / life.world.length(a.act); if (over() || (t > 60 && !wet())) break; }
      const path = ROUNDS[lap++ % ROUNDS.length], done: P[] = [];
      // Pulang tepat waktu: berbalik saat sisa gilirannya tinggal cukup untuk perjalanan kembali.
      const late = () => { let d = 0, at: P = a; for (const p of [...done].reverse()) { d += dist(at, p); at = p; } return over() || wet() || remain() < (d + dist(at, home)) / 1.05 + 3; };
      if (late() && remain() < 14) break;
      ring = true;
      for (let i = 0; i < path.length && !late(); i++) {
        a.step = 'keliling'; if (!(yield* walk(path[i], 1.15, late))) break;
        done.push(path[i]); stopped = true; a.step = 'memeriksa keadaan'; const at = a.rot;
        yield* life.face(a, at + (i % 2 ? 0.8 : -0.8)); yield* life.wait(a, 1 + Math.random());
        if (i === 1) yield* hit(a, 'kentong', TITIR, a);
      }
      a.step = 'kembali ke pos'; yield* walk(home, 1.2, () => false); ring = false; stopped = true; yield* life.face(a, angle(a, POS));
    }
    ring = false; stopped = true;
    if (mine()) { a.step = 'kembali ke pos'; yield* life.go(a, home, 0.15, 1.15); }
    if (mine()) { yield* life.face(a, angle(a, next(0))); life.talk(a.id, 'Aman, nggak ada apa-apa.', () => a); }
    a.step = 'serah terima alat'; while (mine() && over()) { desk[0] = true; const dt = yield; life.rest(a); a.phase += dt / life.world.length(a.act); }
    desk[0] = false; return true;
  }
  /** Yang membawa senter berjalan di samping depan, dan menyorot ke sana kemari saat berhenti. */
  function* torch(a: Agent): Run {
    const boss = mate(a), mine = () => held[1] === a.name, over = () => turn()[1] !== a.name, idle = (dt: number) => { life.rest(a); a.phase += dt / life.world.length(a.act); };
    let aim = 0, left = 0, far: Run | null = null;
    if (dist(a, back(1)) > 4) { a.step = 'berjalan ke pos'; yield* life.go(a, back(1), 0.25, 1.15); }
    while (mine()) {
      const dt = yield;
      if (over() && (desk[0] || held[0] !== boss.name || !boss.shown)) {
        a.look = null; a.step = 'serah terima alat'; yield* life.go(a, back(1), 0.15, 1.1); yield* life.face(a, angle(a, next(1)));
        while (mine() && over()) { desk[1] = true; idle(yield); }
        desk[1] = false; continue;
      }
      if (!boss.shown || held[0] !== boss.name) { idle(dt); continue; }
      const s = Math.sin(boss.rot), c = Math.cos(boss.rot), beside = (m: number) => ({ x: boss.x + s * 0.35 + c * m, z: boss.z + c * 0.35 - s * m });
      // Di samping kanan. Kalau di situ ada pot atau tiang, pindah ke kiri, atau berjalan di belakang.
      const to = [beside(0.85), beside(-0.85)].find((p) => life.world.free(p.x, p.z, 0.24)) ?? { x: boss.x - s * 0.9, z: boss.z - c * 0.9 }, d = dist(a, to);
      life.world.push(to); a.look = boss;
      if (d > 3.5 || far) { a.step = 'menyusul'; far ??= life.go(a, to, 0.8, 1.6); if (far.next(dt).done || d < 1) far = null; continue; }
      if (!stopped || d > 1.1) { if (d > 0.12) { a.step = 'menerangi jalan'; life.toward(a, to, Math.min(1.7, 0.5 + d * 1.6), dt, false); if (a.moved < 0.001) a.phase += dt / 4; } else idle(dt); left = 0; continue; }
      a.step = 'menyorot sekitar'; if ((left -= dt) < 0) { left = 1.8 + Math.random() * 2; aim = boss.rot + (Math.random() - 0.5) * 2.6; }
      life.turn(a, aim, dt, 2.5); idle(dt);
    }
    a.look = null; desk[1] = false; return true;
  }
  const patrolStrike = () => { if (wanted) return true; if (!life.guards.some((g) => g.a.shown && g.a.activity === 'ronda')) return false; wanted = true; return true; };
  const late: Record<string, number> = { Dina: 0, Udin: 0.15, Rini: 0.4, Tomo: 0.55, Jali: 0.2, Ipul: 0.45 };
  return ['Dina', 'Udin', 'Rini', 'Tomo', 'Jali', 'Ipul'].map((name, k) => ({ name, update: duty(late[name], k), ...(name === 'Jali' ? { strike: patrolStrike } : {}) }));
}
