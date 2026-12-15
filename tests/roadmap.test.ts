import { describe, it, expect } from "vitest";
import { Portfolio, Process, analysePortfolio } from "../src/portfolio";
import { assignWave, planRoadmap, HORIZON_MONTHS } from "../src/roadmap";

const feas = { standardisation: 3, dataQuality: 3, systems: 3, exceptions: 3, risk: 3 };
function proc(id: string, minutes: number, tasks: number, impl: number): Process {
  return {
    id, name: id, department: "X", description: "", tasksPerMonth: tasks, hourlyRate: 50,
    baseline: { kind: "single", minutes }, savingPct: 0.8, realisationPct: 0.5,
    costs: { implementationCost: impl, softwareCostYearly: 600, aiApiCostYearly: 300, maintenanceCostYearly: 100 },
    feasibility: { ...feas },
  };
}
// Same hand-checked portfolio as portfolio.test.ts:
// A implement (net 11,000/yr, impl 6,000) -> wave 1; C challenge (47,000, 30,000) -> wave 2;
// B possible (1,400, 20,000) -> backlog; D kill -> excluded.
const pf: Portfolio = {
  schemaVersion: 1, name: "T", horizonYears: 3, thresholds: { impact: null, effort: null },
  waveStarts: { wave1: 0, wave2: 3, backlog: 6 },
  processes: [proc("A", 30, 100, 6000), proc("B", 60, 10, 20000), proc("C", 30, 400, 30000), proc("D", 60, 5, 30000)],
};

describe("assignWave", () => {
  it("maps quadrants to waves", () => {
    expect(assignWave({ quadrant: "implement", standardiseFirst: false })).toBe("wave1");
    expect(assignWave({ quadrant: "challenge", standardiseFirst: false })).toBe("wave2");
    expect(assignWave({ quadrant: "possible", standardiseFirst: false })).toBe("backlog");
    expect(assignWave({ quadrant: "kill", standardiseFirst: false })).toBe("excluded");
  });
  it("moves Implement + standardise-first to wave 2", () => {
    expect(assignWave({ quadrant: "implement", standardiseFirst: true })).toBe("wave2");
  });
});

describe("planRoadmap", () => {
  const r = planRoadmap(analysePortfolio(pf).analyses, pf.waveStarts);
  const ids = (w: keyof typeof r.waves) => r.waves[w].map((a) => a.id);

  it("puts each process in the right wave", () => {
    expect(ids("wave1")).toEqual(["A"]);
    expect(ids("wave2")).toEqual(["C"]);
    expect(ids("backlog")).toEqual(["B"]);
    expect(ids("excluded")).toEqual(["D"]);
  });
  it("sums the yearly benefit per wave", () => {
    expect(r.waveBenefitPerYear.wave1).toBe(11000);
    expect(r.waveBenefitPerYear.wave2).toBe(47000);
    expect(r.waveBenefitPerYear.backlog).toBe(1400);
  });
  it("has one point per month from 0 to 36", () => {
    expect(r.cumulative).toHaveLength(HORIZON_MONTHS + 1);
    expect(r.cumulative[0]!.month).toBe(0);
    expect(r.cumulative[36]!.month).toBe(36);
  });
  it("pays implementation costs in the wave start month", () => {
    expect(r.cumulative[0]!.expected).toBe(-6000);                 // only A has started
    expect(r.cumulative[3]!.expected).toBeCloseTo(-6000 + 2750 - 30000, 6); // A earned 3 x 11,000/12; C starts
  });
  it("matches the hand calculation at 12 and 36 months", () => {
    // A: -6000 + 11000/12*m ; C: -30000 + 47000/12*(m-3) ; B: -20000 + 1400/12*(m-6)
    expect(r.totals[12].expected).toBeCloseTo(5000 + 5250 - 19300, 6);   // -9,050
    expect(r.totals[36].expected).toBeCloseTo(27000 + 99250 - 16500, 6); // 109,750
  });
  it("excluded (Kill) processes never contribute", () => {
    const withoutD = planRoadmap(analysePortfolio({ ...pf, processes: pf.processes.filter((p) => p.id !== "D") }).analyses, pf.waveStarts);
    // Removing D changes medians, so only compare when D is excluded in both runs: D must not be in any wave.
    expect(withoutD.waves.excluded.every((a) => a.id !== "D")).toBe(true);
    expect(r.waves.wave1.concat(r.waves.wave2, r.waves.backlog).some((a) => a.id === "D")).toBe(false);
  });
  it("conservative is below expected at 36 months", () => {
    expect(r.totals[36].conservative).toBeLessThan(r.totals[36].expected);
  });
  it("start months are editable", () => {
    const late = planRoadmap(analysePortfolio(pf).analyses, { wave1: 2, wave2: 3, backlog: 6 });
    expect(late.cumulative[0]!.expected).toBe(0);
    expect(late.cumulative[2]!.expected).toBeCloseTo(-6000, 6);
  });
  it("finds the break-even month of the expected cumulative benefit", () => {
    const m = r.breakEvenMonth!;
    expect(m).not.toBeNull();
    expect(r.cumulative[m]!.expected).toBeGreaterThanOrEqual(0);
    expect(r.cumulative[m - 1]!.expected).toBeLessThan(0);
  });
  it("returns null break-even when the investment is never recovered", () => {
    const poor = { ...pf, processes: [proc("Z", 60, 5, 30000), proc("Y", 60, 5, 1000)] };
    const x = planRoadmap(analysePortfolio({ ...poor, thresholds: { impact: 0, effort: 1 } }).analyses, pf.waveStarts);
    expect(x.breakEvenMonth).toBeNull();
  });
  it("handles an empty portfolio", () => {
    const e = planRoadmap([], pf.waveStarts);
    expect(e.totals[36]).toEqual({ conservative: 0, expected: 0 });
    expect(e.breakEvenMonth).toBe(0);
  });
});
