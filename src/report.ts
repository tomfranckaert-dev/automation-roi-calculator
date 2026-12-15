/** Executive report logic: which three processes to start with, and the one-sentence decision. Pure, unit-tested. */
import { eur } from "./format";
import type { ProcessAnalysis, Quadrant } from "./portfolio";

const PRIORITY: Record<Quadrant, number> = { implement: 0, challenge: 1, possible: 2, kill: 3 };

/** Top three: Implement before Challenge before Possible, highest impact first inside a group; Kill and zero or negative impact never qualify. */
export function topThree(analyses: ProcessAnalysis[]): ProcessAnalysis[] {
  return analyses
    .filter((a) => a.quadrant !== "kill" && a.impact > 0)
    .sort((a, b) => PRIORITY[a.quadrant] - PRIORITY[b.quadrant] || b.impact - a.impact)
    .slice(0, 3);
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
