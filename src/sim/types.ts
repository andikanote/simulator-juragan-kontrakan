import designs from '../data/designs.json';
import facilities from '../data/facilities.json';
import tenants from '../data/tenants.json';

export type FacilityId = keyof typeof facilities;
export type TenantType = keyof typeof tenants.types;
export type LocationId = 'melati' | 'stasiun' | 'kampus' | 'pabrik';
export type DesignId = keyof typeof designs.designs;
export type QuestionId = 'perabot' | 'kenalan' | 'kerja' | 'penghasilan' | 'status' | 'alasan' | 'kebiasaan' | 'bayar';
export type DocId = 'ktp' | 'kk' | 'rating';
export type ClaimId = 'asal' | 'status' | 'kerja';
/** melihat kamar, mencari Pak Juned, lalu mengobrol. */
export type Stage = 'lihat' | 'cari' | 'bicara';

export interface Profile {
  fullName: string; age: number; city: string; married: boolean;
  job: string; place: string; years: number; income: number;
  /** Tertulis di KTP. */
  ktpJob: string; address: string; district: string; birth: string; serial: string;
  claimedDistrict: string;
  family: { name: string; relation: 'Suami' | 'Istri' | 'Anak'; age: number }[];
  /** Bagian cerita yang dikarang. Tidak pernah ditampilkan langsung ke pemain. */
  lies: ClaimId[];
  owner: string;
  /** Rating pemilik lama 1-5, null kalau belum pernah mengontrak. */
  stars: number | null;
  lateMonths: number;
  look: 0 | 1;
}
export type Approach = 'sabar' | 'tegas' | 'selidiki';
export type DoorStatus = 'kosong' | 'terisi' | 'menunggak' | 'rusak';

export interface Tenant {
  name: string;
  type: TenantType;
  /** Empat sifat 0-100. Tidak pernah ditampilkan langsung ke pemain. */
  honesty: number;
  finance: number;
  tidiness: number;
  harmony: number;
  /** Harga bulanan tertinggi yang mau dibayar. */
  willingness: number;
  /** Sudah punya perabot sendiri. */
  own?: boolean;
  /** Seberapa rela menambah untuk perabot, 1 berarti pas seharga tambahannya. */
  extra?: number;
  /** Penyewa setia selalu tepat bayar. */
  loyal: boolean;
  profile?: Profile;
}

export interface Applicant {
  id: number;
  doorId: number;
  tenant: Tenant;
  tenor: number;
  /** Banyaknya tawaran yang sudah diajukan Pak Juned. */
  tries: number;
  /** Harga yang disetujui calon, tinggal menunggu Pak Juned. */
  deal: { monthly: number; furnished: boolean } | null;
  /** Kesepakatan itu tawaran balik dari calon. */
  countered: boolean;
  /** Alasan calon menolak, kosong kalau belum menolak. */
  refused: string;
  leavesOn: number;
  stage: Stage;
  arriveDay: number;
  arriveHour: number;
  /** Sisa pertanyaan sebelum dia malas menjawab. */
  patience: number;
  asked: QuestionId[];
  papers: boolean;
  docs: DocId[];
  confronted: ClaimId[];
  lines: { who: 'tenant' | 'juned' | 'note'; text: string }[];
  /** Hari dan jam saat dia berhenti menunggu {juragan} dan pulang. */
  waitUntil?: number;
  /** Janjian lewat Kontrak.in. */
  app?: boolean;
}

/** Obrolan di Kontrak.in. Semua waktu berupa hari ditambah bagian hari. */
export interface Chat {
  id: number; doorId: number; tenant: Tenant; tenor: number;
  /** Waktu pesan terakhir, atau waktu pesan pertama akan masuk. */
  at: number;
  /** Pesannya sudah masuk ke handphone. */
  seen: boolean; unread: boolean; nudged: boolean;
  step: 'tanya' | 'jadwal' | 'janji' | 'selesai';
  topic: 'harga' | 'isi' | 'survei';
  prefer: 'pagi' | 'sore';
  /** Waktu survei yang dia minta sendiri. */
  wish: number | null;
  /** Sudah pernah menawar waktu. */
  picky: boolean;
  visit: number | null; applicantId: number | null;
  lines: { who: 'tenant' | 'juned'; text: string; at: number }[];
}

export interface Arrears {
  startDay: number;
  /** Banyaknya bulan yang sudah ditagihkan. */
  monthsBilled: number;
  debt: number;
  excuse: number;
  rapport: number;
  evidenceFound: boolean;
  lastVisit: number;
  lastReminder: number;
  letterSent: boolean;
  mediated: boolean;
  plan: { amount: number; left: number; nextDay: number } | null;
}

export interface Lease {
  tenant: Tenant;
  monthly: number;
  /** Disewa bersama perabot Pak Juned. */
  furnished: boolean;
  tenor: number;
  startDay: number;
  /** Hari pertama yang belum dibayar. */
  endDay: number;
  renewal: { tenor: number; monthly: number; expires: number } | null;
  arrears: Arrears | null;
}

export interface Door {
  id: number;
  loc: LocationId;
  name: string;
  area: number;
  facilities: FacilityId[];
  priceFactor: number;
  lease: Lease | null;
  damage: { name: string; cost: number; since: number } | null;
  dirty: boolean;
  lostToPrice: number;
  /** Waktu iklannya dipasang di Kontrak.in, kosong kalau tidak diiklankan. */
  ad?: number;
}

/** Bangunan baru di lahan ekspansi Kampung Melati. */
export interface Build { plot: number; design: DesignId; start: number; phase: number; done: boolean; doors: number[]; /** Desain sebelumnya, hanya selama direnovasi. Penyewanya tetap tinggal. */ from?: DesignId }

export interface Ledger { rent: number; upkeep: number; repairs: number; facilities: number; property: number; other: number; /** Hasil bersih toko. Belum ada di simpanan lama. */ business?: number }
/** Toko yang sudah dibeli. `month` hasil bulan ini, `last` hasil kemarin. */
export type ShopId = 'pulsa' | 'pangkas' | 'fotokopi' | 'bengkel';
export interface Shop { id: ShopId; since: number; last: number; month: number; total: number }
export interface MonthReport extends Ledger { month: number; cash: number; lost: number }

export type EventKind =
  | 'jatuh_tempo' | 'calon' | 'kerusakan' | 'kabur' | 'bayar' | 'pindah' | 'cicilan_macet' | 'ribut' | 'beli' | 'selesai' | 'bulan' | 'info' | 'pesan' | 'pulang';
export interface GameEvent { day: number; kind: EventKind; text: string; doorId?: number }

export interface GameState {
  version: 1;
  /** Nama yang diketik pemain, kosong hanya sebelum permainan dimulai. */
  owner: string;
  rng: number;
  nextId: number;
  day: number;
  hour: number;
  cash: number;
  reputation: number;
  doors: Door[];
  applicants: Applicant[];
  chats: Chat[];
  builds: Build[];
  ledger: Ledger;
  reports: MonthReport[];
  losses: { name: string; door: string; amount: number; day: number }[];
  log: GameEvent[];
  /** Cicilan lokasi yang sedang berjalan. */
  mortgage: { loc: LocationId; monthly: number; left: number } | null;
  loan: { taken: boolean; left: number };
  negativeMonths: number;
  stopOn: Record<'jatuh_tempo' | 'calon' | 'kerusakan' | 'kabur', boolean>;
  testerAnswer: 'lanjut' | 'cukup' | null;
  /** Toko milik juragan. Belum ada di simpanan lama. */
  shops?: Shop[];
  /** Kelembapan tanaman, kebersihan, dan isi tong sampah. Belum ada di simpanan lama. */
  life?: { moist: number[]; dust: number[]; dirt: number[]; bins: number[] };
}
