import Decimal from 'break_infinity.js';
import {
  COST_GROWTH,
  GENERATORS,
  GENERATOR_MAP,
  HR_EVENTS,
  HR_EVENT_COOLDOWN_SEC,
  HR_FACILITIES,
  HR_STAR_MULTIPLIER,
  HR_THR_COOLDOWN_DAYS,
  type GeneratorId,
  type HrEventChoiceDef,
  type HrEventDef,
  type HrFacilityId,
} from './data';
import type { IconName } from './icons';
import { safeDecimal, type GameState } from './state';

const ZERO = new Decimal(0);
const SALARY_STEP_GROWTH = 1.15;
const QUICK_HIRE_QTY = 3;
const QUICK_HIRE_PREMIUM = 1.45;

export interface HrFacilitiesSummary {
  dailyOpex: Decimal;
  moralTargetBonus: number;
  productivityBonus: number;
  resignReduction: number;
}

export interface GeneratorHrMetrics {
  id: GeneratorId;
  nama: string;
  ikon: IconName;
  owned: number;
  starCount: number;
  moral: number;
  trainingLevel: number;
  salaryLevel: number;
  moralMultiplier: number;
  trainingMultiplier: number;
  unitProductivity: number;
  effectiveHeadcount: number;
  unitSalaryPerDay: Decimal;
  totalSalaryPerDay: Decimal;
}

export interface HrTickContext {
  sarprasWarning: boolean;
  hcgaWarning: boolean;
  rng?: () => number;
}

export interface HrStepResult {
  resigned: Array<{ generatorId: GeneratorId; generatorName: string }>;
  starsSpawned: Array<{ generatorId: GeneratorId; generatorName: string }>;
  newEventTriggered: HrEventDef | null;
}

export interface HrEventChoiceResolution {
  success: boolean;
  message: string;
}

export function clampMoral(value: number): number {
  if (!Number.isFinite(value) || Number.isNaN(value)) {
    return 50;
  }
  return Math.max(0, Math.min(100, value));
}

function clampNonNegDecimal(d: Decimal): Decimal {
  if (
    !Number.isFinite(d.mantissa) ||
    !Number.isFinite(d.exponent) ||
    Number.isNaN(d.mantissa) ||
    Number.isNaN(d.exponent) ||
    d.exponent >= 1e12 ||
    d.lt(0)
  ) {
    return ZERO;
  }
  return d;
}

export function getMoralProductivityMultiplier(moral: number): number {
  const m = clampMoral(moral);
  if (m < 50) {
    // Moral 0 -> 0.25x (rugi setelah gaji!), Moral 50 -> 0.95x
    return 0.25 + (m / 50) * 0.7;
  }
  if (m < 75) {
    // Moral 50 -> 0.95x, Moral 75 -> 1.05x
    return 0.95 + ((m - 50) / 25) * 0.1;
  }
  // Moral 75 -> 1.05x, Moral 100 -> 1.40x (+40% output bonus!)
  return 1.05 + ((m - 75) / 25) * 0.35;
}

export function getTrainingMultiplier(trainingLevel: number): number {
  const safeLv = Number.isFinite(trainingLevel) && trainingLevel > 0 ? Math.floor(trainingLevel) : 0;
  return 1 + safeLv * 0.2;
}

export function getHrFacilitiesSummary(state: GameState): HrFacilitiesSummary {
  let dailyOpex = ZERO;
  let moralTargetBonus = 0;
  let productivityBonus = 0;
  let resignReduction = 0;

  for (const fac of HR_FACILITIES) {
    if (state.hrFacilities[fac.id]) {
      dailyOpex = dailyOpex.add(fac.dailyOpex);
      moralTargetBonus += fac.moralTargetBonus;
      productivityBonus += fac.productivityBonus;
      resignReduction += fac.resignReduction;
    }
  }

  return {
    dailyOpex: clampNonNegDecimal(dailyOpex),
    moralTargetBonus,
    productivityBonus,
    resignReduction: Math.min(0.8, resignReduction),
  };
}

export function getGeneratorUnitSalaryPerDay(state: GameState, genId: GeneratorId): Decimal {
  const def = GENERATOR_MAP[genId];
  const hr = state.hrByGenerator[genId];
  const salLv = Math.max(0, Math.floor(hr.salaryLevel));
  return clampNonNegDecimal(new Decimal(def.baseSalaryPerDay).mul(Decimal.pow(SALARY_STEP_GROWTH, salLv)));
}

export function getGeneratorTotalSalaryPerDay(state: GameState, genId: GeneratorId): Decimal {
  const owned = Math.max(0, Math.floor(state.generators[genId]));
  if (owned === 0) {
    return ZERO;
  }
  return clampNonNegDecimal(getGeneratorUnitSalaryPerDay(state, genId).mul(owned));
}

export function getTotalGeneratorSalariesPerDay(state: GameState): Decimal {
  let total = ZERO;
  for (const def of GENERATORS) {
    total = total.add(getGeneratorTotalSalaryPerDay(state, def.id));
  }
  return clampNonNegDecimal(total);
}

export function getTotalHrDailyCost(state: GameState): Decimal {
  const salaries = getTotalGeneratorSalariesPerDay(state);
  const facOpex = getHrFacilitiesSummary(state).dailyOpex;
  return clampNonNegDecimal(salaries.add(facOpex));
}

export function getGeneratorHrMetrics(state: GameState, genId: GeneratorId): GeneratorHrMetrics {
  const def = GENERATOR_MAP[genId];
  const hr = state.hrByGenerator[genId];
  const owned = Math.max(0, Math.floor(state.generators[genId]));
  const starCount = Math.min(owned, Math.max(0, Math.floor(hr.starCount)));
  const moral = clampMoral(hr.moral);
  const trainingLevel = Math.max(0, Math.floor(hr.trainingLevel));
  const salaryLevel = Math.max(0, Math.floor(hr.salaryLevel));

  const fac = getHrFacilitiesSummary(state);
  const moralMultiplier = getMoralProductivityMultiplier(moral);
  const trainingMultiplier = getTrainingMultiplier(trainingLevel);
  const unitProductivity = moralMultiplier * trainingMultiplier * (1 + fac.productivityBonus);
  // Mild diminishing returns per additional employee of the same role (forces balanced strategy!)
  const normalCount = Math.max(0, owned - starCount);
  const effectiveNormal = normalCount <= 1 ? normalCount : Math.pow(normalCount, 0.9);
  const effectiveHeadcount = effectiveNormal + starCount * HR_STAR_MULTIPLIER;

  const unitSalaryPerDay = getGeneratorUnitSalaryPerDay(state, genId);
  const totalSalaryPerDay = getGeneratorTotalSalaryPerDay(state, genId);

  return {
    id: genId,
    nama: def.nama,
    ikon: def.ikon,
    owned,
    starCount,
    moral,
    trainingLevel,
    salaryLevel,
    moralMultiplier,
    trainingMultiplier,
    unitProductivity,
    effectiveHeadcount,
    unitSalaryPerDay,
    totalSalaryPerDay,
  };
}

export function getAverageCompanyMoral(state: GameState): number {
  let weightedSum = 0;
  let totalOwned = 0;
  for (const def of GENERATORS) {
    const owned = Math.max(0, state.generators[def.id]);
    if (owned > 0) {
      weightedSum += clampMoral(state.hrByGenerator[def.id].moral) * owned;
      totalOwned += owned;
    }
  }
  if (totalOwned === 0) {
    return 72;
  }
  return Math.round(weightedSum / totalOwned);
}

export function getTotalStarEmployees(state: GameState): number {
  let total = 0;
  for (const def of GENERATORS) {
    const owned = Math.max(0, state.generators[def.id]);
    total += Math.min(owned, Math.max(0, Math.floor(state.hrByGenerator[def.id].starCount)));
  }
  return total;
}

export function getTargetMoralForGenerator(
  state: GameState,
  genId: GeneratorId,
  ctx: Pick<HrTickContext, 'sarprasWarning' | 'hcgaWarning'>,
): number {
  const hr = state.hrByGenerator[genId];
  const fac = getHrFacilitiesSummary(state);
  let target = 65 + hr.salaryLevel * 8 + fac.moralTargetBonus;
  if (ctx.sarprasWarning) target -= 22;
  if (ctx.hcgaWarning) target -= 18;
  if (state.isDeficit) target -= 25;
  return clampMoral(target);
}

// ==================== HCGA ACTIONS ====================

export function getTrainingCost(state: GameState, genId: GeneratorId): Decimal {
  const def = GENERATOR_MAP[genId];
  const hr = state.hrByGenerator[genId];
  const lv = Math.max(0, Math.floor(hr.trainingLevel));
  return clampNonNegDecimal(new Decimal(def.baseCost).mul(2.4).mul(Decimal.pow(1.9, lv)).ceil());
}

export function trainGenerator(state: GameState, genId: GeneratorId): boolean {
  if (!state.unlockedGenerators[genId]) return false;
  const cost = getTrainingCost(state, genId);
  if (safeDecimal(state.money).lt(cost)) return false;

  state.money = clampNonNegDecimal(state.money.sub(cost));
  const hr = state.hrByGenerator[genId];
  hr.trainingLevel = Math.max(0, Math.floor(hr.trainingLevel)) + 1;
  hr.moral = clampMoral(hr.moral + 4);
  return true;
}

export function getSalaryRaiseCost(state: GameState, genId: GeneratorId): Decimal {
  const def = GENERATOR_MAP[genId];
  const hr = state.hrByGenerator[genId];
  const lv = Math.max(0, Math.floor(hr.salaryLevel));
  const ownedFactor = Math.max(1, state.generators[genId]);
  return clampNonNegDecimal(
    new Decimal(def.baseSalaryPerDay).mul(12).mul(ownedFactor).mul(Decimal.pow(1.45, lv)).ceil(),
  );
}

export function raiseGeneratorSalary(state: GameState, genId: GeneratorId): boolean {
  if (!state.unlockedGenerators[genId]) return false;
  const cost = getSalaryRaiseCost(state, genId);
  if (safeDecimal(state.money).lt(cost)) return false;

  state.money = clampNonNegDecimal(state.money.sub(cost));
  const hr = state.hrByGenerator[genId];
  hr.salaryLevel = Math.max(0, Math.floor(hr.salaryLevel)) + 1;
  hr.moral = clampMoral(hr.moral + 22);
  return true;
}

export function getQuickHireQty(): number {
  return QUICK_HIRE_QTY;
}

export function getQuickHireCost(state: GameState, genId: GeneratorId): Decimal {
  const def = GENERATOR_MAP[genId];
  const owned = Math.max(0, state.generators[genId]);
  const r = new Decimal(COST_GROWTH);
  const firstCost = new Decimal(def.baseCost).mul(r.pow(owned));
  const bundle = firstCost.mul(r.pow(QUICK_HIRE_QTY).sub(1)).div(COST_GROWTH - 1);
  return clampNonNegDecimal(bundle.mul(QUICK_HIRE_PREMIUM).ceil());
}

export function performQuickHire(state: GameState, genId: GeneratorId): boolean {
  if (!state.unlockedGenerators[genId]) return false;
  const cost = getQuickHireCost(state, genId);
  if (safeDecimal(state.money).lt(cost)) return false;

  state.money = clampNonNegDecimal(state.money.sub(cost));
  state.generators[genId] = Math.max(0, state.generators[genId]) + QUICK_HIRE_QTY;
  state.hrByGenerator[genId].moral = clampMoral(state.hrByGenerator[genId].moral + 6);
  return true;
}

export function unlockHrFacility(state: GameState, facilityId: HrFacilityId): boolean {
  if (state.hrFacilities[facilityId]) return false;
  const def = HR_FACILITIES.find((f) => f.id === facilityId);
  if (!def) return false;
  const cost = new Decimal(def.unlockCost);
  if (safeDecimal(state.money).lt(cost)) return false;

  state.money = clampNonNegDecimal(state.money.sub(cost));
  state.hrFacilities[facilityId] = true;
  for (const gen of GENERATORS) {
    state.hrByGenerator[gen.id].moral = clampMoral(state.hrByGenerator[gen.id].moral + 10);
  }
  return true;
}

export function getThrCost(state: GameState): Decimal {
  const dailySal = getTotalGeneratorSalariesPerDay(state);
  return clampNonNegDecimal(Decimal.max(new Decimal(300), dailySal.mul(10)).ceil());
}

export function getThrDaysRemaining(state: GameState): number {
  const elapsed = state.inGameDays - state.hrThrLastPaidDay;
  return Math.max(0, Math.ceil(HR_THR_COOLDOWN_DAYS - elapsed));
}

export function canPayThr(state: GameState): boolean {
  if (getThrDaysRemaining(state) > 0) return false;
  return safeDecimal(state.money).gte(getThrCost(state));
}

export function paySeasonalThr(state: GameState): boolean {
  if (!canPayThr(state)) return false;
  const cost = getThrCost(state);
  state.money = clampNonNegDecimal(state.money.sub(cost));
  state.hrThrLastPaidDay = state.inGameDays;
  state.reputation += 3;
  for (const gen of GENERATORS) {
    state.hrByGenerator[gen.id].moral = clampMoral(state.hrByGenerator[gen.id].moral + 25);
  }
  return true;
}

// ==================== HR SIMULATION TICK (MORAL, RESIGN, STARS, EVENTS) ====================

export function stepHr(state: GameState, dtSeconds: number, ctx: HrTickContext): HrStepResult {
  const result: HrStepResult = {
    resigned: [],
    starsSpawned: [],
    newEventTriggered: null,
  };

  if (!state.started || !Number.isFinite(dtSeconds) || dtSeconds <= 0) {
    return result;
  }

  const rng = ctx.rng ?? Math.random;
  const fac = getHrFacilitiesSummary(state);
  const ownedGenIds: GeneratorId[] = [];

  for (const def of GENERATORS) {
    const owned = Math.max(0, Math.floor(state.generators[def.id]));
    const hr = state.hrByGenerator[def.id];
    // Strict anti-bug invariant: starCount never exceeds owned, moral always in [0, 100]
    hr.starCount = Math.min(owned, Math.max(0, Math.floor(hr.starCount)));
    hr.moral = clampMoral(hr.moral);

    if (owned <= 0) {
      continue;
    }
    ownedGenIds.push(def.id);

    // 1. Gentle moral drift toward equilibrium target
    const targetMoral = getTargetMoralForGenerator(state, def.id, ctx);
    const driftStep = 0.16 * dtSeconds;
    if (hr.moral < targetMoral) {
      hr.moral = clampMoral(Math.min(targetMoral, hr.moral + driftStep));
    } else if (hr.moral > targetMoral) {
      hr.moral = clampMoral(Math.max(targetMoral, hr.moral - driftStep));
    }

    // 2. Low Moral (< 35) -> random resignation (NEVER goes below 0!)
    if (hr.moral < 35 && state.generators[def.id] > 0) {
      const severity = (35 - hr.moral) / 35; // 0..1 (1.0 at moral 0)
      const resignRatePerSec = (0.008 + severity * 0.072) * (1 - fac.resignReduction);
      if (rng() < resignRatePerSec * dtSeconds) {
        const nextOwned = Math.max(0, state.generators[def.id] - 1);
        state.generators[def.id] = nextOwned;
        hr.starCount = Math.min(nextOwned, hr.starCount);
        state.hrTotalResigned += 1;
        result.resigned.push({ generatorId: def.id, generatorName: def.nama });
      }
    }

    // 3. High Moral (>= 80) -> chance to spawn Karyawan Bintang (5x productivity!)
    const currentOwned = state.generators[def.id];
    if (hr.moral >= 80 && currentOwned > hr.starCount) {
      const bonusFactor = (hr.moral - 75) / 25; // 0.2..1.0 (1.0 at moral 100)
      const starRatePerSec = 0.006 + bonusFactor * 0.039;
      if (rng() < starRatePerSec * dtSeconds) {
        hr.starCount = Math.min(currentOwned, hr.starCount + 1);
        state.hrTotalStarsSpawned += 1;
        result.starsSpawned.push({ generatorId: def.id, generatorName: def.nama });
      }
    }
  }

  // 4. Random Indonesian HR Events: strictly max 1 per 90 seconds, NEVER stacking!
  if (state.activeHrEvent === null && ownedGenIds.length > 0) {
    state.hrEventCooldownSec = Math.max(0, state.hrEventCooldownSec - dtSeconds);
    if (state.hrEventCooldownSec <= 0) {
      const evIdx = Math.floor(rng() * HR_EVENTS.length) % HR_EVENTS.length;
      const chosenEv = HR_EVENTS[evIdx];
      if (chosenEv) {
        const targetId = chosenEv.needsTargetGenerator
          ? (ownedGenIds[Math.floor(rng() * ownedGenIds.length) % ownedGenIds.length] ?? null)
          : null;
        state.activeHrEvent = {
          eventId: chosenEv.id,
          targetGeneratorId: targetId,
          postponed: false,
          triggeredAtDay: state.inGameDays,
        };
        state.hrEventCooldownSec = HR_EVENT_COOLDOWN_SEC;
        result.newEventTriggered = chosenEv;
      }
    }
  }

  return result;
}

// ==================== HR EVENT RESOLUTION ====================

export function getActiveHrEventDef(state: GameState): HrEventDef | null {
  if (!state.activeHrEvent) return null;
  return HR_EVENTS.find((e) => e.id === state.activeHrEvent?.eventId) ?? null;
}

export function getHrEventChoiceCost(state: GameState, choice: HrEventChoiceDef): Decimal {
  if (!choice.cashCostMultOfSalaryDays || choice.cashCostMultOfSalaryDays <= 0) {
    return ZERO;
  }
  const baseSalary = Decimal.max(new Decimal(15), getTotalGeneratorSalariesPerDay(state));
  return clampNonNegDecimal(baseSalary.mul(choice.cashCostMultOfSalaryDays).ceil());
}

export function postponeActiveHrEvent(state: GameState): void {
  if (state.activeHrEvent) {
    state.activeHrEvent.postponed = true;
  }
}

export function resumeActiveHrEvent(state: GameState): void {
  if (state.activeHrEvent) {
    state.activeHrEvent.postponed = false;
  }
}

export function resolveHrEventChoice(
  state: GameState,
  choiceId: string,
  grossCps: Decimal,
): HrEventChoiceResolution {
  const active = state.activeHrEvent;
  const def = getActiveHrEventDef(state);
  if (!active || !def) {
    return { success: false, message: 'Tidak ada event SDM aktif.' };
  }

  const choice = def.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return { success: false, message: 'Pilihan tidak valid.' };
  }

  const cost = getHrEventChoiceCost(state, choice);
  if (cost.gt(0) && safeDecimal(state.money).lt(cost)) {
    return { success: false, message: 'Kas perusahaan belum mencukupi untuk keputusan ini.' };
  }

  if (cost.gt(0)) {
    state.money = clampNonNegDecimal(state.money.sub(cost));
  }

  if (choice.cashRewardMultOfCps && choice.cashRewardMultOfCps > 0) {
    const reward = clampNonNegDecimal(Decimal.max(new Decimal(150), grossCps.mul(choice.cashRewardMultOfCps)));
    state.money = clampNonNegDecimal(state.money.add(reward));
    state.totalEarned = clampNonNegDecimal(state.totalEarned.add(reward));
  }

  if (choice.moralDeltaAll) {
    for (const gen of GENERATORS) {
      state.hrByGenerator[gen.id].moral = clampMoral(state.hrByGenerator[gen.id].moral + choice.moralDeltaAll);
    }
  }

  const targetId = active.targetGeneratorId;
  if (targetId) {
    const hr = state.hrByGenerator[targetId];
    if (choice.moralDeltaTarget) {
      hr.moral = clampMoral(hr.moral + choice.moralDeltaTarget);
    }
    if (choice.raiseTargetSalaryLevel) {
      hr.salaryLevel = Math.max(0, Math.floor(hr.salaryLevel)) + 1;
    }
    if (choice.trainTargetLevel) {
      hr.trainingLevel = Math.max(0, Math.floor(hr.trainingLevel)) + 1;
    }
    if (choice.spawnStarInTarget) {
      const owned = Math.max(0, state.generators[targetId]);
      if (owned > hr.starCount) {
        hr.starCount = Math.min(owned, hr.starCount + 1);
        state.hrTotalStarsSpawned += 1;
      }
    }
  }

  if (choice.repDelta) {
    state.reputation = Math.max(0, state.reputation + choice.repDelta);
  }

  // Clear active event and enforce minimum 90s cooldown before next event
  state.activeHrEvent = null;
  state.hrEventCooldownSec = Math.max(HR_EVENT_COOLDOWN_SEC, state.hrEventCooldownSec);

  const targetName = targetId ? GENERATOR_MAP[targetId].nama : 'tim';
  return {
    success: true,
    message: `Keputusan diterapkan: ${choice.label.replaceAll('{jabatan}', targetName)}`,
  };
}
