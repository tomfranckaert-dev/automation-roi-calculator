import { describe, it, expect } from "vitest";
import { RoiInputs, SENSITIVITY_RANGES, calculateRoi, calculateScenarios, applyScenario, sensitivity, validateInputs } from "../src/roi";
import { toMarkdown } from "../src/markdown";

// Round numbers so expected values can be verified by hand.
const base: RoiInputs = {
  minutesPerTask: 30, tasksPerMonth: 100, hourlyRate: 50, savingPct: 0.8, realisationPct: 0.5,
  implementationCost: 6000, softwareCostYearly: 600, aiApiCostYearly: 300, maintenanceCostYearly: 100, horizonYears: 3,
};

describe("calculateRoi", () => {
  const r = calculateRoi(base);
  it("computes hours", () => {
    expect(r.hoursPerYear).toBe(600);       // 30 min = 0.5 h; 0.5 * 100 * 12
    expect(r.hoursSavedPerYear).toBe(480);  // 600 * 0.8
  });
  it("separates capacity gain from realised savings", () => {
    expect(r.capacityGainPerYear).toBe(24000);     // 480 * 50
    expect(r.realisedSavingsPerYear).toBe(12000);  // * 0.5
  });
  it("subtracts running costs", () => {
    expect(r.runningCostsPerYear).toBe(1000);
    expect(r.netBenefitPerYear).toBe(11000);
  });
  it("computes totals and ROI over horizon", () => {
    expect(r.totalBenefit).toBe(36000);
    expect(r.totalCost).toBe(9000);  // 6000 + 3*1000
    expect(r.netResult).toBe(27000);
    expect(r.roi).toBe(3);
  });
  it("computes payback in months", () => {
    expect(r.paybackMonths).toBeCloseTo((6000 / 11000) * 12, 10);
  });
  it("computes break-even saving %", () => {
    // needed per year = 9000/3 = 3000; full value = 600*50*0.5 = 15000 -> 20%
    expect(r.breakEvenSavingPct).toBeCloseTo(0.2, 10);
    // at the break-even percentage the net result is zero
    const be = calculateRoi({ ...base, savingPct: r.breakEvenSavingPct! });
    expect(be.netResult).toBeCloseTo(0, 6);
  });
  it("returns null payback when benefit does not cover running costs", () => {
    const x = calculateRoi({ ...base, realisationPct: 0.02 });
    expect(x.netBenefitPerYear).toBeLessThan(0);
    expect(x.paybackMonths).toBeNull();
    expect(x.roi).toBeLessThan(0);
  });
  it("handles zero cost without dividing by zero", () => {
    const x = calculateRoi({ ...base, implementationCost: 0, softwareCostYearly: 0, aiApiCostYearly: 0, maintenanceCostYearly: 0 });
    expect(x.roi).toBeNull();
    expect(x.paybackMonths).toBe(0);
    expect(x.breakEvenSavingPct).toBe(0);
  });
  it("returns null break-even when it is unreachable (>100%)", () => {
    const x = calculateRoi({ ...base, implementationCost: 1_000_000 });
    expect(x.breakEvenSavingPct).toBeNull();
  });
  it("realisation 0 means no savings", () => {
    const x = calculateRoi({ ...base, realisationPct: 0 });
    expect(x.realisedSavingsPerYear).toBe(0);
    expect(x.breakEvenSavingPct).toBeNull();
  });
  it("rejects invalid input", () => {
    expect(() => calculateRoi({ ...base, savingPct: 1.5 })).toThrow(/savingPct/);
    expect(() => calculateRoi({ ...base, hourlyRate: -1 })).toThrow(/hourlyRate/);
    expect(() => calculateRoi({ ...base, horizonYears: 0 })).toThrow(/horizonYears/);
    expect(validateInputs({ ...base, tasksPerMonth: NaN })).toHaveLength(1);
  });
});

describe("scenarios", () => {
  it("expected scenario equals base case", () => {
    expect(calculateScenarios(base).expected).toEqual(calculateRoi(base));
  });
  it("orders conservative < expected < optimistic on net result", () => {
    const s = calculateScenarios(base);
    expect(s.conservative.netResult).toBeLessThan(s.expected.netResult);
    expect(s.expected.netResult).toBeLessThan(s.optimistic.netResult);
  });
  it("clamps percentages to 1", () => {
    const x = applyScenario({ ...base, savingPct: 0.95, realisationPct: 0.95 }, "optimistic");
    expect(x.savingPct).toBe(1);
    expect(x.realisationPct).toBe(1);
  });
});

describe("sensitivity", () => {
  const rows = sensitivity(base);
  const base0 = calculateRoi(base).netResult;
  it("covers every input with a defined band", () => {
    expect(rows).toHaveLength(Object.keys(SENSITIVITY_RANGES).length);
  });
  it("is sorted by swing, largest first", () => {
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1]!.swing).toBeGreaterThanOrEqual(rows[i]!.swing);
  });
  it("bars differ: realistic bands produce distinct swings", () => {
    const swings = new Set(rows.map((r) => Math.round(r.swing)));
    expect(swings.size).toBe(rows.length);
  });
  it("is consistent with hand calculation for realisation (0.4x .. 1.6x)", () => {
    const row = rows.find((r) => r.key === "realisationPct")!;
    // realisation 0.5 -> 0.2 and 0.8; net = 24000*r*3 - 9000
    expect(row.atLow).toBeCloseTo(24000 * 0.2 * 3 - 9000, 6);
    expect(row.atHigh).toBeCloseTo(24000 * 0.8 * 3 - 9000, 6);
  });
  it("worst <= base <= best for every input", () => {
    for (const r of rows) {
      expect(r.worst).toBeLessThanOrEqual(base0 + 1e-9);
      expect(r.best).toBeGreaterThanOrEqual(base0 - 1e-9);
    }
  });
  it("higher costs are the worst case, higher benefits the best case", () => {
    const impl = rows.find((r) => r.key === "implementationCost")!;
    const rate = rows.find((r) => r.key === "hourlyRate")!;
    expect(impl.worst).toBe(impl.atHigh);
    expect(rate.best).toBe(rate.atHigh);
  });
  it("clamps percentage inputs at 100%", () => {
    const row = sensitivity({ ...base, savingPct: 0.95 }).find((r) => r.key === "savingPct")!;
    expect(row.atHigh).toBeCloseTo(calculateRoi({ ...base, savingPct: 1 }).netResult, 6);
  });
});

describe("markdown export", () => {
  it("contains assumptions, scenarios and the capacity-vs-cash note", () => {
    const md = toMarkdown(base, calculateRoi(base));
    expect(md).toContain("## Assumptions");
    expect(md).toContain("| conservative |");
    expect(md).toContain("Capacity gain is not the same as cash savings");
  });
});
