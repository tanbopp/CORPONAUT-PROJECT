import Decimal from 'break_infinity.js';
import {
  ACHIEVEMENTS,
  ADMIN_PROJECT_BASE_DAYS,
  BASE_CLICK_EARNING,
  BASE_OPEX_LEAKAGE_RATE,
  CATEGORY_MAP,
  COMPANY_LEVEL_THRESHOLDS,
  COST_GROWTH,
  DIVISIONS,
  DIVISION_MAP,
  GENERATORS,
  GENERATOR_MAP,
  LEGAL_AUDIT_INTERVAL_DAYS,
  MAX_OFFLINE_SECONDS,
  MONTH_NAMES_ID,
  OFFICE_TIERS,
  REP_BONUS_PER_POINT,
  RND_PRODUCTS,
  UNEXPECTED_COST_INTERVAL_DAYS,
  UPGRADES,
  type AchievementDef,
  type BusinessCategory,
  type DivisionDef,
  type DivisionId,
  type GeneratorDef,
  type GeneratorId,
  type HrEventDef,
  type OfficeTierDef,
  type RndProductDef,
  type UpgradeDef,
} from './data';
import {
  getGeneratorHrMetrics,
  getGeneratorTotalSalaryPerDay,
  getTotalGeneratorSalariesPerDay,
  getTotalHrDailyCost,
  stepHr,
} from './hr';
import { safeDecimal, type GameState } from './state';

export const ZERO = new Decimal(0);
const GROWTH_DEC = new Decimal(COST_GROWTH);
const GROWTH_MINUS_ONE = new Decimal(COST_GROWTH - 1);
const MAX_SAFE_DECIMAL_EXP = 1e12;

const SUFFIXES_ID: readonly string[] = [
  '',
  'rb',
  'jt',
  'M',
  'T',
  'Ku',
  'Ki',
  'Sk',
  'Sp',
  'Ok',
  'No',
  'De',
  'Ud',
  'Dd',
  'Td',
  'Kud',
  'Kid',
];

export interface DivisionEconomyMetrics {
  totalGeneratorStaff: number;
  totalDivisionStaff: number;
  totalEmployees: number;

  // Sarpras
  sarprasCapacity: number;
  sarprasOverload: number;
  sarprasWarning: boolean;
  sarprasMultiplier: number;

  // Administrasi
  adminProjectDurationDays: number;
  adminClickMult: number;

  // FAT
  opexLeakageRate: number;
  fatLeakageReductionPct: number;

  // R&D
  rpPerDay: number;
  rndProductIncomeMult: number;
  rndProductClickMult: number;

  // E-Commerce
  itToEcomSynergyMult: number;
  mktToEcomSynergyMult: number;
  ecomIncomeMult: number;

  // HCGA
  hcgaSatisfaction: number;
  hcgaWarning: boolean;
  hcgaMultiplier: number;
  hcgaRecruitDiscount: number;

  // Retail Ops
  sarprasToRetailSynergyMult: number;
  mktToRetailSynergyMult: number;
  retailIncomeMult: number;
  retailClickMult: number;

  // Marketing
  marketingIncomeMult: number;
  marketingRepPerDay: number;

  // IT & Sistem
  itGlobalMult: number;
  itToRndSynergyMult: number;

  // Legal
  legalGlobalMult: number;
  legalToAdminSynergyMult: number;
  legalFineRiskPct: number;

  // Combined
  globalIncomeMult: number;
  globalClickMult: number;
}

export interface IncomeStatement {
  grossPerDay: Decimal;
  baseOpexPerDay: Decimal;
  salaryPerDay: Decimal;
  leakagePerDay: Decimal;
  totalOpexPerDay: Decimal;
  netPerDay: Decimal;
  isNetNegative: boolean;
  marginPct: number;
}

export interface GeneratorProfitSummary {
  grossPerDay: Decimal;
  salaryPerDay: Decimal;
  netAbsPerDay: Decimal;
  isLoss: boolean;
}

export function clampDecimal(value: Decimal): Decimal {
  if (
    !Number.isFinite(value.mantissa) ||
    !Number.isFinite(value.exponent) ||
    Number.isNaN(value.mantissa) ||
    Number.isNaN(value.exponent) ||
    value.exponent >= MAX_SAFE_DECIMAL_EXP ||
    value.lt(0)
  ) {
    return ZERO;
  }
  return value;
}

export function getCategory(state: GameState): BusinessCategory | null {
  if (!state.categoryId) {
    return null;
  }
  return CATEGORY_MAP[state.categoryId] ?? null;
}

export function getGeneratorStaffCount(state: GameState): number {
  let total = 0;
  for (const def of GENERATORS) {
    total += Math.max(0, state.generators[def.id]);
  }
  return total;
}

export function getDivisionStaffCount(state: GameState): number {
  let total = 0;
  for (const def of DIVISIONS) {
    const ds = state.divisions[def.id];
    if (ds.unlocked) {
      total += Math.max(0, ds.staff);
    }
  }
  return total;
}

export function getTotalStaffCount(state: GameState): number {
  return getGeneratorStaffCount(state) + getDivisionStaffCount(state);
}

export function getUnlockedDivisionCount(state: GameState): number {
  let count = 0;
  for (const def of DIVISIONS) {
    if (state.divisions[def.id].unlocked) {
      count += 1;
    }
  }
  return count;
}

export function getPurchasedUpgradeCount(state: GameState): number {
  let count = 0;
  for (const upg of UPGRADES) {
    if (state.purchasedUpgrades[upg.id]) {
      count += 1;
    }
  }
  return count;
}

export function getReputationMultiplier(reputation: number): number {
  const safeRep = Number.isFinite(reputation) && reputation > 0 ? reputation : 0;
  return 1 + safeRep * REP_BONUS_PER_POINT;
}

export function getOfficeTierDef(sarprasLevel: number): OfficeTierDef {
  const safeLv = Math.max(1, Math.floor(sarprasLevel));
  const idx = Math.min(OFFICE_TIERS.length - 1, safeLv - 1);
  return OFFICE_TIERS[idx] ?? OFFICE_TIERS[0]!;
}

export function getMarketDemandMultiplier(inGameDays: number): number {
  const d = Number.isFinite(inGameDays) && inGameDays >= 0 ? inGameDays : 0;
  // Realistic market cycle between 0.82x (lesu) and 1.18x (ramai)
  const wave = 1 + 0.12 * Math.sin(d / 20) + 0.06 * Math.cos(d / 8);
  return Math.max(0.82, Math.min(1.18, wave));
}

export function getMarketDemandLabel(mult: number): 'Ramai' | 'Normal' | 'Lesu' {
  if (mult >= 1.07) return 'Ramai';
  if (mult <= 0.93) return 'Lesu';
  return 'Normal';
}

export function getDivisionMetrics(state: GameState): DivisionEconomyMetrics {
  const totalGeneratorStaff = getGeneratorStaffCount(state);
  const totalDivisionStaff = getDivisionStaffCount(state);
  const totalEmployees = totalGeneratorStaff + totalDivisionStaff;

  const sarpras = state.divisions.sarpras;
  const admin = state.divisions.administrasi;
  const fat = state.divisions.fat;
  const rnd = state.divisions.rnd;
  const ecom = state.divisions.ecommerce;
  const hcga = state.divisions.hcga;
  const retail = state.divisions.retail_ops;
  const marketing = state.divisions.marketing;
  const it = state.divisions.it_system;
  const legal = state.divisions.legal;

  // 1. Sarpras: 6 distinct office tiers + extra scaling above tier 6
  const sarprasLevel = Math.max(1, sarpras.level);
  const tierDef = getOfficeTierDef(sarprasLevel);
  const extraTiers = Math.max(0, sarprasLevel - OFFICE_TIERS.length);
  const sarprasCapacity = tierDef.baseCapacity + extraTiers * 40 + sarpras.staff * 3;
  const sarprasOverload = Math.max(0, totalEmployees - sarprasCapacity);
  const sarprasWarning = sarprasOverload > 0;
  const sarprasMultiplier = sarprasWarning
    ? Math.max(0.6, 1 - (sarprasOverload / Math.max(1, sarprasCapacity)) * 0.55)
    : 1 + Math.max(0, sarprasLevel - 1) * 0.03 + sarpras.staff * 0.01;

  // 6. HCGA: satisfaction & global division multiplier (affects ALL divisions!)
  let hcgaSatisfaction = 100;
  let hcgaWarning = false;
  let hcgaMultiplier = 1;
  let hcgaRecruitDiscount = 1;
  if (hcga.unlocked) {
    const hcgaPower = hcga.level * 12 + hcga.staff * 6;
    const hcgaNeed = Math.max(12, totalEmployees * 1.15);
    const ratio = hcgaPower / hcgaNeed;
    hcgaSatisfaction = Math.max(25, Math.min(100, Math.round(ratio * 78 + 12)));
    if (hcgaSatisfaction < 70) {
      hcgaWarning = true;
      hcgaMultiplier = Math.max(0.7, 0.7 + ((hcgaSatisfaction - 25) / 45) * 0.3);
    } else {
      hcgaMultiplier = 1 + ((hcgaSatisfaction - 70) / 30) * 0.25;
    }
    hcgaRecruitDiscount = Math.max(0.8, 1 - (hcga.level * 0.02 + hcga.staff * 0.005));
  }

  // 9. IT & Sistem synergies
  const itGlobalMult = it.unlocked ? 1 + (it.level * 0.1 + it.staff * 0.03) * hcgaMultiplier : 1;
  const itToEcomSynergyMult = it.unlocked ? 1 + it.level * 0.08 + it.staff * 0.02 : 1;
  const itToRndSynergyMult = it.unlocked ? 1 + it.level * 0.1 + it.staff * 0.025 : 1;
  const itFatAssist = it.unlocked ? Math.min(0.15, it.level * 0.02) : 0;

  // 3. FAT: cuts operational cost leakage
  let fatReduction = 0;
  if (fat.unlocked) {
    fatReduction = Math.min(0.78, fat.level * 0.1 + fat.staff * 0.03 + itFatAssist);
  }
  const opexLeakageRate = BASE_OPEX_LEAKAGE_RATE * (1 - fatReduction);
  const fatLeakageReductionPct = Math.round(fatReduction * 100);

  // 2. Korespondensi & Administrasi
  const adminSpeed = admin.unlocked ? (1 + (admin.level - 1) * 0.22 + admin.staff * 0.09) * hcgaMultiplier : 1;
  const adminProjectDurationDays = Math.max(8, ADMIN_PROJECT_BASE_DAYS / Math.max(0.5, adminSpeed));
  const adminClickMult = admin.unlocked ? 1 + admin.level * 0.04 : 1;

  // 4. R&D: research points & permanent products
  const rpPerDay = rnd.unlocked
    ? (1 + Math.max(0, rnd.level - 1) * 0.75 + rnd.staff * 0.4) * itToRndSynergyMult * hcgaMultiplier
    : 0;
  let rndProductIncomeMult = 1;
  let rndProductClickMult = 1;
  for (const prod of RND_PRODUCTS) {
    if (state.unlockedProducts[prod.id]) {
      rndProductIncomeMult *= prod.incomeMult;
      rndProductClickMult *= prod.clickMult;
    }
  }

  // 8. Marketing & Branding
  const marketingIncomeMult = marketing.unlocked
    ? 1 + (marketing.level * 0.09 + marketing.staff * 0.025) * hcgaMultiplier
    : 1;
  const marketingRepPerDay = marketing.unlocked
    ? (0.04 + marketing.level * 0.025 + marketing.staff * 0.01) * hcgaMultiplier
    : 0;
  const mktToEcomSynergyMult = marketing.unlocked ? 1 + marketing.level * 0.06 : 1;
  const mktToRetailSynergyMult = marketing.unlocked ? 1 + marketing.level * 0.06 : 1;

  // 5. E-Commerce (boosted by IT & Marketing)
  const ecomIncomeMult = ecom.unlocked
    ? 1 + (ecom.level * 0.08 + ecom.staff * 0.025) * itToEcomSynergyMult * mktToEcomSynergyMult * hcgaMultiplier
    : 1;

  // 7. Retail / Operasional Toko (boosted by Sarpras & Marketing)
  const sarprasToRetailSynergyMult = 1 + Math.max(0, sarprasLevel - 1) * 0.04;
  const retailIncomeMult = retail.unlocked
    ? 1 + (retail.level * 0.1 + retail.staff * 0.03) * sarprasToRetailSynergyMult * mktToRetailSynergyMult * hcgaMultiplier
    : 1;
  const retailClickMult = retail.unlocked ? 1 + retail.level * 0.15 : 1;

  // 10. Legal & Kepatuhan
  const legalGlobalMult = legal.unlocked ? 1 + (legal.level * 0.12 + legal.staff * 0.03) * hcgaMultiplier : 1;
  const legalToAdminSynergyMult = legal.unlocked ? 1 + legal.level * 0.15 : 1;
  const adminLegalReduction = admin.unlocked ? admin.level * 2 : 0;
  const legalFineRiskPct = legal.unlocked
    ? Math.max(0, Math.min(60, Math.round(45 - (legal.level - 1) * 9 - legal.staff * 4 - adminLegalReduction)))
    : 0;

  const globalIncomeMult =
    sarprasMultiplier *
    hcgaMultiplier *
    rndProductIncomeMult *
    ecomIncomeMult *
    retailIncomeMult *
    marketingIncomeMult *
    itGlobalMult *
    legalGlobalMult;

  const globalClickMult =
    sarprasMultiplier * hcgaMultiplier * adminClickMult * rndProductClickMult * retailClickMult;

  return {
    totalGeneratorStaff,
    totalDivisionStaff,
    totalEmployees,
    sarprasCapacity,
    sarprasOverload,
    sarprasWarning,
    sarprasMultiplier,
    adminProjectDurationDays,
    adminClickMult,
    opexLeakageRate,
    fatLeakageReductionPct,
    rpPerDay,
    rndProductIncomeMult,
    rndProductClickMult,
    itToEcomSynergyMult,
    mktToEcomSynergyMult,
    ecomIncomeMult,
    hcgaSatisfaction,
    hcgaWarning,
    hcgaMultiplier,
    hcgaRecruitDiscount,
    sarprasToRetailSynergyMult,
    mktToRetailSynergyMult,
    retailIncomeMult,
    retailClickMult,
    marketingIncomeMult,
    marketingRepPerDay,
    itGlobalMult,
    itToRndSynergyMult,
    legalGlobalMult,
    legalToAdminSynergyMult,
    legalFineRiskPct,
    globalIncomeMult,
    globalClickMult,
  };
}

function getUpgradeMultiplierForTarget(state: GameState, target: 'click' | 'all' | GeneratorId): number {
  let mult = 1;
  for (const upg of UPGRADES) {
    if (state.purchasedUpgrades[upg.id] && upg.target === target) {
      mult *= upg.multiplier;
    }
  }
  return mult;
}

function getCategoryTierMultiplier(cat: BusinessCategory | null, def: GeneratorDef): number {
  if (!cat) {
    return 1;
  }
  if (def.tier === 'junior') {
    return cat.bonusPasif.juniorGenMult;
  }
  if (def.tier === 'mid') {
    return cat.bonusPasif.midGenMult;
  }
  return cat.bonusPasif.seniorGenMult;
}

export function getGeneratorUnitCps(state: GameState, genId: GeneratorId): Decimal {
  const def = GENERATOR_MAP[genId];
  const cat = getCategory(state);
  const catCpsMult = cat ? cat.bonusPasif.cpsMult : 1;
  const tierMult = getCategoryTierMultiplier(cat, def);
  const specificUpgMult = getUpgradeMultiplierForTarget(state, genId);
  const globalUpgMult = getUpgradeMultiplierForTarget(state, 'all');
  const repMult = getReputationMultiplier(state.reputation);
  const divMetrics = getDivisionMetrics(state);
  const hrMetrics = getGeneratorHrMetrics(state, genId);

  const unit = new Decimal(def.baseCps)
    .mul(catCpsMult)
    .mul(tierMult)
    .mul(specificUpgMult)
    .mul(globalUpgMult)
    .mul(repMult)
    .mul(divMetrics.globalIncomeMult)
    .mul(hrMetrics.unitProductivity)
    .mul(getMarketDemandMultiplier(state.inGameDays));

  return clampDecimal(unit);
}

export function getGeneratorTotalCps(state: GameState, genId: GeneratorId): Decimal {
  const hrMetrics = getGeneratorHrMetrics(state, genId);
  if (hrMetrics.owned === 0) {
    return ZERO;
  }
  // Effective headcount includes 5x output for Karyawan Bintang!
  return clampDecimal(getGeneratorUnitCps(state, genId).mul(hrMetrics.effectiveHeadcount));
}

export function getGeneratorProfitSummary(state: GameState, genId: GeneratorId): GeneratorProfitSummary {
  const grossPerDay = getGeneratorTotalCps(state, genId);
  const salaryPerDay = getGeneratorTotalSalaryPerDay(state, genId);
  const isLoss = salaryPerDay.gt(grossPerDay);
  const netAbsPerDay = isLoss
    ? clampDecimal(salaryPerDay.sub(grossPerDay))
    : clampDecimal(grossPerDay.sub(salaryPerDay));
  return { grossPerDay, salaryPerDay, netAbsPerDay, isLoss };
}

export function getTotalCps(state: GameState): Decimal {
  let total = ZERO;
  for (const def of GENERATORS) {
    total = total.add(getGeneratorTotalCps(state, def.id));
  }
  return clampDecimal(total);
}

export function getDivisionBaseOpexPerDay(state: GameState, divId: DivisionId): Decimal {
  const ds = state.divisions[divId];
  if (!ds.unlocked || ds.level <= 0) {
    return ZERO;
  }
  if (divId === 'sarpras') {
    // Tier 1 starter garage only charges utility once company hires staff or expands
    if (ds.level === 1 && ds.staff === 0 && getGeneratorStaffCount(state) === 0) {
      return ZERO;
    }
    const tierDef = getOfficeTierDef(ds.level);
    const extraTiers = Math.max(0, ds.level - OFFICE_TIERS.length);
    const rentCost = new Decimal(tierDef.dailyRentAndUtility).mul(Decimal.pow(3, extraTiers));
    const staffCost = rentCost.mul(0.18).mul(Math.max(0, ds.staff));
    return clampDecimal(rentCost.add(staffCost));
  }
  const def = DIVISION_MAP[divId];
  const levelCost = new Decimal(def.baseOpexPerDay).mul(Decimal.pow(1.45, Math.max(0, ds.level - 1)));
  const staffCost = new Decimal(def.baseOpexPerDay).mul(0.35).mul(Math.max(0, ds.staff));
  return clampDecimal(levelCost.add(staffCost));
}

export function getDivisionEffectiveOpexPerDay(state: GameState, divId: DivisionId): Decimal {
  const base = getDivisionBaseOpexPerDay(state, divId);
  if (base.lte(0)) {
    return ZERO;
  }
  const metrics = getDivisionMetrics(state);
  return clampDecimal(base.mul(1 + metrics.opexLeakageRate));
}

export function getTotalBaseOpexPerDay(state: GameState): Decimal {
  let total = ZERO;
  for (const def of DIVISIONS) {
    total = total.add(getDivisionBaseOpexPerDay(state, def.id));
  }
  return clampDecimal(total);
}

export function getTotalDailyOpex(state: GameState): Decimal {
  const baseDivOpex = getTotalBaseOpexPerDay(state);
  const metrics = getDivisionMetrics(state);
  const divWithLeakage = baseDivOpex.gt(0) ? baseDivOpex.mul(1 + metrics.opexLeakageRate) : ZERO;
  const hrDailyCost = getTotalHrDailyCost(state);
  return clampDecimal(divWithLeakage.add(hrDailyCost));
}

export function getIncomeStatement(state: GameState): IncomeStatement {
  const grossPerDay = getTotalCps(state);
  const baseOpexPerDay = getTotalBaseOpexPerDay(state);
  const salaryPerDay = getTotalGeneratorSalariesPerDay(state);
  const totalOpexPerDay = getTotalDailyOpex(state);
  const metrics = getDivisionMetrics(state);
  const leakagePerDay = baseOpexPerDay.gt(0) ? clampDecimal(baseOpexPerDay.mul(metrics.opexLeakageRate)) : ZERO;
  const isNetNegative = totalOpexPerDay.gt(grossPerDay);
  const netPerDay = isNetNegative
    ? clampDecimal(totalOpexPerDay.sub(grossPerDay))
    : clampDecimal(grossPerDay.sub(totalOpexPerDay));

  let marginPct = 0;
  if (grossPerDay.gt(0)) {
    const raw = grossPerDay.sub(totalOpexPerDay).div(grossPerDay).mul(100).toNumber();
    marginPct = Number.isFinite(raw) ? Math.max(-999, Math.min(100, Math.round(raw))) : 0;
  } else if (totalOpexPerDay.gt(0)) {
    marginPct = -100;
  }

  return {
    grossPerDay,
    baseOpexPerDay,
    salaryPerDay,
    leakagePerDay,
    totalOpexPerDay,
    netPerDay,
    isNetNegative,
    marginPct,
  };
}

export function getNetCpsClamped(state: GameState): Decimal {
  const gross = getTotalCps(state);
  const opex = getTotalDailyOpex(state);
  if (gross.lte(opex)) {
    return ZERO;
  }
  return clampDecimal(gross.sub(opex));
}

export function getDivisionUpgradeCost(state: GameState, divId: DivisionId): Decimal {
  const def = DIVISION_MAP[divId];
  const ds = state.divisions[divId];
  if (divId === 'sarpras') {
    const nextTier = Math.max(1, ds.level) + 1;
    if (nextTier <= OFFICE_TIERS.length) {
      return clampDecimal(new Decimal(OFFICE_TIERS[nextTier - 1]!.upgradeCost));
    }
    const extra = nextTier - OFFICE_TIERS.length;
    const lastCost = OFFICE_TIERS[OFFICE_TIERS.length - 1]!.upgradeCost;
    return clampDecimal(new Decimal(lastCost).mul(Decimal.pow(6, extra)).ceil());
  }
  const levelOffset = Math.max(0, ds.level - 1);
  return clampDecimal(new Decimal(def.baseUpgradeCost).mul(Decimal.pow(def.upgradeCostGrowth, levelOffset)).ceil());
}

export function getDivisionStaffCost(state: GameState, divId: DivisionId): Decimal {
  const def = DIVISION_MAP[divId];
  const ds = state.divisions[divId];
  const metrics = getDivisionMetrics(state);
  const cat = getCategory(state);
  const catCostMult = cat ? cat.bonusPasif.costMult : 1;
  return clampDecimal(
    new Decimal(def.baseStaffCost)
      .mul(catCostMult)
      .mul(metrics.hcgaRecruitDiscount)
      .mul(Decimal.pow(def.staffCostGrowth, Math.max(0, ds.staff)))
      .ceil(),
  );
}

export function upgradeDivision(state: GameState, divId: DivisionId): boolean {
  const ds = state.divisions[divId];
  if (!ds.unlocked) {
    return false;
  }
  const cost = getDivisionUpgradeCost(state, divId);
  if (!canAfford(state.money, cost)) {
    return false;
  }
  state.money = clampDecimal(state.money.sub(cost));
  ds.level = Math.max(1, ds.level) + 1;
  return true;
}

export function hireDivisionStaff(state: GameState, divId: DivisionId): boolean {
  const ds = state.divisions[divId];
  if (!ds.unlocked) {
    return false;
  }
  const cost = getDivisionStaffCost(state, divId);
  if (!canAfford(state.money, cost)) {
    return false;
  }
  state.money = clampDecimal(state.money.sub(cost));
  ds.staff = Math.max(0, ds.staff) + 1;
  return true;
}

export function unlockRndProduct(state: GameState, productId: string): RndProductDef | null {
  if (!state.divisions.rnd.unlocked) {
    return null;
  }
  const prod = RND_PRODUCTS.find((p) => p.id === productId);
  if (!prod || state.unlockedProducts[prod.id]) {
    return null;
  }
  if (state.researchPoints < prod.rpCost) {
    return null;
  }
  state.researchPoints = Math.max(0, state.researchPoints - prod.rpCost);
  state.unlockedProducts[prod.id] = true;
  return prod;
}

export function getBaseClickValue(state: GameState): Decimal {
  const cat = getCategory(state);
  const catClickMult = cat ? cat.bonusPasif.clickMult : 1;
  const clickUpgMult = getUpgradeMultiplierForTarget(state, 'click');
  const repMult = getReputationMultiplier(state.reputation);
  // Gentle click scaling: seed capital & emergency recovery, NOT a substitute for building the company!
  const levelScale = 1 + Math.max(0, state.companyLevel - 1) * 0.25;
  const divMetrics = getDivisionMetrics(state);

  const baseFromLevel = new Decimal(BASE_CLICK_EARNING)
    .mul(levelScale)
    .mul(clickUpgMult)
    .mul(catClickMult)
    .mul(repMult)
    .mul(divMetrics.globalClickMult);

  // Tiny 0.25% net CPS synergy so clicking stays relevant for recovery without overpowering staff
  const cpsSynergy = getNetCpsClamped(state).mul(0.0025).mul(catClickMult);
  const total = baseFromLevel.add(cpsSynergy);

  return Decimal.max(new Decimal(1), clampDecimal(total));
}

export function getGeneratorCost(state: GameState, genId: GeneratorId, qty: number): Decimal {
  const safeQty = Math.max(1, Math.floor(qty));
  const def = GENERATOR_MAP[genId];
  const owned = Math.max(0, state.generators[genId]);
  const cat = getCategory(state);
  const costMult = cat ? cat.bonusPasif.costMult : 1;
  const metrics = getDivisionMetrics(state);

  const firstUnitCost = new Decimal(def.baseCost)
    .mul(costMult)
    .mul(metrics.hcgaRecruitDiscount)
    .mul(GROWTH_DEC.pow(owned));

  if (safeQty === 1) {
    return clampDecimal(firstUnitCost.ceil());
  }

  const factor = GROWTH_DEC.pow(safeQty).sub(1).div(GROWTH_MINUS_ONE);
  return clampDecimal(firstUnitCost.mul(factor).ceil());
}

export function canAfford(money: Decimal, cost: Decimal): boolean {
  const safeMoney = clampDecimal(money);
  const safeCost = clampDecimal(cost);
  return safeMoney.gte(safeCost);
}

export interface BuyGeneratorResult {
  success: boolean;
  spent: Decimal;
  bought: number;
}

export function buyGenerator(state: GameState, genId: GeneratorId, qty: number): BuyGeneratorResult {
  const safeQty = Math.max(1, Math.floor(qty));
  if (!state.unlockedGenerators[genId]) {
    return { success: false, spent: ZERO, bought: 0 };
  }

  const cost = getGeneratorCost(state, genId, safeQty);
  if (!canAfford(state.money, cost)) {
    return { success: false, spent: ZERO, bought: 0 };
  }

  state.money = clampDecimal(state.money.sub(cost));
  state.generators[genId] = Math.max(0, state.generators[genId]) + safeQty;

  return { success: true, spent: cost, bought: safeQty };
}

export function isUpgradeUnlocked(state: GameState, upg: UpgradeDef): boolean {
  if (state.purchasedUpgrades[upg.id]) {
    return true;
  }
  if (upg.reqGeneratorId !== undefined && upg.reqGeneratorCount !== undefined) {
    if (state.generators[upg.reqGeneratorId] < upg.reqGeneratorCount) {
      return false;
    }
  }
  if (upg.reqTotalEarned !== undefined) {
    if (state.totalEarned.lt(upg.reqTotalEarned)) {
      return false;
    }
  }
  return true;
}

export function getUpgradeCost(upg: UpgradeDef): Decimal {
  return clampDecimal(new Decimal(upg.cost));
}

export function buyUpgrade(state: GameState, upgradeId: string): boolean {
  const upg = UPGRADES.find((u) => u.id === upgradeId);
  if (!upg || state.purchasedUpgrades[upg.id]) {
    return false;
  }
  if (!isUpgradeUnlocked(state, upg)) {
    return false;
  }
  const cost = getUpgradeCost(upg);
  if (!canAfford(state.money, cost)) {
    return false;
  }
  state.money = clampDecimal(state.money.sub(cost));
  state.purchasedUpgrades[upg.id] = true;
  return true;
}

export interface WorkClickResult {
  earned: Decimal;
  isCrit: boolean;
}

export function performWorkClick(state: GameState): WorkClickResult {
  const cat = getCategory(state);
  const base = getBaseClickValue(state);
  let isCrit = false;
  let earned = base;

  if (cat && cat.bonusPasif.critChance > 0 && Math.random() < cat.bonusPasif.critChance) {
    isCrit = true;
    earned = base.mul(cat.bonusPasif.critMult);
  }

  earned = clampDecimal(earned);
  state.money = clampDecimal(state.money.add(earned));
  state.totalEarned = clampDecimal(state.totalEarned.add(earned));
  state.totalClicks += 1;
  if (state.money.gt(0)) {
    state.isDeficit = false;
  }

  return { earned, isCrit };
}

export function getNextLevelThreshold(level: number): Decimal {
  const safeLevel = Math.max(1, Math.floor(level));
  if (safeLevel < COMPANY_LEVEL_THRESHOLDS.length) {
    return new Decimal(COMPANY_LEVEL_THRESHOLDS[safeLevel] ?? 20_000);
  }
  const last = COMPANY_LEVEL_THRESHOLDS[COMPANY_LEVEL_THRESHOLDS.length - 1] ?? 160_000_000_000;
  const extra = safeLevel - (COMPANY_LEVEL_THRESHOLDS.length - 1);
  return new Decimal(last).mul(Decimal.pow(10, extra));
}

export function getCompanyLevelForTotalEarned(totalEarned: Decimal): number {
  const safe = clampDecimal(totalEarned);
  let level = 1;
  for (let i = 1; i < COMPANY_LEVEL_THRESHOLDS.length; i += 1) {
    if (safe.gte(COMPANY_LEVEL_THRESHOLDS[i]!)) {
      level = i + 1;
    } else {
      return level;
    }
  }
  const last = COMPANY_LEVEL_THRESHOLDS[COMPANY_LEVEL_THRESHOLDS.length - 1]!;
  if (safe.gt(last)) {
    const extra = Math.floor(safe.div(last).log10());
    if (Number.isFinite(extra) && extra > 0) {
      level += extra;
    }
  }
  return level;
}

export function getLevelProgressRatio(state: GameState): number {
  const prevThreshold = state.companyLevel <= 1 ? ZERO : getNextLevelThreshold(state.companyLevel - 1);
  const nextThreshold = getNextLevelThreshold(state.companyLevel);
  const span = nextThreshold.sub(prevThreshold);
  if (span.lte(0)) {
    return 0;
  }
  const progress = state.totalEarned.sub(prevThreshold).div(span).toNumber();
  if (!Number.isFinite(progress) || Number.isNaN(progress)) {
    return 0;
  }
  return Math.max(0, Math.min(1, progress));
}

export interface ProgressUpdate {
  leveledUp: boolean;
  newLevel: number;
  newAchievements: AchievementDef[];
  unlockedNewGenerator: GeneratorDef | null;
  unlockedNewDivisions: DivisionDef[];
  adminProjectReward: Decimal | null;
  legalFinePaidAmount: Decimal | null;
  legalAuditPassed: boolean;
  hrResigned: Array<{ generatorId: GeneratorId; generatorName: string }>;
  hrStarsSpawned: Array<{ generatorId: GeneratorId; generatorName: string }>;
  hrEventTriggered: HrEventDef | null;
  unexpectedCostPaid: { label: string; amount: Decimal } | null;
}

function getAchievementCurrentValue(state: GameState, ach: AchievementDef): Decimal {
  switch (ach.kind) {
    case 'clicks':
      return new Decimal(state.totalClicks);
    case 'totalEarned':
      return clampDecimal(state.totalEarned);
    case 'totalStaff':
      return new Decimal(getTotalStaffCount(state));
    case 'companyLevel':
      return new Decimal(state.companyLevel);
    case 'upgrades':
      return new Decimal(getPurchasedUpgradeCount(state));
  }
}

export function getAchievementProgress(state: GameState, ach: AchievementDef): number {
  if (state.unlockedAchievements[ach.id]) {
    return 1;
  }
  const cur = getAchievementCurrentValue(state, ach);
  const ratio = cur.div(Math.max(1, ach.threshold)).toNumber();
  if (!Number.isFinite(ratio) || Number.isNaN(ratio)) {
    return 0;
  }
  return Math.max(0, Math.min(1, ratio));
}

export function updateUnlocksAndProgress(state: GameState): ProgressUpdate {
  const cat = getCategory(state);
  const repMult = cat ? cat.bonusPasif.repMult : 1;

  let unlockedNewGenerator: GeneratorDef | null = null;
  for (let i = 0; i < GENERATORS.length; i += 1) {
    const def = GENERATORS[i];
    if (!def) continue;
    if (state.unlockedGenerators[def.id]) {
      continue;
    }
    const singleCost = getGeneratorCost(state, def.id, 1);
    const prevDef = i > 0 ? GENERATORS[i - 1] : undefined;
    const ownsPrev = prevDef ? state.generators[prevDef.id] > 0 : false;
    const nearCost = state.money.gte(singleCost.mul(0.5));
    const reachedEarned = state.totalEarned.gte(def.unlockTotalEarned);

    if (state.generators[def.id] > 0 || nearCost || (reachedEarned && (i <= 1 || ownsPrev))) {
      state.unlockedGenerators[def.id] = true;
      if (!unlockedNewGenerator) {
        unlockedNewGenerator = def;
      }
    }
  }

  let leveledUp = false;
  const computedLevel = getCompanyLevelForTotalEarned(state.totalEarned);
  if (computedLevel > state.companyLevel) {
    const gainedLevels = computedLevel - state.companyLevel;
    state.companyLevel = computedLevel;
    state.reputation += Math.max(gainedLevels, Math.round(gainedLevels * 2 * repMult));
    leveledUp = true;
  }

  // Unlock divisions progressively based on Company Level
  const unlockedNewDivisions: DivisionDef[] = [];
  for (const divDef of DIVISIONS) {
    const ds = state.divisions[divDef.id];
    if (!ds.unlocked && state.companyLevel >= divDef.unlockLevel) {
      ds.unlocked = true;
      ds.level = Math.max(1, ds.level);
      unlockedNewDivisions.push(divDef);
    }
  }

  const newAchievements: AchievementDef[] = [];
  for (const ach of ACHIEVEMENTS) {
    if (state.unlockedAchievements[ach.id]) {
      continue;
    }
    const cur = getAchievementCurrentValue(state, ach);
    if (cur.gte(ach.threshold)) {
      state.unlockedAchievements[ach.id] = true;
      state.reputation += Math.max(1, Math.round(ach.repReward * repMult));
      newAchievements.push(ach);
    }
  }

  return {
    leveledUp,
    newLevel: state.companyLevel,
    newAchievements,
    unlockedNewGenerator,
    unlockedNewDivisions,
    adminProjectReward: null,
    legalFinePaidAmount: null,
    legalAuditPassed: false,
    hrResigned: [],
    hrStarsSpawned: [],
    hrEventTriggered: null,
    unexpectedCostPaid: null,
  };
}

export function getNextLockedGenerator(state: GameState): GeneratorDef | null {
  for (const def of GENERATORS) {
    if (!state.unlockedGenerators[def.id]) {
      return def;
    }
  }
  return null;
}

export function stepEconomy(state: GameState, dtSeconds: number): ProgressUpdate {
  const emptyResult: ProgressUpdate = {
    leveledUp: false,
    newLevel: state.companyLevel,
    newAchievements: [],
    unlockedNewGenerator: null,
    unlockedNewDivisions: [],
    adminProjectReward: null,
    legalFinePaidAmount: null,
    legalAuditPassed: false,
    hrResigned: [],
    hrStarsSpawned: [],
    hrEventTriggered: null,
    unexpectedCostPaid: null,
  };

  if (!state.started) {
    return emptyResult;
  }
  const safeDt = Number.isFinite(dtSeconds) && dtSeconds > 0 ? Math.min(dtSeconds, 5) : 0;
  if (safeDt <= 0) {
    return emptyResult;
  }

  // 1 second of active play = 1 in-game day
  state.inGameDays += safeDt;

  const grossCps = getTotalCps(state);
  const dailyOpex = getTotalDailyOpex(state);
  const metrics = getDivisionMetrics(state);
  const cat = getCategory(state);
  const repMult = cat ? cat.bonusPasif.repMult : 1;

  // Gross revenue & daily operating cost (NEVER negative — stops cleanly at Rp 0 with deficit flag!)
  const grossEarned = clampDecimal(grossCps.mul(safeDt));
  const opexDue = clampDecimal(dailyOpex.mul(safeDt));

  if (grossEarned.gt(0)) {
    state.totalEarned = clampDecimal(state.totalEarned.add(grossEarned));
  }

  const available = clampDecimal(state.money.add(grossEarned));
  if (opexDue.gt(0) && available.lt(opexDue)) {
    // Money stops strictly at 0, never negative, and activates Deficit status
    state.money = ZERO;
    state.isDeficit = true;
  } else {
    state.money = clampDecimal(available.sub(opexDue));
    if (dailyOpex.gt(grossCps) && state.money.eq(0) && state.inGameDays >= 3) {
      state.isDeficit = true;
    } else if (grossCps.gte(dailyOpex) || state.money.gt(0)) {
      state.isDeficit = false;
    }
  }

  // Administrasi: periodic project approval progress
  let adminProjectReward: Decimal | null = null;
  if (state.divisions.administrasi.unlocked) {
    const progressDelta = safeDt / Math.max(1, metrics.adminProjectDurationDays);
    state.adminProjectProgress += progressDelta;
    if (state.adminProjectProgress >= 1) {
      state.adminProjectProgress -= 1;
      state.adminProjectsCompleted += 1;
      const baseProjectVal = Decimal.max(new Decimal(250), grossCps.mul(12));
      const reward = clampDecimal(
        baseProjectVal
          .mul(1 + state.divisions.administrasi.level * 0.15)
          .mul(metrics.legalToAdminSynergyMult)
          .mul(metrics.hcgaMultiplier),
      );
      state.money = clampDecimal(state.money.add(reward));
      state.totalEarned = clampDecimal(state.totalEarned.add(reward));
      state.reputation += Math.max(1, Math.round(1 * repMult));
      if (state.money.gt(0)) {
        state.isDeficit = false;
      }
      adminProjectReward = reward;
    }
  }

  // R&D: accumulate Research Points (RP)
  if (state.divisions.rnd.unlocked && metrics.rpPerDay > 0) {
    state.researchPoints = Math.max(0, state.researchPoints + metrics.rpPerDay * safeDt);
  }

  // Marketing & Branding: passive Reputation generation
  if (state.divisions.marketing.unlocked && metrics.marketingRepPerDay > 0) {
    state.marketingRepProgress += metrics.marketingRepPerDay * repMult * safeDt;
    if (state.marketingRepProgress >= 1) {
      const gained = Math.floor(state.marketingRepProgress);
      state.marketingRepProgress -= gained;
      state.reputation += gained;
    }
  }

  // Legal & Kepatuhan: periodic compliance audit (high Legal drives fine risk to 0%)
  let legalFinePaidAmount: Decimal | null = null;
  let legalAuditPassed = false;
  if (state.divisions.legal.unlocked) {
    state.legalAuditTimerDays += safeDt;
    if (state.legalAuditTimerDays >= LEGAL_AUDIT_INTERVAL_DAYS) {
      state.legalAuditTimerDays -= LEGAL_AUDIT_INTERVAL_DAYS;
      if (metrics.legalFineRiskPct > 0 && Math.random() * 100 < metrics.legalFineRiskPct) {
        const fineTarget = clampDecimal(Decimal.max(new Decimal(1_000), grossCps.mul(6)));
        const actualPaid = Decimal.min(state.money, fineTarget);
        state.money = clampDecimal(state.money.sub(actualPaid));
        state.legalFinesPaid += 1;
        if (state.money.eq(0) && dailyOpex.gt(grossCps)) {
          state.isDeficit = true;
        }
        legalFinePaidAmount = actualPaid;
      } else {
        state.legalFinesAvoided += 1;
        legalAuditPassed = true;
      }
    }
  }

  // Periodic fair small unexpected operational cost (never causes permanent game over)
  let unexpectedCostPaid: { label: string; amount: Decimal } | null = null;
  if (state.companyLevel >= 2 && state.money.gt(600)) {
    state.unexpectedCostTimerDays += safeDt;
    if (state.unexpectedCostTimerDays >= UNEXPECTED_COST_INTERVAL_DAYS) {
      state.unexpectedCostTimerDays -= UNEXPECTED_COST_INTERVAL_DAYS;
      const labels = ['Perbaikan listrik', 'Servis perangkat', 'Tagihan air tambahan', 'Pemeliharaan jaringan'];
      const label = labels[Math.floor(state.inGameDays) % labels.length] ?? 'Biaya perawatan';
      const cost = clampDecimal(Decimal.min(state.money.mul(0.05), Decimal.max(new Decimal(120), dailyOpex.mul(2.5))).ceil());
      if (cost.gt(0) && state.money.gte(cost)) {
        state.money = clampDecimal(state.money.sub(cost));
        unexpectedCostPaid = { label, amount: cost };
      }
    }
  }

  // Stage 3: Centralized HR tick (moral drift, low-moral resign, high-moral star spawns, 90s HR events)
  const hrStep = stepHr(state, safeDt, {
    sarprasWarning: metrics.sarprasWarning,
    hcgaWarning: metrics.hcgaWarning,
  });

  const progress = updateUnlocksAndProgress(state);
  progress.adminProjectReward = adminProjectReward;
  progress.legalFinePaidAmount = legalFinePaidAmount;
  progress.legalAuditPassed = legalAuditPassed;
  progress.hrResigned = hrStep.resigned;
  progress.hrStarsSpawned = hrStep.starsSpawned;
  progress.hrEventTriggered = hrStep.newEventTriggered;
  progress.unexpectedCostPaid = unexpectedCostPaid;
  return progress;
}

export interface OfflineEarningsReport {
  cappedSeconds: number;
  wasCapped: boolean;
  earned: Decimal;
  cpsAtReturn: Decimal;
}

export function calculateOfflineEarnings(state: GameState, elapsedSeconds: number): OfflineEarningsReport {
  const safeElapsed = Number.isFinite(elapsedSeconds) && elapsedSeconds > 0 ? elapsedSeconds : 0;
  const wasCapped = safeElapsed > MAX_OFFLINE_SECONDS;
  const cappedSeconds = Math.min(safeElapsed, MAX_OFFLINE_SECONDS);
  const netCps = getNetCpsClamped(state);
  const cat = getCategory(state);
  const offlineMult = cat ? cat.bonusPasif.offlineMult : 1;

  const earned = clampDecimal(netCps.mul(cappedSeconds).mul(offlineMult));

  return {
    cappedSeconds,
    wasCapped,
    earned,
    cpsAtReturn: netCps,
  };
}

export function applyOfflineEarnings(state: GameState, report: OfflineEarningsReport): ProgressUpdate {
  if (report.earned.gt(0)) {
    state.money = clampDecimal(state.money.add(report.earned));
    state.totalEarned = clampDecimal(state.totalEarned.add(report.earned));
    state.isDeficit = false;
  }
  return updateUnlocksAndProgress(state);
}

export function formatNumberId(rawValue: Decimal, allowSmallDecimals = false): string {
  const value = clampDecimal(safeDecimal(rawValue, 0));

  if (value.eq(0)) {
    return '0';
  }

  if (value.lt(1000)) {
    const num = value.toNumber();
    if (!Number.isFinite(num) || Number.isNaN(num)) {
      return '0';
    }
    if (allowSmallDecimals && num < 100 && Math.abs(num - Math.round(num)) > 0.04) {
      return num.toFixed(1).replace('.', ',');
    }
    const rounded = Math.round(num);
    if (rounded >= 1000) {
      return '1,00 rb';
    }
    return String(rounded);
  }

  const exp = Math.floor(value.exponent);
  let tier = Math.floor(exp / 3);

  if (tier >= SUFFIXES_ID.length) {
    const mantissa = value.mantissa;
    const formattedMantissa = mantissa.toFixed(2).replace('.', ',');
    return `${formattedMantissa}e${exp}`;
  }

  const divisor = Decimal.pow(10, tier * 3);
  let scaled = value.div(divisor).toNumber();

  if (!Number.isFinite(scaled) || Number.isNaN(scaled)) {
    return '0';
  }

  let decimals = scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
  const factor = Math.pow(10, decimals);
  let roundedScaled = Math.round(scaled * factor) / factor;

  if (roundedScaled >= 1000) {
    tier += 1;
    scaled = roundedScaled / 1000;
    if (tier >= SUFFIXES_ID.length) {
      return `${scaled.toFixed(2).replace('.', ',')}e${tier * 3}`;
    }
    decimals = scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
    roundedScaled = Math.round(scaled * Math.pow(10, decimals)) / Math.pow(10, decimals);
  }

  const suffix = SUFFIXES_ID[tier] ?? '';
  const numStr = roundedScaled.toFixed(decimals).replace('.', ',');
  return suffix ? `${numStr} ${suffix}` : numStr;
}

export function formatRupiah(value: Decimal): string {
  return `Rp ${formatNumberId(value, false)}`;
}

export function formatCps(value: Decimal): string {
  return `Rp ${formatNumberId(value, true)}/dtk`;
}

export function formatOpexPerDay(value: Decimal): string {
  return `Rp ${formatNumberId(value, true)}/hari`;
}

export function formatInGameDate(inGameDays: number): string {
  const safeDays = Number.isFinite(inGameDays) && inGameDays >= 0 ? Math.floor(inGameDays) : 0;
  const date = new Date(Date.UTC(2026, 0, 1 + safeDays));
  const day = date.getUTCDate();
  const month = MONTH_NAMES_ID[date.getUTCMonth()] ?? 'Jan';
  const year = date.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

export function formatDurationId(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} jam`);
  if (minutes > 0) parts.push(`${minutes} menit`);
  if (hours === 0 && (secs > 0 || parts.length === 0)) parts.push(`${secs} detik`);
  return parts.join(' ');
}

export function getWealthTier(money: Decimal): number {
  const safe = clampDecimal(money);
  if (safe.lt(50)) return 0;
  const log = safe.log10();
  if (!Number.isFinite(log) || Number.isNaN(log)) return 0;
  return Math.max(1, Math.min(16, Math.floor((log - 1.5) * 1.15) + 1));
}
