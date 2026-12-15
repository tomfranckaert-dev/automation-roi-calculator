/**
 * Single source for metric definitions (used by tooltips and docs/data-dictionary.md),
 * portfolio medians, "vs. median" comparisons and the KPI tiles.
 * "Calculated fields as code": pure functions, unit-tested.
 */
import { eur, pct } from "./format";
import { median, type ProcessAnalysis } from "./portfolio";

/** Data type per DASHBOARD-STANDARD.md. The Scanner has no allocated figures; everything is an actual measurement or an assumption. */
export type DataType = "actual" | "allocated" | "assumption";
export const TYPE_LABEL: Record<DataType, string> = { actual: "Actual", allocated: "Allocated", assumption: "Assumption" };

export interface Definition {
  label: string;
  unit: string;
  formula: string;
  source: string;
  type: DataType;
}

export const DEFINITIONS = {
  minutes: {
    label: "Minutes per task (expected)", unit: "minutes",
    formula: "Median of the measured minutes; PERT mean ((min + 4 × likely + max) / 6) for an estimated range; the entered value for a single estimate",
    source: "Baseline measurement or estimate", type: "actual",
  },
  cv: {
    label: "Variation (CV)", unit: "ratio",
    formula: "Standard deviation ÷ mean of the times, with outliers left out unless re-included. For an estimated range: PERT standard deviation ((max − min) / 6) ÷ PERT mean. Above 0.30 means no standard way of working",
    source: "Baseline measurement", type: "actual",
  },
  evidence: {
    label: "Evidence", unit: "label",
    formula: "Measured (n, number of outliers) is the strongest, Estimated range is medium, Single estimate is the weakest",
    source: "How the baseline was entered", type: "actual",
  },
  capacityGain: {
    label: "Capacity gain", unit: "€ per year",
    formula: "Minutes per task ÷ 60 × tasks per month × 12 × time saved % × hourly cost. Freed time, not cash",
    source: "Calculated from the process inputs", type: "assumption",
  },
  realisableSavings: {
    label: "Realisable savings", unit: "€ per year",
    formula: "Capacity gain × realisation factor (the share of freed hours that becomes real cash savings)",
    source: "Calculated from the process inputs", type: "assumption",
  },
  runningCosts: {
    label: "Running costs", unit: "€ per year",
    formula: "Software + AI API + maintenance per year",
    source: "Entered per process", type: "assumption",
  },
  impact: {
    label: "Impact", unit: "€ per year",
    formula: "Expected net benefit per year = realisable savings − running costs. Vertical axis of the PICK chart",
    source: "Calculated from the process inputs (ROI model)", type: "assumption",
  },
  complexity: {
    label: "Complexity", unit: "score 0 to 1",
    formula: "(5 − mean of the five feasibility scores) ÷ 4, where 5 is the most favourable score. 0 = easy, 1 = hard",
    source: "Feasibility scores entered or suggested", type: "assumption",
  },
  effort: {
    label: "Effort", unit: "score 0 to 1",
    formula: "0.5 × (implementation cost ÷ highest implementation cost in the portfolio) + 0.5 × complexity. Horizontal axis of the PICK chart",
    source: "Calculated", type: "assumption",
  },
  quadrant: {
    label: "PICK quadrant", unit: "category",
    formula: "Implement: impact ≥ threshold and effort ≤ threshold. Challenge: high impact, high effort. Possible: low impact, low effort. Kill: low impact, high effort. Thresholds default to the portfolio medians and can be adjusted",
    source: "Calculated", type: "assumption",
  },
  standardiseFirst: {
    label: "Standardise first", unit: "flag",
    formula: "Set when CV > 0.30 or the standardisation score is 2 or lower: improve the process before automating it",
    source: "Calculated", type: "assumption",
  },
  wave: {
    label: "Roadmap wave", unit: "category",
    formula: "Wave 1: Implement without the standardise flag. Wave 2: Challenge, plus Implement items that must be standardised first. Backlog: Possible. Not recommended: Kill",
    source: "Calculated", type: "assumption",
  },
  cumulative: {
    label: "Cumulative net benefit", unit: "€",
    formula: "Per process: minus the implementation cost in the wave's start month, plus net benefit per year ÷ 12 for every month after. Conservative uses the lower-quartile minutes and the conservative scenario factors",
    source: "Calculated", type: "assumption",
  },
  payback: {
    label: "Payback", unit: "months",
    formula: "Implementation cost ÷ net benefit per year × 12",
    source: "Calculated", type: "assumption",
  },
  roi: {
    label: "ROI", unit: "%",
    formula: "(total benefit − total cost) ÷ total cost over the horizon",
    source: "Calculated", type: "assumption",
  },
  realisationFactor: {
    label: "Realisation factor (scenario)", unit: "multiplier",
    formula: "Scenario parameter: multiplies every process's realisation factor (capped at 100%). 1.0 = your own assumptions",
    source: "Scenario slider", type: "assumption",
  },
} as const satisfies Record<string, Definition>;

export type MetricKey = keyof typeof DEFINITIONS;

/** One-line text for tooltips: definition and data type. */
export function definitionText(k: MetricKey): string {
  const d: Definition = DEFINITIONS[k];
  return `${d.formula}. Type: ${TYPE_LABEL[d.type]}.`;
}

// ---------- Comparison to the portfolio median ----------

export function portfolioMedians(all: ProcessAnalysis[]): { impact: number; effort: number } {
  return { impact: median(all.map((a) => a.impact)), effort: median(all.map((a) => a.effort)) };
}

/** "229% above the portfolio median (€4,270)". Pure text helper. */
export function vsMedian(value: number, med: number, format: (n: number) => string = (n) => String(n)): string {
  if (med === 0) return value === 0 ? `equal to the portfolio median (${format(med)})` : `portfolio median is ${format(med)}`;
  if (value === med) return `equal to the portfolio median (${format(med)})`;
  const diff = Math.round((Math.abs(value - med) / Math.abs(med)) * 100);
  return `${diff}% ${value > med ? "above" : "below"} the portfolio median (${format(med)})`;
}

// ---------- KPI tiles ----------

export interface KpiTile {
  id: string;
  label: string;
  value: string;
  unit: string;
  comparison: string;
  source: string;
}

export const KPI_SOURCE = "Source: your inputs and baselines (demo data is fictional)";

/** Four KPI tiles for the filtered view, each compared with the whole portfolio. */
export function kpiTiles(filtered: ProcessAnalysis[], all: ProcessAnalysis[]): KpiTile[] {
  const sum = (xs: ProcessAnalysis[]) => xs.reduce((s, a) => s + a.impact, 0);
  const total = sum(all);
  const inView = sum(filtered);
  const quick = filtered.filter((a) => a.quadrant === "implement");
  const measured = filtered.filter((a) => a.source.startsWith("Measured")).length;
  const single = filtered.filter((a) => a.source === "Single estimate").length;
  return [
    {
      id: "benefit", label: "Net benefit per year (expected)", value: eur(inView), unit: "per year",
      comparison: total > 0 && all.length !== filtered.length ? `${pct(inView / total)} of the portfolio total (${eur(total)})` : `portfolio total ${eur(total)}`,
      source: KPI_SOURCE,
    },
    {
      id: "count", label: "Processes in view", value: String(filtered.length), unit: "processes",
      comparison: `of ${all.length} in the portfolio`, source: KPI_SOURCE,
    },
    {
      id: "quick", label: "Quick wins (Implement)", value: String(quick.length), unit: "processes",
      comparison: quick.length ? `${eur(sum(quick))} per year together` : "none in this view", source: KPI_SOURCE,
    },
    {
      id: "evidence", label: "Measured baselines", value: filtered.length ? `${measured} of ${filtered.length}` : "0 of 0", unit: "processes",
      comparison: `${single} rely on a single estimate`, source: KPI_SOURCE,
    },
  ];
}
