/** Matrix view: the PICK chart. Hover highlights across views, click a point opens the process business case. */
import { PICK_COLUMNS, QUADRANT_LABEL, pickRows, pickSpec, pickTable } from "../charts";
import { embedChart } from "../charting";
import { esc } from "../dom";
import { eur } from "../format";
import { DEFINITIONS, kpiTiles } from "../metrics";
import type { Quadrant } from "../portfolio";
import { dataPanel, kpiRow, viewHeader, type Ctx } from "./shared";

export function renderMatrix(root: HTMLElement, ctx: Ctx): void {
  const rows = pickRows(ctx.filtered, ctx.medians);
  const th = ctx.thresholds;
  const quadrantText: Record<Quadrant, string> = {
    implement: "High impact, low effort: quick wins. Do these first.",
    challenge: "High impact, high effort: plan as a project.",
    possible: "Low impact, low effort: when there is time left over.",
    kill: "Low impact, high effort: do not do.",
  };

  root.innerHTML = `
    ${viewHeader("Which processes should we automate first?", "Impact (net benefit per year) against effort. Hover a point for its definition and a comparison with the portfolio median, click it to open the business case.")}
    ${kpiRow(kpiTiles(ctx.filtered, ctx.all))}
    <section class="panel">
      <div class="panel-head"><h3>PICK chart</h3><p class="legend-note"><span class="ring" aria-hidden="true"></span> dashed ring = standardise first</p></div>
      ${ctx.filtered.length === 0 ? `<p class="empty">No processes match the active filters. Use Reset all.</p>` : `<div id="chart-pick" class="chart" role="group" aria-label="PICK chart. The same data is available as a table under Show data."></div>`}
      ${dataPanel("pick", PICK_COLUMNS, pickTable(rows, ctx.filtered).map((r, i) => ({ ...r, id: rows[i]!.id })), "pick-chart.csv")}
      <div class="thresholds">
        <h4>Thresholds</h4>
        <p class="note">The dashed lines split the chart into quadrants. By default they sit at the portfolio medians (impact ${esc(eur(ctx.medians.impact))}, effort ${ctx.medians.effort.toFixed(2)}). You can set your own.</p>
        <div class="grid-2">
          <label>Impact threshold (€ per year)<input type="number" id="th-impact" step="any" value="${Math.round(th.impact)}" /></label>
          <label>Effort threshold (0 to 1)<input type="number" id="th-effort" step="0.01" min="0" max="1" value="${th.effort.toFixed(2)}" /></label>
        </div>
        <div class="btn-row"><button type="button" class="secondary small" id="th-reset"${th.impactCustom || th.effortCustom ? "" : " disabled"}>Use portfolio medians</button></div>
      </div>
    </section>
    <section class="panel"><h3>What the quadrants mean</h3>
      <dl class="quads">${(["implement", "challenge", "possible", "kill"] as Quadrant[]).map((q) => `<dt><span class="badge q-${q}">${QUADRANT_LABEL[q]}</span></dt><dd>${esc(quadrantText[q])} <b>${ctx.filtered.filter((a) => a.quadrant === q).length}</b> in view.</dd>`).join("")}</dl>
      <p class="note"><b>Impact:</b> ${esc(DEFINITIONS.impact.formula)}. <b>Effort:</b> ${esc(DEFINITIONS.effort.formula)}.</p>
    </section>`;

  const el = root.querySelector<HTMLElement>("#chart-pick");
  if (el) {
    embedChart(el, pickSpec(rows, th, ctx.scale, window.matchMedia("(max-width:599px)").matches ? { compact: true, height: 340 } : {}), {
      highlight: true,
      onClick: (d) => { if (typeof d.id === "string") ctx.navigate({ route: "detail", id: d.id }); },
    }).catch((e) => { el.innerHTML = `<p class="error">The chart could not be drawn: ${esc(e instanceof Error ? e.message : e)}. The data is available under Show data.</p>`; });
  }

  const setTh = () => {
    const i = Number((root.querySelector("#th-impact") as HTMLInputElement).value);
    const f = Number((root.querySelector("#th-effort") as HTMLInputElement).value);
    ctx.update((pf) => {
      pf.thresholds.impact = Number.isFinite(i) ? i : null;
      pf.thresholds.effort = Number.isFinite(f) ? Math.min(1, Math.max(0, f)) : null;
    });
  };
  root.querySelector("#th-impact")?.addEventListener("change", setTh);
  root.querySelector("#th-effort")?.addEventListener("change", setTh);
  root.querySelector("#th-reset")?.addEventListener("click", () => ctx.update((pf) => { pf.thresholds = { impact: null, effort: null }; }));
}
