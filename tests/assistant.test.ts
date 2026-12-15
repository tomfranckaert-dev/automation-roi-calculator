import { describe, it, expect } from "vitest";
import { DEFAULT_ANSWERS, QUESTIONS, demoAssistant, getAssistant, suggestFeasibility, type AssistantInput } from "../src/assistant";

const base: AssistantInput = {
  description: "Staff copy supplier details from emails into the accounting system.",
  answers: { ...DEFAULT_ANSWERS }, baselineKind: "single", measurementCount: 0,
};
const withAnswers = (a: Partial<AssistantInput["answers"]>, extra: Partial<AssistantInput> = {}): AssistantInput => ({ ...base, ...extra, answers: { ...base.answers, ...a } });

describe("suggestFeasibility: scores from answers", () => {
  it("maps the best answers to 5s", () => {
    const s = suggestFeasibility(withAnswers({ input: "structured", systems: "one", api: "yes", exceptions: "rare", review: "none", standard: "yes" }, { description: "Nightly sync between two tables." }));
    expect(s.feasibility).toEqual({ standardisation: 5, dataQuality: 5, systems: 5, exceptions: 5, risk: 5 });
  });
  it("maps the worst answers to low scores", () => {
    const s = suggestFeasibility(withAnswers({ input: "unstructured", systems: "many", api: "no", exceptions: "often", review: "mandatory", standard: "no" }));
    expect(s.feasibility).toEqual({ standardisation: 1, dataQuality: 1, systems: 1, exceptions: 1, risk: 2 });
  });
  it("lowers the systems score by one when there is no API (but never below 1)", () => {
    expect(suggestFeasibility(withAnswers({ systems: "few", api: "no" })).feasibility.systems).toBe(2);
    expect(suggestFeasibility(withAnswers({ systems: "many", api: "no" })).feasibility.systems).toBe(1);
  });
  it("suggests a neutral 3 for unknown exceptions and asks to measure them", () => {
    const s = suggestFeasibility(withAnswers({ exceptions: "unknown" }));
    expect(s.feasibility.exceptions).toBe(3);
    expect(s.measureNext.join(" ")).toMatch(/exceptions over one month/);
  });
  it("is deterministic", () => {
    expect(suggestFeasibility(base)).toEqual(suggestFeasibility(base));
  });
});

describe("keyword checks on the description", () => {
  it("caps data quality at 2 when PDFs, scans or paper are mentioned", () => {
    const s = suggestFeasibility(withAnswers({ input: "structured" }, { description: "We receive scanned PDF forms." }));
    expect(s.feasibility.dataQuality).toBe(2);
    expect(s.reasons.dataQuality).toMatch(/capped at 2/);
  });
  it("caps risk at 3 when money, contracts or personal data are mentioned", () => {
    const s = suggestFeasibility(withAnswers({ review: "none" }, { description: "Process supplier invoices and approve payments." }));
    expect(s.feasibility.risk).toBe(3);
    expect(s.reasons.risk).toMatch(/human check/);
  });
  it("does not raise a score that is already low", () => {
    const s = suggestFeasibility(withAnswers({ review: "mandatory" }, { description: "Handle payroll and personal data." }));
    expect(s.feasibility.risk).toBe(2);
  });
  it("caps exceptions at 3 when the description mentions special cases", () => {
    expect(suggestFeasibility(withAnswers({ exceptions: "rare" }, { description: "There are many special cases to handle." })).feasibility.exceptions).toBe(3);
  });
});

describe("standardisation", () => {
  it("comes from the measured spread (null) when there are enough measurements", () => {
    const s = suggestFeasibility(withAnswers({ standard: "no" }, { baselineKind: "measured", measurementCount: 10 }));
    expect(s.feasibility.standardisation).toBeNull();
    expect(s.reasons.standardisation).toMatch(/spread of your measurements/);
  });
  it("uses the answer when there are too few measurements", () => {
    expect(suggestFeasibility(withAnswers({ standard: "partly" }, { baselineKind: "measured", measurementCount: 3 })).feasibility.standardisation).toBe(3);
    expect(suggestFeasibility(withAnswers({ standard: "unknown" })).feasibility.standardisation).toBeNull();
  });
});

describe("what to measure next", () => {
  it("asks for timing real cases when the baseline is not measured", () => {
    expect(suggestFeasibility(base).measureNext.join(" ")).toMatch(/Time at least 10 real cases/);
  });
  it("asks for more measurements when there are fewer than 5", () => {
    expect(suggestFeasibility(withAnswers({}, { baselineKind: "measured", measurementCount: 3 })).measureNext.join(" ")).toMatch(/at least 5/);
  });
  it("does not ask for more timing when the baseline is solid", () => {
    expect(suggestFeasibility(withAnswers({}, { baselineKind: "measured", measurementCount: 12 })).measureNext.join(" ")).not.toMatch(/Time at least|Add measurements/);
  });
  it("asks for a description when it is too short", () => {
    expect(suggestFeasibility({ ...base, description: "" }).measureNext[0]).toMatch(/Describe the process/);
  });
});

describe("the assistant never invents times or money", () => {
  const s = suggestFeasibility(withAnswers({ exceptions: "often", review: "mandatory" }, { description: "Invoices from PDF with exceptions." }));
  it("returns only scores (integers 1-5 or null), reasons and next steps", () => {
    expect(Object.keys(s).sort()).toEqual(["feasibility", "measureNext", "reasons"]);
    expect(Object.keys(s.feasibility).sort()).toEqual(["dataQuality", "exceptions", "risk", "standardisation", "systems"]);
    for (const v of Object.values(s.feasibility)) expect(v === null || (Number.isInteger(v) && v >= 1 && v <= 5)).toBe(true);
  });
  it("contains no currency amounts or durations in any text", () => {
    const all = [...Object.values(s.reasons), ...s.measureNext].join(" ");
    expect(all).not.toMatch(/[€$£]/);
    expect(all).not.toMatch(/\d+\s*(minutes?|min|hours?|euros?)\b/i);
  });
});

describe("provider interface", () => {
  it("demo provider resolves with the same suggestion", async () => {
    expect(demoAssistant.mode).toBe("demo");
    expect(await demoAssistant.suggest(base)).toEqual(suggestFeasibility(base));
    expect(getAssistant().mode).toBe("demo");
  });
  it("live mode is not available in the browser build and says why", () => {
    expect(() => getAssistant("live")).toThrow(/local proxy/);
  });
  it("every question has options and the defaults are valid options", () => {
    for (const q of QUESTIONS) {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.options.map((o) => o.value)).toContain(DEFAULT_ANSWERS[q.key]);
    }
  });
});
