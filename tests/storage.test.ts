import { describe, it, expect } from "vitest";
import { brightwater, generateSeries, DEMO_DISCLAIMER } from "../data/demo-brightwater";
import { analysePortfolio } from "../src/portfolio";
import { summarise } from "../src/baseline";
import {
  STORAGE_KEY, exportPortfolio, importPortfolio, validatePortfolio, saveToStorage, loadFromStorage, MAX_PROCESSES,
} from "../src/storage";

const demo = () => brightwater();
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

describe("demo data", () => {
  it("is deterministic (fixed seed)", () => {
    expect(JSON.stringify(demo())).toBe(JSON.stringify(demo()));
    expect(generateSeries(7, 5, 10, 0.2)).toEqual(generateSeries(7, 5, 10, 0.2));
  });
  it("is clearly labelled as fictional", () => {
    expect(demo().name).toMatch(/fictional/i);
    expect(DEMO_DISCLAIMER).toMatch(/fictional/i);
  });
  it("has 4 departments and 8 processes", () => {
    const d = demo();
    expect(d.processes).toHaveLength(8);
    expect(new Set(d.processes.map((p) => p.department)).size).toBe(4);
  });
  it("contains one high-variation process and one clear Kill candidate", () => {
    const a = analysePortfolio(demo());
    const highVar = a.analyses.filter((x) => x.cv !== null && x.cv > 0.3);
    expect(highVar.map((x) => x.id)).toEqual(["p2"]);
    expect(highVar[0]!.standardiseFirst).toBe(true);
    expect(a.analyses.filter((x) => x.quadrant === "kill").map((x) => x.id)).toEqual(["p8"]);
    expect(a.analyses.find((x) => x.id === "p1")!.quadrant).toBe("implement");
  });
  it("shows an outlier in the invoice measurements", () => {
    const p1 = demo().processes[0]!;
    if (p1.baseline.kind !== "measured") throw new Error("expected measured");
    expect(summarise(p1.baseline.values).outlierIndices).toHaveLength(1);
  });
  it("passes its own validation", () => {
    expect(validatePortfolio(demo()).ok).toBe(true);
  });
});

describe("export / import", () => {
  it("round-trips without loss", () => {
    const r = importPortfolio(exportPortfolio(demo()));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.portfolio).toEqual(demo());
  });
  it("rejects invalid JSON", () => {
    expect(importPortfolio("{nope")).toEqual({ ok: false, errors: ["The file is not valid JSON"] });
  });
  it("rejects non-objects and wrong schema versions", () => {
    expect(importPortfolio("[]").ok).toBe(false);
    const d = clone(demo()) as any;
    d.schemaVersion = 2;
    expect(validatePortfolio(d).ok).toBe(false);
  });
  it("rejects out-of-range and wrong-typed values with a path in the message", () => {
    const d = clone(demo()) as any;
    d.processes[0].savingPct = 1.5;
    d.processes[1].tasksPerMonth = "many";
    d.processes[2].feasibility.risk = 7;
    const r = validatePortfolio(d);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.join("|")).toContain("processes[0].savingPct");
      expect(r.errors.join("|")).toContain("processes[1].tasksPerMonth");
      expect(r.errors.join("|")).toContain("processes[2].feasibility.risk");
    }
  });
  it("rejects bad baselines and negative minutes", () => {
    const d = clone(demo()) as any;
    d.processes[0].baseline = { kind: "range", min: 5, likely: 3, max: 9 };
    d.processes[1].baseline = { kind: "measured", values: [1, -2], reincluded: [] };
    d.processes[2].baseline = { kind: "magic" };
    const r = validatePortfolio(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBeGreaterThanOrEqual(3);
  });
  it("rejects duplicate ids, too many processes and oversized files", () => {
    const d = clone(demo()) as any;
    d.processes[1].id = d.processes[0].id;
    expect(validatePortfolio(d).ok).toBe(false);
    const many = clone(demo()) as any;
    many.processes = Array.from({ length: MAX_PROCESSES + 1 }, () => many.processes[0]);
    expect(validatePortfolio(many).ok).toBe(false);
    expect(importPortfolio(" ".repeat(2_000_001)).ok).toBe(false);
  });
  it("drops unknown keys (including prototype pollution attempts)", () => {
    const d = JSON.parse(exportPortfolio(demo()));
    d.processes[0].evil = "<script>alert(1)</script>";
    d.__proto__x = 1;
    const r = importPortfolio(JSON.stringify(JSON.parse(JSON.stringify(d))));
    expect(r.ok).toBe(true);
    if (r.ok) expect((r.portfolio.processes[0] as any).evil).toBeUndefined();
    const polluted = importPortfolio('{"schemaVersion":1,"__proto__":{"polluted":true},"processes":[]}');
    expect(({} as any).polluted).toBeUndefined();
    expect(polluted.ok).toBe(false);
  });
  it("keeps text values as plain strings (escaping happens at render time)", () => {
    const d = clone(demo()) as any;
    d.processes[0].name = "<img src=x onerror=alert(1)>";
    const r = validatePortfolio(d);
    expect(r.ok && r.portfolio.processes[0]!.name).toBe("<img src=x onerror=alert(1)>");
  });
});

describe("localStorage wrappers", () => {
  it("saves and loads through a storage object", () => {
    const mem: Record<string, string> = {};
    const s = { setItem: (k: string, v: string) => { mem[k] = v; }, getItem: (k: string) => mem[k] ?? null };
    expect(saveToStorage(demo(), s)).toBe(true);
    expect(Object.keys(mem)).toEqual([STORAGE_KEY]);
    expect(loadFromStorage(s)).toEqual(demo());
  });
  it("does not throw when storage is unavailable or holds garbage", () => {
    const broken = { setItem: () => { throw new Error("quota"); }, getItem: () => { throw new Error("denied"); } };
    expect(saveToStorage(demo(), broken)).toBe(false);
    expect(loadFromStorage(broken)).toBeNull();
    expect(loadFromStorage({ getItem: () => "garbage" })).toBeNull();
    expect(loadFromStorage({ getItem: () => null })).toBeNull();
  });
});
