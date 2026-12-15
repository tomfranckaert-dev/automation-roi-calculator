import { describe, it, expect } from "vitest";
import { compile } from "vega-lite";
import {
  BRAND_CONFIG, DEPARTMENT_COLORS, DEPARTMENT_SHAPES, PICK_COLUMNS, CUMULATIVE_COLUMNS, WAVE_COLUMNS, TORNADO_COLUMNS,
  cumulativeRows, cumulativeSpec, cumulativeTable, departmentScale, pickRows, pickSpec, pickTable, tornadoRows, tornadoSpec,
  waveBarsSpec, waveRows, DIM_OPACITY, placeLabels,
} from "../src/charts";
import { analysePortfolio } from "../src/portfolio";
import { planRoadmap } from "../src/roadmap";
import { portfolioMedians } from "../src/metrics";
import { brightwater } from "../data/demo-brightwater";
import { calculateRoi, sensitivity } from "../src/roi";
import { toCsv } from "../src/csv";

const pf = brightwater();
const analysis = analysePortfolio(pf);
const medians = portfolioMedians(analysis.analyses);
const roadmap = planRoadmap(analysis.analyses, pf.waveStarts);
const depts = [...new Set(pf.processes.map((p) => p.department))];
const scale = departmentScale(depts);

describe("departmentScale", () => {
  it("assigns a fixed colour and shape per department, independent of input order", () => {
    const a = departmentScale(["HR", "Finance", "Operations", "Customer Service"]);
    const b = departmentScale(["Customer Service", "Operations", "Finance", "HR", "Finance"]);
    expect(a).toEqual(b);
    expect(a.domain).toEqual(["Customer Service", "Finance", "HR", "Operations"]);
    expect(a.range).toEqual(["#42677C", "#709CB3", "#B07A4A", "#6B8F71"]);
    expect(a.shapes).toEqual(DEPARTMENT_SHAPES.slice(0, 4));
  });
  it("uses distinct colours and shapes for up to six departments and cycles beyond", () => {
    const s = departmentScale(["a", "b", "c", "d", "e", "f", "g"]);
    expect(new Set(s.range.slice(0, 6)).size).toBe(6);
    expect(new Set(s.shapes.slice(0, 6)).size).toBe(6);
    expect(s.range[6]).toBe(s.range[0]);
  });
});

describe("PICK chart compact mode", () => {
  it("drops the point labels on small screens but keeps the points", () => {
    const rows2 = pickRows(analysis.analyses, medians);
    const full: any = pickSpec(rows2, analysis.thresholds, scale);
    const compact: any = pickSpec(rows2, analysis.thresholds, scale, { compact: true, height: 340 });
    expect(full.layer.some((l: any) => l.mark.type === "text" && l.encoding.text?.field === "label")).toBe(true);
    expect(compact.layer.some((l: any) => l.encoding.text?.field === "label")).toBe(false);
    expect(compact.layer.some((l: any) => l.mark.type === "point" && l.encoding.color)).toBe(true);
    expect(compact.height).toBe(340);
  });
});

describe("PICK chart", () => {
  const rows = pickRows(analysis.analyses, medians);
  const spec: any = pickSpec(rows, analysis.thresholds, scale);
  it("has one data row per process with tooltip text including definitions and the median comparison", () => {
    expect(spec.data.values).toHaveLength(8);
    const r = rows.find((x) => x.id === "p1")!;
    expect(r.tipImpact).toMatch(/above the portfolio median/);
    expect(r.tipDefinitions).toContain("Type: Assumption.");
    expect(r.tipEvidence).toContain("Measured (n=13, 1 outlier)");
  });
  it("says 'standardise first' in text for flagged processes (not colour alone)", () => {
    const p2 = rows.find((x) => x.id === "p2")!;
    expect(p2.flag).toBe(true);
    expect(p2.label).toContain("standardise first");
    expect(p2.tipQuadrant).toContain("standardise first");
    expect(rows.find((x) => x.id === "p1")!.label).toBe("Supplier invoice processing");
  });
  it("encodes department as colour AND shape with the fixed scale, and dims others on highlight", () => {
    const points = spec.layer.find((l: any) => l.mark?.cursor === "pointer");
    expect(points.encoding.color.scale.domain).toEqual(scale.domain);
    expect(points.encoding.shape.scale.range).toEqual(scale.shapes);
    expect(points.encoding.opacity.value).toBe(DIM_OPACITY);
    expect(spec.params).toEqual([{ name: "hl", value: null }]);
  });
  it("draws both thresholds and all four quadrant names", () => {
    const texts = spec.layer.filter((l: any) => l.data?.values?.[0]?.text).map((l: any) => l.data.values[0].text);
    expect(texts.sort()).toEqual(["CHALLENGE", "IMPLEMENT", "KILL", "POSSIBLE"]);
    const rules = spec.layer.filter((l: any) => l.mark?.type === "rule");
    expect(rules.map((l: any) => l.data.values[0].v)).toEqual([analysis.thresholds.effort, analysis.thresholds.impact]);
  });
  it("compiles with the real vega-lite compiler", () => {
    expect(() => compile(spec as any)).not.toThrow();
  });
  it("handles a single process and an empty view", () => {
    expect(() => compile(pickSpec(rows.slice(0, 1), analysis.thresholds, scale) as any)).not.toThrow();
    expect(() => compile(pickSpec([], analysis.thresholds, scale) as any)).not.toThrow();
  });
  it("produces a CSV table with readable columns", () => {
    const csv = toCsv(PICK_COLUMNS, pickTable(rows, analysis.analyses));
    expect(csv.split("\r\n")[0]).toBe("Process,Department,Impact (EUR per year),Effort (0-1),PICK quadrant,Standardise first,Evidence");
    expect(csv).toContain("Board pack assembly,Finance");
    expect(csv).toContain("Kill");
  });
});

describe("placeLabels", () => {
  const items = pickRows(analysis.analyses, medians).map((r) => ({ id: r.id, effort: r.effort, impact: r.impact, label: r.label }));
  const impacts = items.map((i) => i.impact);
  const yMax = Math.max(...impacts) * 1.18, yMin = Math.min(0, Math.min(...impacts) * 1.18);
  it("is deterministic and returns a position for every label", () => {
    const a = placeLabels(items, yMin, yMax);
    expect([...a.entries()]).toEqual([...placeLabels(items, yMin, yMax).entries()]);
    expect(a.size).toBe(items.length);
  });
  it("separates labels that would overlap (the three low-impact, low-effort processes)", () => {
    const a = placeLabels(items, yMin, yMax);
    const ys = ["p5", "p6", "p7"].map((id) => a.get(id)!);
    expect(new Set(ys.map((y) => Math.round(y))).size).toBe(3);
  });
  it("keeps a label where it is when nothing is in the way", () => {
    const single = [{ id: "x", effort: 0.3, impact: 500, label: "Only one" }];
    expect(placeLabels(single, 0, 1000).get("x")).toBe(500);
  });
  it("moves the label of a point that sits exactly under another label", () => {
    const two = [
      { id: "a", effort: 0.3, impact: 500, label: "First process name" },
      { id: "b", effort: 0.3, impact: 500, label: "Second process name" },
    ];
    const r = placeLabels(two, 0, 1000);
    expect(r.get("a")).not.toBe(r.get("b"));
  });
  it("is used by the PICK spec: every row carries a labelY", () => {
    const spec: any = pickSpec(pickRows(analysis.analyses, medians), analysis.thresholds, scale);
    expect(spec.data.values.every((r: any) => Number.isFinite(r.labelY))).toBe(true);
  });
});

describe("roadmap charts", () => {
  it("cumulative rows hold both scenarios for every month and compile", () => {
    const rows = cumulativeRows(roadmap.cumulative);
    expect(rows).toHaveLength(37 * 2);
    expect(rows.filter((r) => r.scenario === "Expected")[36]!.value).toBe(Math.round(roadmap.totals[36].expected));
    const spec: any = cumulativeSpec(rows, pf.waveStarts);
    expect(() => compile(spec)).not.toThrow();
    const line = spec.layer.find((l: any) => l.mark?.type === "line");
    expect(line.encoding.strokeDash.scale.domain).toEqual(["Expected", "Conservative"]); // solid vs dashed: not colour alone
  });
  it("cumulative CSV has month, expected and conservative", () => {
    const csv = toCsv(CUMULATIVE_COLUMNS, cumulativeTable(roadmap.cumulative));
    expect(csv.split("\r\n")).toHaveLength(37 + 2);
    expect(csv.startsWith("Month,Expected")).toBe(true);
  });
  it("wave bars contain only processes that are in a wave, and compile", () => {
    const rows = waveRows(roadmap, medians.impact);
    expect(rows.map((r) => r.id).sort()).toEqual(["p1", "p2", "p3", "p4", "p5", "p6", "p7"]);
    expect(rows.some((r) => r.id === "p8")).toBe(false); // Kill is not in the roadmap
    expect(() => compile(waveBarsSpec(rows, scale) as any)).not.toThrow();
    expect(toCsv(WAVE_COLUMNS, rows as any).split("\r\n")[0]).toContain("Wave,Process");
  });
});

describe("tornado chart", () => {
  const inputs = analysis.analyses.find((a) => a.id === "p1")!.inputs;
  const base = calculateRoi(inputs).netResult;
  const rows = tornadoRows(sensitivity(inputs), base);
  it("has one row per input, sorted data, band text and the reason in the tooltip", () => {
    expect(rows).toHaveLength(9);
    const real = rows.find((r) => r.key === "realisationPct")!;
    expect(real.band).toBe("-60% to +60%");
    expect(real.tipDefinition).toContain("judgement calls");
    expect(real.worst).toBeLessThan(real.base);
    expect(real.best).toBeGreaterThan(real.base);
  });
  it("compiles and exports to CSV", () => {
    expect(() => compile(tornadoSpec(rows) as any)).not.toThrow();
    expect(toCsv(TORNADO_COLUMNS, rows as any).split("\r\n")).toHaveLength(9 + 2);
  });
});

describe("brand and safety", () => {
  it("uses the brand font and palette in the shared config", () => {
    expect((BRAND_CONFIG as any).font).toContain("Inter");
    expect((BRAND_CONFIG as any).axis.labelColor).toBe("#626D77");
  });
  it("specs are plain JSON with no external data URLs", () => {
    const text = JSON.stringify(pickSpec(pickRows(analysis.analyses, medians), analysis.thresholds, scale));
    expect(text).not.toMatch(/"url"/);
    expect(JSON.parse(text)).toBeTruthy();
  });
});
