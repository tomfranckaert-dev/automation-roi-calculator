import { describe, it, expect } from "vitest";
import { decisionSentence, notRecommended, topThree } from "../src/report";
import { analysePortfolio } from "../src/portfolio";
import { brightwater } from "../data/demo-brightwater";

const { analyses } = analysePortfolio(brightwater());

describe("topThree", () => {
  it("ranks by quadrant, then fastest payback, and never includes Kill", () => {
    const top = topThree([...analyses]);
    expect(top.map((a) => a.id)).toEqual(["p1", "p2", "p3"]);
    expect(top.some((a) => a.quadrant === "kill")).toBe(false);
  });
  it("excludes Service request dispatching: payback of about 60 months is beyond the 36-month horizon", () => {
    const dispatch = analyses.find((a) => a.name === "Service request dispatching")!;
    expect(dispatch.roi.paybackMonths).toBeGreaterThan(36);
    expect(topThree([...analyses]).map((a) => a.name)).not.toContain("Service request dispatching");
  });
  it("lists excluded processes with a reason", () => {
    const list = notRecommended(analyses);
    const d = list.find((x) => x.name === "Service request dispatching")!;
    expect(d.reason).toMatch(/payback about \d+ months, beyond the 36-month horizon/);
    expect(list.find((x) => x.name === "Board pack assembly")!.reason).toBe("high effort, low impact");
    expect(list.some((x) => x.name === "Supplier invoice processing")).toBe(false);
  });
  it("ranks a faster payback above a higher impact inside the same quadrant", () => {
    const [p2, p3] = ["p2", "p3"].map((id) => analyses.find((a) => a.id === id)!);
    const fast = { ...p3!, roi: { ...p3!.roi, paybackMonths: 2 }, impact: 100 };
    const slow = { ...p2!, roi: { ...p2!.roi, paybackMonths: 20 }, impact: 99999 };
    expect(topThree([slow, fast]).map((a) => a.id)).toEqual(["p3", "p2"]);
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
    expect(s).toContain("Start with Supplier invoice processing, Customer email triage and Customer onboarding data entry");
    expect(s).toMatch(/net benefit of €\d/);
    expect(s).toContain("Standardise Customer email triage before automating.");
  });
  it("has a clear message when nothing qualifies", () => {
    expect(decisionSentence([])).toMatch(/No process in this view qualifies/);
  });
});
