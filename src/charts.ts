/**
 * Vega-Lite specifications and chart data tables (DASHBOARD-STANDARD.md).
 * Pure functions that return plain objects: no DOM, no Vega runtime, so they are unit-tested
 * (including a compile check against the real vega-lite compiler).
 *
 * Conventions: one fixed colour AND shape per department, one `hl` parameter per chart that the app uses
 * for cross-view hover highlight (non-matching marks dim to 30%, they never disappear), tooltips with definitions.
 */
import type { CsvColumn } from "./csv";
import { eur } from "./format";
import { definitionText, vsMedian } from "./metrics";
import type { ProcessAnalysis, Quadrant } from "./portfolio";
import type { CumulativePoint, Roadmap, Wave } from "./roadmap";
import { WAVE_LABELS } from "./roadmap";
import { SENSITIVITY_RANGES, type SensitiveKey, type SensitivityRow } from "./roi";

export type Spec = Record<string, unknown>;

const SCHEMA = "https://vega.github.io/schema/vega-lite/v6.json";
const GRAPHITE = "#363D45";
const SLATE = "#626D77";
const STEEL = "#709CB3";
const DEEP = "#42677C";
const BORDER = "#DCE3E7";
const MIST = "#E8F0F4";

export const DIM_OPACITY = 0.3;
/** Highlight rule: everything is visible unless a process is highlighted, then the others dim. */
const OPACITY = { condition: { test: "hl === null || datum.id === hl", value: 1 }, value: DIM_OPACITY };
const HL_PARAM = [{ name: "hl", value: null }];

export const QUADRANT_LABEL: Record<Quadrant, string> = {
  implement: "Implement", challenge: "Challenge", possible: "Possible", kill: "Kill",
};

export const INPUT_LABELS: Record<SensitiveKey, string> = {
  minutesPerTask: "Minutes per task", tasksPerMonth: "Tasks per month", hourlyRate: "Hourly cost",
  savingPct: "Time saved", realisationPct: "Realisation factor", implementationCost: "Implementation cost",
  softwareCostYearly: "Software", aiApiCostYearly: "AI API", maintenanceCostYearly: "Maintenance",
};

/** Brand theme for every chart (tf-brand: ivory/graphite/steel, Inter, no decoration). */
export const BRAND_CONFIG: Spec = {
  background: "#FFFFFF",
  font: "Inter, Arial, sans-serif",
  view: { stroke: null },
  axis: { labelColor: SLATE, titleColor: GRAPHITE, gridColor: MIST, domainColor: BORDER, tickColor: BORDER, labelFontSize: 12, titleFontSize: 12, titleFontWeight: 600, titlePadding: 10 },
  legend: { labelColor: GRAPHITE, titleColor: GRAPHITE, labelFontSize: 12, titleFontSize: 12, orient: "bottom", symbolSize: 120 },
  text: { font: "Inter, Arial, sans-serif", color: GRAPHITE, fontSize: 12 },
  title: { font: "Manrope, Arial, sans-serif", color: GRAPHITE },
};

// ---------- One fixed colour and shape per department ----------

export const DEPARTMENT_COLORS = ["#42677C", "#709CB3", "#B07A4A", "#6B8F71", "#363D45", "#8C6A8F"];
/** Fixed colours for the departments of the demo data; other names take the remaining palette colours in sorted order. */
export const FIXED_DEPARTMENT_COLORS: Record<string, string> = { "Customer Service": "#42677C", Finance: "#709CB3", HR: "#B07A4A", Operations: "#6B8F71" };
export const DEPARTMENT_SHAPES = ["circle", "square", "triangle-up", "diamond", "cross", "triangle-down"];

export interface DepartmentScale {
  domain: string[];
  range: string[];
  shapes: string[];
}

/** Assignment depends only on the sorted list of ALL departments, so it stays identical in every view and under any filter. */
export function departmentScale(allDepartments: string[]): DepartmentScale {
  const domain = [...new Set(allDepartments)].sort();
  const free = DEPARTMENT_COLORS.filter((c) => !domain.some((d) => FIXED_DEPARTMENT_COLORS[d] === c));
  let next = 0;
  return {
    domain,
    range: domain.map((d) => FIXED_DEPARTMENT_COLORS[d] ?? free[next++ % free.length] ?? DEPARTMENT_COLORS[0]!),
    shapes: domain.map((_, i) => DEPARTMENT_SHAPES[i % DEPARTMENT_SHAPES.length]!),
  };
}

// ---------- Label placement (keeps point labels readable) ----------

/** Approximate plot geometry in pixels, used only to keep labels from overlapping. */
export const LABEL_GEOMETRY = { width: 900, height: 380, charWidth: 6.4, lineHeight: 15, markerRadius: 11, dx: 13 };

export interface LabelInput { id: string; effort: number; impact: number; label: string }

/**
 * Chooses a vertical shift (in data units of impact) for each label so that labels do not overlap each other
 * or other points. Greedy, deterministic: labels are placed from top to bottom and try small vertical
 * shifts in a fixed order. Returns a map id -> label y position (impact units).
 */
export function placeLabels(items: LabelInput[], yMin: number, yMax: number, geo = LABEL_GEOMETRY): Map<string, number> {
  const toPx = (it: LabelInput) => ({ x: it.effort * geo.width, y: ((yMax - it.impact) / (yMax - yMin || 1)) * geo.height });
  const rectOverlap = (a: { x1: number; x2: number; y1: number; y2: number }, b: typeof a) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
  const markers = items.map((it) => { const p = toPx(it); return { id: it.id, x1: p.x - geo.markerRadius, x2: p.x + geo.markerRadius, y1: p.y - geo.markerRadius, y2: p.y + geo.markerRadius }; });
  const placed: { x1: number; x2: number; y1: number; y2: number }[] = [];
  const out = new Map<string, number>();
  const shifts = [0, 1, -1, 2, -2, 3, -3, 4, -4].map((k) => k * geo.lineHeight);
  for (const it of [...items].sort((a, b) => b.impact - a.impact || a.id.localeCompare(b.id))) {
    const p = toPx(it);
    const w = it.label.length * geo.charWidth;
    const right = it.effort <= 0.62; // same rule as the chart: left-aligned labels sit to the right of the point
    const x1 = right ? p.x + geo.dx : p.x - geo.dx - w;
    let chosen = shifts[0]!;
    let rect = { x1, x2: x1 + w, y1: p.y - geo.lineHeight / 2, y2: p.y + geo.lineHeight / 2 };
    for (const sh of shifts) {
      const r = { x1, x2: x1 + w, y1: p.y + sh - geo.lineHeight / 2, y2: p.y + sh + geo.lineHeight / 2 };
      if (!placed.some((q) => rectOverlap(r, q)) && !markers.some((m) => m.id !== it.id && rectOverlap(r, m))) { chosen = sh; rect = r; break; }
    }
    placed.push(rect);
    out.set(it.id, it.impact - (chosen / geo.height) * (yMax - yMin));
  }
  return out;
}

const colorEnc = (s: DepartmentScale, columns?: number) => ({ field: "department", type: "nominal", scale: { domain: s.domain, range: s.range }, legend: { title: "Department", ...(columns ? { columns } : {}) } });
const shapeEnc = (s: DepartmentScale, columns?: number) => ({ field: "department", type: "nominal", scale: { domain: s.domain, range: s.shapes }, legend: { title: "Department", ...(columns ? { columns } : {}) } });

// ---------- PICK chart ----------

export interface PickRow {
  id: string;
  name: string;
  department: string;
  impact: number;
  effort: number;
  quadrant: Quadrant;
  flag: boolean;
  /** Direct label drawn next to the point; flagged processes say so in text (not colour alone). */
  label: string;
  tipProcess: string;
  tipImpact: string;
  tipEffort: string;
  tipQuadrant: string;
  tipEvidence: string;
  tipDefinitions: string;
}

export function pickRows(analyses: ProcessAnalysis[], medians: { impact: number; effort: number }): PickRow[] {
  return analyses.map((a) => ({
    id: a.id, name: a.name, department: a.department, impact: Math.round(a.impact), effort: Number(a.effort.toFixed(3)),
    quadrant: a.quadrant, flag: a.standardiseFirst,
    label: a.standardiseFirst ? `${a.name} (standardise first)` : a.name,
    tipProcess: `${a.name} (${a.department})`,
    tipImpact: `${eur(a.impact)} per year, ${vsMedian(a.impact, medians.impact, eur)}`,
    tipEffort: `${a.effort.toFixed(2)} (0 = low, 1 = high), ${vsMedian(a.effort, medians.effort, (n) => n.toFixed(2))}`,
    tipQuadrant: `${QUADRANT_LABEL[a.quadrant]}${a.standardiseFirst ? ", standardise first" : ""}`,
    tipEvidence: `${a.source}${a.cv !== null ? `, variation (CV) ${a.cv.toFixed(2)}` : ""}`,
    tipDefinitions: `Impact: ${definitionText("impact")} Effort: ${definitionText("effort")}`,
  }));
}

export const PICK_COLUMNS: CsvColumn[] = [
  { key: "name", label: "Process" }, { key: "department", label: "Department" },
  { key: "impact", label: "Impact (EUR per year)" }, { key: "effort", label: "Effort (0-1)" },
  { key: "quadrant", label: "PICK quadrant" }, { key: "standardise", label: "Standardise first" }, { key: "evidence", label: "Evidence" },
];
export function pickTable(rows: PickRow[], analyses: ProcessAnalysis[]): Record<string, unknown>[] {
  return rows.map((r, i) => ({
    name: r.name, department: r.department, impact: r.impact, effort: r.effort, quadrant: QUADRANT_LABEL[r.quadrant],
    standardise: r.flag ? "yes" : "no", evidence: analyses[i]?.source ?? "",
  }));
}

const PICK_TOOLTIP = [
  { field: "tipProcess", title: "Process" }, { field: "tipImpact", title: "Impact" }, { field: "tipEffort", title: "Effort" },
  { field: "tipQuadrant", title: "PICK quadrant" }, { field: "tipEvidence", title: "Evidence" }, { field: "tipDefinitions", title: "Definitions" },
];

export interface PickOptions {
  /** Chart height in pixels (default 440). */
  height?: number;
  /** Approximate plot width in pixels, used only for label placement (default 900). */
  plotWidth?: number;
  /** Compact mode for small screens: no point labels (the tooltip and the data table carry the names). */
  compact?: boolean;
}

export function pickSpec(rows: PickRow[], thresholds: { impact: number; effort: number }, scale: DepartmentScale, opts: PickOptions = {}): Spec {
  const height = opts.height ?? 440;
  const impacts = rows.map((r) => r.impact).concat(thresholds.impact);
  const yMax = Math.max(1, Math.max(...impacts) * 1.18);
  const yMin = Math.min(0, Math.min(...impacts) * 1.18);
  const x = { field: "effort", type: "quantitative", scale: { domain: [0, 1], nice: false }, axis: { title: "Effort (0 = low, 1 = high)", format: ".1f", grid: false, values: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] } };
  const y = { field: "impact", type: "quantitative", scale: { domain: [yMin, yMax], nice: false }, axis: { title: "Impact: net benefit per year (€)", labelExpr: "'€' + format(datum.value, ',.0f')" } };
  const corner = (text: string, cx: number, cy: number, align: string, baseline: string) => ({
    data: { values: [{ cx, cy, text }] },
    mark: { type: "text", align, baseline, fontWeight: 700, fontSize: 13, color: SLATE, dx: align === "left" ? 8 : -8, dy: baseline === "top" ? 8 : -8 },
    encoding: { x: { field: "cx", type: "quantitative", scale: { domain: [0, 1] } }, y: { field: "cy", type: "quantitative", scale: { domain: [yMin, yMax] } }, text: { field: "text" } },
  });
  const labelY = { field: "labelY", type: "quantitative", scale: { domain: [yMin, yMax], nice: false } };
  const label = (filter: string, align: string, dx: number) => ({
    transform: [{ filter }],
    mark: { type: "text", align, dx, fontSize: 12 },
    encoding: { x, y: labelY, text: { field: "label" }, opacity: OPACITY },
  });
  const positions = placeLabels(rows, yMin, yMax, { ...LABEL_GEOMETRY, width: opts.plotWidth ?? LABEL_GEOMETRY.width, height: height - 60 });
  const data = rows.map((r) => ({ ...r, labelY: positions.get(r.id) ?? r.impact }));
  return {
    $schema: SCHEMA, width: "container", height, autosize: { type: "fit", contains: "padding" }, padding: { left: 5, right: 5, top: 5, bottom: 5 },
    description: "PICK chart: impact (net benefit per year) against effort for each process. Top left is Implement.",
    params: HL_PARAM, data: { values: data },
    layer: [
      { data: { values: [{ v: thresholds.effort }] }, mark: { type: "rule", strokeDash: [6, 4], color: SLATE }, encoding: { x: { field: "v", type: "quantitative", scale: { domain: [0, 1] } } } },
      { data: { values: [{ v: thresholds.impact }] }, mark: { type: "rule", strokeDash: [6, 4], color: SLATE }, encoding: { y: { field: "v", type: "quantitative", scale: { domain: [yMin, yMax] } } } },
      corner("IMPLEMENT", 0, yMax, "left", "top"), corner("CHALLENGE", 1, yMax, "right", "top"),
      corner("POSSIBLE", 0, yMin, "left", "bottom"), corner("KILL", 1, yMin, "right", "bottom"),
      { transform: [{ filter: "datum.flag" }], mark: { type: "point", shape: "circle", size: 900, filled: false, stroke: GRAPHITE, strokeDash: [3, 2], strokeWidth: 1.5 }, encoding: { x, y, opacity: OPACITY } },
      { mark: { type: "point", filled: true, size: 300, stroke: "#FFFFFF", strokeWidth: 1.5, cursor: "pointer" }, encoding: { x, y, color: colorEnc(scale, opts.compact ? 2 : undefined), shape: shapeEnc(scale, opts.compact ? 2 : undefined), opacity: OPACITY, tooltip: PICK_TOOLTIP } },
      ...(opts.compact ? [] : [label("datum.effort <= 0.62", "left", 13), label("datum.effort > 0.62", "right", -13)]),
    ],
    config: BRAND_CONFIG,
  };
}

// ---------- Roadmap: cumulative net benefit ----------

export interface CumulativeRow {
  month: number;
  scenario: "Expected" | "Conservative";
  value: number;
  endLabel: string;
  tipValue: string;
  tipDefinition: string;
}

export function cumulativeRows(points: CumulativePoint[]): CumulativeRow[] {
  const def = definitionText("cumulative");
  return points.flatMap((p) => [
    { month: p.month, scenario: "Expected" as const, value: Math.round(p.expected), endLabel: `Expected ${eur(p.expected)}`, tipValue: `${eur(p.expected)} after ${p.month} months`, tipDefinition: def },
    { month: p.month, scenario: "Conservative" as const, value: Math.round(p.conservative), endLabel: `Conservative ${eur(p.conservative)}`, tipValue: `${eur(p.conservative)} after ${p.month} months`, tipDefinition: def },
  ]);
}

export const CUMULATIVE_COLUMNS: CsvColumn[] = [
  { key: "month", label: "Month" }, { key: "expected", label: "Expected cumulative net benefit (EUR)" }, { key: "conservative", label: "Conservative cumulative net benefit (EUR)" },
];
export function cumulativeTable(points: CumulativePoint[]): Record<string, unknown>[] {
  return points.map((p) => ({ month: p.month, expected: Math.round(p.expected), conservative: Math.round(p.conservative) }));
}

export function cumulativeSpec(rows: CumulativeRow[], starts: { wave1: number; wave2: number; backlog: number }, height = 340): Spec {
  const x = { field: "month", type: "quantitative", scale: { domain: [0, 36], nice: false }, axis: { title: "Months from start", values: [0, 6, 12, 18, 24, 30, 36], grid: false } };
  const y = { field: "value", type: "quantitative", axis: { title: "Cumulative net benefit (€)", labelExpr: "'€' + format(datum.value, ',.0f')" } };
  const waveRows = [
    { month: starts.wave1, label: "Wave 1" }, { month: starts.wave2, label: "Wave 2" }, { month: starts.backlog, label: "Backlog" },
  ];
  return {
    $schema: SCHEMA, width: "container", height, autosize: { type: "fit", contains: "padding" }, padding: { left: 5, right: 175, top: 20, bottom: 5 },
    description: "Cumulative net benefit over 36 months, expected (solid line) and conservative (dashed line).",
    params: HL_PARAM, data: { values: rows },
    layer: [
      { data: { values: [{ y: 0 }] }, mark: { type: "rule", color: GRAPHITE, strokeWidth: 1 }, encoding: { y: { field: "y", type: "quantitative" } } },
      { data: { values: waveRows }, mark: { type: "rule", color: BORDER, strokeDash: [4, 4] }, encoding: { x: { field: "month", type: "quantitative", scale: { domain: [0, 36] } } } },
      { data: { values: waveRows }, mark: { type: "text", align: "left", baseline: "bottom", dx: 4, dy: -2, color: SLATE, fontSize: 11 }, encoding: { x: { field: "month", type: "quantitative", scale: { domain: [0, 36] } }, text: { field: "label" }, y: { value: 0 } } },
      {
        mark: { type: "line", strokeWidth: 2.5, color: DEEP, point: { filled: true, size: 28, color: DEEP } },
        encoding: {
          x, y,
          strokeDash: { field: "scenario", type: "nominal", scale: { domain: ["Expected", "Conservative"], range: [[1, 0], [6, 4]] }, legend: { title: "Scenario", symbolType: "stroke", symbolStrokeWidth: 2.5, symbolDash: undefined } },
          tooltip: [{ field: "scenario", title: "Scenario" }, { field: "tipValue", title: "Cumulative net benefit" }, { field: "tipDefinition", title: "Definition" }],
        },
      },
      { transform: [{ filter: "datum.month === 36" }], mark: { type: "text", align: "left", dx: 8, fontWeight: 600, fontSize: 12 }, encoding: { x, y, text: { field: "endLabel" } } },
    ],
    config: BRAND_CONFIG,
  };
}

// ---------- Roadmap: benefit per wave, stacked by department ----------

export interface WaveRow {
  id: string;
  wave: string;
  name: string;
  department: string;
  impact: number;
  tipProcess: string;
  tipImpact: string;
  tipDefinition: string;
}

export const WAVE_ORDER: Wave[] = ["wave1", "wave2", "backlog"];

export function waveRows(roadmap: Roadmap, medianImpact: number): WaveRow[] {
  return WAVE_ORDER.flatMap((w) => roadmap.waves[w].map((a) => ({
    id: a.id, wave: WAVE_LABELS[w], name: a.name, department: a.department, impact: Math.round(a.impact),
    tipProcess: `${a.name} (${a.department})`, tipImpact: `${eur(a.impact)} per year, ${vsMedian(a.impact, medianImpact, eur)}`,
    tipDefinition: definitionText("wave"),
  })));
}

export const WAVE_COLUMNS: CsvColumn[] = [
  { key: "wave", label: "Wave" }, { key: "name", label: "Process" }, { key: "department", label: "Department" }, { key: "impact", label: "Net benefit per year, expected (EUR)" },
];

export function waveBarsSpec(rows: WaveRow[], scale: DepartmentScale): Spec {
  const order = WAVE_ORDER.map((w) => WAVE_LABELS[w]);
  const totals = order.map((wave) => ({ wave, total: rows.filter((r) => r.wave === wave).reduce((s, r) => s + r.impact, 0) }));
  const y = { field: "wave", type: "nominal", sort: order, title: null, axis: { labelLimit: 200 } };
  return {
    $schema: SCHEMA, width: "container", height: 170, autosize: { type: "fit", contains: "padding" }, padding: { left: 5, right: 80, top: 5, bottom: 5 },
    description: "Expected net benefit per year of each roadmap wave, stacked by department.",
    params: HL_PARAM, data: { values: rows },
    layer: [
      {
        mark: { type: "bar", stroke: "#FFFFFF", strokeWidth: 1.5, cursor: "pointer" },
        encoding: {
          y, x: { field: "impact", type: "quantitative", stack: "zero", axis: { title: "Net benefit per year (€), expected", labelExpr: "'€' + format(datum.value, ',.0f')" } },
          color: colorEnc(scale), opacity: OPACITY,
          tooltip: [{ field: "tipProcess", title: "Process" }, { field: "wave", title: "Wave" }, { field: "tipImpact", title: "Net benefit per year" }, { field: "tipDefinition", title: "Definition" }],
        },
      },
      { data: { values: totals }, mark: { type: "text", align: "left", dx: 6, fontWeight: 600 }, encoding: { y, x: { field: "total", type: "quantitative" }, text: { field: "total", type: "quantitative", format: ",.0f" } } },
    ],
    config: BRAND_CONFIG,
  };
}

// ---------- Sensitivity (tornado) ----------

export interface TornadoRow {
  key: SensitiveKey;
  label: string;
  band: string;
  reason: string;
  worst: number;
  best: number;
  base: number;
  swing: number;
  worstLabel: string;
  bestLabel: string;
  tipRange: string;
  tipDefinition: string;
}

export function tornadoRows(rows: SensitivityRow[], base: number): TornadoRow[] {
  return rows.map((r) => {
    const b = SENSITIVITY_RANGES[r.key];
    const band = `${Math.round((b.low - 1) * 100)}% to +${Math.round((b.high - 1) * 100)}%`;
    return {
      key: r.key, label: INPUT_LABELS[r.key], band, reason: b.reason,
      worst: Math.round(r.worst), best: Math.round(r.best), base: Math.round(base), swing: Math.round(r.swing),
      worstLabel: eur(r.worst), bestLabel: eur(r.best),
      tipRange: `${INPUT_LABELS[r.key]} ${band}: net result between ${eur(r.worst)} and ${eur(r.best)} (your estimate ${eur(base)})`,
      tipDefinition: `Band: ${b.reason}. These bands are judgement calls, not measurements. Net result = total benefit − total cost over the horizon. Type: Assumption.`,
    };
  });
}

export const TORNADO_COLUMNS: CsvColumn[] = [
  { key: "label", label: "Input" }, { key: "band", label: "Band (vs. your estimate)" }, { key: "worst", label: "Worst net result (EUR)" },
  { key: "best", label: "Best net result (EUR)" }, { key: "reason", label: "Why this band" },
];

export function tornadoSpec(rows: TornadoRow[]): Spec {
  const base = rows[0]?.base ?? 0;
  // Extra room on both sides so the end labels never run into the axis labels.
  const lo = Math.min(base, ...rows.map((r) => r.worst));
  const hi = Math.max(base, ...rows.map((r) => r.best));
  const pad = Math.max(1, (hi - lo) * 0.14);
  const domain = [lo - pad, hi + pad];
  const y = { field: "label", type: "nominal", sort: { field: "swing", order: "descending" }, title: null, axis: { labelLimit: 180 } };
  const xAxis = { title: "Net result over the horizon (€)", labelExpr: "'€' + format(datum.value, ',.0f')" };
  const tooltip = [{ field: "tipRange", title: "Range" }, { field: "reason", title: "Why this band" }, { field: "tipDefinition", title: "Definition" }];
  return {
    $schema: SCHEMA, width: "container", height: { step: 26 }, autosize: { type: "fit", contains: "padding" }, padding: { left: 5, right: 20, top: 25, bottom: 5 },
    description: "Tornado chart: effect on the net result when each input moves across its realistic band. Left of the line is downside, right is upside.",
    data: { values: rows },
    layer: [
      { mark: { type: "bar", color: SLATE, height: 14 }, encoding: { y, x: { field: "worst", type: "quantitative", axis: xAxis, scale: { domain, zero: false, nice: false } }, x2: { field: "base" }, tooltip } },
      { mark: { type: "bar", color: STEEL, height: 14 }, encoding: { y, x: { field: "base", type: "quantitative" }, x2: { field: "best" }, tooltip } },
      { mark: { type: "text", align: "right", dx: -5, fontSize: 11 }, encoding: { y, x: { field: "worst", type: "quantitative" }, text: { field: "worstLabel" } } },
      { mark: { type: "text", align: "left", dx: 5, fontSize: 11 }, encoding: { y, x: { field: "best", type: "quantitative" }, text: { field: "bestLabel" } } },
      { data: { values: [{ base, text: `Your estimate ${eur(base)}` }] }, mark: { type: "rule", color: GRAPHITE, strokeWidth: 2 }, encoding: { x: { field: "base", type: "quantitative" } } },
      { data: { values: [{ base, text: `Your estimate ${eur(base)}` }] }, mark: { type: "text", baseline: "bottom", dy: -6, fontWeight: 600, fontSize: 12 }, encoding: { x: { field: "base", type: "quantitative" }, y: { value: 0 }, text: { field: "text" } } },
    ],
    config: BRAND_CONFIG,
  };
}
