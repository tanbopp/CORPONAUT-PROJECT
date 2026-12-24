import Decimal from 'break_infinity.js';
import {
  BUSINESS_CATEGORIES,
  CATEGORY_MAP,
  DIVISIONS,
  GENERATORS,
  HR_FACILITIES,
  type CategoryId,
  type DivisionId,
  type GeneratorId,
  type HrFacilityId,
} from './data';

export type BuyMode = 1 | 10 | 100;
export type TabId = 'kantor' | 'karyawan' | 'divisi' | 'lainnya';
export type CompanySubTab = 'profil' | 'pencapaian';
export type TeamSubTab = 'rekrut' | 'sdm';

export interface DivisionState {
  unlocked: boolean;
  level: number;
  staff: number;
}

export interface GeneratorHrState {
  moral: number; // 0..100
  trainingLevel: number; // >= 0
  salaryLevel: number; // >= 0 (each +1 raises salary by +15% and lifts target moral)
  starCount: number; // 0..owned (each star employee has 5x productivity!)
}

export interface ActiveHrEventState {
  eventId: string;
  targetGeneratorId: GeneratorId | null;
  postponed: boolean;
  triggeredAtDay: number;
}

export interface GameState {
  saveVersion: number;
  started: boolean;
  categoryId: CategoryId | null;
  companyName: string;
  money: Decimal;
  totalEarned: Decimal;
  totalClicks: number;
  reputation: number;
  companyLevel: number;
  inGameDays: number;
  generators: Record<GeneratorId, number>;
  unlockedGenerators: Record<GeneratorId, boolean>;
  purchasedUpgrades: Record<string, boolean>;
  unlockedAchievements: Record<string, boolean>;

  // Stage 2: 10 Divisions & Operations
  divisions: Record<DivisionId, DivisionState>;
  selectedDivisionId: DivisionId;
  researchPoints: number;
  unlockedProducts: Record<string, boolean>;
  adminProjectProgress: number; // 0..1
  adminProjectsCompleted: number;
  marketingRepProgress: number; // fractional rep accumulator
  legalAuditTimerDays: number;
  legalFinesAvoided: number;
  legalFinesPaid: number;
  isDeficit: boolean;
  unexpectedCostTimerDays: number;

  // Stage 3: Deep & Lightweight HR System
  hrByGenerator: Record<GeneratorId, GeneratorHrState>;
  hrFacilities: Record<HrFacilityId, boolean>;
  hrThrLastPaidDay: number;
  hrEventCooldownSec: number;
  activeHrEvent: ActiveHrEventState | null;
  hrTotalResigned: number;
  hrTotalStarsSpawned: number;

  // UI preferences
  buyMode: BuyMode;
  activeTab: TabId;
  teamSubTab: TeamSubTab;
  companySubTab: CompanySubTab;
  enableParticles: boolean;
  lastSavedAt: number;
  createdAt: number;
}

export interface SerializedGameState {
  version: number;
  started: boolean;
  categoryId: CategoryId | null;
  companyName: string;
  money: string;
  totalEarned: string;
  totalClicks: number;
  reputation: number;
  companyLevel: number;
  inGameDays: number;
  generators: Record<GeneratorId, number>;
  unlockedGenerators: Record<GeneratorId, boolean>;
  purchasedUpgrades: Record<string, boolean>;
  unlockedAchievements: Record<string, boolean>;
  divisions?: Record<DivisionId, DivisionState>;
  selectedDivisionId?: DivisionId;
  researchPoints?: number;
  unlockedProducts?: Record<string, boolean>;
  adminProjectProgress?: number;
  adminProjectsCompleted?: number;
  marketingRepProgress?: number;
  legalAuditTimerDays?: number;
  legalFinesAvoided?: number;
  legalFinesPaid?: number;
  isDeficit?: boolean;
  unexpectedCostTimerDays?: number;
  hrByGenerator?: Record<GeneratorId, GeneratorHrState>;
  hrFacilities?: Record<HrFacilityId, boolean>;
  hrThrLastPaidDay?: number;
  hrEventCooldownSec?: number;
  activeHrEvent?: ActiveHrEventState | null;
  hrTotalResigned?: number;
  hrTotalStarsSpawned?: number;
  buyMode: BuyMode;
  activeTab: string;
  teamSubTab?: TeamSubTab;
  companySubTab?: CompanySubTab;
  enableParticles: boolean;
  lastSavedAt: number;
  createdAt: number;
}

export const CURRENT_SAVE_VERSION = 4;

const VALID_CATEGORY_IDS = new Set<string>(BUSINESS_CATEGORIES.map((c) => c.id));
const VALID_DIVISION_IDS = new Set<string>(DIVISIONS.map((d) => d.id));
const VALID_TABS = new Set<TabId>(['kantor', 'karyawan', 'divisi', 'lainnya']);
const VALID_BUY_MODES = new Set<BuyMode>([1, 10, 100]);

const MAX_SAFE_DECIMAL_EXP = 1e12;

function isInvalidDecimal(d: Decimal): boolean {
  return (
    !Number.isFinite(d.mantissa) ||
    !Number.isFinite(d.exponent) ||
    Number.isNaN(d.mantissa) ||
    Number.isNaN(d.exponent) ||
    d.exponent >= MAX_SAFE_DECIMAL_EXP ||
    d.lt(0)
  );
}

export function safeDecimal(value: unknown, fallback = 0): Decimal {
  try {
    if (value instanceof Decimal) {
      if (isInvalidDecimal(value)) {
        return new Decimal(Math.max(0, fallback));
      }
      return value;
    }
    if (typeof value === 'number') {
      if (!Number.isFinite(value) || Number.isNaN(value) || value < 0) {
        return new Decimal(Math.max(0, fallback));
      }
      return new Decimal(value);
    }
    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = new Decimal(value);
      if (isInvalidDecimal(parsed)) {
        return new Decimal(Math.max(0, fallback));
      }
      return parsed;
    }
  } catch {
    return new Decimal(Math.max(0, fallback));
  }
  return new Decimal(Math.max(0, fallback));
}

export function safeNonNegNumber(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || Number.isNaN(value) || value < 0) {
    return fallback;
  }
  return value;
}

export function safeNonNegInt(value: unknown, fallback = 0): number {
  return Math.floor(safeNonNegNumber(value, fallback));
}

function createEmptyGenerators(): Record<GeneratorId, number> {
  return {
    magang: 0,
    staf_admin: 0,
    kasir_cs: 0,
    sales: 0,
    supervisor: 0,
    manajer: 0,
    kepala_divisi: 0,
    direktur: 0,
  };
}

function createInitialUnlockedGenerators(): Record<GeneratorId, boolean> {
  return {
    magang: true,
    staf_admin: false,
    kasir_cs: false,
    sales: false,
    supervisor: false,
    manajer: false,
    kepala_divisi: false,
    direktur: false,
  };
}

export function createInitialDivisions(companyLevel = 1): Record<DivisionId, DivisionState> {
  const result = {} as Record<DivisionId, DivisionState>;
  for (const def of DIVISIONS) {
    const unlocked = companyLevel >= def.unlockLevel;
    result[def.id] = {
      unlocked,
      level: unlocked ? 1 : 0,
      staff: 0,
    };
  }
  return result;
}

export function createInitialHrByGenerator(): Record<GeneratorId, GeneratorHrState> {
  const res = {} as Record<GeneratorId, GeneratorHrState>;
  for (const def of GENERATORS) {
    res[def.id] = {
      moral: 72,
      trainingLevel: 0,
      salaryLevel: 0,
      starCount: 0,
    };
  }
  return res;
}

export function createInitialHrFacilities(): Record<HrFacilityId, boolean> {
  return {
    kopi: false,
    ruang_istirahat: false,
    bpjs: false,
  };
}

export function createInitialState(): GameState {
  const now = Date.now();
  return {
    saveVersion: CURRENT_SAVE_VERSION,
    started: false,
    categoryId: null,
    companyName: '',
    money: new Decimal(0),
    totalEarned: new Decimal(0),
    totalClicks: 0,
    reputation: 0,
    companyLevel: 1,
    inGameDays: 0,
    generators: createEmptyGenerators(),
    unlockedGenerators: createInitialUnlockedGenerators(),
    purchasedUpgrades: {},
    unlockedAchievements: {},
    divisions: createInitialDivisions(1),
    selectedDivisionId: 'sarpras',
    researchPoints: 0,
    unlockedProducts: {},
    adminProjectProgress: 0,
    adminProjectsCompleted: 0,
    marketingRepProgress: 0,
    legalAuditTimerDays: 0,
    legalFinesAvoided: 0,
    legalFinesPaid: 0,
    isDeficit: false,
    unexpectedCostTimerDays: 0,
    hrByGenerator: createInitialHrByGenerator(),
    hrFacilities: createInitialHrFacilities(),
    hrThrLastPaidDay: -999,
    hrEventCooldownSec: 55,
    activeHrEvent: null,
    hrTotalResigned: 0,
    hrTotalStarsSpawned: 0,
    buyMode: 1,
    activeTab: 'karyawan',
    teamSubTab: 'rekrut',
    companySubTab: 'profil',
    enableParticles: true,
    lastSavedAt: now,
    createdAt: now,
  };
}

export function startNewCompany(categoryId: CategoryId, customName?: string): GameState {
  const category = CATEGORY_MAP[categoryId];
  const state = createInitialState();
  const trimmed = (customName ?? '').trim().slice(0, 32);
  state.started = true;
  state.categoryId = categoryId;
  state.companyName = trimmed.length > 0 ? trimmed : category.namaPerusahaanContoh;
  state.lastSavedAt = Date.now();
  state.createdAt = state.lastSavedAt;
  return state;
}

export function serializeState(state: GameState): SerializedGameState {
  const divisionsCopy = {} as Record<DivisionId, DivisionState>;
  for (const def of DIVISIONS) {
    const ds = state.divisions[def.id];
    divisionsCopy[def.id] = {
      unlocked: Boolean(ds.unlocked),
      level: safeNonNegInt(ds.level),
      staff: safeNonNegInt(ds.staff),
    };
  }

  const hrCopy = {} as Record<GeneratorId, GeneratorHrState>;
  for (const def of GENERATORS) {
    const hr = state.hrByGenerator[def.id];
    const owned = safeNonNegInt(state.generators[def.id]);
    hrCopy[def.id] = {
      moral: Math.max(0, Math.min(100, safeNonNegNumber(hr.moral, 72))),
      trainingLevel: safeNonNegInt(hr.trainingLevel),
      salaryLevel: safeNonNegInt(hr.salaryLevel),
      starCount: Math.min(owned, safeNonNegInt(hr.starCount)),
    };
  }

  return {
    version: CURRENT_SAVE_VERSION,
    started: state.started,
    categoryId: state.categoryId,
    companyName: state.companyName,
    money: safeDecimal(state.money).toString(),
    totalEarned: safeDecimal(state.totalEarned).toString(),
    totalClicks: safeNonNegInt(state.totalClicks),
    reputation: safeNonNegInt(state.reputation),
    companyLevel: Math.max(1, safeNonNegInt(state.companyLevel, 1)),
    inGameDays: safeNonNegNumber(state.inGameDays),
    generators: { ...state.generators },
    unlockedGenerators: { ...state.unlockedGenerators },
    purchasedUpgrades: { ...state.purchasedUpgrades },
    unlockedAchievements: { ...state.unlockedAchievements },
    divisions: divisionsCopy,
    selectedDivisionId: state.selectedDivisionId,
    researchPoints: safeNonNegNumber(state.researchPoints),
    unlockedProducts: { ...state.unlockedProducts },
    adminProjectProgress: Math.min(1, safeNonNegNumber(state.adminProjectProgress)),
    adminProjectsCompleted: safeNonNegInt(state.adminProjectsCompleted),
    marketingRepProgress: safeNonNegNumber(state.marketingRepProgress),
    legalAuditTimerDays: safeNonNegNumber(state.legalAuditTimerDays),
    legalFinesAvoided: safeNonNegInt(state.legalFinesAvoided),
    legalFinesPaid: safeNonNegInt(state.legalFinesPaid),
    isDeficit: Boolean(state.isDeficit),
    unexpectedCostTimerDays: safeNonNegNumber(state.unexpectedCostTimerDays),
    hrByGenerator: hrCopy,
    hrFacilities: { ...state.hrFacilities },
    hrThrLastPaidDay: Number.isFinite(state.hrThrLastPaidDay) ? state.hrThrLastPaidDay : -999,
    hrEventCooldownSec: safeNonNegNumber(state.hrEventCooldownSec, 35),
    activeHrEvent: state.activeHrEvent ? { ...state.activeHrEvent } : null,
    hrTotalResigned: safeNonNegInt(state.hrTotalResigned),
    hrTotalStarsSpawned: safeNonNegInt(state.hrTotalStarsSpawned),
    buyMode: state.buyMode,
    activeTab: state.activeTab,
    teamSubTab: state.teamSubTab,
    companySubTab: state.companySubTab,
    enableParticles: state.enableParticles,
    lastSavedAt: safeNonNegNumber(state.lastSavedAt, Date.now()),
    createdAt: safeNonNegNumber(state.createdAt, Date.now()),
  };
}

export interface DeserializedResult {
  state: GameState;
  migratedFromVersion: number | null;
}

export function deserializeStateWithMeta(raw: unknown): DeserializedResult | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const rawVersion = safeNonNegInt(obj['version'], 1);
  const migratedFromVersion = rawVersion < CURRENT_SAVE_VERSION ? Math.max(1, rawVersion) : null;

  const base = createInitialState();

  const rawCategory = obj['categoryId'];
  const validCategory =
    typeof rawCategory === 'string' && VALID_CATEGORY_IDS.has(rawCategory)
      ? (rawCategory as CategoryId)
      : null;

  const started = Boolean(obj['started']) && validCategory !== null;
  base.started = started;
  base.categoryId = validCategory;

  const rawName = typeof obj['companyName'] === 'string' ? obj['companyName'].trim().slice(0, 32) : '';
  base.companyName =
    rawName.length > 0
      ? rawName
      : validCategory
        ? CATEGORY_MAP[validCategory].namaPerusahaanContoh
        : '';

  base.money = safeDecimal(obj['money'], 0);
  base.totalEarned = Decimal.max(base.money, safeDecimal(obj['totalEarned'], 0));
  base.totalClicks = safeNonNegInt(obj['totalClicks'], 0);
  base.reputation = safeNonNegInt(obj['reputation'], 0);
  base.companyLevel = Math.max(1, safeNonNegInt(obj['companyLevel'], 1));
  base.inGameDays = safeNonNegNumber(obj['inGameDays'], 0);

  const rawGens = obj['generators'];
  if (rawGens && typeof rawGens === 'object') {
    const genRec = rawGens as Record<string, unknown>;
    for (const def of GENERATORS) {
      base.generators[def.id] = safeNonNegInt(genRec[def.id], 0);
    }
  }

  const rawUnlocked = obj['unlockedGenerators'];
  if (rawUnlocked && typeof rawUnlocked === 'object') {
    const unRec = rawUnlocked as Record<string, unknown>;
    for (const def of GENERATORS) {
      base.unlockedGenerators[def.id] =
        def.id === 'magang' ? true : Boolean(unRec[def.id]) || base.generators[def.id] > 0;
    }
  }

  const rawUpgrades = obj['purchasedUpgrades'];
  if (rawUpgrades && typeof rawUpgrades === 'object') {
    for (const [k, v] of Object.entries(rawUpgrades as Record<string, unknown>)) {
      if (v === true) {
        base.purchasedUpgrades[k] = true;
      }
    }
  }

  const rawAch = obj['unlockedAchievements'];
  if (rawAch && typeof rawAch === 'object') {
    for (const [k, v] of Object.entries(rawAch as Record<string, unknown>)) {
      if (v === true) {
        base.unlockedAchievements[k] = true;
      }
    }
  }

  // Stage 2 migration: initialize divisions based on current companyLevel, then overlay saved v2 fields
  base.divisions = createInitialDivisions(base.companyLevel);
  const rawDivs = obj['divisions'];
  if (rawDivs && typeof rawDivs === 'object') {
    const divRec = rawDivs as Record<string, unknown>;
    for (const def of DIVISIONS) {
      const entry = divRec[def.id];
      const shouldBeUnlocked = base.companyLevel >= def.unlockLevel;
      if (entry && typeof entry === 'object') {
        const e = entry as Record<string, unknown>;
        const unlocked = Boolean(e['unlocked']) || shouldBeUnlocked;
        const savedLevel = safeNonNegInt(e['level'], unlocked ? 1 : 0);
        base.divisions[def.id] = {
          unlocked,
          level: unlocked ? Math.max(1, savedLevel) : 0,
          staff: unlocked ? safeNonNegInt(e['staff'], 0) : 0,
        };
      } else if (shouldBeUnlocked) {
        base.divisions[def.id] = { unlocked: true, level: 1, staff: 0 };
      }
    }
  }

  const rawSelectedDiv = obj['selectedDivisionId'];
  base.selectedDivisionId =
    typeof rawSelectedDiv === 'string' && VALID_DIVISION_IDS.has(rawSelectedDiv)
      ? (rawSelectedDiv as DivisionId)
      : 'sarpras';

  base.researchPoints = safeNonNegNumber(obj['researchPoints'], 0);
  const rawProducts = obj['unlockedProducts'];
  if (rawProducts && typeof rawProducts === 'object') {
    for (const [k, v] of Object.entries(rawProducts as Record<string, unknown>)) {
      if (v === true) {
        base.unlockedProducts[k] = true;
      }
    }
  }

  base.adminProjectProgress = Math.min(1, safeNonNegNumber(obj['adminProjectProgress'], 0));
  base.adminProjectsCompleted = safeNonNegInt(obj['adminProjectsCompleted'], 0);
  base.marketingRepProgress = safeNonNegNumber(obj['marketingRepProgress'], 0);
  base.legalAuditTimerDays = safeNonNegNumber(obj['legalAuditTimerDays'], 0);
  base.legalFinesAvoided = safeNonNegInt(obj['legalFinesAvoided'], 0);
  base.legalFinesPaid = safeNonNegInt(obj['legalFinesPaid'], 0);
  base.isDeficit = Boolean(obj['isDeficit']);
  base.unexpectedCostTimerDays = safeNonNegNumber(obj['unexpectedCostTimerDays'], 0);

  // Stage 3 HR migration (compatible with v1 & v2 saves!)
  base.hrByGenerator = createInitialHrByGenerator();
  const rawHr = obj['hrByGenerator'];
  if (rawHr && typeof rawHr === 'object') {
    const hrRec = rawHr as Record<string, unknown>;
    for (const def of GENERATORS) {
      const entry = hrRec[def.id];
      const owned = base.generators[def.id];
      if (entry && typeof entry === 'object') {
        const e = entry as Record<string, unknown>;
        base.hrByGenerator[def.id] = {
          moral: Math.max(0, Math.min(100, safeNonNegNumber(e['moral'], 72))),
          trainingLevel: safeNonNegInt(e['trainingLevel'], 0),
          salaryLevel: safeNonNegInt(e['salaryLevel'], 0),
          starCount: Math.min(owned, safeNonNegInt(e['starCount'], 0)),
        };
      }
    }
  }

  base.hrFacilities = createInitialHrFacilities();
  const rawFac = obj['hrFacilities'];
  if (rawFac && typeof rawFac === 'object') {
    const fRec = rawFac as Record<string, unknown>;
    for (const f of HR_FACILITIES) {
      base.hrFacilities[f.id] = Boolean(fRec[f.id]);
    }
  }

  const rawThr = obj['hrThrLastPaidDay'];
  base.hrThrLastPaidDay = typeof rawThr === 'number' && Number.isFinite(rawThr) ? rawThr : -999;
  base.hrEventCooldownSec = safeNonNegNumber(obj['hrEventCooldownSec'], 35);
  base.hrTotalResigned = safeNonNegInt(obj['hrTotalResigned'], 0);
  base.hrTotalStarsSpawned = safeNonNegInt(obj['hrTotalStarsSpawned'], 0);

  const rawEvt = obj['activeHrEvent'];
  if (rawEvt && typeof rawEvt === 'object') {
    const ev = rawEvt as Record<string, unknown>;
    if (typeof ev['eventId'] === 'string' && ev['eventId'].length > 0) {
      const targetGen =
        typeof ev['targetGeneratorId'] === 'string' &&
        GENERATORS.some((g) => g.id === ev['targetGeneratorId'])
          ? (ev['targetGeneratorId'] as GeneratorId)
          : null;
      base.activeHrEvent = {
        eventId: ev['eventId'],
        targetGeneratorId: targetGen,
        postponed: Boolean(ev['postponed']),
        triggeredAtDay: safeNonNegNumber(ev['triggeredAtDay'], base.inGameDays),
      };
    }
  }

  const rawBuy = obj['buyMode'];
  base.buyMode = typeof rawBuy === 'number' && VALID_BUY_MODES.has(rawBuy as BuyMode) ? (rawBuy as BuyMode) : 1;

  // Map legacy tabs (v1/v2/v3) cleanly onto the 4-item navigation (kantor, karyawan, divisi, lainnya)
  const rawTab = obj['activeTab'];
  if (rawTab === 'tim') {
    base.activeTab = 'karyawan';
  } else if (rawTab === 'upgrade' || rawTab === 'perusahaan') {
    base.activeTab = 'kantor';
  } else if (rawTab === 'pengaturan' || rawTab === 'pencapaian') {
    base.activeTab = 'lainnya';
  } else {
    base.activeTab = typeof rawTab === 'string' && VALID_TABS.has(rawTab as TabId) ? (rawTab as TabId) : 'karyawan';
  }
  const rawSub = obj['companySubTab'];
  base.companySubTab = rawSub === 'pencapaian' ? 'pencapaian' : 'profil';
  base.teamSubTab = obj['teamSubTab'] === 'sdm' ? 'sdm' : 'rekrut';

  // Fair rebalance compensation when migrating from pre-v4 saves without erasing progress
  if (migratedFromVersion !== null && migratedFromVersion < 4 && base.started) {
    const bonus = new Decimal(base.companyLevel).mul(1_500);
    base.money = base.money.add(bonus);
    base.totalEarned = Decimal.max(base.totalEarned, base.money);
  }

  base.enableParticles = typeof obj['enableParticles'] === 'boolean' ? obj['enableParticles'] : true;
  base.saveVersion = CURRENT_SAVE_VERSION;

  const now = Date.now();
  const savedAt = safeNonNegNumber(obj['lastSavedAt'], now);
  base.lastSavedAt = Math.min(savedAt, now);
  base.createdAt = Math.min(safeNonNegNumber(obj['createdAt'], now), now);

  return { state: base, migratedFromVersion };
}

export function deserializeState(raw: unknown): GameState | null {
  const res = deserializeStateWithMeta(raw);
  return res ? res.state : null;
}
