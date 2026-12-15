import { describe, it, expect } from "vitest";
import { DEFINITIONS, KPI_SOURCE, definitionText, kpiTiles, portfolioMedians, vsMedian, TYPE_LABEL } from "../src/metrics";
import { TOUR_STEPS, tourHash } from "../src/tour";
import { analysePortfolio } from "../src/portfolio";
import { brightwater } from "../data/demo-brightwater";
import { applyFilters } from "../src/filters";
import { eur } from "../src/format";

describe("vsMedian", () => {
  it("states the percentage above or below, with the median", () => {
    expect(vsMedian(13700, 6200, eur)).toBe("121% above the portfolio median (€6,200)");
    expect(vsMedian(3100, 6200, eur)).toBe("50% below the portfolio median (€6,200)");
    expect(vsMedian(6200, 6200, eur)).toBe("equal to the portfolio median (€6,200)");
  });
  it("handles a zero median without dividing by zero", () => {
    expect(vsMedian(5, 0)).toBe("portfolio median is 0");
    expect(vsMedian(0, 0)).toBe("equal to the portfolio median (0)");
  });
  it("compares with the absolute median when it is negative", () => {
    expect(vsMedian(100, -200)).toBe("150% above the portfolio median (-200)");
  });
});

describe("definitions", () => {
  it("every metric has a label, unit, formula, source and a valid data type", () => {
    for (const d of Object.values(DEFINITIONS)) {
      expect(d.label.length).toBeGreaterThan(0);
      expect(d.unit.length).toBeGreaterThan(0);
      expect(d.formula.length).toBeGreaterThan(10);
      expect(d.source.length).toBeGreaterThan(0);
      expect(Object.keys(TYPE_LABEL)).toContain(d.type);
    }
  });
  it("tooltip text includes the formula and the data type", () => {
    expect(definitionText("impact")).toContain("net benefit per year");
    expect(definitionText("impact")).toContain("Type: Assumption.");
  });
});

describe("KPI tiles", () => {
  const { analyses } = analysePortfolio(brightwater());
  it("shows the whole portfolio when nothing is filtered", () => {
    const t = kpiTiles(analyses, analyses);
    expect(t).toHaveLength(4);
    expect(t.find((x) => x.id === "count")).toMatchObject({ value: "8", comparison: "of 8 in the portfolio" });
    expect(t.every((x) => x.source === KPI_SOURCE && x.unit.length > 0)).toBe(true);
  });
  it("compares a filtered view with the portfolio total (hand-checked: Finance = p1 + p5 + p8)", () => {
    const fin = applyFilters(analyses, { departments: ["Finance"], quadrants: [] });
    expect(fin.map((a) => a.id)).toEqual(["p1", "p5", "p8"]);
    const t = kpiTiles(fin, analyses);
    const sumFin = fin.reduce((s, a) => s + a.impact, 0);
    const total = analyses.reduce((s, a) => s + a.impact, 0);
    expect(t[0]!.value).toBe(eur(sumFin));
    expect(t[0]!.comparison).toBe(`${Math.round((sumFin / total) * 100)}% of the portfolio total (${eur(total)})`);
    expect(t.find((x) => x.id === "count")!.value).toBe("3");
    expect(t.find((x) => x.id === "quick")!.value).toBe("1"); // p1 is the only Implement
  });
  it("counts measured baselines and single estimates", () => {
    const t = kpiTiles(analyses, analyses).find((x) => x.id === "evidence")!;
    expect(t.value).toBe("4 of 8");               // p1..p4 measured
    expect(t.comparison).toBe("2 rely on a single estimate"); // p6, p8
  });
  it("handles an empty view", () => {
    const t = kpiTiles([], analyses);
    expect(t.find((x) => x.id === "evidence")!.value).toBe("0 of 0");
    expect(t.find((x) => x.id === "quick")!.comparison).toBe("none in this view");
  });
  it("portfolio medians match the analysis thresholds when none are custom", () => {
    const m = portfolioMedians(analyses);
    const th = analysePortfolio(brightwater()).thresholds;
    expect(m.impact).toBe(th.impact);
    expect(m.effort).toBeCloseTo(th.effort, 10);
  });
});

describe("guided tour", () => {
  it("has the six steps in the required order", () => {
    expect(TOUR_STEPS.map((s) => s.id)).toEqual(["processes", "baseline", "feasibility", "pick", "roadmap", "report"]);
    expect(TOUR_STEPS.every((s) => s.text.length > 40 && s.target.startsWith("#"))).toBe(true);
  });
  it("opens the first process for the baseline and feasibility steps", () => {
    const pf = brightwater();
    expect(tourHash(TOUR_STEPS[1]!, pf)).toBe("#/processes/p1");
    expect(tourHash(TOUR_STEPS[3]!, pf)).toBe("#/matrix");
  });
  it("keeps filters and falls back gracefully for an empty portfolio", () => {
    const pf = { ...brightwater(), processes: [] };
    expect(tourHash(TOUR_STEPS[2]!, pf)).toBe("#/processes");
    expect(tourHash(TOUR_STEPS[4]!, brightwater(), { departments: ["HR"], quadrants: [] })).toBe("#/roadmap?dept=HR");
  });
});
