/**
 * Pure ROI calculation module. No DOM, no I/O: every function is deterministic
 * and unit-tested, so every number on screen can be explained and verified.
 */

export interface RoiInputs {
  /** Minutes spent on one occurrence of the task. */
  minutesPerTask: number;
  /** Number of occurrences per month. */
  tasksPerMonth: number;
  /** Fully loaded cost per hour (EUR). */
  hourlyRate: number;
  /** Share of the task time removed by automation, 0..1. */
  savingPct: number;
  /**
   * Share of the freed capacity that turns into real cash savings, 0..1.
   * Freed hours are only a cost saving if they lead to fewer hired hours,
   * avoided overtime or avoided hires; otherwise they are capacity gain.
   */
  realisationPct: number;
  /** One-off implementation cost (EUR). */
  implementationCost: number;
  /** Yearly software/licence cost (EUR). */
  softwareCostYearly: number;
  /** Yearly AI API usage cost (EUR). */
  aiApiCostYearly: number;
  /** Yearly maintenance cost (EUR). */
  maintenanceCostYearly: number;
  /** Evaluation horizon in years. */
  horizonYears: number;
}

export interface RoiResult {
  hoursPerYear: number;
  hoursSavedPerYear: number;
  /** Value of freed capacity at the hourly rate (not necessarily cash). */
  capacityGainPerYear: number;
  /** Part of the capacity gain that is realised as cash savings. */
  realisedSavingsPerYear: number;
  runningCostsPerYear: number;
  netBenefitPerYear: number;
  totalBenefit: number;
  totalCost: number;
  netResult: number;
  /** (benefit - cost) / cost over the horizon; null when cost is 0. */
  roi: number | null;
  /** Months until cumulative net benefit covers implementation; null if never. */
  paybackMonths: number | null;
  /** Saving % at which net result over the horizon is exactly 0; null if impossible. */
  breakEvenSavingPct: number | null;
}

const MONTHS = 12;

export function validateInputs(i: RoiInputs): string[] {
  const errors: string[] = [];
  const nonNeg: (keyof RoiInputs)[] = [
    "minutesPerTask", "tasksPerMonth", "hourlyRate", "implementationCost",
    "softwareCostYearly", "aiApiCostYearly", "maintenanceCostYearly",
  ];
  for (const k of nonNeg) {
    if (!Number.isFinite(i[k]) || i[k] < 0) errors.push(`${k} must be a number ≥ 0`);
  }
  for (const k of ["savingPct", "realisationPct"] as const) {
    if (!Number.isFinite(i[k]) || i[k] < 0 || i[k] > 1) errors.push(`${k} must be between 0 and 1`);
  }
  if (!Number.isFinite(i.horizonYears) || i.horizonYears <= 0) errors.push("horizonYears must be > 0");
  return errors;
}

export function calculateRoi(i: RoiInputs): RoiResult {
  const errors = validateInputs(i);
  if (errors.length) throw new Error(`Invalid inputs: ${errors.join("; ")}`);

  const hoursPerYear = (i.minutesPerTask / 60) * i.tasksPerMonth * MONTHS;
  const hoursSavedPerYear = hoursPerYear * i.savingPct;
  const capacityGainPerYear = hoursSavedPerYear * i.hourlyRate;
  const realisedSavingsPerYear = capacityGainPerYear * i.realisationPct;
  const runningCostsPerYear = i.softwareCostYearly + i.aiApiCostYearly + i.maintenanceCostYearly;
  const netBenefitPerYear = realisedSavingsPerYear - runningCostsPerYear;

  const totalBenefit = realisedSavingsPerYear * i.horizonYears;
  const totalCost = i.implementationCost + runningCostsPerYear * i.horizonYears;
  const netResult = totalBenefit - totalCost;
  const roi = totalCost > 0 ? netResult / totalCost : null;

  let paybackMonths: number | null = null;
  if (i.implementationCost === 0) paybackMonths = netBenefitPerYear >= 0 ? 0 : null;
  else if (netBenefitPerYear > 0) paybackMonths = (i.implementationCost / netBenefitPerYear) * MONTHS;

  // Realised savings needed per year so that netResult = 0.
  const neededPerYear = totalCost / i.horizonYears;
  const fullSavingValue = hoursPerYear * i.hourlyRate * i.realisationPct;
  let breakEvenSavingPct: number | null = null;
  if (fullSavingValue > 0) {
    const pct = neededPerYear / fullSavingValue;
    breakEvenSavingPct = pct <= 1 ? pct : null;
  }

  return {
    hoursPerYear, hoursSavedPerYear, capacityGainPerYear, realisedSavingsPerYear,
    runningCostsPerYear, netBenefitPerYear, totalBenefit, totalCost, netResult,
    roi, paybackMonths, breakEvenSavingPct,
  };
}

// ---------- Scenarios ----------

export type ScenarioName = "conservative" | "expected" | "optimistic";

/** Multipliers applied to the user's "expected" inputs. Documented in the UI. */
export const SCENARIO_FACTORS: Record<ScenarioName, { saving: number; realisation: number; implementation: number }> = {
  conservative: { saving: 0.7, realisation: 0.6, implementation: 1.3 },
  expected: { saving: 1, realisation: 1, implementation: 1 },
  optimistic: { saving: 1.15, realisation: 1.1, implementation: 0.9 },
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function applyScenario(i: RoiInputs, s: ScenarioName): RoiInputs {
  const f = SCENARIO_FACTORS[s];
  return {
    ...i,
    savingPct: clamp01(i.savingPct * f.saving),
    realisationPct: clamp01(i.realisationPct * f.realisation),
    implementationCost: i.implementationCost * f.implementation,
  };
}

export function calculateScenarios(i: RoiInputs): Record<ScenarioName, RoiResult> {
  return {
    conservative: calculateRoi(applyScenario(i, "conservative")),
    expected: calculateRoi(applyScenario(i, "expected")),
    optimistic: calculateRoi(applyScenario(i, "optimistic")),
  };
}

// ---------- Sensitivity (tornado) ----------

/**
 * Realistic uncertainty band per input, as multipliers on the user's estimate.
 * These are judgement calls, not measurements: effort estimates are usually
 * optimistic, volumes fluctuate, and costs tend to overrun rather than undershoot.
 * Documented in the UI so the reader can judge them.
 */
export const SENSITIVITY_RANGES: Record<SensitiveKey, { low: number; high: number; reason: string }> = {
  minutesPerTask: { low: 0.8, high: 1.3, reason: "task time is often measured roughly" },
  tasksPerMonth: { low: 0.7, high: 1.15, reason: "volumes fluctuate; growth is uncertain" },
  hourlyRate: { low: 0.9, high: 1.1, reason: "cost rates are fairly well known" },
  savingPct: { low: 0.8, high: 1.2, reason: "automation rarely removes 100% of the work" },
  realisationPct: { low: 0.4, high: 1.6, reason: "hardest to predict: depends on management decisions" },
  implementationCost: { low: 0.8, high: 1.8, reason: "projects tend to overrun" },
  softwareCostYearly: { low: 0.9, high: 1.4, reason: "licence prices change, extra seats" },
  aiApiCostYearly: { low: 0.5, high: 3, reason: "usage-based, easily 2-3x higher" },
  maintenanceCostYearly: { low: 0.7, high: 2, reason: "often underestimated" },
};

export type SensitiveKey =
  | "minutesPerTask" | "tasksPerMonth" | "hourlyRate" | "savingPct" | "realisationPct"
  | "implementationCost" | "softwareCostYearly" | "aiApiCostYearly" | "maintenanceCostYearly";

export interface SensitivityRow {
  key: SensitiveKey;
  /** Net result when the input is at its low end of the band. */
  atLow: number;
  /** Net result when the input is at its high end of the band. */
  atHigh: number;
  /** Worst and best net result of the two (a cost's high end is the worst case). */
  worst: number;
  best: number;
  /** best - worst, used for sorting. */
  swing: number;
}

/** Move each input across its realistic band, one at a time, and report the effect on net result (largest swing first). */
export function sensitivity(i: RoiInputs): SensitivityRow[] {
  const run = (k: SensitiveKey, factor: number) => {
    const v = i[k] * factor;
    const bounded = k === "savingPct" || k === "realisationPct" ? clamp01(v) : v;
    return calculateRoi({ ...i, [k]: bounded }).netResult;
  };
  return (Object.keys(SENSITIVITY_RANGES) as SensitiveKey[])
    .map((key) => {
      const r = SENSITIVITY_RANGES[key];
      const atLow = run(key, r.low);
      const atHigh = run(key, r.high);
      const worst = Math.min(atLow, atHigh);
      const best = Math.max(atLow, atHigh);
      return { key, atLow, atHigh, worst, best, swing: best - worst };
    })
    .sort((a, b) => b.swing - a.swing);
}
