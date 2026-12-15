/** Executive report logic: which three processes to start with, and the one-sentence decision. Pure, unit-tested. */
import { eur } from "./format";
import type { ProcessAnalysis, Quadrant } from "./portfolio";

const PRIORITY: Record<Quadrant, number> = { implement: 0, challenge: 1, possible: 2, kill: 3 };

const NO_PAYBACK = Number.POSITIVE_INFINITY;
const paybackOf = (a: ProcessAnalysis): number => a.roi.paybackMonths ?? NO_PAYBACK;
const returnPerEffort = (a: ProcessAnalysis): number => a.impact / Math.max(a.effort, 0.01);

/** Why a process is not recommended now, or null when it qualifies. */
export function exclusionReason(a: ProcessAnalysis, horizonMonths: number): string | null {
  if (a.quadrant === "kill") return "high effort, low impact";
  if (a.impact <= 0) return "no positive net benefit";
  const pb = paybackOf(a);
  if (pb > horizonMonths) {
    return pb === NO_PAYBACK ? `payback not reached within ${horizonMonths} months` : `payback about ${Math.round(pb)} months, beyond the ${horizonMonths}-month horizon`;
  }
  return null;
}

/**
 * Top three, ranked by quadrant (Implement, Challenge, Possible), then fastest payback, then impact per unit of effort.
 * Kill, non-positive impact and anything whose payback lies beyond the horizon never qualify.
 */
export function topThree(analyses: ProcessAnalysis[], horizonMonths = 36): ProcessAnalysis[] {
  return analyses
    .filter((a) => exclusionReason(a, horizonMonths) === null)
    .sort((a, b) => PRIORITY[a.quadrant] - PRIORITY[b.quadrant] || paybackOf(a) - paybackOf(b) || returnPerEffort(b) - returnPerEffort(a))
    .slice(0, 3);
}

/** Processes that are not recommended now, each with its reason (shown in the report). */
export function notRecommended(analyses: ProcessAnalysis[], horizonMonths = 36): { name: string; reason: string }[] {
  return analyses.flatMap((a) => {
    const reason = exclusionReason(a, horizonMonths);
    return reason ? [{ name: a.name, reason }] : [];
  });
}

export function decisionSentence(top: ProcessAnalysis[]): string {
  if (top.length === 0) return "No process in this view qualifies for automation on the current assumptions.";
  const names = top.map((a) => a.name);
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const total = top.reduce((s, a) => s + a.impact, 0);
  const flagged = top.filter((a) => a.standardiseFirst).map((a) => a.name);
  return `Start with ${list}: together an expected net benefit of ${eur(total)} per year.` +
    (flagged.length ? ` Standardise ${flagged.join(" and ")} before automating.` : "");
}
