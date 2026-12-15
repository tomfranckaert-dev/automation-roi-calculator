import { describe, it, expect } from "vitest";
import {
  applyFilters, applyWhatIf, buildHash, clampFactor, EMPTY_FILTERS, hasFilters, parseHash, toggleDepartment, toggleQuadrant,
  ViewState, WHATIF_MAX, WHATIF_MIN,
} from "../src/filters";
import { brightwater } from "../data/demo-brightwater";
import type { Quadrant } from "../src/portfolio";

const rows: { id: string; department: string; quadrant: Quadrant }[] = [
  { id: "a", department: "Finance", quadrant: "implement" },
  { id: "b", department: "Finance", quadrant: "kill" },
  { id: "c", department: "HR", quadrant: "possible" },
  { id: "d", department: "Operations", quadrant: "challenge" },
];

describe("applyFilters", () => {
  it("returns everything when no filter is active", () => {
    expect(applyFilters(rows, EMPTY_FILTERS)).toEqual(rows);
  });
  it("filters by department (OR within a dimension)", () => {
    expect(applyFilters(rows, { departments: ["Finance", "HR"], quadrants: [] }).map((r) => r.id)).toEqual(["a", "b", "c"]);
  });
  it("combines departments and quadrants (AND across dimensions)", () => {
    expect(applyFilters(rows, { departments: ["Finance"], quadrants: ["kill"] }).map((r) => r.id)).toEqual(["b"]);
  });
  it("returns an empty list when nothing matches, without modifying the input", () => {
    const copy = JSON.stringify(rows);
    expect(applyFilters(rows, { departments: ["Legal"], quadrants: [] })).toEqual([]);
    expect(JSON.stringify(rows)).toBe(copy);
  });
  it("toggles chips on and off", () => {
    let f = toggleDepartment(EMPTY_FILTERS, "HR");
    expect(f.departments).toEqual(["HR"]);
    expect(hasFilters(f)).toBe(true);
    f = toggleDepartment(f, "HR");
    expect(hasFilters(f)).toBe(false);
    expect(toggleQuadrant(EMPTY_FILTERS, "kill").quadrants).toEqual(["kill"]);
  });
});

describe("what-if", () => {
  it("multiplies realisation factors, capped at 100%, without modifying the original", () => {
    const pf = brightwater();
    const before = pf.processes.map((p) => p.realisationPct);
    const w = applyWhatIf(pf, { realisationFactor: 1.5 });
    expect(w.processes[0]!.realisationPct).toBeCloseTo(0.9, 10); // 0.6 x 1.5
    expect(w.processes[3]!.realisationPct).toBeCloseTo(0.9, 10);
    expect(w.processes.every((p) => p.realisationPct <= 1)).toBe(true);
    expect(pf.processes.map((p) => p.realisationPct)).toEqual(before);
  });
  it("factor 1 changes nothing; factors are clamped to the allowed range", () => {
    const pf = brightwater();
    expect(applyWhatIf(pf, { realisationFactor: 1 })).toBe(pf);
    expect(clampFactor(10)).toBe(WHATIF_MAX);
    expect(clampFactor(0)).toBe(WHATIF_MIN);
    expect(clampFactor(NaN)).toBe(1);
  });
});

describe("URL state", () => {
  const state: ViewState = {
    route: "matrix", id: null,
    filters: { departments: ["Customer Service", "Finance"], quadrants: ["challenge", "kill"] },
    whatIf: { realisationFactor: 1.2 },
  };
  it("builds a canonical hash", () => {
    expect(buildHash(state)).toBe("#/matrix?dept=Customer%20Service,Finance&quad=challenge,kill&real=1.2");
  });
  it("round-trips: parse(build(x)) = x", () => {
    expect(parseHash(buildHash(state))).toEqual(state);
  });
  it("round-trips departments containing commas and special characters", () => {
    const s: ViewState = { ...state, filters: { departments: ["R&D, Labs", "Sales/EMEA"], quadrants: [] } };
    const parsed = parseHash(buildHash(s));
    expect(parsed.filters.departments).toEqual(["R&D, Labs", "Sales/EMEA"]);
  });
  it("omits defaults", () => {
    expect(buildHash({ route: "roadmap", id: null, filters: EMPTY_FILTERS, whatIf: { realisationFactor: 1 } })).toBe("#/roadmap");
  });
  it("supports process ids on the processes and detail routes", () => {
    const d = parseHash("#/process/p3");
    expect(d.route).toBe("detail");
    expect(d.id).toBe("p3");
    expect(buildHash(d)).toBe("#/process/p3");
    expect(parseHash("#/processes/p2").id).toBe("p2");
    expect(parseHash("#/matrix/p2").id).toBeNull();
  });
  it("is tolerant of garbage", () => {
    expect(parseHash("").route).toBe("processes");
    expect(parseHash("#/nonsense").route).toBe("processes");
    const g = parseHash("#/matrix?quad=kill,evil,kill&real=abc&dept=%E0%A4%A");
    expect(g.filters.quadrants).toEqual(["kill"]);
    expect(g.whatIf.realisationFactor).toBe(1);
  });
  it("clamps the what-if value", () => {
    expect(parseHash("#/matrix?real=9").whatIf.realisationFactor).toBe(WHATIF_MAX);
    expect(parseHash("#/matrix?real=0.1").whatIf.realisationFactor).toBe(WHATIF_MIN);
  });
  it("drops unknown departments when a valid list is given", () => {
    const p = parseHash("#/matrix?dept=Finance,Ghost", ["Finance", "HR"]);
    expect(p.filters.departments).toEqual(["Finance"]);
  });
});
