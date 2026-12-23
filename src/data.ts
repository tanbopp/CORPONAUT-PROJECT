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
  readonly ikon: string;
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
  readonly ikon: string;
  readonly tier: GeneratorTier;
  readonly baseCost: number;
  readonly baseCps: number;
  readonly unlockTotalEarned: number;
}

export interface UpgradeDef {
  readonly id: string;
  readonly nama: string;
  readonly deskripsi: string;
  readonly ikon: string;
  readonly cost: number;
  readonly target: 'click' | 'all' | GeneratorId;
  readonly multiplier: number;
  readonly reqGeneratorId?: GeneratorId;
  readonly reqGeneratorCount?: number;
  readonly reqTotalEarned?: number;
}

export type AchievementKind = 'clicks' | 'totalEarned' | 'totalStaff' | 'companyLevel' | 'upgrades';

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
  readonly ikon: string;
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

export interface RndProductDef {
  readonly id: string;
  readonly nama: string;
  readonly deskripsi: string;
  readonly ikon: string;
  readonly rpCost: number;
  readonly incomeMult: number;
  readonly clickMult: number;
}

export interface AchievementDef {
  readonly id: string;
  readonly nama: string;
  readonly deskripsi: string;
  readonly ikon: string;
  readonly repReward: number;
  readonly kind: AchievementKind;
  readonly threshold: number;
}

export const COST_GROWTH = 1.15;
export const LOGIC_HZ = 10;
export const LOGIC_DT = 1 / LOGIC_HZ;
export const AUTO_SAVE_INTERVAL_SEC = 5;
export const MAX_OFFLINE_SECONDS = 8 * 3600;
export const MIN_OFFLINE_MODAL_SECONDS = 30;
export const BASE_CLICK_EARNING = 10;
export const REP_BONUS_PER_POINT = 0.02;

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
    ikon: '🏪',
    warnaTema: '#e85d4a',
    warnaAksen: '#ffb29b',
    produkAwal: 'Paket Sembako Harian',
    deskripsiSingkat: 'Jaringan toko ritel modern dengan perputaran kas cepat.',
    bonusPasif: makeBonus('+25% uang dari setiap klik kerja', { clickMult: 1.25 }),
  },
  {
    id: 'ecommerce',
    nama: 'E-Commerce',
    namaPerusahaanContoh: 'KilatBeli.id',
    ikon: '🛒',
    warnaTema: '#ff7a2f',
    warnaAksen: '#ffd2a6',
    produkAwal: 'Flash Sale Aksesoris',
    deskripsiSingkat: 'Marketplace digital 24 jam yang melayani seluruh nusantara.',
    bonusPasif: makeBonus('+15% semua pendapatan pasif (Uang/dtk)', { cpsMult: 1.15 }),
  },
  {
    id: 'kuliner',
    nama: 'Kuliner/F&B',
    namaPerusahaanContoh: 'Kopi Senja Nusantara',
    ikon: '🍜',
    warnaTema: '#d9822b',
    warnaAksen: '#ffe0a3',
    produkAwal: 'Es Kopi Susu Aren',
    deskripsiSingkat: 'Kedai dan waralaba makanan-minuman favorit pekerja kota.',
    bonusPasif: makeBonus('Biaya rekrut karyawan 10% lebih murah', { costMult: 0.9 }),
  },
  {
    id: 'teknologi',
    nama: 'Teknologi/SaaS',
    namaPerusahaanContoh: 'AwanKode Digital',
    ikon: '💻',
    warnaTema: '#3b82f6',
    warnaAksen: '#93c5fd',
    produkAwal: 'Aplikasi Kasir Cloud',
    deskripsiSingkat: 'Perangkat lunak berlangganan dengan skalabilitas tinggi.',
    bonusPasif: makeBonus('+30% output Supervisor, Manajer, Kepala Divisi & Direktur', { seniorGenMult: 1.3 }),
  },
  {
    id: 'manufaktur',
    nama: 'Manufaktur',
    namaPerusahaanContoh: 'Karya Baja Mandiri',
    ikon: '🏭',
    warnaTema: '#64748b',
    warnaAksen: '#cbd5e1',
    produkAwal: 'Komponen Kemasan Industri',
    deskripsiSingkat: 'Pabrik produksi massal yang efisien dan terukur.',
    bonusPasif: makeBonus('+25% output Staf Admin & Sales', { midGenMult: 1.25 }),
  },
  {
    id: 'logistik',
    nama: 'Logistik',
    namaPerusahaanContoh: 'Cakra Ekspedisi',
    ikon: '🚚',
    warnaTema: '#0ea5e9',
    warnaAksen: '#7dd3fc',
    produkAwal: 'Pengiriman Same-Day Kota',
    deskripsiSingkat: 'Armada distribusi cepat darat, laut, dan udara.',
    bonusPasif: makeBonus('+30% pendapatan offline saat kamu pergi', { offlineMult: 1.3 }),
  },
  {
    id: 'kesehatan',
    nama: 'Kesehatan',
    namaPerusahaanContoh: 'Klinik Sehat Sentosa',
    ikon: '🩺',
    warnaTema: '#10b981',
    warnaAksen: '#86efac',
    produkAwal: 'Paket Cek Kesehatan Dasar',
    deskripsiSingkat: 'Layanan klinik, farmasi, dan telemedis tepercaya.',
    bonusPasif: makeBonus('+35% perolehan Reputasi perusahaan', { repMult: 1.35 }),
  },
  {
    id: 'pendidikan',
    nama: 'Pendidikan',
    namaPerusahaanContoh: 'Akademi Cendekia',
    ikon: '🎓',
    warnaTema: '#8b5cf6',
    warnaAksen: '#c4b5fd',
    produkAwal: 'Kelas Kursus Keterampilan',
    deskripsiSingkat: 'Lembaga pelatihan dan edtech pencetak talenta unggul.',
    bonusPasif: makeBonus('+35% output Magang & Kasir/CS', { juniorGenMult: 1.35 }),
  },
  {
    id: 'properti',
    nama: 'Properti',
    namaPerusahaanContoh: 'Graha Prima Land',
    ikon: '🏢',
    warnaTema: '#eab308',
    warnaAksen: '#fef08a',
    produkAwal: 'Sewa Ruko Strategis',
    deskripsiSingkat: 'Pengembang properti komersial dan hunian urban.',
    bonusPasif: makeBonus('+12% pendapatan pasif & +12% klik kerja', { cpsMult: 1.12, clickMult: 1.12 }),
  },
  {
    id: 'media',
    nama: 'Media/Kreatif',
    namaPerusahaanContoh: 'Studio Bintang Visual',
    ikon: '🎬',
    warnaTema: '#ec4899',
    warnaAksen: '#f9a8d4',
    produkAwal: 'Konten Kampanye Viral',
    deskripsiSingkat: 'Agensi kreatif, produksi konten, dan hiburan digital.',
    bonusPasif: makeBonus('15% peluang klik Viral (3x uang instan)', { critChance: 0.15, critMult: 3 }),
  },
  {
    id: 'agrikultur',
    nama: 'Agrikultur',
    namaPerusahaanContoh: 'Tani Makmur Lestari',
    ikon: '🌾',
    warnaTema: '#22c55e',
    warnaAksen: '#bbf7d0',
    produkAwal: 'Beras Organik Pilihan',
    deskripsiSingkat: 'Agribisnis modern dari lahan subur ke meja konsumen.',
    bonusPasif: makeBonus('+18% pendapatan pasif & biaya rekrut 5% lebih murah', { cpsMult: 1.18, costMult: 0.95 }),
  },
  {
    id: 'jasa',
    nama: 'Jasa Profesional',
    namaPerusahaanContoh: 'Mitra Konsultan Utama',
    ikon: '💼',
    warnaTema: '#14b8a6',
    warnaAksen: '#99f6e4',
    produkAwal: 'Audit & Konsultasi UMKM',
    deskripsiSingkat: 'Firma konsultasi bisnis, hukum, dan keuangan kelas atas.',
    bonusPasif: makeBonus('+18% klik kerja & +20% perolehan Reputasi', { clickMult: 1.18, repMult: 1.2 }),
  },
];

export const CATEGORY_MAP: Record<CategoryId, BusinessCategory> = Object.fromEntries(
  BUSINESS_CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, BusinessCategory>;

export const GENERATORS: readonly GeneratorDef[] = [
  {
    id: 'magang',
    nama: 'Magang',
    peran: 'Bantu riset, input data, dan urus berkas harian',
    ikon: '🎒',
    tier: 'junior',
    baseCost: 50,
    baseCps: 2,
    unlockTotalEarned: 0,
  },
  {
    id: 'staf_admin',
    nama: 'Staf Admin',
    peran: 'Kelola pembukuan, jadwal, dan operasional kantor',
    ikon: '🗂️',
    tier: 'mid',
    baseCost: 350,
    baseCps: 12,
    unlockTotalEarned: 120,
  },
  {
    id: 'kasir_cs',
    nama: 'Kasir/CS',
    peran: 'Layani pelanggan dan jaga transaksi tetap lancar',
    ikon: '🎧',
    tier: 'junior',
    baseCost: 2_200,
    baseCps: 65,
    unlockTotalEarned: 900,
  },
  {
    id: 'sales',
    nama: 'Sales',
    peran: 'Kejar target penjualan dan perluas basis klien baru',
    ikon: '📈',
    tier: 'mid',
    baseCost: 14_500,
    baseCps: 360,
    unlockTotalEarned: 6_000,
  },
  {
    id: 'supervisor',
    nama: 'Supervisor',
    peran: 'Awasi kualitas kerja tim agar target harian tercapai',
    ikon: '📋',
    tier: 'senior',
    baseCost: 95_000,
    baseCps: 2_000,
    unlockTotalEarned: 40_000,
  },
  {
    id: 'manajer',
    nama: 'Manajer',
    peran: 'Pimpin strategi departemen dan optimalkan margin',
    ikon: '👔',
    tier: 'senior',
    baseCost: 650_000,
    baseCps: 11_500,
    unlockTotalEarned: 280_000,
  },
  {
    id: 'kepala_divisi',
    nama: 'Kepala Divisi',
    peran: 'Buka cabang baru dan dorong ekspansi lintas wilayah',
    ikon: '🏛️',
    tier: 'senior',
    baseCost: 4_800_000,
    baseCps: 72_000,
    unlockTotalEarned: 2_000_000,
  },
  {
    id: 'direktur',
    nama: 'Direktur',
    peran: 'Nakhodai korporasi menuju dominasi pasar nasional',
    ikon: '👑',
    tier: 'senior',
    baseCost: 38_000_000,
    baseCps: 480_000,
    unlockTotalEarned: 16_000_000,
  },
];

export const GENERATOR_MAP: Record<GeneratorId, GeneratorDef> = Object.fromEntries(
  GENERATORS.map((g) => [g.id, g]),
) as Record<GeneratorId, GeneratorDef>;

export const UPGRADES: readonly UpgradeDef[] = [
  {
    id: 'mouse_ergonomis',
    nama: 'Mouse Ergonomis',
    deskripsi: 'Uang per klik kerja naik 2x lipat',
    ikon: '🖱️',
    cost: 200,
    target: 'click',
    multiplier: 2,
    reqTotalEarned: 60,
  },
  {
    id: 'kopi_kantor',
    nama: 'Mesin Kopi Kantor',
    deskripsi: 'Output Magang meningkat 2x lipat',
    ikon: '☕',
    cost: 600,
    target: 'magang',
    multiplier: 2,
    reqGeneratorId: 'magang',
    reqGeneratorCount: 5,
  },
  {
    id: 'keyboard_mekanik',
    nama: 'Keyboard Mekanik Bos',
    deskripsi: 'Uang per klik kerja naik 2,5x lipat',
    ikon: '⌨️',
    cost: 2_500,
    target: 'click',
    multiplier: 2.5,
    reqTotalEarned: 800,
  },
  {
    id: 'software_akuntansi',
    nama: 'Sistem Pembukuan Digital',
    deskripsi: 'Output Staf Admin meningkat 2x lipat',
    ikon: '📊',
    cost: 4_200,
    target: 'staf_admin',
    multiplier: 2,
    reqGeneratorId: 'staf_admin',
    reqGeneratorCount: 5,
  },
  {
    id: 'headset_pro',
    nama: 'Headset Layanan Pro',
    deskripsi: 'Output Kasir/CS meningkat 2x lipat',
    ikon: '🎙️',
    cost: 22_000,
    target: 'kasir_cs',
    multiplier: 2,
    reqGeneratorId: 'kasir_cs',
    reqGeneratorCount: 5,
  },
  {
    id: 'internet_fiber',
    nama: 'Internet Fiber Bisnis',
    deskripsi: 'Semua pendapatan pasif naik 1,5x lipat',
    ikon: '📡',
    cost: 48_000,
    target: 'all',
    multiplier: 1.5,
    reqTotalEarned: 15_000,
  },
  {
    id: 'crm_otomatis',
    nama: 'CRM & Pipeline Sales',
    deskripsi: 'Output Sales meningkat 2x lipat',
    ikon: '🎯',
    cost: 150_000,
    target: 'sales',
    multiplier: 2,
    reqGeneratorId: 'sales',
    reqGeneratorCount: 5,
  },
  {
    id: 'pelatihan_kepemimpinan',
    nama: 'Pelatihan Kepemimpinan',
    deskripsi: 'Output Supervisor meningkat 2x lipat',
    ikon: '🧭',
    cost: 900_000,
    target: 'supervisor',
    multiplier: 2,
    reqGeneratorId: 'supervisor',
    reqGeneratorCount: 5,
  },
  {
    id: 'monitor_ultrawide',
    nama: 'Monitor Ultrawide Eksekutif',
    deskripsi: 'Uang per klik kerja naik 3x lipat',
    ikon: '🖥️',
    cost: 2_200_000,
    target: 'click',
    multiplier: 3,
    reqTotalEarned: 750_000,
  },
  {
    id: 'erp_terintegrasi',
    nama: 'Sistem ERP Korporasi',
    deskripsi: 'Semua pendapatan pasif naik 2x lipat',
    ikon: '⚙️',
    cost: 8_500_000,
    target: 'all',
    multiplier: 2,
    reqTotalEarned: 3_000_000,
  },
  {
    id: 'strategi_ekspansi',
    nama: 'Cetak Biru Ekspansi',
    deskripsi: 'Output Manajer & Kepala Divisi makin tajam (Manajer 2,5x)',
    ikon: '🗺️',
    cost: 12_000_000,
    target: 'manajer',
    multiplier: 2.5,
    reqGeneratorId: 'manajer',
    reqGeneratorCount: 5,
  },
  {
    id: 'dewan_penasihat',
    nama: 'Dewan Penasihat Nasional',
    deskripsi: 'Output Direktur meningkat 2,5x lipat',
    ikon: '🏆',
    cost: 420_000_000,
    target: 'direktur',
    multiplier: 2.5,
    reqGeneratorId: 'direktur',
    reqGeneratorCount: 3,
  },
];

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'klik_pertama',
    nama: 'Hari Pertama Kerja',
    deskripsi: 'Lakukan 10 kali aksi kerja di meja bos',
    ikon: '👆',
    repReward: 2,
    kind: 'clicks',
    threshold: 10,
  },
  {
    id: 'bos_rajin',
    nama: 'Bos Pekerja Keras',
    deskripsi: 'Lakukan 100 kali aksi kerja',
    ikon: '⚡',
    repReward: 5,
    kind: 'clicks',
    threshold: 100,
  },
  {
    id: 'omzet_10rb',
    nama: 'Modal Awal Aman',
    deskripsi: 'Kumpulkan total pendapatan Rp 10 rb',
    ikon: '💵',
    repReward: 3,
    kind: 'totalEarned',
    threshold: 10_000,
  },
  {
    id: 'omzet_1jt',
    nama: 'Jutawan Muda',
    deskripsi: 'Kumpulkan total pendapatan Rp 1 jt',
    ikon: '💰',
    repReward: 8,
    kind: 'totalEarned',
    threshold: 1_000_000,
  },
  {
    id: 'omzet_1m',
    nama: 'Miliarder Rintisan',
    deskripsi: 'Kumpulkan total pendapatan Rp 1 M',
    ikon: '🏦',
    repReward: 15,
    kind: 'totalEarned',
    threshold: 1_000_000_000,
  },
  {
    id: 'omzet_1t',
    nama: 'Konglomerat Nusantara',
    deskripsi: 'Kumpulkan total pendapatan Rp 1 T',
    ikon: '👑',
    repReward: 30,
    kind: 'totalEarned',
    threshold: 1_000_000_000_000,
  },
  {
    id: 'tim_10',
    nama: 'Startup Mulai Ramai',
    deskripsi: 'Rekrut total 10 karyawan',
    ikon: '👥',
    repReward: 4,
    kind: 'totalStaff',
    threshold: 10,
  },
  {
    id: 'tim_50',
    nama: 'Kantor Skala Menengah',
    deskripsi: 'Rekrut total 50 karyawan',
    ikon: '🏢',
    repReward: 10,
    kind: 'totalStaff',
    threshold: 50,
  },
  {
    id: 'tim_150',
    nama: 'Korporasi Raksasa',
    deskripsi: 'Rekrut total 150 karyawan',
    ikon: '🌆',
    repReward: 20,
    kind: 'totalStaff',
    threshold: 150,
  },
  {
    id: 'level_3',
    nama: 'Perusahaan Berkembang',
    deskripsi: 'Capai Level Perusahaan 3',
    ikon: '⭐',
    repReward: 5,
    kind: 'companyLevel',
    threshold: 3,
  },
  {
    id: 'level_6',
    nama: 'Pemimpin Pasar',
    deskripsi: 'Capai Level Perusahaan 6',
    ikon: '🌟',
    repReward: 12,
    kind: 'companyLevel',
    threshold: 6,
  },
  {
    id: 'upgrade_3',
    nama: 'Modernisasi Kantor',
    deskripsi: 'Beli 3 peningkatan perusahaan',
    ikon: '🛠️',
    repReward: 6,
    kind: 'upgrades',
    threshold: 3,
  },
];

export const BASE_OPEX_LEAKAGE_RATE = 0.18; // 18% kebocoran biaya dasar yang ditekan oleh FAT & IT
export const ADMIN_PROJECT_BASE_DAYS = 40;
export const LEGAL_AUDIT_INTERVAL_DAYS = 45;

export const DIVISIONS: readonly DivisionDef[] = [
  {
    id: 'sarpras',
    nama: 'Sarana & Prasarana (Sarpras)',
    singkatan: 'Sarpras',
    ikon: '🏗️',
    warna: '#f59e0b',
    unlockLevel: 1,
    ringkasan: 'Sewa kantor, listrik, internet, AC, dan furnitur kerja.',
    ruangLingkup: 'Sewa kantor • Listrik • Internet • AC • Furnitur',
    tooltipEdukasi:
      'Divisi Sarpras mengelola fasilitas fisik tempat kerja seperti ruang kantor, listrik, AC, internet, meja, dan kursi. Jika fasilitas tertinggal dari jumlah karyawan, ruang kerja menjadi sempit/panas sehingga produktivitas seluruh tim turun.',
    sinergiInfo:
      'Kapasitas kurang → produktivitas global turun hingga -40%. Sarpras tinggi juga mendongkrak Retail/Operasional Toko (+4%/Lv).',
    baseUpgradeCost: 150,
    upgradeCostGrowth: 1.85,
    baseStaffCost: 90,
    staffCostGrowth: 1.32,
    baseOpexPerDay: 1,
  },
  {
    id: 'administrasi',
    nama: 'Korespondensi & Administrasi',
    singkatan: 'Administrasi',
    ikon: '📑',
    warna: '#6366f1',
    unlockLevel: 2,
    ringkasan: 'Surat-menyurat, arsip, legalitas dasar, dan perizinan.',
    ruangLingkup: 'Surat resmi • Arsip • Legalitas • Perizinan',
    tooltipEdukasi:
      'Divisi Korespondensi & Administrasi mengurus surat resmi, pengarsipan dokumen, dan izin operasional. Administrasi yang rapi mempercepat persetujuan proyek bisnis sehingga kas & reputasi masuk lebih cepat.',
    sinergiInfo:
      'Mempercepat persetujuan proyek otomatis (+bonus kas & reputasi). Legal tinggi menaikkan nilai proyek (+15%/Lv).',
    baseUpgradeCost: 650,
    upgradeCostGrowth: 1.9,
    baseStaffCost: 350,
    staffCostGrowth: 1.34,
    baseOpexPerDay: 5,
  },
  {
    id: 'fat',
    nama: 'FAT (Finance, Accounting, Tax)',
    singkatan: 'FAT',
    ikon: '🧾',
    warna: '#10b981',
    unlockLevel: 3,
    ringkasan: 'Kas perusahaan, laporan laba-rugi, pembukuan, dan pajak.',
    ruangLingkup: 'Arus kas • Laporan laba-rugi • Pajak • Audit biaya',
    tooltipEdukasi:
      'FAT menggabungkan Finance (atur uang kas), Accounting (catat laporan laba-rugi), dan Tax (hitung & lapor pajak). Tanpa kontrol FAT, perusahaan rentan mengalami kebocoran biaya operasional.',
    sinergiInfo:
      'Membuka Laporan Laba-Rugi sederhana & menekan kebocoran biaya operasional. IT & Sistem membantu otomatisasi FAT lebih hemat.',
    baseUpgradeCost: 3_500,
    upgradeCostGrowth: 1.95,
    baseStaffCost: 1_800,
    staffCostGrowth: 1.35,
    baseOpexPerDay: 22,
  },
  {
    id: 'rnd',
    nama: 'R&D (Riset & Pengembangan)',
    singkatan: 'R&D',
    ikon: '🔬',
    warna: '#8b5cf6',
    unlockLevel: 4,
    ringkasan: 'Menghasilkan Poin Riset (RP) untuk membuka produk baru.',
    ruangLingkup: 'Poin riset • Inovasi • Prototipe • Produk baru',
    tooltipEdukasi:
      'Divisi R&D meneliti kebutuhan pasar dan merancang produk baru yang lebih bernilai jual tinggi. Di sini tim menghasilkan Poin Riset (RP) setiap hari untuk membuka lini produk baru secara permanen.',
    sinergiInfo:
      'Setiap produk baru memberi pengali pendapatan permanen. IT & Sistem mempercepat perolehan Poin Riset (+10%/Lv IT).',
    baseUpgradeCost: 22_000,
    upgradeCostGrowth: 2.0,
    baseStaffCost: 11_000,
    staffCostGrowth: 1.36,
    baseOpexPerDay: 110,
  },
  {
    id: 'ecommerce',
    nama: 'E-Commerce',
    singkatan: 'E-Commerce',
    ikon: '🛍️',
    warna: '#f97316',
    unlockLevel: 5,
    ringkasan: 'Toko online, marketplace, iklan digital, dan optimasi ongkir.',
    ruangLingkup: 'Toko online • Marketplace • Iklan digital • Ongkir',
    tooltipEdukasi:
      'Divisi E-Commerce mengelola penjualan lewat website dan marketplace, menjalankan iklan digital, serta menekan biaya ongkir agar pesanan online terus mengalir 24 jam.',
    sinergiInfo:
      'Sinergi kuat dengan IT & Sistem (+8% bonus E-Commerce per Lv IT) dan Marketing (+6% per Lv Marketing).',
    baseUpgradeCost: 140_000,
    upgradeCostGrowth: 2.05,
    baseStaffCost: 70_000,
    staffCostGrowth: 1.36,
    baseOpexPerDay: 600,
  },
  {
    id: 'hcga',
    nama: 'HCGA (Human Capital & General Affairs)',
    singkatan: 'HCGA',
    ikon: '🤝',
    warna: '#ec4899',
    unlockLevel: 6,
    ringkasan: 'Rekrutmen, pelatihan SDM, gaji, dan kepuasan karyawan.',
    ruangLingkup: 'Rekrutmen • Pelatihan • Penggajian • Kepuasan tim',
    tooltipEdukasi:
      'HCGA bertanggung jawab merekrut talenta, melatih keterampilan karyawan, mengatur penggajian, dan menjaga suasana kerja sehat. Jika HCGA lemah, kepuasan tim merosot dan kinerja semua divisi ikut turun.',
    sinergiInfo:
      'HCGA rendah menurunkan output SEMUA divisi hingga -30%! HCGA tinggi menaikkan semua output hingga +25% & hemat biaya rekrut.',
    baseUpgradeCost: 900_000,
    upgradeCostGrowth: 2.05,
    baseStaffCost: 450_000,
    staffCostGrowth: 1.38,
    baseOpexPerDay: 3_200,
  },
  {
    id: 'retail_ops',
    nama: 'Retail / Operasional Toko',
    singkatan: 'Retail Toko',
    ikon: '🏬',
    warna: '#ef4444',
    unlockLevel: 7,
    ringkasan: 'Cabang toko fisik, stok barang, display, dan layanan kasir.',
    ruangLingkup: 'Cabang fisik • Stok barang • Display • Kasir',
    tooltipEdukasi:
      'Divisi Retail/Operasional Toko menjalankan gerai fisik: menjaga ketersediaan stok, menata display produk agar menarik, dan memastikan antrean kasir cepat serta ramah.',
    sinergiInfo:
      'Menaikkan pendapatan pasif & nilai klik kerja. Makin kuat bila didukung Sarpras (+4%/Lv) dan Marketing (+6%/Lv).',
    baseUpgradeCost: 6_000_000,
    upgradeCostGrowth: 2.1,
    baseStaffCost: 3_000_000,
    staffCostGrowth: 1.38,
    baseOpexPerDay: 18_000,
  },
  {
    id: 'marketing',
    nama: 'Marketing & Branding',
    singkatan: 'Marketing',
    ikon: '📣',
    warna: '#eab308',
    unlockLevel: 8,
    ringkasan: 'Kampanye promosi, reputasi merek, dan akuisisi pelanggan.',
    ruangLingkup: 'Kampanye • Branding • Reputasi • Pelanggan baru',
    tooltipEdukasi:
      'Divisi Marketing & Branding mengenalkan produk ke pasar luas, membangun kepercayaan merek, dan menarik pelanggan setia. Dampaknya menaikkan reputasi dan omzet seluruh kanal jualan.',
    sinergiInfo:
      'Menghasilkan Reputasi berkala + mendongkrak E-Commerce (+6%/Lv) dan Retail/Operasional Toko (+6%/Lv).',
    baseUpgradeCost: 42_000_000,
    upgradeCostGrowth: 2.1,
    baseStaffCost: 20_000_000,
    staffCostGrowth: 1.4,
    baseOpexPerDay: 95_000,
  },
  {
    id: 'it_system',
    nama: 'IT & Sistem',
    singkatan: 'IT & Sistem',
    ikon: '🖥️',
    warna: '#06b6d4',
    unlockLevel: 9,
    ringkasan: 'Server, keamanan data, dan otomatisasi proses bisnis.',
    ruangLingkup: 'Server • Keamanan data • Otomatisasi • Integrasi',
    tooltipEdukasi:
      'Divisi IT & Sistem membangun server yang stabil, melindungi data perusahaan dari serangan siber, dan mengotomatisasi pekerjaan rutin agar semua divisi berjalan jauh lebih cepat.',
    sinergiInfo:
      'Sinergi lintas divisi: menaikkan E-Commerce (+8%/Lv), mempercepat R&D (+10%/Lv), dan mengurangi kebocoran biaya FAT.',
    baseUpgradeCost: 300_000_000,
    upgradeCostGrowth: 2.15,
    baseStaffCost: 140_000_000,
    staffCostGrowth: 1.4,
    baseOpexPerDay: 520_000,
  },
  {
    id: 'legal',
    nama: 'Legal & Kepatuhan',
    singkatan: 'Legal',
    ikon: '⚖️',
    warna: '#64748b',
    unlockLevel: 10,
    ringkasan: 'Kontrak bisnis, audit kepatuhan, dan mitigasi risiko denda.',
    ruangLingkup: 'Kontrak • Audit kepatuhan • Mitigasi risiko denda',
    tooltipEdukasi:
      'Divisi Legal & Kepatuhan meninjau kontrak kerja sama, melakukan audit kepatuhan aturan pemerintah, dan mencegah denda regulasi atau sengketa hukum yang bisa merugikan kas perusahaan besar.',
    sinergiInfo:
      'Menekan risiko denda audit hingga 0%, menaikkan nilai kontrak global (+12%/Lv) & proyek Administrasi (+15%/Lv).',
    baseUpgradeCost: 2_200_000_000,
    upgradeCostGrowth: 2.2,
    baseStaffCost: 1_000_000_000,
    staffCostGrowth: 1.42,
    baseOpexPerDay: 2_800_000,
  },
];

export const DIVISION_MAP: Record<DivisionId, DivisionDef> = Object.fromEntries(
  DIVISIONS.map((d) => [d.id, d]),
) as Record<DivisionId, DivisionDef>;

export const RND_PRODUCTS: readonly RndProductDef[] = [
  {
    id: 'produk_varian_plus',
    nama: 'Varian Produk Plus',
    deskripsi: 'Versi peningkatan produk awal dengan kualitas lebih tinggi (+20% semua pendapatan)',
    ikon: '✨',
    rpCost: 25,
    incomeMult: 1.2,
    clickMult: 1.15,
  },
  {
    id: 'produk_paket_b2b',
    nama: 'Paket Langganan B2B',
    deskripsi: 'Kontrak pasokan rutin untuk klien bisnis skala menengah (+30% semua pendapatan)',
    ikon: '📦',
    rpCost: 80,
    incomeMult: 1.3,
    clickMult: 1.2,
  },
  {
    id: 'produk_otomasi_pintar',
    nama: 'Layanan Cerdas Otomatis',
    deskripsi: 'Integrasi sistem layanan modern berkecepatan tinggi (+40% pendapatan & +50% klik)',
    ikon: '🤖',
    rpCost: 220,
    incomeMult: 1.4,
    clickMult: 1.5,
  },
  {
    id: 'produk_ekspor_regional',
    nama: 'Lini Ekspor Regional',
    deskripsi: 'Distribusi produk ke pasar Asia Tenggara dengan margin premium (+55% pendapatan)',
    ikon: '🌏',
    rpCost: 600,
    incomeMult: 1.55,
    clickMult: 1.25,
  },
  {
    id: 'produk_flagship_corponaut',
    nama: 'Ekosistem Flagship CORPONAUT',
    deskripsi: 'Produk unggulan kelas korporasi yang mendominasi pasar (+80% semua pendapatan)',
    ikon: '🚀',
    rpCost: 1_500,
    incomeMult: 1.8,
    clickMult: 1.5,
  },
];
