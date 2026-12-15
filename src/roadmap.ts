/**
 * Roadmap: assigns processes to waves and computes the cumulative net benefit over time.
 * Pure functions, no DOM.
 */
import { ProcessAnalysis, Quadrant, WaveStarts } from "./portfolio";

export type Wave = "wave1" | "wave2" | "backlog" | "excluded";
export const WAVE_LABELS: Record<Wave, string> = {
  wave1: "Wave 1: quick wins",
  wave2: "Wave 2: projects",
  backlog: "Backlog",
  excluded: "Not recommended",
};
export const HORIZON_MONTHS = 36;

/**
 * Wave 1 = Implement without the standardise flag. Wave 2 = Challenge, plus Implement items that
 * must be standardised first (they move one wave later). Backlog = Possible. Excluded = Kill.
 */
export function assignWave(a: { quadrant: Quadrant; standardiseFirst: boolean }): Wave {
  switch (a.quadrant) {
    case "implement": return a.standardiseFirst ? "wave2" : "wave1";
    case "challenge": return "wave2";
    case "possible": return "backlog";
    case "kill": return "excluded";
  }
}

export interface CumulativePoint {
  month: number;
  conservative: number;
  expected: number;
}

export interface Roadmap {
  waves: Record<Wave, ProcessAnalysis[]>;
  /** Expected net benefit per year of each wave (sum over its processes). */
  waveBenefitPerYear: Record<Wave, number>;
  /** One point per month, 0..HORIZON_MONTHS. */
  cumulative: CumulativePoint[];
  /** Cumulative net benefit at 12, 24 and 36 months. */
  totals: Record<12 | 24 | 36, { conservative: number; expected: number }>;
  /** First month in which the expected cumulative benefit is back at or above zero after the investment; null if never. */
  breakEvenMonth: number | null;
}

/**
 * Cumulative net benefit per month: a process in a wave pays its implementation cost in the wave's
 * start month and earns its net monthly benefit (net benefit per year / 12) in every month after that.
 * Conservative uses each process's conservative analysis, expected the expected one.
 */
export function planRoadmap(analyses: ProcessAnalysis[], starts: WaveStarts): Roadmap {
  const waves: Record<Wave, ProcessAnalysis[]> = { wave1: [], wave2: [], backlog: [], excluded: [] };
  for (const a of analyses) waves[assignWave(a)].push(a);
  for (const w of Object.keys(waves) as Wave[]) waves[w].sort((x, y) => y.impact - x.impact);

  const startOf: Record<Exclude<Wave, "excluded">, number> = { wave1: starts.wave1, wave2: starts.wave2, backlog: starts.backlog };
  const active = (["wave1", "wave2", "backlog"] as const).flatMap((w) => waves[w].map((a) => ({ a, start: startOf[w] })));

  const cumulative: CumulativePoint[] = [];
  for (let month = 0; month <= HORIZON_MONTHS; month++) {
    let conservative = 0;
    let expected = 0;
    for (const { a, start } of active) {
      if (month < start) continue;
      const elapsed = month - start;
      expected += -a.inputs.implementationCost + (a.roi.netBenefitPerYear / 12) * elapsed;
      conservative += -a.conservativeInputs.implementationCost + (a.roiConservative.netBenefitPerYear / 12) * elapsed;
    }
    cumulative.push({ month, conservative, expected });
  }

  const sumBenefit = (w: Wave) => waves[w].reduce((s, a) => s + a.impact, 0);
  const at = (m: number) => cumulative[m]!;
  let lowest = 0;
  cumulative.forEach((p, i) => { if (p.expected < cumulative[lowest]!.expected) lowest = i; });
  let breakEvenMonth: number | null = null;
  for (let i = lowest; i < cumulative.length; i++) {
    if (cumulative[i]!.expected >= 0) { breakEvenMonth = i; break; }
  }

  return {
    waves,
    waveBenefitPerYear: { wave1: sumBenefit("wave1"), wave2: sumBenefit("wave2"), backlog: sumBenefit("backlog"), excluded: sumBenefit("excluded") },
    cumulative,
    totals: {
      12: { conservative: at(12).conservative, expected: at(12).expected },
      24: { conservative: at(24).conservative, expected: at(24).expected },
      36: { conservative: at(36).conservative, expected: at(36).expected },
    },
    breakEvenMonth,
  };
}
