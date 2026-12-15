/**
 * Filter actions, what-if parameters and shareable URL state (DASHBOARD-STANDARD.md).
 * Pure functions: filtering and URL (de)serialisation have no DOM access and are unit-tested.
 */
import type { Portfolio, Quadrant } from "./portfolio";

export type Route = "processes" | "matrix" | "roadmap" | "report" | "detail";
export const ROUTES: Route[] = ["processes", "matrix", "roadmap", "report", "detail"];
export const QUADRANTS: Quadrant[] = ["implement", "challenge", "possible", "kill"];

export interface FilterState {
  /** Empty = all departments. */
  departments: string[];
  /** Empty = all quadrants. */
  quadrants: Quadrant[];
}

/** Scenario parameter: multiplies every process's realisation factor (1 = your own assumptions). */
export interface WhatIf {
  realisationFactor: number;
}

export const EMPTY_FILTERS: FilterState = { departments: [], quadrants: [] };
export const DEFAULT_WHATIF: WhatIf = { realisationFactor: 1 };
export const WHATIF_MIN = 0.5;
export const WHATIF_MAX = 1.5;

export interface ViewState {
  route: Route;
  /** Process id: selected process on #/processes, or the process shown on #/process. */
  id: string | null;
  filters: FilterState;
  whatIf: WhatIf;
}

export function hasFilters(f: FilterState): boolean {
  return f.departments.length > 0 || f.quadrants.length > 0;
}

/** Keeps rows that match every active filter. Pure: the input is never modified. */
export function applyFilters<T extends { department: string; quadrant: Quadrant }>(rows: T[], f: FilterState): T[] {
  return rows.filter(
    (r) => (f.departments.length === 0 || f.departments.includes(r.department)) &&
           (f.quadrants.length === 0 || f.quadrants.includes(r.quadrant)),
  );
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}
export const toggleDepartment = (f: FilterState, d: string): FilterState => ({ ...f, departments: toggle(f.departments, d) });
export const toggleQuadrant = (f: FilterState, q: Quadrant): FilterState => ({ ...f, quadrants: toggle(f.quadrants, q) });

export function clampFactor(x: number): number {
  if (!Number.isFinite(x)) return 1;
  return Math.min(WHATIF_MAX, Math.max(WHATIF_MIN, x));
}

/** Returns a copy of the portfolio with every realisation factor multiplied (capped at 100%). The input is not modified. */
export function applyWhatIf(pf: Portfolio, w: WhatIf): Portfolio {
  const k = clampFactor(w.realisationFactor);
  if (k === 1) return pf;
  return { ...pf, processes: pf.processes.map((p) => ({ ...p, realisationPct: Math.min(1, p.realisationPct * k) })) };
}

// ---------- URL state: #/<route>[/<id>][?dept=A,B&quad=kill&real=1.2] ----------

const MAX_ITEMS = 50;
const MAX_LEN = 80;

function safeDecode(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}

/**
 * Parses a location hash. Tolerant: unknown routes become "processes", unknown quadrants are dropped,
 * a bad "real" value becomes 1. If `validDepartments` is given, unknown departments are dropped
 * (a stale link should not produce an empty view).
 */
export function parseHash(hash: string, validDepartments?: string[]): ViewState {
  const raw = hash.replace(/^#/, "");
  const [pathPart = "", queryPart = ""] = raw.split("?", 2);
  const segs = pathPart.split("/").filter(Boolean).map(safeDecode);
  const name = segs[0] === "process" ? "detail" : segs[0];
  const route: Route = (ROUTES as string[]).includes(name ?? "") ? (name as Route) : "processes";
  const id = (route === "processes" || route === "detail") && segs[1] ? segs[1].slice(0, 64) : null;

  // Parsed by hand: URLSearchParams would decode "%2C" before we split on commas.
  const params = new Map<string, string>();
  for (const pair of queryPart.split("&")) {
    const i = pair.indexOf("=");
    if (i > 0) params.set(pair.slice(0, i), pair.slice(i + 1));
  }
  const list = (k: string) => (params.get(k) ?? "").split(",").map((s) => safeDecode(s).trim()).filter((s) => s !== "" && s.length <= MAX_LEN).slice(0, MAX_ITEMS);
  let departments = [...new Set(list("dept"))];
  if (validDepartments) departments = departments.filter((d) => validDepartments.includes(d));
  const quadrants = [...new Set(list("quad"))].filter((q): q is Quadrant => (QUADRANTS as string[]).includes(q));
  const real = params.has("real") ? clampFactor(Number(safeDecode(params.get("real")!))) : 1;

  return { route, id, filters: { departments: departments.sort(), quadrants: QUADRANTS.filter((q) => quadrants.includes(q)) }, whatIf: { realisationFactor: real } };
}

/** Canonical hash for a view state: departments sorted, defaults omitted. */
export function buildHash(s: ViewState): string {
  const path = s.route === "detail" ? "process" : s.route;
  let h = `#/${path}${s.id && (s.route === "processes" || s.route === "detail") ? `/${encodeURIComponent(s.id)}` : ""}`;
  const q: string[] = [];
  if (s.filters.departments.length) q.push(`dept=${[...s.filters.departments].sort().map(encodeURIComponent).join(",")}`);
  if (s.filters.quadrants.length) q.push(`quad=${QUADRANTS.filter((x) => s.filters.quadrants.includes(x)).join(",")}`);
  const real = clampFactor(s.whatIf.realisationFactor);
  if (real !== 1) q.push(`real=${Number(real.toFixed(2))}`);
  if (q.length) h += `?${q.join("&")}`;
  return h;
}
