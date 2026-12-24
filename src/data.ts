import type { IconName } from './icons';

export type CategoryId =
  | 'retail'
  | 'ecommerce'
  | 'kuliner'
  | 'teknologi'
  | 'manufaktur'
  | 'logistik'
  | 'kesehatan'
  | 'pendidikan'
  | 'properti'
  | 'media'
  | 'agrikultur'
  | 'jasa';

export type GeneratorId =
  | 'magang'
  | 'staf_admin'
  | 'kasir_cs'
  | 'sales'
  | 'supervisor'
  | 'manajer'
  | 'kepala_divisi'
  | 'direktur';

export type GeneratorTier = 'junior' | 'mid' | 'senior';

export interface PassiveBonus {
  readonly deskripsi: string;
  readonly clickMult: number;
  readonly cpsMult: number;
  readonly costMult: number;
  readonly offlineMult: number;
  readonly repMult: number;
  readonly critChance: number;
  readonly critMult: number;
  readonly juniorGenMult: number;
  readonly midGenMult: number;
  readonly seniorGenMult: number;
}

export interface BusinessCategory {
  readonly id: CategoryId;
  readonly nama: string;
  readonly namaPerusahaanContoh: string;
  readonly ikon: IconName;
  readonly warnaTema: string;
  readonly warnaAksen: string;
  readonly produkAwal: string;
  readonly deskripsiSingkat: string;
  readonly bonusPasif: PassiveBonus;
}

export interface GeneratorDef {
  readonly id: GeneratorId;
  readonly nama: string;
  readonly peran: string;
  readonly ikon: IconName;
  readonly tier: GeneratorTier;
  readonly baseCost: number;
  readonly baseCps: number;
  readonly baseSalaryPerDay: number;
  readonly unlockTotalEarned: number;
}

export interface UpgradeDef {
  readonly id: string;
  readonly nama: string;
  readonly deskripsi: string;
  readonly ikon: IconName;
  readonly cost: number;
  readonly target: 'click' | 'all' | GeneratorId;
  readonly multiplier: number;
  readonly reqGeneratorId?: GeneratorId;
  readonly reqGeneratorCount?: number;
  readonly reqTotalEarned?: number;
}

export type AchievementKind = 'clicks' | 'totalEarned' | 'totalStaff' | 'companyLevel' | 'upgrades';

export interface AchievementDef {
  readonly id: string;
  readonly nama: string;
  readonly deskripsi: string;
  readonly ikon: IconName;
  readonly repReward: number;
  readonly kind: AchievementKind;
  readonly threshold: number;
}

export type DivisionId =
  | 'sarpras'
  | 'administrasi'
  | 'fat'
  | 'rnd'
  | 'ecommerce'
  | 'hcga'
  | 'retail_ops'
  | 'marketing'
  | 'it_system'
  | 'legal';

export interface DivisionDef {
  readonly id: DivisionId;
  readonly nama: string;
  readonly singkatan: string;
  readonly ikon: IconName;
  readonly warna: string;
  readonly unlockLevel: number;
  readonly ringkasan: string;
  readonly ruangLingkup: string;
  readonly tooltipEdukasi: string;
  readonly sinergiInfo: string;
  readonly baseUpgradeCost: number;
  readonly upgradeCostGrowth: number;
  readonly baseStaffCost: number;
  readonly staffCostGrowth: number;
  readonly baseOpexPerDay: number;
}

export interface OfficeTierDef {
  readonly tier: number;
  readonly nama: string;
  readonly deskripsi: string;
  readonly gridSize: number;
  readonly baseCapacity: number;
  readonly upgradeCost: number;
  readonly dailyRentAndUtility: number;
}

export interface RndProductDef {
  readonly id: string;
  readonly nama: string;
  readonly deskripsi: string;
  readonly ikon: IconName;
  readonly rpCost: number;
  readonly incomeMult: number;
  readonly clickMult: number;
}

export type HrFacilityId = 'kopi' | 'ruang_istirahat' | 'bpjs';

export interface HrFacilityDef {
  readonly id: HrFacilityId;
  readonly nama: string;
  readonly ikon: IconName;
  readonly deskripsi: string;
  readonly unlockCost: number;
  readonly dailyOpex: number;
  readonly moralTargetBonus: number;
  readonly productivityBonus: number;
  readonly resignReduction: number;
}

export interface HrEventChoiceDef {
  readonly id: string;
  readonly label: string;
  readonly deskripsiEfek: string;
  readonly cashCostMultOfSalaryDays?: number;
  readonly cashRewardMultOfCps?: number;
  readonly moralDeltaAll?: number;
  readonly moralDeltaTarget?: number;
  readonly repDelta?: number;
  readonly raiseTargetSalaryLevel?: boolean;
  readonly trainTargetLevel?: boolean;
  readonly spawnStarInTarget?: boolean;
}

export interface HrEventDef {
  readonly id: string;
  readonly judul: string;
  readonly ikon: IconName;
  readonly deskripsi: string;
  readonly needsTargetGenerator: boolean;
  readonly choices: readonly HrEventChoiceDef[];
}

// Rebalanced economy constants for realistic multi-hour tycoon pacing
export const COST_GROWTH = 1.24;
export const LOGIC_HZ = 10;
export const LOGIC_DT = 1 / LOGIC_HZ;
export const AUTO_SAVE_INTERVAL_SEC = 5;
export const MAX_OFFLINE_SECONDS = 8 * 3600;
export const MIN_OFFLINE_MODAL_SECONDS = 30;
export const BASE_CLICK_EARNING = 15;
export const REP_BONUS_PER_POINT = 0.012;
export const BASE_OPEX_LEAKAGE_RATE = 0.18;
export const ADMIN_PROJECT_BASE_DAYS = 55;
export const LEGAL_AUDIT_INTERVAL_DAYS = 50;
export const HR_EVENT_COOLDOWN_SEC = 90;
export const HR_THR_COOLDOWN_DAYS = 60;
export const HR_STAR_MULTIPLIER = 5;
export const UNEXPECTED_COST_INTERVAL_DAYS = 110;

export const COMPANY_LEVEL_THRESHOLDS: readonly number[] = [
  0, // Lv. 1
  48_000, // Lv. 2 (~8-12 min) -> Administrasi
  280_000, // Lv. 3 (~35-50 min) -> FAT
  1_800_000, // Lv. 4 (~90-120 min) -> R&D
  14_000_000, // Lv. 5 -> E-Commerce
  110_000_000, // Lv. 6 -> HCGA
  900_000_000, // Lv. 7 -> Retail Toko
  7_500_000_000, // Lv. 8 -> Marketing
  65_000_000_000, // Lv. 9 -> IT & Sistem
  600_000_000_000, // Lv. 10 -> Legal
];

export const OFFICE_TIERS: readonly OfficeTierDef[] = [
  {
    tier: 1,
    nama: 'Garasi Rintisan',
    deskripsi: 'Kios sempit, satu meja reyot, kipas angin, dan kardus.',
    gridSize: 6,
    baseCapacity: 6,
    upgradeCost: 0,
    dailyRentAndUtility: 4,
  },
  {
    tier: 2,
    nama: 'Ruko Kecil',
    deskripsi: 'Ruang kerja lebih lega, AC dinding, dan rak stok rapi.',
    gridSize: 7,
    baseCapacity: 13,
    upgradeCost: 115_000,
    dailyRentAndUtility: 65,
  },
  {
    tier: 3,
    nama: 'Kantor Sewa',
    deskripsi: 'Area divisi mulai terpisah, ruang rapat kecil, dan pantry.',
    gridSize: 8,
    baseCapacity: 24,
    upgradeCost: 1_850_000,
    dailyRentAndUtility: 480,
  },
  {
    tier: 4,
    nama: 'Lantai Kantor',
    deskripsi: 'Lantai luas, sekat kaca, ruang rapat besar, area santai, dan gudang.',
    gridSize: 9,
    baseCapacity: 42,
    upgradeCost: 18_000_000,
    dailyRentAndUtility: 3_400,
  },
  {
    tier: 5,
    nama: 'Kantor Premium',
    deskripsi: 'Lobi resepsionis, logo dinding, ruang direktur, dan tanaman hijau.',
    gridSize: 10,
    baseCapacity: 68,
    upgradeCost: 220_000_000,
    dailyRentAndUtility: 24_000,
  },
  {
    tier: 6,
    nama: 'Gedung Sendiri',
    deskripsi: 'Gedung bertingkat milik sendiri dengan lift, parkiran, dan papan nama.',
    gridSize: 11,
    baseCapacity: 110,
    upgradeCost: 2_800_000_000,
    dailyRentAndUtility: 160_000,
  },
];

export const MONTH_NAMES_ID: readonly string[] = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const DEFAULT_BONUS: PassiveBonus = {
  deskripsi: '',
  clickMult: 1,
  cpsMult: 1,
  costMult: 1,
  offlineMult: 1,
  repMult: 1,
  critChance: 0,
  critMult: 1,
  juniorGenMult: 1,
  midGenMult: 1,
  seniorGenMult: 1,
};

function makeBonus(deskripsi: string, overrides: Partial<Omit<PassiveBonus, 'deskripsi'>>): PassiveBonus {
  return {
    ...DEFAULT_BONUS,
    ...overrides,
    deskripsi,
  };
}

export const BUSINESS_CATEGORIES: readonly BusinessCategory[] = [
  {
    id: 'retail',
    nama: 'Retail',
    namaPerusahaanContoh: 'NusaMart Grosir',
    ikon: 'store',
    warnaTema: '#c84b31',
    warnaAksen: '#f3b7a6',
    produkAwal: 'Paket Sembako',
    deskripsiSingkat: 'Jaringan toko ritel dengan perputaran kas harian cepat.',
    bonusPasif: makeBonus('+20% uang setiap klik kerja', { clickMult: 1.2 }),
  },
  {
    id: 'ecommerce',
    nama: 'E-Commerce',
    namaPerusahaanContoh: 'KilatBeli',
    ikon: 'cart',
    warnaTema: '#d96b27',
    warnaAksen: '#f8cfa9',
    produkAwal: 'Aksesoris Harian',
    deskripsiSingkat: 'Toko digital yang melayani pengiriman lintas kota.',
    bonusPasif: makeBonus('+12% pendapatan pasif tim', { cpsMult: 1.12 }),
  },
  {
    id: 'kuliner',
    nama: 'Kuliner/F&B',
    namaPerusahaanContoh: 'Kopi Senja',
    ikon: 'food',
    warnaTema: '#b86f24',
    warnaAksen: '#f2d3a8',
    produkAwal: 'Kopi Susu Aren',
    deskripsiSingkat: 'Kedai makanan dan minuman untuk pekerja kota.',
    bonusPasif: makeBonus('Biaya rekrut 10% lebih murah', { costMult: 0.9 }),
  },
  {
    id: 'teknologi',
    nama: 'Teknologi/SaaS',
    namaPerusahaanContoh: 'AwanKode',
    ikon: 'code',
    warnaTema: '#2563eb',
    warnaAksen: '#bfdbfe',
    produkAwal: 'Kasir Cloud',
    deskripsiSingkat: 'Perangkat lunak berlangganan untuk bisnis lokal.',
    bonusPasif: makeBonus('+25% output Supervisor ke atas', { seniorGenMult: 1.25 }),
  },
  {
    id: 'manufaktur',
    nama: 'Manufaktur',
    namaPerusahaanContoh: 'Karya Baja',
    ikon: 'factory',
    warnaTema: '#475569',
    warnaAksen: '#cbd5e1',
    produkAwal: 'Kemasan Industri',
    deskripsiSingkat: 'Produksi barang massal dengan efisiensi operasional.',
    bonusPasif: makeBonus('+20% output Staf Admin & Sales', { midGenMult: 1.2 }),
  },
  {
    id: 'logistik',
    nama: 'Logistik',
    namaPerusahaanContoh: 'Cakra Ekspedisi',
    ikon: 'truck',
    warnaTema: '#0284c7',
    warnaAksen: '#bae6fd',
    produkAwal: 'Kirim Same-Day',
    deskripsiSingkat: 'Armada distribusi paket dalam dan luar kota.',
    bonusPasif: makeBonus('+25% pendapatan offline', { offlineMult: 1.25 }),
  },
  {
    id: 'kesehatan',
    nama: 'Kesehatan',
    namaPerusahaanContoh: 'Klinik Sentosa',
    ikon: 'health',
    warnaTema: '#059669',
    warnaAksen: '#a7f3d0',
    produkAwal: 'Cek Kesehatan',
    deskripsiSingkat: 'Layanan klinik dan farmasi tepercaya.',
    bonusPasif: makeBonus('+30% perolehan Reputasi', { repMult: 1.3 }),
  },
  {
    id: 'pendidikan',
    nama: 'Pendidikan',
    namaPerusahaanContoh: 'Akademi Cendekia',
    ikon: 'school',
    warnaTema: '#4f46e5',
    warnaAksen: '#c7d2fe',
    produkAwal: 'Kelas Keahlian',
    deskripsiSingkat: 'Lembaga pelatihan vokasi dan kursus kerja.',
    bonusPasif: makeBonus('+25% output Magang & Kasir/CS', { juniorGenMult: 1.25 }),
  },
  {
    id: 'properti',
    nama: 'Properti',
    namaPerusahaanContoh: 'Graha Prima',
    ikon: 'building',
    warnaTema: '#b45309',
    warnaAksen: '#fde68a',
    produkAwal: 'Sewa Ruko',
    deskripsiSingkat: 'Pengelolaan ruang usaha dan properti komersial.',
    bonusPasif: makeBonus('+10% pendapatan pasif & klik', { cpsMult: 1.1, clickMult: 1.1 }),
  },
  {
    id: 'media',
    nama: 'Media/Kreatif',
    namaPerusahaanContoh: 'Studio Bintang',
    ikon: 'media',
    warnaTema: '#be185d',
    warnaAksen: '#fbcfe8',
    produkAwal: 'Konten Kampanye',
    deskripsiSingkat: 'Agensi kreatif dan produksi konten digital.',
    bonusPasif: makeBonus('12% peluang klik 3x lipat', { critChance: 0.12, critMult: 3 }),
  },
  {
    id: 'agrikultur',
    nama: 'Agrikultur',
    namaPerusahaanContoh: 'Tani Lestari',
    ikon: 'leaf',
    warnaTema: '#15803d',
    warnaAksen: '#bbf7d0',
    produkAwal: 'Beras Organik',
    deskripsiSingkat: 'Agribisnis dari lahan ke pasar modern.',
    bonusPasif: makeBonus('+14% pasif & rekrut 5% hemat', { cpsMult: 1.14, costMult: 0.95 }),
  },
  {
    id: 'jasa',
    nama: 'Jasa Profesional',
    namaPerusahaanContoh: 'Mitra Konsultan',
    ikon: 'briefcase',
    warnaTema: '#0f766e',
    warnaAksen: '#99f6e4',
    produkAwal: 'Konsultasi UMKM',
    deskripsiSingkat: 'Layanan konsultasi bisnis, audit, dan manajemen.',
    bonusPasif: makeBonus('+15% klik & +15% Reputasi', { clickMult: 1.15, repMult: 1.15 }),
  },
];

export const CATEGORY_MAP: Record<CategoryId, BusinessCategory> = Object.fromEntries(
  BUSINESS_CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, BusinessCategory>;

export const GENERATORS: readonly GeneratorDef[] = [
  {
    id: 'magang',
    nama: 'Magang',
    peran: 'Input data dan bantuan harian',
    ikon: 'people',
    tier: 'junior',
    baseCost: 1_000,
    baseCps: 18,
    baseSalaryPerDay: 10,
    unlockTotalEarned: 0,
  },
  {
    id: 'staf_admin',
    nama: 'Staf Admin',
    peran: 'Pembukuan dan jadwal kantor',
    ikon: 'receipt',
    tier: 'mid',
    baseCost: 14_000,
    baseCps: 72,
    baseSalaryPerDay: 42,
    unlockTotalEarned: 8_000,
  },
  {
    id: 'kasir_cs',
    nama: 'Kasir/CS',
    peran: 'Transaksi dan layanan pelanggan',
    ikon: 'store',
    tier: 'junior',
    baseCost: 160_000,
    baseCps: 310,
    baseSalaryPerDay: 185,
    unlockTotalEarned: 95_000,
  },
  {
    id: 'sales',
    nama: 'Sales',
    peran: 'Penjualan dan klien baru',
    ikon: 'trending',
    tier: 'mid',
    baseCost: 1_800_000,
    baseCps: 1_450,
    baseSalaryPerDay: 860,
    unlockTotalEarned: 900_000,
  },
  {
    id: 'supervisor',
    nama: 'Supervisor',
    peran: 'Pengawasan target harian tim',
    ikon: 'check',
    tier: 'senior',
    baseCost: 22_000_000,
    baseCps: 7_200,
    baseSalaryPerDay: 4_300,
    unlockTotalEarned: 10_000_000,
  },
  {
    id: 'manajer',
    nama: 'Manajer',
    peran: 'Strategi departemen dan margin',
    ikon: 'briefcase',
    tier: 'senior',
    baseCost: 260_000_000,
    baseCps: 36_000,
    baseSalaryPerDay: 21_500,
    unlockTotalEarned: 120_000_000,
  },
  {
    id: 'kepala_divisi',
    nama: 'Kepala Divisi',
    peran: 'Ekspansi operasional lintas wilayah',
    ikon: 'divisions',
    tier: 'senior',
    baseCost: 3_200_000_000,
    baseCps: 190_000,
    baseSalaryPerDay: 115_000,
    unlockTotalEarned: 1_400_000_000,
  },
  {
    id: 'direktur',
    nama: 'Direktur',
    peran: 'Arah korporasi skala nasional',
    ikon: 'building',
    tier: 'senior',
    baseCost: 40_000_000_000,
    baseCps: 1_050_000,
    baseSalaryPerDay: 630_000,
    unlockTotalEarned: 16_000_000_000,
  },
];

export const GENERATOR_MAP: Record<GeneratorId, GeneratorDef> = Object.fromEntries(
  GENERATORS.map((g) => [g.id, g]),
) as Record<GeneratorId, GeneratorDef>;

export const UPGRADES: readonly UpgradeDef[] = [
  {
    id: 'mouse_ergonomis',
    nama: 'Mouse Ergonomis',
    deskripsi: 'Hasil klik kerja naik 1,6x',
    ikon: 'bolt',
    cost: 2_400,
    target: 'click',
    multiplier: 1.6,
    reqTotalEarned: 900,
  },
  {
    id: 'kopi_kantor',
    nama: 'Teko Kopi',
    deskripsi: 'Output Magang naik 1,45x',
    ikon: 'coffee',
    cost: 8_500,
    target: 'magang',
    multiplier: 1.45,
    reqGeneratorId: 'magang',
    reqGeneratorCount: 4,
  },
  {
    id: 'keyboard_mekanik',
    nama: 'Keyboard Kerja',
    deskripsi: 'Hasil klik kerja naik 1,8x',
    ikon: 'work',
    cost: 28_000,
    target: 'click',
    multiplier: 1.8,
    reqTotalEarned: 12_000,
  },
  {
    id: 'software_akuntansi',
    nama: 'Pembukuan Digital',
    deskripsi: 'Output Staf Admin naik 1,5x',
    ikon: 'receipt',
    cost: 65_000,
    target: 'staf_admin',
    multiplier: 1.5,
    reqGeneratorId: 'staf_admin',
    reqGeneratorCount: 4,
  },
  {
    id: 'headset_pro',
    nama: 'Headset Layanan',
    deskripsi: 'Output Kasir/CS naik 1,5x',
    ikon: 'store',
    cost: 380_000,
    target: 'kasir_cs',
    multiplier: 1.5,
    reqGeneratorId: 'kasir_cs',
    reqGeneratorCount: 4,
  },
  {
    id: 'internet_fiber',
    nama: 'Internet Fiber',
    deskripsi: 'Semua pendapatan pasif naik 1,25x',
    ikon: 'server',
    cost: 850_000,
    target: 'all',
    multiplier: 1.25,
    reqTotalEarned: 320_000,
  },
  {
    id: 'crm_otomatis',
    nama: 'Sistem CRM',
    deskripsi: 'Output Sales naik 1,5x',
    ikon: 'trending',
    cost: 3_200_000,
    target: 'sales',
    multiplier: 1.5,
    reqGeneratorId: 'sales',
    reqGeneratorCount: 4,
  },
  {
    id: 'pelatihan_kepemimpinan',
    nama: 'Modul Kepemimpinan',
    deskripsi: 'Output Supervisor naik 1,5x',
    ikon: 'check',
    cost: 24_000_000,
    target: 'supervisor',
    multiplier: 1.5,
    reqGeneratorId: 'supervisor',
    reqGeneratorCount: 4,
  },
  {
    id: 'monitor_ultrawide',
    nama: 'Monitor Lebar',
    deskripsi: 'Hasil klik kerja naik 2x',
    ikon: 'code',
    cost: 55_000_000,
    target: 'click',
    multiplier: 2,
    reqTotalEarned: 20_000_000,
  },
  {
    id: 'erp_terintegrasi',
    nama: 'Sistem ERP',
    deskripsi: 'Semua pendapatan pasif naik 1,35x',
    ikon: 'settings',
    cost: 190_000_000,
    target: 'all',
    multiplier: 1.35,
    reqTotalEarned: 70_000_000,
  },
  {
    id: 'strategi_ekspansi',
    nama: 'Rencana Ekspansi',
    deskripsi: 'Output Manajer naik 1,6x',
    ikon: 'briefcase',
    cost: 320_000_000,
    target: 'manajer',
    multiplier: 1.6,
    reqGeneratorId: 'manajer',
    reqGeneratorCount: 4,
  },
  {
    id: 'dewan_penasihat',
    nama: 'Dewan Penasihat',
    deskripsi: 'Output Direktur naik 1,75x',
    ikon: 'trophy',
    cost: 18_000_000_000,
    target: 'direktur',
    multiplier: 1.75,
    reqGeneratorId: 'direktur',
    reqGeneratorCount: 3,
  },
];

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'klik_pertama',
    nama: 'Hari Pertama',
    deskripsi: 'Lakukan 25 kali aksi kerja',
    ikon: 'work',
    repReward: 2,
    kind: 'clicks',
    threshold: 25,
  },
  {
    id: 'bos_rajin',
    nama: 'Kerja Konsisten',
    deskripsi: 'Lakukan 200 kali aksi kerja',
    ikon: 'bolt',
    repReward: 4,
    kind: 'clicks',
    threshold: 200,
  },
  {
    id: 'omzet_10rb',
    nama: 'Modal Awal',
    deskripsi: 'Total pendapatan mencapai Rp 20 rb',
    ikon: 'trending',
    repReward: 3,
    kind: 'totalEarned',
    threshold: 20_000,
  },
  {
    id: 'omzet_1jt',
    nama: 'Skala Menengah',
    deskripsi: 'Total pendapatan mencapai Rp 1 jt',
    ikon: 'trophy',
    repReward: 8,
    kind: 'totalEarned',
    threshold: 1_000_000,
  },
  {
    id: 'omzet_1m',
    nama: 'Korporasi Miliar',
    deskripsi: 'Total pendapatan mencapai Rp 1 M',
    ikon: 'building',
    repReward: 15,
    kind: 'totalEarned',
    threshold: 1_000_000_000,
  },
  {
    id: 'omzet_1t',
    nama: 'Konglomerat',
    deskripsi: 'Total pendapatan mencapai Rp 1 T',
    ikon: 'star',
    repReward: 30,
    kind: 'totalEarned',
    threshold: 1_000_000_000_000,
  },
  {
    id: 'tim_10',
    nama: 'Tim Tumbuh',
    deskripsi: 'Miliki total 10 karyawan',
    ikon: 'people',
    repReward: 4,
    kind: 'totalStaff',
    threshold: 10,
  },
  {
    id: 'tim_50',
    nama: 'Organisasi Padat',
    deskripsi: 'Miliki total 50 karyawan',
    ikon: 'office',
    repReward: 10,
    kind: 'totalStaff',
    threshold: 50,
  },
  {
    id: 'tim_150',
    nama: 'Perusahaan Besar',
    deskripsi: 'Miliki total 150 karyawan',
    ikon: 'divisions',
    repReward: 20,
    kind: 'totalStaff',
    threshold: 150,
  },
  {
    id: 'level_3',
    nama: 'Berkembang',
    deskripsi: 'Capai Level Perusahaan 3',
    ikon: 'star',
    repReward: 5,
    kind: 'companyLevel',
    threshold: 3,
  },
  {
    id: 'level_6',
    nama: 'Pemimpin Pasar',
    deskripsi: 'Capai Level Perusahaan 6',
    ikon: 'trophy',
    repReward: 12,
    kind: 'companyLevel',
    threshold: 6,
  },
  {
    id: 'upgrade_3',
    nama: 'Modernisasi',
    deskripsi: 'Beli 3 peningkatan kantor',
    ikon: 'settings',
    repReward: 6,
    kind: 'upgrades',
    threshold: 3,
  },
];

export const DIVISIONS: readonly DivisionDef[] = [
  {
    id: 'sarpras',
    nama: 'Sarana & Prasarana',
    singkatan: 'Sarpras',
    ikon: 'office',
    warna: '#b45309',
    unlockLevel: 1,
    ringkasan: 'Sewa kantor, listrik, AC, internet, dan kapasitas ruang.',
    ruangLingkup: 'Sewa, listrik, AC, kapasitas ruang',
    tooltipEdukasi:
      'Divisi Sarpras mengelola ruang kantor, sewa, listrik, internet, AC, dan furnitur. Menaikkan Sarpras mengubah kantor dari garasi hingga gedung bertingkat serta memperluas kapasitas karyawan. Jika karyawan melebihi kapasitas, produktivitas turun hingga 40%.',
    sinergiInfo:
      'Kapasitas kurang menurunkan seluruh produktivitas. Sarpras tinggi juga memperkuat Retail Toko (+4%/Lv).',
    baseUpgradeCost: 22_000,
    upgradeCostGrowth: 8.5,
    baseStaffCost: 4_500,
    staffCostGrowth: 1.45,
    baseOpexPerDay: 4,
  },
  {
    id: 'administrasi',
    nama: 'Korespondensi & Administrasi',
    singkatan: 'Administrasi',
    ikon: 'mail',
    warna: '#4338ca',
    unlockLevel: 2,
    ringkasan: 'Surat resmi, arsip, izin, dan persetujuan proyek.',
    ruangLingkup: 'Surat, arsip, legalitas, proyek',
    tooltipEdukasi:
      'Divisi Korespondensi & Administrasi mengurus surat-menyurat, arsip dokumen, dan izin usaha. Administrasi yang cepat mempercepat persetujuan proyek berkala sehingga pemasukan proyek dan reputasi masuk lebih rutin.',
    sinergiInfo:
      'Mempercepat siklus proyek otomatis. Legal tinggi menaikkan nilai proyek (+15%/Lv).',
    baseUpgradeCost: 14_000,
    upgradeCostGrowth: 2.35,
    baseStaffCost: 6_500,
    staffCostGrowth: 1.42,
    baseOpexPerDay: 22,
  },
  {
    id: 'fat',
    nama: 'Finance, Accounting, Tax',
    singkatan: 'FAT',
    ikon: 'receipt',
    warna: '#047857',
    unlockLevel: 3,
    ringkasan: 'Kas, laporan laba-rugi, pajak, dan kontrol kebocoran.',
    ruangLingkup: 'Kas, laporan laba-rugi, pajak',
    tooltipEdukasi:
      'FAT menggabungkan Finance (kelola arus kas), Accounting (susun laporan laba-rugi), dan Tax (hitung pajak). Tanpa FAT yang kuat, perusahaan kehilangan dana akibat kebocoran biaya operasional.',
    sinergiInfo:
      'Membuka Laporan Laba-Rugi dan menekan kebocoran biaya operasional. IT & Sistem membantu FAT lebih hemat.',
    baseUpgradeCost: 85_000,
    upgradeCostGrowth: 2.4,
    baseStaffCost: 36_000,
    staffCostGrowth: 1.44,
    baseOpexPerDay: 95,
  },
  {
    id: 'rnd',
    nama: 'Riset & Pengembangan',
    singkatan: 'R&D',
    ikon: 'flask',
    warna: '#6d28d9',
    unlockLevel: 4,
    ringkasan: 'Poin riset harian untuk membuka produk baru.',
    ruangLingkup: 'Poin riset, prototipe, produk baru',
    tooltipEdukasi:
      'Divisi R&D meneliti pasar dan mengembangkan inovasi produk. Poin Riset (RP) yang dihasilkan setiap hari dipakai untuk membuka lini produk baru dengan bonus pendapatan permanen.',
    sinergiInfo:
      'Produk baru memberi pengali pendapatan permanen. IT & Sistem mempercepat produksi RP (+10%/Lv IT).',
    baseUpgradeCost: 480_000,
    upgradeCostGrowth: 2.45,
    baseStaffCost: 200_000,
    staffCostGrowth: 1.45,
    baseOpexPerDay: 420,
  },
  {
    id: 'ecommerce',
    nama: 'E-Commerce',
    singkatan: 'E-Commerce',
    ikon: 'cart',
    warna: '#c2410c',
    unlockLevel: 5,
    ringkasan: 'Toko online, marketplace, iklan digital, dan ongkir.',
    ruangLingkup: 'Marketplace, iklan, pengiriman',
    tooltipEdukasi:
      'Divisi E-Commerce mengelola penjualan lewat toko online dan marketplace, mengoptimalkan iklan digital, serta menekan ongkos kirim agar pesanan terus tumbuh.',
    sinergiInfo:
      'Sinergi kuat dengan IT & Sistem (+8%/Lv IT) dan Marketing (+6%/Lv Marketing).',
    baseUpgradeCost: 2_800_000,
    upgradeCostGrowth: 2.5,
    baseStaffCost: 1_100_000,
    staffCostGrowth: 1.45,
    baseOpexPerDay: 2_100,
  },
  {
    id: 'hcga',
    nama: 'HCGA',
    singkatan: 'HCGA',
    ikon: 'people',
    warna: '#be185d',
    unlockLevel: 6,
    ringkasan: 'Rekrutmen, pelatihan, gaji, dan kepuasan karyawan.',
    ruangLingkup: 'Rekrutmen, pelatihan, kepuasan tim',
    tooltipEdukasi:
      'Human Capital & General Affairs (HCGA) menjaga kesejahteraan, pelatihan, dan kepuasan karyawan. Jika HCGA tertinggal dari jumlah tim, kepuasan merosot dan kinerja semua divisi ikut turun.',
    sinergiInfo:
      'HCGA rendah menurunkan semua divisi hingga -30%. HCGA kuat menaikkan semua divisi hingga +25% dan diskon rekrut.',
    baseUpgradeCost: 18_000_000,
    upgradeCostGrowth: 2.5,
    baseStaffCost: 7_500_000,
    staffCostGrowth: 1.46,
    baseOpexPerDay: 11_000,
  },
  {
    id: 'retail_ops',
    nama: 'Operasional Toko',
    singkatan: 'Retail Toko',
    ikon: 'store',
    warna: '#b91c1c',
    unlockLevel: 7,
    ringkasan: 'Cabang fisik, stok barang, display, dan kasir.',
    ruangLingkup: 'Cabang, stok, display, kasir',
    tooltipEdukasi:
      'Divisi Operasional Toko mengatur gerai fisik: ketersediaan stok, penataan display, serta kecepatan kasir melayani pembeli langsung.',
    sinergiInfo:
      'Menambah omzet cabang dan nilai klik. Diperkuat Sarpras (+4%/Lv) dan Marketing (+6%/Lv).',
    baseUpgradeCost: 120_000_000,
    upgradeCostGrowth: 2.55,
    baseStaffCost: 48_000_000,
    staffCostGrowth: 1.48,
    baseOpexPerDay: 58_000,
  },
  {
    id: 'marketing',
    nama: 'Marketing & Branding',
    singkatan: 'Marketing',
    ikon: 'campaign',
    warna: '#a16207',
    unlockLevel: 8,
    ringkasan: 'Kampanye promosi, reputasi merek, dan pelanggan.',
    ruangLingkup: 'Kampanye, branding, reputasi',
    tooltipEdukasi:
      'Divisi Marketing & Branding membangun citra merek, menjalankan promosi terukur, dan menarik pelanggan baru secara berkelanjutan.',
    sinergiInfo:
      'Menghasilkan Reputasi berkala serta mendongkrak E-Commerce (+6%/Lv) dan Retail Toko (+6%/Lv).',
    baseUpgradeCost: 900_000_000,
    upgradeCostGrowth: 2.55,
    baseStaffCost: 360_000_000,
    staffCostGrowth: 1.48,
    baseOpexPerDay: 320_000,
  },
  {
    id: 'it_system',
    nama: 'IT & Sistem',
    singkatan: 'IT & Sistem',
    ikon: 'server',
    warna: '#0e7490',
    unlockLevel: 9,
    ringkasan: 'Server, keamanan data, dan otomatisasi sistem.',
    ruangLingkup: 'Server, keamanan, otomatisasi',
    tooltipEdukasi:
      'Divisi IT & Sistem menjaga kestabilan server, keamanan data perusahaan, dan otomatisasi operasional agar seluruh divisi bekerja lebih cepat.',
    sinergiInfo:
      'Menaikkan E-Commerce (+8%/Lv), mempercepat R&D (+10%/Lv), dan mengurangi kebocoran biaya FAT.',
    baseUpgradeCost: 7_500_000_000,
    upgradeCostGrowth: 2.6,
    baseStaffCost: 3_000_000_000,
    staffCostGrowth: 1.5,
    baseOpexPerDay: 1_800_000,
  },
  {
    id: 'legal',
    nama: 'Legal & Kepatuhan',
    singkatan: 'Legal',
    ikon: 'shield',
    warna: '#334155',
    unlockLevel: 10,
    ringkasan: 'Kontrak bisnis, audit kepatuhan, dan mitigasi denda.',
    ruangLingkup: 'Kontrak, audit, risiko denda',
    tooltipEdukasi:
      'Divisi Legal & Kepatuhan meninjau kontrak, memastikan kepatuhan regulasi, dan melindungi perusahaan besar dari denda audit maupun sengketa hukum.',
    sinergiInfo:
      'Menekan risiko denda hingga 0%, menaikkan nilai kontrak global (+12%/Lv) dan proyek Administrasi (+15%/Lv).',
    baseUpgradeCost: 65_000_000_000,
    upgradeCostGrowth: 2.65,
    baseStaffCost: 26_000_000_000,
    staffCostGrowth: 1.5,
    baseOpexPerDay: 10_000_000,
  },
];

export const DIVISION_MAP: Record<DivisionId, DivisionDef> = Object.fromEntries(
  DIVISIONS.map((d) => [d.id, d]),
) as Record<DivisionId, DivisionDef>;

export const RND_PRODUCTS: readonly RndProductDef[] = [
  {
    id: 'produk_varian_plus',
    nama: 'Varian Plus',
    deskripsi: '+15% semua pendapatan perusahaan',
    ikon: 'star',
    rpCost: 40,
    incomeMult: 1.15,
    clickMult: 1.1,
  },
  {
    id: 'produk_paket_b2b',
    nama: 'Paket B2B',
    deskripsi: '+22% semua pendapatan perusahaan',
    ikon: 'briefcase',
    rpCost: 130,
    incomeMult: 1.22,
    clickMult: 1.15,
  },
  {
    id: 'produk_otomasi_pintar',
    nama: 'Layanan Otomatis',
    deskripsi: '+30% pendapatan & +35% klik',
    ikon: 'server',
    rpCost: 360,
    incomeMult: 1.3,
    clickMult: 1.35,
  },
  {
    id: 'produk_ekspor_regional',
    nama: 'Lini Ekspor',
    deskripsi: '+42% semua pendapatan perusahaan',
    ikon: 'truck',
    rpCost: 950,
    incomeMult: 1.42,
    clickMult: 1.2,
  },
  {
    id: 'produk_flagship_corponaut',
    nama: 'Ekosistem Utama',
    deskripsi: '+60% semua pendapatan perusahaan',
    ikon: 'building',
    rpCost: 2_400,
    incomeMult: 1.6,
    clickMult: 1.4,
  },
];

export const HR_FACILITIES: readonly HrFacilityDef[] = [
  {
    id: 'kopi',
    nama: 'Pantry Kopi',
    ikon: 'coffee',
    deskripsi: '+8 target moral & +5% produktivitas',
    unlockCost: 12_000,
    dailyOpex: 24,
    moralTargetBonus: 8,
    productivityBonus: 0.05,
    resignReduction: 0.1,
  },
  {
    id: 'ruang_istirahat',
    nama: 'Ruang Istirahat',
    ikon: 'office',
    deskripsi: '+12 target moral & tekan resign 35%',
    unlockCost: 95_000,
    dailyOpex: 160,
    moralTargetBonus: 12,
    productivityBonus: 0.04,
    resignReduction: 0.35,
  },
  {
    id: 'bpjs',
    nama: 'BPJS & Asuransi',
    ikon: 'health',
    deskripsi: '+15 target moral, +8% output, tekan resign 50%',
    unlockCost: 650_000,
    dailyOpex: 950,
    moralTargetBonus: 15,
    productivityBonus: 0.08,
    resignReduction: 0.5,
  },
];

export const HR_EVENTS: readonly HrEventDef[] = [
  {
    id: 'minta_naik_gaji',
    judul: 'Permintaan Naik Gaji',
    ikon: 'receipt',
    deskripsi:
      'Perwakilan tim {jabatan} meminta penyesuaian gaji karena beban kerja meningkat dan kebutuhan harian naik.',
    needsTargetGenerator: true,
    choices: [
      {
        id: 'setuju_naik',
        label: 'Setujui Kenaikan',
        deskripsiEfek: 'Gaji {jabatan} naik 1 tingkat, Moral +22, Reputasi +1',
        raiseTargetSalaryLevel: true,
        moralDeltaTarget: 22,
        repDelta: 1,
      },
      {
        id: 'bonus_tunai',
        label: 'Beri Insentif',
        deskripsiEfek: 'Bayar bonus 8 hari gaji, Moral {jabatan} +12',
        cashCostMultOfSalaryDays: 8,
        moralDeltaTarget: 12,
      },
      {
        id: 'tolak_halus',
        label: 'Tunda Dulu',
        deskripsiEfek: 'Tanpa biaya, Moral {jabatan} -16',
        moralDeltaTarget: -16,
      },
    ],
  },
  {
    id: 'konflik_divisi',
    judul: 'Konflik Antar Divisi',
    ikon: 'warning',
    deskripsi:
      'Terjadi salah paham koordinasi antara tim operasional dan pendukung yang menghambat alur kerja.',
    needsTargetGenerator: false,
    choices: [
      {
        id: 'mediasi_teambuilding',
        label: 'Mediasi Tim',
        deskripsiEfek: 'Biaya 10 hari gaji, Moral semua +14, Reputasi +3',
        cashCostMultOfSalaryDays: 10,
        moralDeltaAll: 14,
        repDelta: 3,
      },
      {
        id: 'sop_tegas',
        label: 'Tetapkan SOP',
        deskripsiEfek: 'Gratis, Reputasi +2, Moral semua -4',
        moralDeltaAll: -4,
        repDelta: 2,
      },
      {
        id: 'biarkan',
        label: 'Biarkan Saja',
        deskripsiEfek: 'Gratis, Moral semua -14',
        moralDeltaAll: -14,
      },
    ],
  },
  {
    id: 'promosi_bintang',
    judul: 'Usulan Promosi',
    ikon: 'star',
    deskripsi:
      'Salah satu anggota terbaik di tim {jabatan} mencetak hasil menonjol dan berharap promosi.',
    needsTargetGenerator: true,
    choices: [
      {
        id: 'promosi_bintang',
        label: 'Promosi Bintang',
        deskripsiEfek: 'Biaya 12 hari gaji, +1 Karyawan Bintang (5x), Reputasi +3',
        cashCostMultOfSalaryDays: 12,
        spawnStarInTarget: true,
        moralDeltaTarget: 10,
        repDelta: 3,
      },
      {
        id: 'apresiasi_bonus',
        label: 'Bonus Apresiasi',
        deskripsiEfek: 'Biaya 6 hari gaji, Moral {jabatan} +12, Reputasi +1',
        cashCostMultOfSalaryDays: 6,
        moralDeltaTarget: 12,
        repDelta: 1,
      },
      {
        id: 'tunda_promosi',
        label: 'Tunda Evaluasi',
        deskripsiEfek: 'Gratis, Moral {jabatan} -18',
        moralDeltaTarget: -18,
      },
    ],
  },
  {
    id: 'keluhan_lembur',
    judul: 'Keluhan Lembur',
    ikon: 'warning',
    deskripsi:
      'Karyawan mengeluh jam kerja terlalu padat minggu ini sehingga stamina menurun.',
    needsTargetGenerator: false,
    choices: [
      {
        id: 'uang_lembur',
        label: 'Bayar Lembur',
        deskripsiEfek: 'Biaya 9 hari gaji, Moral semua +16',
        cashCostMultOfSalaryDays: 9,
        moralDeltaAll: 16,
      },
      {
        id: 'camilan_kantor',
        label: 'Pulang Awal',
        deskripsiEfek: 'Biaya 4 hari gaji, Moral semua +8',
        cashCostMultOfSalaryDays: 4,
        moralDeltaAll: 8,
      },
      {
        id: 'kejar_target',
        label: 'Kejar Target',
        deskripsiEfek: 'Bonus kas cepat, Moral semua -14',
        cashRewardMultOfCps: 15,
        moralDeltaAll: -14,
      },
    ],
  },
  {
    id: 'pelatihan_eksternal',
    judul: 'Workshop Industri',
    ikon: 'school',
    deskripsi:
      'Lembaga pelatihan menawarkan kelas singkat bersertifikat untuk tim {jabatan}.',
    needsTargetGenerator: true,
    choices: [
      {
        id: 'ikut_workshop',
        label: 'Ikut Workshop',
        deskripsiEfek: 'Biaya 12 hari gaji, +1 Level Pelatihan & Moral +8',
        cashCostMultOfSalaryDays: 12,
        trainTargetLevel: true,
        moralDeltaTarget: 8,
        repDelta: 1,
      },
      {
        id: 'lewati_workshop',
        label: 'Lewati Dulu',
        deskripsiEfek: 'Tanpa biaya dan tanpa perubahan',
      },
    ],
  },
  {
    id: 'usulan_inovasi',
    judul: 'Usulan Efisiensi',
    ikon: 'bolt',
    deskripsi:
      'Seorang anggota tim {jabatan} mengusulkan cara kerja baru yang lebih cepat.',
    needsTargetGenerator: true,
    choices: [
      {
        id: 'danai_ide',
        label: 'Terapkan Ide',
        deskripsiEfek: 'Bonus kas cepat, Moral semua +8, Reputasi +2',
        cashRewardMultOfCps: 18,
        moralDeltaAll: 8,
        repDelta: 2,
      },
      {
        id: 'piagam_apresiasi',
        label: 'Beri Apresiasi',
        deskripsiEfek: 'Gratis, Moral {jabatan} +10, Reputasi +1',
        moralDeltaTarget: 10,
        repDelta: 1,
      },
      {
        id: 'tolak_ide',
        label: 'Cara Lama',
        deskripsiEfek: 'Gratis, Moral {jabatan} -10',
        moralDeltaTarget: -10,
      },
    ],
  },
];
