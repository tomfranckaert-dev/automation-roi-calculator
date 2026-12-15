import { describe, it, expect } from "vitest";
import { decisionSentence, topThree } from "../src/report";
import { analysePortfolio } from "../src/portfolio";
import { brightwater } from "../data/demo-brightwater";

const { analyses } = analysePortfolio(brightwater());

describe("topThree", () => {
  it("puts Implement first, then Challenge by impact, and never Kill", () => {
    const top = topThree([...analyses]);
    // p1 = Implement (14,065); Challenge: p2 (13,284), p4 (7,644), p3 (7,520)
    expect(top.map((a) => a.id)).toEqual(["p1", "p2", "p4"]);
    expect(top.some((a) => a.quadrant === "kill")).toBe(false);
  });
  it("returns fewer than three when fewer qualify, and none for an empty list", () => {
    expect(topThree(analyses.filter((a) => a.id === "p1"))).toHaveLength(1);
    expect(topThree([])).toEqual([]);
    expect(topThree(analyses.filter((a) => a.id === "p8"))).toEqual([]);
  });
  it("does not modify its input order", () => {
    const copy = analyses.map((a) => a.id);
    topThree(analyses);
    expect(analyses.map((a) => a.id)).toEqual(copy);
  });
});

describe("decisionSentence", () => {
  it("names the processes, the total, and which must be standardised first", () => {
    const s = decisionSentence(topThree([...analyses]));
    expect(s).toContain("Start with Supplier invoice processing, Customer email triage and Service request dispatching");
    expect(s).toMatch(/net benefit of €\d/);
    expect(s).toContain("Standardise Customer email triage before automating.");
  });
  it("has a clear message when nothing qualifies", () => {
    expect(decisionSentence([])).toMatch(/No process in this view qualifies/);
  });
});
