import { describe, it, expect } from "vitest";
import {
  Portfolio, Process, analysePortfolio, complexity, effectiveStandardisation, median, quadrantOf,
  standardiseFirst, suggestStandardisation, roiInputs,
} from "../src/portfolio";
import { calculateRoi } from "../src/roi";

const feas = { standardisation: 3, dataQuality: 3, systems: 3, exceptions: 3, risk: 3 };
function proc(id: string, minutes: number, tasks: number, impl: number): Process {
  return {
    id, name: id, department: "X", description: "",
    tasksPerMonth: tasks, hourlyRate: 50, baseline: { kind: "single", minutes },
    savingPct: 0.8, realisationPct: 0.5,
    costs: { implementationCost: impl, softwareCostYearly: 600, aiApiCostYearly: 300, maintenanceCostYearly: 100 },
    feasibility: { ...feas },
  };
}
// Hand-checked: running costs 1000/yr, saving 80%, realisation 50%, 50 EUR/h.
// A: 30 min x 100/month  -> 600 h/yr -> 480 h saved -> 24,000 -> 12,000 realised -> 11,000 net
// B: 60 min x 10/month   -> 120 h/yr ->  96 h saved ->  4,800 ->  2,400 realised ->  1,400 net
// C: 30 min x 400/month  -> 2,400 h/yr -> 1,920 h -> 96,000 -> 48,000 realised -> 47,000 net
// D: 60 min x 5/month    -> 60 h/yr -> 48 h -> 2,400 -> 1,200 realised -> 200 net
const pf: Portfolio = {
  schemaVersion: 1, name: "T", horizonYears: 3, thresholds: { impact: null, effort: null },
  waveStarts: { wave1: 0, wave2: 3, backlog: 6 },
  processes: [proc("A", 30, 100, 6000), proc("B", 60, 10, 20000), proc("C", 30, 400, 30000), proc("D", 60, 5, 30000)],
};

describe("standardisation", () => {
  it("is suggested from the CV with fixed breakpoints", () => {
    expect(suggestStandardisation(null)).toBe(3);
    expect(suggestStandardisation(0.1)).toBe(5);
    expect(suggestStandardisation(0.2)).toBe(4);
    expect(suggestStandardisation(0.3)).toBe(3);
    expect(suggestStandardisation(0.31)).toBe(2);
    expect(suggestStandardisation(0.5)).toBe(2);
    expect(suggestStandardisation(0.51)).toBe(1);
  });
  it("uses the suggestion unless overridden", () => {
    const p = proc("P", 10, 1, 0);
    p.baseline = { kind: "range", min: 2, likely: 5, max: 14 }; // CV 1/3 -> suggestion 2
    p.feasibility.standardisation = null;
    expect(effectiveStandardisation(p)).toBe(2);
    p.feasibility.standardisation = 5;
    expect(effectiveStandardisation(p)).toBe(5);
  });
});

describe("standardise-first flag", () => {
  it("is set when CV > 0.30, even with a manual score of 5", () => {
    const p = proc("P", 10, 1, 0);
    p.baseline = { kind: "measured", values: [2, 4, 6, 8, 10], reincluded: [] }; // CV 0.53
    p.feasibility.standardisation = 5;
    expect(standardiseFirst(p)).toBe(true);
  });
  it("is set when the standardisation score is 2 or lower", () => {
    const p = proc("P", 10, 1, 0);
    p.feasibility.standardisation = 2;
    expect(standardiseFirst(p)).toBe(true);
    p.feasibility.standardisation = 3;
    expect(standardiseFirst(p)).toBe(false);
  });
  it("is not set for a single estimate without a score", () => {
    const p = proc("P", 10, 1, 0);
    p.feasibility.standardisation = null;
    expect(standardiseFirst(p)).toBe(false);
  });
});

describe("complexity", () => {
  it("maps the mean score to 0 (all 5) .. 1 (all 1)", () => {
    const p = proc("P", 10, 1, 0);
    p.feasibility = { standardisation: 5, dataQuality: 5, systems: 5, exceptions: 5, risk: 5 };
    expect(complexity(p)).toBe(0);
    p.feasibility = { standardisation: 1, dataQuality: 1, systems: 1, exceptions: 1, risk: 1 };
    expect(complexity(p)).toBe(1);
    p.feasibility = { standardisation: 3, dataQuality: 3, systems: 3, exceptions: 3, risk: 3 };
    expect(complexity(p)).toBe(0.5);
  });
});

describe("analysePortfolio", () => {
  const a = analysePortfolio(pf);
  const by = (id: string) => a.analyses.find((x) => x.id === id)!;
  it("impact is the expected net benefit per year from the ROI model", () => {
    expect(by("A").impact).toBe(11000);
    expect(by("B").impact).toBe(1400);
    expect(by("C").impact).toBe(47000);
    expect(by("D").impact).toBe(200);
    expect(by("A").impact).toBe(calculateRoi(by("A").inputs).netBenefitPerYear);
  });
  it("effort = 0.5 x implementation cost / max cost + 0.5 x complexity (0.5)", () => {
    expect(by("A").effort).toBeCloseTo(0.5 * (6000 / 30000) + 0.25, 10); // 0.35
    expect(by("B").effort).toBeCloseTo(0.5 * (20000 / 30000) + 0.25, 10); // 0.5833
    expect(by("C").effort).toBeCloseTo(0.75, 10);
    expect(by("D").effort).toBeCloseTo(0.75, 10);
  });
  it("default thresholds are the portfolio medians", () => {
    expect(a.thresholds.impact).toBe(6200);              // (1,400 + 11,000) / 2
    expect(a.thresholds.effort).toBeCloseTo(2 / 3, 10);  // (0.5833 + 0.75) / 2
    expect(a.thresholds.impactCustom).toBe(false);
  });
  it("places the four processes in the four quadrants", () => {
    expect(by("A").quadrant).toBe("implement");
    expect(by("B").quadrant).toBe("possible");
    expect(by("C").quadrant).toBe("challenge");
    expect(by("D").quadrant).toBe("kill");
  });
  it("custom thresholds override the medians", () => {
    const x = analysePortfolio({ ...pf, thresholds: { impact: 500, effort: 0.8 } });
    expect(x.thresholds.impactCustom).toBe(true);
    expect(x.analyses.find((p) => p.id === "B")!.quadrant).toBe("implement");
    expect(x.analyses.find((p) => p.id === "D")!.quadrant).toBe("possible");
  });
  it("conservative result is lower than expected", () => {
    expect(by("A").roiConservative.netBenefitPerYear).toBeLessThan(by("A").roi.netBenefitPerYear);
  });
  it("scores invalid processes with zero benefit instead of throwing", () => {
    const bad = proc("BAD", 10, 5, 0);
    bad.savingPct = 2;
    const x = analysePortfolio({ ...pf, processes: [bad] });
    expect(x.analyses[0]!.error).toMatch(/savingPct/);
    expect(x.analyses[0]!.impact).toBe(0);
  });
  it("handles an empty portfolio", () => {
    expect(analysePortfolio({ ...pf, processes: [] }).analyses).toEqual([]);
  });
});

describe("helpers", () => {
  it("median of odd and even lists", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBe(0);
  });
  it("quadrantOf: ties favour the process", () => {
    expect(quadrantOf(10, 0.5, 10, 0.5)).toBe("implement");
    expect(quadrantOf(9.99, 0.51, 10, 0.5)).toBe("kill");
  });
  it("roiInputs uses the median minutes for expected and Q1 plus scenario factors for conservative", () => {
    const p = proc("P", 10, 100, 1000);
    p.baseline = { kind: "measured", values: [4, 5, 5, 6, 6, 7, 7, 8, 9, 30], reincluded: [] };
    expect(roiInputs(p, 3, "expected").minutesPerTask).toBe(6.5);
    const c = roiInputs(p, 3, "conservative");
    expect(c.minutesPerTask).toBe(5.25);
    expect(c.savingPct).toBeCloseTo(0.8 * 0.7, 10);
    expect(c.implementationCost).toBeCloseTo(1300, 10);
  });
});
