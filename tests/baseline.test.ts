import { describe, it, expect } from "vitest";
import {
  CV_THRESHOLD, parseMeasurements, quantile, summarise, fromRange, scenarioMinutes,
  baselineCv, sourceLabel, reliability,
} from "../src/baseline";

describe("parseMeasurements", () => {
  it("parses newlines, spaces, semicolons and comma+space", () => {
    expect(parseMeasurements("4 5\n6;7, 8").values).toEqual([4, 5, 6, 7, 8]);
  });
  it("treats a comma between digits as a decimal comma", () => {
    expect(parseMeasurements("5,5 6.25").values).toEqual([5.5, 6.25]);
  });
  it("rejects negatives and non-numbers but keeps the valid values", () => {
    const r = parseMeasurements("4 -3 abc 5");
    expect(r.values).toEqual([4, 5]);
    expect(r.errors).toEqual(['"-3" is negative', '"abc" is not a number']);
  });
  it("flags ambiguous comma lists without spaces", () => {
    expect(parseMeasurements("5,6,7").errors).toHaveLength(1);
  });
  it("returns nothing for empty input", () => {
    expect(parseMeasurements("  \n ")).toEqual({ values: [], errors: [] });
  });
});

describe("quantile", () => {
  it("interpolates linearly", () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
    expect(quantile([7], 0.9)).toBe(7);
  });
});

// [4,5,5,6,6,7,7,8,9,30]: q1=5.25, median=6.5, q3=7.75, IQR=2.5, fences 1.5 .. 11.5 -> 30 is an outlier.
const data = [4, 5, 5, 6, 6, 7, 7, 8, 9, 30];

describe("summarise", () => {
  const s = summarise(data);
  it("computes quartiles, median and mean over all values", () => {
    expect(s.n).toBe(10);
    expect(s.q1).toBeCloseTo(5.25, 10);
    expect(s.median).toBe(6.5);
    expect(s.q3).toBeCloseTo(7.75, 10);
    expect(s.iqr).toBeCloseTo(2.5, 10);
    expect(s.mean).toBeCloseTo(8.7, 10);
  });
  it("flags the outlier by index and does not remove it from the data", () => {
    expect(s.lowerFence).toBeCloseTo(1.5, 10);
    expect(s.upperFence).toBeCloseTo(11.5, 10);
    expect(s.outlierIndices).toEqual([9]);
    expect(data).toHaveLength(10);
  });
  it("computes clean stdev and CV without the outlier", () => {
    // clean = [4,5,5,6,6,7,7,8,9]: mean 57/9, sum of squared deviations 20 -> variance 2.5
    expect(s.cleanN).toBe(9);
    expect(s.cleanStdev).toBeCloseTo(Math.sqrt(2.5), 10);
    expect(s.cv).toBeCloseTo(Math.sqrt(2.5) / (57 / 9), 10);
    expect(s.flags.highVariation).toBe(false);
    expect(s.flags.tooFew).toBe(false);
  });
  it("re-includes an outlier by index and the spread grows", () => {
    const r = summarise(data, [9]);
    expect(r.cleanN).toBe(10);
    expect(r.cleanStdev).toBeGreaterThan(s.cleanStdev * 3);
    expect(r.flags.highVariation).toBe(true);
    expect(r.outlierIndices).toEqual([9]);
  });
  it("ignores re-include indices that are not outliers", () => {
    expect(summarise(data, [0]).cleanN).toBe(9);
  });
  it("flags too few measurements and skips outlier detection under 4 values", () => {
    const t = summarise([1, 2, 100]);
    expect(t.flags.tooFew).toBe(true);
    expect(t.outlierIndices).toEqual([]);
  });
  it("flags high variation using the exported threshold", () => {
    expect(CV_THRESHOLD).toBe(0.3);
    expect(summarise([2, 4, 6, 8, 10]).flags.highVariation).toBe(true); // CV = 3.162/6 = 0.53
    expect(summarise([10, 10, 10, 11, 10]).flags.highVariation).toBe(false);
  });
  it("returns a null CV for a single value and throws on empty input", () => {
    expect(summarise([5]).cv).toBeNull();
    expect(() => summarise([])).toThrow();
  });
});

describe("fromRange (PERT)", () => {
  it("computes the PERT mean and stdev", () => {
    const r = fromRange(2, 5, 14); // (2 + 20 + 14) / 6 = 6; (14 - 2) / 6 = 2
    expect(r.mean).toBe(6);
    expect(r.stdev).toBe(2);
    expect(r.cv).toBeCloseTo(1 / 3, 10);
  });
  it("validates ordering and sign", () => {
    expect(() => fromRange(5, 3, 10)).toThrow();
    expect(() => fromRange(-1, 3, 10)).toThrow();
  });
});

describe("baseline helpers", () => {
  it("scenario minutes: measured uses Q1 / median / Q3", () => {
    const m = scenarioMinutes({ kind: "measured", values: data, reincluded: [] });
    expect(m).toEqual({ conservative: 5.25, expected: 6.5, optimistic: 7.75 });
  });
  it("scenario minutes: range uses min / PERT / max, single repeats the value", () => {
    expect(scenarioMinutes({ kind: "range", min: 2, likely: 5, max: 14 })).toEqual({ conservative: 2, expected: 6, optimistic: 14 });
    expect(scenarioMinutes({ kind: "single", minutes: 7 })).toEqual({ conservative: 7, expected: 7, optimistic: 7 });
  });
  it("source labels", () => {
    expect(sourceLabel({ kind: "measured", values: data, reincluded: [] })).toBe("Measured (n=10, 1 outlier)");
    expect(sourceLabel({ kind: "measured", values: [4, 5, 6, 7, 8], reincluded: [] })).toBe("Measured (n=5)");
    expect(sourceLabel({ kind: "range", min: 1, likely: 2, max: 3 })).toBe("Estimated range");
    expect(sourceLabel({ kind: "single", minutes: 3 })).toBe("Single estimate");
  });
  it("CV and reliability per kind", () => {
    expect(baselineCv({ kind: "single", minutes: 3 })).toBeNull();
    expect(baselineCv({ kind: "range", min: 2, likely: 5, max: 14 })).toBeCloseTo(1 / 3, 10);
    expect(reliability({ kind: "measured", values: data, reincluded: [] })).toBe("strong");
    expect(reliability({ kind: "measured", values: [1, 2], reincluded: [] })).toBe("medium");
    expect(reliability({ kind: "single", minutes: 3 })).toBe("weak");
  });
});
