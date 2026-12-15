/**
 * Guided tour (story points): six steps through the dashboard. Each step names the view, the element to
 * highlight and one sentence on what you see and why it matters. Pure data plus a hash builder.
 */
import { buildHash, EMPTY_FILTERS, type FilterState, type Route, type WhatIf, DEFAULT_WHATIF } from "./filters";
import type { Portfolio } from "./portfolio";

export interface TourStep {
  id: "processes" | "baseline" | "feasibility" | "pick" | "roadmap" | "report";
  title: string;
  /** What you see, and why it matters. */
  text: string;
  route: Route;
  /** CSS selector of the element to highlight. */
  target: string;
  /** Opens the first process (the step is about one process's form). */
  needsProcess?: boolean;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: "processes", title: "1. Processes", route: "processes", target: "#process-table",
    text: "Every process you might automate, how often it runs and how well it has been measured. You cannot prioritise what you have not listed.",
  },
  {
    id: "baseline", title: "2. Baseline", route: "processes", target: "#baseline-panel", needsProcess: true,
    text: "Measured times give a median and a spread; outliers are flagged, never deleted. A number you measured beats a gut feeling, and a wide spread means: standardise first.",
  },
  {
    id: "feasibility", title: "3. Feasibility", route: "processes", target: "#feasibility-panel", needsProcess: true,
    text: "Five scores from 1 to 5: how standard, how clean the data, how many systems, how many exceptions, how risky. Effort is more than the price of the build.",
  },
  {
    id: "pick", title: "4. PICK chart", route: "matrix", target: "#chart-pick",
    text: "Impact against effort. Top left (Implement) is where to start. Click a point to open its business case, hover to compare it with the portfolio median.",
  },
  {
    id: "roadmap", title: "5. Roadmap", route: "roadmap", target: "#chart-roadmap",
    text: "Waves in the order they should be built, and the cumulative net benefit over 36 months, conservative against expected. This shows when the investment pays back.",
  },
  {
    id: "report", title: "6. Report", route: "report", target: "#report-page",
    text: "One page for the decision-maker: top three, PICK chart, roadmap and every assumption. Print it or save it as a PDF.",
  },
];

/** Hash to navigate to for a step; keeps the current filters and what-if values so the tour does not reset the view. */
export function tourHash(step: TourStep, pf: Portfolio, filters: FilterState = EMPTY_FILTERS, whatIf: WhatIf = DEFAULT_WHATIF): string {
  const id = step.needsProcess ? (pf.processes[0]?.id ?? null) : null;
  return buildHash({ route: step.route, id, filters, whatIf });
}
