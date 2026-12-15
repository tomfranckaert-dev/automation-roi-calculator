/**
 * Persistence: JSON export/import with strict validation, plus localStorage wrappers.
 * Imported files are untrusted: every field is type- and range-checked and rebuilt, unknown keys are dropped.
 * Nothing leaves the browser.
 */
import type { Baseline } from "./baseline";
import type { Feasibility, Portfolio, Process } from "./portfolio";
import { FEASIBILITY_KEYS } from "./portfolio";

export const STORAGE_KEY = "tf-opportunity-scanner/portfolio/v1";
export const MAX_FILE_CHARS = 2_000_000;
export const MAX_PROCESSES = 200;
export const MAX_MEASUREMENTS = 1000;

export type ImportResult = { ok: true; portfolio: Portfolio } | { ok: false; errors: string[] };

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

class Collector {
  errors: string[] = [];
  str(v: unknown, path: string, max: number, required = true): string {
    if (typeof v !== "string") { this.errors.push(`${path} must be text`); return ""; }
    if (required && v.trim() === "") this.errors.push(`${path} must not be empty`);
    if (v.length > max) { this.errors.push(`${path} is longer than ${max} characters`); return v.slice(0, max); }
    return v;
  }
  num(v: unknown, path: string, min: number, max: number): number {
    if (typeof v !== "number" || !Number.isFinite(v)) { this.errors.push(`${path} must be a number`); return min; }
    if (v < min || v > max) { this.errors.push(`${path} must be between ${min} and ${max}`); return Math.min(max, Math.max(min, v)); }
    return v;
  }
  int(v: unknown, path: string, min: number, max: number): number {
    const n = this.num(v, path, min, max);
    if (Number.isFinite(n) && !Number.isInteger(n)) this.errors.push(`${path} must be a whole number`);
    return n;
  }
}

function validateBaseline(v: unknown, path: string, c: Collector): Baseline {
  const fallback: Baseline = { kind: "single", minutes: 0 };
  if (!isObj(v)) { c.errors.push(`${path} must be an object`); return fallback; }
  if (v.kind === "single") return { kind: "single", minutes: c.num(v.minutes, `${path}.minutes`, 0, 100_000) };
  if (v.kind === "range") {
    const min = c.num(v.min, `${path}.min`, 0, 100_000);
    const likely = c.num(v.likely, `${path}.likely`, 0, 100_000);
    const max = c.num(v.max, `${path}.max`, 0, 100_000);
    if (!(min <= likely && likely <= max)) c.errors.push(`${path} must satisfy min ≤ likely ≤ max`);
    return { kind: "range", min, likely, max };
  }
  if (v.kind === "measured") {
    if (!Array.isArray(v.values) || v.values.length < 1 || v.values.length > MAX_MEASUREMENTS) {
      c.errors.push(`${path}.values must be a list of 1 to ${MAX_MEASUREMENTS} numbers`);
      return fallback;
    }
    const values = v.values.map((x, i) => c.num(x, `${path}.values[${i}]`, 0, 100_000));
    const rawRe = Array.isArray(v.reincluded) ? v.reincluded : [];
    const reincluded = rawRe.map((x, i) => c.int(x, `${path}.reincluded[${i}]`, 0, values.length - 1));
    return { kind: "measured", values, reincluded };
  }
  c.errors.push(`${path}.kind must be "measured", "range" or "single"`);
  return fallback;
}

function validateFeasibility(v: unknown, path: string, c: Collector): Feasibility {
  const out: Feasibility = { standardisation: null, dataQuality: 3, systems: 3, exceptions: 3, risk: 3 };
  if (!isObj(v)) { c.errors.push(`${path} must be an object`); return out; }
  for (const k of FEASIBILITY_KEYS) {
    if (k === "standardisation" && v[k] === null) { out.standardisation = null; continue; }
    out[k] = c.int(v[k], `${path}.${k}`, 1, 5);
  }
  return out;
}

function validateProcess(v: unknown, i: number, c: Collector): Process | null {
  const path = `processes[${i}]`;
  if (!isObj(v)) { c.errors.push(`${path} must be an object`); return null; }
  const costs = isObj(v.costs) ? v.costs : (c.errors.push(`${path}.costs must be an object`), {});
  return {
    id: c.str(v.id, `${path}.id`, 64),
    name: c.str(v.name, `${path}.name`, 120),
    department: c.str(v.department, `${path}.department`, 80, false),
    description: c.str(v.description ?? "", `${path}.description`, 2000, false),
    tasksPerMonth: c.num(v.tasksPerMonth, `${path}.tasksPerMonth`, 0, 1_000_000),
    hourlyRate: c.num(v.hourlyRate, `${path}.hourlyRate`, 0, 10_000),
    baseline: validateBaseline(v.baseline, `${path}.baseline`, c),
    savingPct: c.num(v.savingPct, `${path}.savingPct`, 0, 1),
    realisationPct: c.num(v.realisationPct, `${path}.realisationPct`, 0, 1),
    costs: {
      implementationCost: c.num(costs.implementationCost, `${path}.costs.implementationCost`, 0, 1e9),
      softwareCostYearly: c.num(costs.softwareCostYearly, `${path}.costs.softwareCostYearly`, 0, 1e9),
      aiApiCostYearly: c.num(costs.aiApiCostYearly, `${path}.costs.aiApiCostYearly`, 0, 1e9),
      maintenanceCostYearly: c.num(costs.maintenanceCostYearly, `${path}.costs.maintenanceCostYearly`, 0, 1e9),
    },
    feasibility: validateFeasibility(v.feasibility, `${path}.feasibility`, c),
  };
}

/** Validates unknown data and returns a clean Portfolio (unknown keys dropped) or a list of errors. */
export function validatePortfolio(data: unknown): ImportResult {
  const c = new Collector();
  if (!isObj(data)) return { ok: false, errors: ["The file must contain a JSON object"] };
  if (data.schemaVersion !== 1) return { ok: false, errors: [`Unsupported schemaVersion (expected 1)`] };
  if (!Array.isArray(data.processes)) return { ok: false, errors: ["processes must be a list"] };
  if (data.processes.length > MAX_PROCESSES) return { ok: false, errors: [`At most ${MAX_PROCESSES} processes are allowed`] };

  const th = isObj(data.thresholds) ? data.thresholds : (c.errors.push("thresholds must be an object"), {});
  const ws = isObj(data.waveStarts) ? data.waveStarts : (c.errors.push("waveStarts must be an object"), {});
  const processes = data.processes.map((p, i) => validateProcess(p, i, c)).filter((p): p is Process => p !== null);

  const ids = new Set<string>();
  for (const p of processes) {
    if (ids.has(p.id)) c.errors.push(`Duplicate process id "${p.id}"`);
    ids.add(p.id);
  }
  const portfolio: Portfolio = {
    schemaVersion: 1,
    name: c.str(data.name, "name", 120),
    horizonYears: c.num(data.horizonYears, "horizonYears", 1, 50),
    thresholds: {
      impact: th.impact === null ? null : c.num(th.impact, "thresholds.impact", -1e9, 1e9),
      effort: th.effort === null ? null : c.num(th.effort, "thresholds.effort", 0, 1),
    },
    waveStarts: {
      wave1: c.int(ws.wave1, "waveStarts.wave1", 0, 36),
      wave2: c.int(ws.wave2, "waveStarts.wave2", 0, 36),
      backlog: c.int(ws.backlog, "waveStarts.backlog", 0, 36),
    },
    processes,
  };
  return c.errors.length ? { ok: false, errors: c.errors.slice(0, 20) } : { ok: true, portfolio };
}

export function exportPortfolio(pf: Portfolio): string {
  return JSON.stringify(pf, null, 2);
}

export function importPortfolio(text: string): ImportResult {
  if (text.length > MAX_FILE_CHARS) return { ok: false, errors: ["The file is too large"] };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["The file is not valid JSON"] };
  }
  return validatePortfolio(data);
}

// ---------- localStorage (can be unavailable or full: always wrapped) ----------

export function saveToStorage(pf: Portfolio, storage: Pick<Storage, "setItem"> = localStorage): boolean {
  try {
    storage.setItem(STORAGE_KEY, exportPortfolio(pf));
    return true;
  } catch {
    return false;
  }
}

export function loadFromStorage(storage: Pick<Storage, "getItem"> = localStorage): Portfolio | null {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const r = importPortfolio(raw);
    return r.ok ? r.portfolio : null;
  } catch {
    return null;
  }
}
