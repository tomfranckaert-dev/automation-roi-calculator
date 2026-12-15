/**
 * Baseline measurement: turns measured or estimated task durations (minutes)
 * into a defensible number plus a label that says how hard that number is.
 * Pure functions, no DOM.
 */

/** Coefficient of variation above which a process is considered not standardised. */
export const CV_THRESHOLD = 0.3;
/** Fewer measurements than this are flagged as too few. */
export const MIN_MEASUREMENTS = 5;
/** Outlier detection needs at least this many measurements. */
export const MIN_FOR_OUTLIERS = 4;
/** Tukey fence multiplier. */
export const TUKEY_K = 1.5;

// ---------- Parsing ----------

export interface ParseResult {
  values: number[];
  errors: string[];
}

/**
 * Parses minutes typed or pasted by a user.
 * Separators: whitespace, newlines, semicolons, or a comma followed by whitespace.
 * A comma between digits is a decimal comma ("5,5" = 5.5). Negatives and non-numbers are rejected.
 */
export function parseMeasurements(input: string): ParseResult {
  const values: number[] = [];
  const errors: string[] = [];
  const tokens = input.replace(/,(?=\s)/g, " ").split(/[\s;]+/).filter((t) => t.length > 0);
  for (const tok of tokens) {
    if (!/^-?\d+([.,]\d+)?$/.test(tok)) {
      errors.push(`"${tok}" is not a number`);
      continue;
    }
    const n = Number(tok.replace(",", "."));
    if (!Number.isFinite(n)) errors.push(`"${tok}" is not a valid number`);
    else if (n < 0) errors.push(`"${tok}" is negative`);
    else values.push(n);
  }
  return { values, errors };
}

// ---------- Statistics ----------

/** Quantile with linear interpolation between ranks (the common "type 7" definition). Input must be sorted. */
export function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) throw new Error("quantile of empty list");
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (pos - lo) * (sorted[hi]! - sorted[lo]!);
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Sample standard deviation (n-1). Zero for fewer than two values. */
function sampleStdev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

export interface BaselineSummary {
  n: number;
  mean: number;
  median: number;
  q1: number;
  q3: number;
  iqr: number;
  lowerFence: number;
  upperFence: number;
  /** Indices (in the original order) flagged as outliers. They are never removed from the data. */
  outlierIndices: number[];
  /** Indices of the flagged outliers the user chose to keep in the spread calculation. */
  reincluded: number[];
  /** Number of values used for stdev and CV (all values minus outliers that are not re-included). */
  cleanN: number;
  cleanMean: number;
  cleanStdev: number;
  /** Coefficient of variation of the clean values; null when it cannot be computed. */
  cv: number | null;
  flags: { tooFew: boolean; highVariation: boolean };
}

/**
 * Summarises measurements. Median, quartiles and mean use all values (the median is robust).
 * Outliers (Tukey 1.5 × IQR) are flagged and left out of the spread (stdev, CV) unless re-included by index.
 */
export function summarise(values: number[], reincluded: number[] = []): BaselineSummary {
  if (values.length === 0) throw new Error("No measurements");
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - TUKEY_K * iqr;
  const upperFence = q3 + TUKEY_K * iqr;

  const outlierIndices: number[] = [];
  if (values.length >= MIN_FOR_OUTLIERS) {
    values.forEach((v, i) => {
      if (v < lowerFence || v > upperFence) outlierIndices.push(i);
    });
  }
  const keep = new Set(reincluded.filter((i) => outlierIndices.includes(i)));
  const clean = values.filter((_, i) => !outlierIndices.includes(i) || keep.has(i));
  const cleanMean = mean(clean);
  const cleanStdev = sampleStdev(clean);
  const cv = clean.length >= 2 && cleanMean > 0 ? cleanStdev / cleanMean : null;

  return {
    n: values.length, mean: mean(values), median, q1, q3, iqr, lowerFence, upperFence,
    outlierIndices, reincluded: [...keep], cleanN: clean.length, cleanMean, cleanStdev, cv,
    flags: { tooFew: values.length < MIN_MEASUREMENTS, highVariation: cv !== null && cv > CV_THRESHOLD },
  };
}

// ---------- Three-point (PERT) estimate ----------

export interface RangeEstimate {
  min: number;
  likely: number;
  max: number;
  /** PERT mean: (min + 4 × likely + max) / 6. */
  mean: number;
  /** PERT standard deviation: (max − min) / 6. */
  stdev: number;
  cv: number | null;
}

export function fromRange(min: number, likely: number, max: number): RangeEstimate {
  for (const v of [min, likely, max]) {
    if (!Number.isFinite(v) || v < 0) throw new Error("Range values must be numbers ≥ 0");
  }
  if (!(min <= likely && likely <= max)) throw new Error("Range must satisfy min ≤ likely ≤ max");
  const m = (min + 4 * likely + max) / 6;
  const stdev = (max - min) / 6;
  return { min, likely, max, mean: m, stdev, cv: m > 0 ? stdev / m : null };
}

// ---------- Baseline as stored on a process ----------

export type Baseline =
  | { kind: "measured"; values: number[]; reincluded: number[] }
  | { kind: "range"; min: number; likely: number; max: number }
  | { kind: "single"; minutes: number };

export interface ScenarioMinutes {
  conservative: number;
  expected: number;
  optimistic: number;
}

/**
 * Minutes per task for each scenario. Measured: Q1 / median / Q3. Range: min / PERT mean / max.
 * Single estimate: the same number three times (there is no information about spread).
 * Note: fewer minutes means a smaller saving, so the "conservative" scenario uses the low end.
 */
export function scenarioMinutes(b: Baseline): ScenarioMinutes {
  switch (b.kind) {
    case "measured": {
      const s = summarise(b.values, b.reincluded);
      return { conservative: s.q1, expected: s.median, optimistic: s.q3 };
    }
    case "range": {
      const r = fromRange(b.min, b.likely, b.max);
      return { conservative: r.min, expected: r.mean, optimistic: r.max };
    }
    case "single":
      return { conservative: b.minutes, expected: b.minutes, optimistic: b.minutes };
  }
}

/** Coefficient of variation of the baseline; null when unknown (single estimate or too little data). */
export function baselineCv(b: Baseline): number | null {
  switch (b.kind) {
    case "measured": return summarise(b.values, b.reincluded).cv;
    case "range": return fromRange(b.min, b.likely, b.max).cv;
    case "single": return null;
  }
}

/** Human-readable label for how hard the number is. */
export function sourceLabel(b: Baseline): string {
  switch (b.kind) {
    case "measured": {
      const s = summarise(b.values, b.reincluded);
      const o = s.outlierIndices.length;
      return `Measured (n=${s.n}${o > 0 ? `, ${o} outlier${o === 1 ? "" : "s"}` : ""})`;
    }
    case "range": return "Estimated range";
    case "single": return "Single estimate";
  }
}

/** Strength of evidence: measured with enough data > estimated range > single estimate. */
export type Reliability = "strong" | "medium" | "weak";
export function reliability(b: Baseline): Reliability {
  if (b.kind === "measured") return b.values.length >= MIN_MEASUREMENTS ? "strong" : "medium";
  return b.kind === "range" ? "medium" : "weak";
}
