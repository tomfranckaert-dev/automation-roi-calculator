/**
 * Portfolio model and scoring: impact, effort, PICK quadrant and "standardise first" flag.
 * Pure functions, no DOM. All thresholds are documented assumptions (see docs/architecture.md).
 */
import { Baseline, CV_THRESHOLD, baselineCv, reliability, scenarioMinutes, sourceLabel, Reliability } from "./baseline";
import { RoiInputs, RoiResult, applyScenario, calculateRoi } from "./roi";

/** Feasibility scores run from 1 to 5, where 5 is the most favourable (easiest to automate). */
export interface Feasibility {
  /** null = use the suggestion derived from the measured spread (CV). */
  standardisation: number | null;
  dataQuality: number;
  systems: number;
  exceptions: number;
  risk: number;
}

export interface Costs {
  implementationCost: number;
  softwareCostYearly: number;
  aiApiCostYearly: number;
  maintenanceCostYearly: number;
}

export interface Process {
  id: string;
  name: string;
  department: string;
  description: string;
  tasksPerMonth: number;
  hourlyRate: number;
  baseline: Baseline;
  savingPct: number;
  realisationPct: number;
  costs: Costs;
  feasibility: Feasibility;
}

export interface Thresholds {
  /** null = portfolio median. */
  impact: number | null;
  effort: number | null;
}

export interface WaveStarts {
  wave1: number;
  wave2: number;
  backlog: number;
}

export interface Portfolio {
  schemaVersion: 1;
  name: string;
  horizonYears: number;
  thresholds: Thresholds;
  waveStarts: WaveStarts;
  processes: Process[];
}

export const DEFAULT_WAVE_STARTS: WaveStarts = { wave1: 0, wave2: 3, backlog: 6 };
export const FEASIBILITY_KEYS = ["standardisation", "dataQuality", "systems", "exceptions", "risk"] as const;

export type Quadrant = "implement" | "challenge" | "possible" | "kill";

// ---------- Feasibility helpers ----------

/**
 * Standardisation score suggested from the coefficient of variation:
 * ≤0.10 → 5, ≤0.20 → 4, ≤0.30 → 3, ≤0.50 → 2, above → 1; unknown spread → 3.
 * Anything above CV 0.30 therefore scores 2 or lower, which triggers "standardise first".
 */
export function suggestStandardisation(cv: number | null): number {
  if (cv === null) return 3;
  if (cv <= 0.1) return 5;
  if (cv <= 0.2) return 4;
  if (cv <= CV_THRESHOLD) return 3;
  if (cv <= 0.5) return 2;
  return 1;
}

export function effectiveStandardisation(p: Process): number {
  return p.feasibility.standardisation ?? suggestStandardisation(baselineCv(p.baseline));
}

/** True when the process should be improved before it is automated. */
export function standardiseFirst(p: Process): boolean {
  const cv = baselineCv(p.baseline);
  return (cv !== null && cv > CV_THRESHOLD) || effectiveStandardisation(p) <= 2;
}

/** Complexity 0 (easy) to 1 (hard): (5 − mean of the five feasibility scores) / 4. */
export function complexity(p: Process): number {
  const f = p.feasibility;
  const scores = [effectiveStandardisation(p), f.dataQuality, f.systems, f.exceptions, f.risk];
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  return (5 - mean) / 4;
}

// ---------- Impact, effort, quadrant ----------

export function roiInputs(p: Process, horizonYears: number, scenario: "expected" | "conservative"): RoiInputs {
  const minutes = scenarioMinutes(p.baseline);
  const base: RoiInputs = {
    minutesPerTask: scenario === "expected" ? minutes.expected : minutes.conservative,
    tasksPerMonth: p.tasksPerMonth,
    hourlyRate: p.hourlyRate,
    savingPct: p.savingPct,
    realisationPct: p.realisationPct,
    ...p.costs,
    horizonYears,
  };
  // Conservative = lower-quartile (or minimum) minutes plus the conservative scenario factors from roi.ts.
  return scenario === "conservative" ? applyScenario(base, "conservative") : base;
}

export function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** High impact when impact ≥ threshold; low effort when effort ≤ threshold (ties favour the process). */
export function quadrantOf(impact: number, effort: number, impactThreshold: number, effortThreshold: number): Quadrant {
  const high = impact >= impactThreshold;
  const low = effort <= effortThreshold;
  if (high && low) return "implement";
  if (high) return "challenge";
  if (low) return "possible";
  return "kill";
}

export interface ProcessAnalysis {
  id: string;
  name: string;
  department: string;
  inputs: RoiInputs;
  conservativeInputs: RoiInputs;
  roi: RoiResult;
  roiConservative: RoiResult;
  /** Expected net benefit per year (realisable savings minus running costs). */
  impact: number;
  /** 0 (low) to 1 (high): 0.5 × normalised implementation cost + 0.5 × complexity. */
  effort: number;
  complexity: number;
  cv: number | null;
  quadrant: Quadrant;
  standardiseFirst: boolean;
  source: string;
  reliability: Reliability;
  /** Set when the inputs were invalid; the process is then scored with zero benefit. */
  error?: string;
}

export interface PortfolioAnalysis {
  analyses: ProcessAnalysis[];
  thresholds: { impact: number; effort: number; impactCustom: boolean; effortCustom: boolean };
}

const ZERO_ROI: RoiResult = {
  hoursPerYear: 0, hoursSavedPerYear: 0, capacityGainPerYear: 0, realisedSavingsPerYear: 0, runningCostsPerYear: 0,
  netBenefitPerYear: 0, totalBenefit: 0, totalCost: 0, netResult: 0, roi: null, paybackMonths: null, breakEvenSavingPct: null,
};

export function analysePortfolio(pf: Portfolio): PortfolioAnalysis {
  const maxImpl = Math.max(0, ...pf.processes.map((p) => p.costs.implementationCost));
  const partial = pf.processes.map((p) => {
    const inputs = roiInputs(p, pf.horizonYears, "expected");
    const conservativeInputs = roiInputs(p, pf.horizonYears, "conservative");
    let roi = ZERO_ROI;
    let roiConservative = ZERO_ROI;
    let error: string | undefined;
    try {
      roi = calculateRoi(inputs);
      roiConservative = calculateRoi(conservativeInputs);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    const costNorm = maxImpl > 0 ? p.costs.implementationCost / maxImpl : 0;
    const cx = complexity(p);
    return {
      id: p.id, name: p.name, department: p.department, inputs, conservativeInputs, roi, roiConservative,
      impact: roi.netBenefitPerYear, effort: 0.5 * costNorm + 0.5 * cx, complexity: cx,
      cv: baselineCv(p.baseline), standardiseFirst: standardiseFirst(p),
      source: sourceLabel(p.baseline), reliability: reliability(p.baseline), error,
    };
  });
  const impactThr = pf.thresholds.impact ?? median(partial.map((a) => a.impact));
  const effortThr = pf.thresholds.effort ?? median(partial.map((a) => a.effort));
  const analyses: ProcessAnalysis[] = partial.map((a) => ({ ...a, quadrant: quadrantOf(a.impact, a.effort, impactThr, effortThr) }));
  return {
    analyses,
    thresholds: { impact: impactThr, effort: effortThr, impactCustom: pf.thresholds.impact !== null, effortCustom: pf.thresholds.effort !== null },
  };
}
