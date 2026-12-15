/**
 * Process assistant (demo mode): a guided questionnaire plus keyword checks on the description turn a
 * plain-text process description into SUGGESTED feasibility scores, with a reason for each score and a list
 * of what to measure next.
 *
 * Hard rule: the assistant never invents times or money. Its output type has no field for either, so a gut
 * feeling can never become a "fact" in the business case. It helps structure and asks the right questions;
 * measuring is done by people.
 *
 * Live mode (not built): a small local Node proxy would read ANTHROPIC_API_KEY from .env and implement
 * `AssistantProvider` with the same input and output types. The key must never be in browser code.
 */
import type { Baseline } from "./baseline";
import { MIN_MEASUREMENTS } from "./baseline";
import type { Feasibility } from "./portfolio";

export type FeasibilityKey = keyof Feasibility;

export interface AssistantAnswers {
  input: "structured" | "semi" | "unstructured";
  systems: "one" | "few" | "many";
  api: "yes" | "some" | "no" | "unknown";
  exceptions: "rare" | "sometimes" | "often" | "unknown";
  review: "none" | "light" | "mandatory";
  standard: "yes" | "partly" | "no" | "unknown";
}

export interface AssistantInput {
  description: string;
  answers: AssistantAnswers;
  baselineKind: Baseline["kind"];
  /** Number of measurements when the baseline is measured, otherwise 0. */
  measurementCount: number;
}

export interface AssistantSuggestion {
  /** Suggested scores from 1 (hardest) to 5 (easiest); standardisation is null when it should come from the measured spread. */
  feasibility: Feasibility;
  reasons: Record<FeasibilityKey, string>;
  measureNext: string[];
}

export interface AssistantProvider {
  readonly mode: "demo" | "live";
  suggest(input: AssistantInput): Promise<AssistantSuggestion>;
}

export const QUESTIONS: { key: keyof AssistantAnswers; text: string; options: { value: string; label: string }[] }[] = [
  { key: "input", text: "What does the process start from?", options: [
    { value: "structured", label: "Structured digital data (forms, database, CSV)" },
    { value: "semi", label: "Semi-structured (emails, spreadsheets with varying layouts)" },
    { value: "unstructured", label: "Unstructured (PDF scans, handwriting, phone calls)" } ] },
  { key: "systems", text: "How many systems are involved?", options: [
    { value: "one", label: "One system" }, { value: "few", label: "Two or three systems" }, { value: "many", label: "Four or more systems" } ] },
  { key: "api", text: "Do those systems offer an API or an import/export?", options: [
    { value: "yes", label: "Yes, all of them" }, { value: "some", label: "Some of them" }, { value: "no", label: "No" }, { value: "unknown", label: "I do not know" } ] },
  { key: "exceptions", text: "How often does a case deviate from the standard path?", options: [
    { value: "rare", label: "Rarely (under 5%)" }, { value: "sometimes", label: "Sometimes (5 to 20%)" }, { value: "often", label: "Often (over 20%)" }, { value: "unknown", label: "I do not know" } ] },
  { key: "review", text: "Is human review required?", options: [
    { value: "none", label: "No" }, { value: "light", label: "Light (sampling or a four-eyes check)" }, { value: "mandatory", label: "Mandatory for every case (financial, legal, privacy)" } ] },
  { key: "standard", text: "Is there a documented standard way of working that people follow?", options: [
    { value: "yes", label: "Yes" }, { value: "partly", label: "Partly" }, { value: "no", label: "No, everyone does it their own way" }, { value: "unknown", label: "I do not know" } ] },
];

export const DEFAULT_ANSWERS: AssistantAnswers = { input: "semi", systems: "few", api: "unknown", exceptions: "unknown", review: "light", standard: "unknown" };

const RE_UNSTRUCTURED = /\b(pdf|pdfs|scan|scans|scanned|handwrit\w*|paper|fax|phone calls?)\b/i;
const RE_SENSITIVE = /\b(invoice\w*|payment\w*|bank\w*|contract\w*|legal|gdpr|privacy|personal data|medical|salary|payroll)\b/i;
const RE_EXCEPTIONS = /\b(exceptions?|special cases?|manual override|escalat\w*)\b/i;

const clamp = (n: number) => Math.min(5, Math.max(1, n));

/** Pure and deterministic: same input, same suggestion. */
export function suggestFeasibility(input: AssistantInput): AssistantSuggestion {
  const a = input.answers;
  const d = input.description;
  const measureNext: string[] = [];

  // Data quality
  let dataQuality = { structured: 5, semi: 3, unstructured: 1 }[a.input];
  let dqReason = { structured: "Structured digital input is the easiest to automate.", semi: "Semi-structured input needs parsing and checks.", unstructured: "Unstructured input (scans, handwriting) needs extraction and is error-prone." }[a.input];
  if (RE_UNSTRUCTURED.test(d) && dataQuality > 2) {
    dataQuality = 2;
    dqReason += " Your description mentions PDFs, scans or paper, so the score is capped at 2.";
  }

  // Systems
  let systems = { one: 5, few: 3, many: 1 }[a.systems];
  let sysReason = { one: "A single system keeps the integration simple.", few: "Two or three systems mean several integrations.", many: "Four or more systems make the integration the hardest part." }[a.systems];
  if (a.api === "no") { systems = clamp(systems - 1); sysReason += " Without an API the connection is fragile (screen scraping or manual export), so one point lower."; }
  else if (a.api === "yes") sysReason += " All systems offer an API, which helps.";
  else if (a.api === "unknown") measureNext.push("Check for each system whether it has an API or an import/export function.");

  // Exceptions
  const exceptions = { rare: 5, sometimes: 3, often: 1, unknown: 3 }[a.exceptions];
  let excReason = { rare: "Few deviations: the standard path covers almost every case.", sometimes: "Some deviations need a manual route.", often: "Many deviations: most of the work is exception handling.", unknown: "Not known yet, so a neutral 3 is suggested." }[a.exceptions];
  let exc = exceptions;
  if (a.exceptions === "unknown") measureNext.push("Count the exceptions over one month: how many cases deviated from the standard path?");
  if (RE_EXCEPTIONS.test(d) && exc > 3) { exc = 3; excReason += " Your description mentions exceptions or special cases, so the score is capped at 3."; }

  // Risk
  let risk = { none: 5, light: 4, mandatory: 2 }[a.review];
  let riskReason = { none: "No mandatory review: low risk.", light: "A light review (sampling or four-eyes) is easy to keep in the flow.", mandatory: "Mandatory review for every case limits how much can be automated." }[a.review];
  if (RE_SENSITIVE.test(d) && risk > 3) { risk = 3; riskReason += " Your description involves money, contracts or personal data, so the score is capped at 3 and a human check should stay in place."; }

  // Standardisation
  let standardisation: number | null;
  let stdReason: string;
  if (input.baselineKind === "measured" && input.measurementCount >= MIN_MEASUREMENTS) {
    standardisation = null;
    stdReason = "Taken from the spread of your measurements (variation), not from an opinion.";
  } else {
    const s = { yes: 5, partly: 3, no: 1, unknown: null }[a.standard];
    standardisation = s;
    stdReason = s === null ? "Not known. Measure several cases: a wide spread means there is no standard way of working."
      : { 5: "A documented standard that people follow.", 3: "A partly followed standard.", 1: "No standard: everyone works differently, so standardise first." }[s as 1 | 3 | 5]!;
  }

  // What to measure next (never numbers or amounts, only what to go and find out)
  if (d.trim().length < 20) measureNext.unshift("Describe the process in a sentence or two (what comes in, what goes out, who does it).");
  if (input.baselineKind !== "measured") measureNext.push("Time at least 10 real cases (minutes per case) instead of estimating.");
  else if (input.measurementCount < MIN_MEASUREMENTS) measureNext.push(`Add measurements until you have at least ${MIN_MEASUREMENTS} (10 is better).`);
  measureNext.push("Verify the monthly volume with a system export or logbook.");
  measureNext.push("Agree with management which freed hours become real savings (the realisation factor).");

  return {
    feasibility: { standardisation, dataQuality, systems, exceptions: exc, risk },
    reasons: { standardisation: stdReason, dataQuality: dqReason, systems: sysReason, exceptions: excReason, risk: riskReason },
    measureNext,
  };
}

export const demoAssistant: AssistantProvider = {
  mode: "demo",
  suggest: (input) => Promise.resolve(suggestFeasibility(input)),
};

/** Only demo mode exists in the browser build. Live mode needs the local proxy (documented, not built). */
export function getAssistant(mode: "demo" | "live" = "demo"): AssistantProvider {
  if (mode === "live") throw new Error("Live mode needs the local proxy with ANTHROPIC_API_KEY in .env (not built yet). Use demo mode.");
  return demoAssistant;
}
