/** Components shared by all views: view header, KPI row, breadcrumb, and the "Show data" + CSV panel. */
import { toCsv, type CsvColumn } from "../csv";
import { downloadText, esc } from "../dom";
import type { ProcessAnalysis, Portfolio } from "../portfolio";
import type { DepartmentScale } from "../charts";
import type { Roadmap } from "../roadmap";
import type { ViewState } from "../filters";
import type { KpiTile } from "../metrics";

export interface Ctx {
  view: ViewState;
  /** The stored portfolio (mutable through update()). */
  portfolio: Portfolio;
  /** Portfolio with the what-if parameter applied; all scores come from this. */
  adjusted: Portfolio;
  all: ProcessAnalysis[];
  thresholds: { impact: number; effort: number; impactCustom: boolean; effortCustom: boolean };
  medians: { impact: number; effort: number };
  filtered: ProcessAnalysis[];
  roadmap: Roadmap;
  scale: DepartmentScale;
  departments: string[];
  navigate(patch: Partial<ViewState>): void;
  update(fn: (p: Portfolio) => void): void;
  rerender(): void;
}

export function viewHeader(question: string, lead: string): string {
  return `<div class="view-head"><h2 class="question">${esc(question)}</h2><p class="lead">${esc(lead)}</p></div>`;
}

export function kpiRow(tiles: KpiTile[]): string {
  return `<section class="kpis" aria-label="Key figures">${tiles.map((t) => `
    <div class="kpi"><span class="kpi-label">${esc(t.label)}</span><b>${esc(t.value)}</b>
    <small>${esc(t.unit)} · ${esc(t.comparison)}</small><small class="src">${esc(t.source)}</small></div>`).join("")}</section>`;
}

export function breadcrumb(items: { label: string; href?: string }[]): string {
  return `<nav class="breadcrumb" aria-label="Breadcrumb"><ol>${items.map((i, n) =>
    `<li>${i.href && n < items.length - 1 ? `<a href="${esc(i.href)}">${esc(i.label)}</a>` : `<span aria-current="page">${esc(i.label)}</span>`}</li>`).join("")}</ol></nav>`;
}

// ---------- Show data + CSV ----------

interface DataSet { columns: CsvColumn[]; rows: Record<string, unknown>[]; filename: string }
const datasets = new Map<string, DataSet>();

/** Registers data for a "Download CSV" button without rendering a table (used when the page already shows the table). */
export function registerDataset(id: string, columns: CsvColumn[], rows: Record<string, unknown>[], filename: string): void {
  datasets.set(id, { columns, rows, filename });
}

/**
 * A collapsible table with the chart's data and a CSV download. It is also the keyboard- and
 * screen-reader-friendly alternative to the chart. If a row has an `id` and the column key is "name",
 * the name becomes a link to the process.
 */
export function dataPanel(id: string, columns: CsvColumn[], rows: Record<string, unknown>[], filename: string): string {
  datasets.set(id, { columns, rows, filename });
  const head = columns.map((c) => `<th scope="col">${esc(c.label)}</th>`).join("");
  const body = rows.map((r) => `<tr${r.id ? ` data-hl="${esc(r.id)}"` : ""}>${columns.map((c) => {
    const v = r[c.key];
    const text = typeof v === "number" ? v.toLocaleString("en-GB") : esc(v ?? "");
    return `<td>${c.key === "name" && r.id ? `<a href="#/process/${encodeURIComponent(String(r.id))}">${text}</a>` : text}</td>`;
  }).join("")}</tr>`).join("");
  return `<details class="data-panel"><summary>Show data</summary>
    <div class="table-wrap"><table><caption class="sr-only">Data behind the chart</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
    <button type="button" class="secondary small" data-csv="${esc(id)}">Download CSV</button></details>`;
}

/** Wires every "Download CSV" button inside root (event delegation, one listener). */
export function bindCsvButtons(root: HTMLElement): void {
  root.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-csv]");
    if (!btn) return;
    const ds = datasets.get(btn.dataset.csv ?? "");
    if (ds) downloadText(ds.filename, toCsv(ds.columns, ds.rows), "text/csv");
  });
}
