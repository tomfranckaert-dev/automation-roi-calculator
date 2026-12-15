/** Roadmap view: waves, cumulative net benefit (conservative vs expected) and benefit per wave by department. */
import { CUMULATIVE_COLUMNS, WAVE_COLUMNS, cumulativeRows, cumulativeSpec, cumulativeTable, waveBarsSpec, waveRows } from "../charts";
import { embedChart } from "../charting";
import { esc } from "../dom";
import { toggleDepartment } from "../filters";
import { eur } from "../format";
import { DEFINITIONS, kpiTiles } from "../metrics";
import { WAVE_LABELS, type Wave } from "../roadmap";
import { dataPanel, kpiRow, viewHeader, type Ctx } from "./shared";

export function renderRoadmap(root: HTMLElement, ctx: Ctx): void {
  const r = ctx.roadmap;
  const s = ctx.portfolio.waveStarts;
  const waveCards = (["wave1", "wave2", "backlog", "excluded"] as Wave[]).map((w) => {
    const items = r.waves[w];
    const start = w === "excluded" ? null : s[w];
    return `<article class="wave-card ${w}"><h4>${esc(WAVE_LABELS[w])}</h4>
      <p class="note">${start === null ? "Low impact for high effort. Not part of the roadmap." : `Starts in month ${start}. Expected net benefit ${eur(r.waveBenefitPerYear[w])} per year.`}</p>
      ${items.length === 0 ? `<p class="empty small">None in this view.</p>` : `<ul>${items.map((a) => `<li data-hl="${esc(a.id)}"><a href="#/process/${encodeURIComponent(a.id)}">${esc(a.name)}</a> <small>${esc(a.department)} · ${eur(a.impact)}/yr${a.standardiseFirst ? " · standardise first" : ""}</small></li>`).join("")}</ul>`}</article>`;
  }).join("");

  const t = r.totals;
  const wRows = waveRows(r, ctx.medians.impact);
  root.innerHTML = `
    ${viewHeader("In what order should we build, and when does it pay back?", "Waves follow the PICK chart. The line shows the cumulative net benefit over 36 months: expected (solid) against conservative (dashed).")}
    ${kpiRow(kpiTiles(ctx.filtered, ctx.all))}
    <section class="panel">
      <div class="panel-head"><h3>Cumulative net benefit</h3></div>
      <div class="summary-line"><span>After 12 months: <b>${eur(t[12].expected)}</b> <small>(conservative ${eur(t[12].conservative)})</small></span>
        <span>After 24 months: <b>${eur(t[24].expected)}</b> <small>(conservative ${eur(t[24].conservative)})</small></span>
        <span>After 36 months: <b>${eur(t[36].expected)}</b> <small>(conservative ${eur(t[36].conservative)})</small></span>
        <span>Break-even (expected): <b>${r.breakEvenMonth === null ? "not reached in 36 months" : `month ${r.breakEvenMonth}`}</b></span></div>
      ${ctx.filtered.length === 0 ? `<p class="empty">No processes match the active filters.</p>` : `<div id="chart-roadmap" class="chart" role="group" aria-label="Cumulative net benefit over 36 months. The same data is available under Show data."></div>`}
      ${dataPanel("roadmap", CUMULATIVE_COLUMNS, cumulativeTable(r.cumulative), "roadmap-cumulative.csv")}
      <p class="note">${esc(DEFINITIONS.cumulative.formula)}.</p>
    </section>
    <section class="panel">
      <div class="panel-head"><h3>Waves</h3></div>
      <div class="grid-3 wave-starts">
        <label>Wave 1 starts in month<input type="number" id="ws-wave1" min="0" max="36" step="1" value="${s.wave1}" /></label>
        <label>Wave 2 starts in month<input type="number" id="ws-wave2" min="0" max="36" step="1" value="${s.wave2}" /></label>
        <label>Backlog starts in month<input type="number" id="ws-backlog" min="0" max="36" step="1" value="${s.backlog}" /></label>
      </div>
      <div class="waves">${waveCards}</div>
      <p class="note">${esc(DEFINITIONS.wave.formula)}.</p>
    </section>
    <section class="panel">
      <div class="panel-head"><h3>Net benefit per year by wave and department</h3></div>
      ${wRows.length === 0 ? `<p class="empty">Nothing to show.</p>` : `<div id="chart-waves" class="chart" role="group" aria-label="Expected net benefit per year by wave, stacked by department. Click a segment to filter on its department."></div>`}
      ${dataPanel("waves", WAVE_COLUMNS, wRows.map((x) => ({ ...x })), "roadmap-waves.csv")}
    </section>`;

  const c1 = root.querySelector<HTMLElement>("#chart-roadmap");
  if (c1) embedChart(c1, cumulativeSpec(cumulativeRows(r.cumulative), s), {}).catch((e) => { c1.innerHTML = `<p class="error">The chart could not be drawn: ${esc(e instanceof Error ? e.message : e)}. See Show data.</p>`; });
  const c2 = root.querySelector<HTMLElement>("#chart-waves");
  if (c2) embedChart(c2, waveBarsSpec(wRows, ctx.scale), {
    highlight: true,
    onClick: (d) => { if (typeof d.department === "string") ctx.navigate({ filters: toggleDepartment(ctx.view.filters, d.department) }); },
  }).catch((e) => { c2.innerHTML = `<p class="error">The chart could not be drawn: ${esc(e instanceof Error ? e.message : e)}. See Show data.</p>`; });

  for (const k of ["wave1", "wave2", "backlog"] as const) {
    root.querySelector<HTMLInputElement>(`#ws-${k}`)?.addEventListener("change", (e) => {
      const v = Math.round(Number((e.target as HTMLInputElement).value));
      ctx.update((pf) => { pf.waveStarts[k] = Number.isFinite(v) ? Math.min(36, Math.max(0, v)) : pf.waveStarts[k]; });
    });
  }
}
