/** Report view: one printable page for the decision-maker (Print / Save as PDF). */
import { QUADRANT_LABEL, pickRows, pickSpec } from "../charts";
import { embedChart } from "../charting";
import { esc } from "../dom";
import { eur, months, pct } from "../format";
import { DEFINITIONS, KPI_SOURCE, TYPE_LABEL, kpiTiles } from "../metrics";
import { MIN_MEASUREMENTS, CV_THRESHOLD } from "../baseline";
import { decisionSentence, notRecommended, topThree } from "../report";
import { WAVE_LABELS } from "../roadmap";
import { SCENARIO_FACTORS, SENSITIVITY_RANGES } from "../roi";
import { kpiRow, viewHeader, type Ctx } from "./shared";

export function renderReport(root: HTMLElement, ctx: Ctx): void {
  const horizonMonths = ctx.portfolio.horizonYears * 12;
  const top = topThree([...ctx.filtered], horizonMonths);
  const skipped = notRecommended(ctx.filtered, horizonMonths);
  const rows = pickRows(ctx.filtered, ctx.medians);
  const r = ctx.roadmap;
  const f = ctx.view.filters;
  const filterNote = f.departments.length || f.quadrants.length
    ? `<p class="note">Filtered view: ${esc([...f.departments, ...f.quadrants.map((q) => QUADRANT_LABEL[q])].join(", "))}. Thresholds and medians still refer to the whole portfolio.</p>` : "";
  const scenarioNote = ctx.view.whatIf.realisationFactor !== 1 ? `<p class="note scenario">Scenario active: every realisation factor multiplied by ${ctx.view.whatIf.realisationFactor.toFixed(2)}.</p>` : "";
  const weak = ctx.filtered.filter((a) => a.reliability === "weak");
  const measuredN = ctx.filtered.filter((a) => a.source.startsWith("Measured")).length;
  const rangeN = ctx.filtered.filter((a) => a.source === "Estimated range").length;
  const evidenceSentence = esc(`${measuredN} measured, ${rangeN} estimated range, ${weak.length} single estimate. ` +
    (weak.length ? `Weakest evidence: ${weak.map((a) => a.name).join(", ")}. Measure at least 5 real cases before committing budget. ` : "") +
    (ctx.filtered.some((a) => a.cv !== null && a.cv > CV_THRESHOLD) ? `High variation (CV above ${CV_THRESHOLD}) means no standard way of working: ${ctx.filtered.filter((a) => a.cv !== null && a.cv > CV_THRESHOLD).map((a) => a.name).join(", ")}.` : ""));
  const today = new Date().toISOString().slice(0, 10);

  root.innerHTML = `
    ${viewHeader("What should we decide?", "One page for the decision-maker. Print it or save it as a PDF.")}
    <div class="btn-row no-print"><button type="button" id="print-report">Print / Save as PDF</button></div>
    <article id="report-page" class="report">
      <header class="report-head"><div><p class="eyebrow">Automation Opportunity Scanner</p><h2>${esc(ctx.portfolio.name)}</h2></div><p class="note">${today}</p></header>
      ${filterNote}${scenarioNote}
      <section><h3>Recommendation</h3><p class="decision">${esc(decisionSentence(top))}</p>
        ${top.length ? `<ol class="top3">${top.map((a) => `<li data-hl="${esc(a.id)}"><b>${esc(a.name)}</b> <small>(${esc(a.department)})</small>: ${QUADRANT_LABEL[a.quadrant]}${a.standardiseFirst ? ", standardise first" : ""} · ${eur(a.impact)} per year · payback ${a.roi.paybackMonths === null ? "not reached" : `${a.roi.paybackMonths.toFixed(1)} mo`}</li>`).join("")}</ol>` : ""}
        ${skipped.length ? `<p class="not-recommended"><b>Not recommended now:</b> ${skipped.map((x) => `${esc(x.name)} (${esc(x.reason)})`).join("; ")}.</p>` : ""}</section>
      ${kpiRow(kpiTiles(ctx.filtered, ctx.all))}
      <section class="avoid-break"><h3>PICK chart</h3>${ctx.filtered.length ? `<div id="report-pick" class="chart report-chart"></div>` : `<p class="empty">No processes in this view.</p>`}</section>
      <section class="avoid-break"><h3>Roadmap</h3>
        <table><thead><tr><th>Wave</th><th>Start</th><th>Processes (evidence)</th><th class="num">Net benefit per year</th></tr></thead><tbody>
        ${(["wave1", "wave2", "backlog"] as const).map((w) => `<tr><th scope="row">${esc(WAVE_LABELS[w])}</th><td>m${ctx.portfolio.waveStarts[w]}</td><td>${r.waves[w].map((a) => `${esc(a.name)} <small>(${esc(a.source)}${a.standardiseFirst ? ", standardise first" : ""})</small>`).join("; ") || "none"}</td><td class="num">${eur(r.waveBenefitPerYear[w])}</td></tr>`).join("")}
        <tr><th scope="row">${esc(WAVE_LABELS.excluded)}</th><td>n/a</td><td>${r.waves.excluded.map((a) => `${esc(a.name)} <small>(${esc(a.source)})</small>`).join("; ") || "none"}</td><td class="num">n/a</td></tr></tbody></table>
        <table class="totals"><thead><tr><th>Cumulative net benefit</th><th class="num">12 months</th><th class="num">24 months</th><th class="num">36 months</th></tr></thead><tbody>
          <tr><th scope="row">Expected</th><td class="num">${eur(r.totals[12].expected)}</td><td class="num">${eur(r.totals[24].expected)}</td><td class="num">${eur(r.totals[36].expected)}</td></tr>
          <tr><th scope="row">Conservative</th><td class="num">${eur(r.totals[12].conservative)}</td><td class="num">${eur(r.totals[24].conservative)}</td><td class="num">${eur(r.totals[36].conservative)}</td></tr></tbody></table>
        <p class="note">Break-even (expected): ${r.breakEvenMonth === null ? "not reached within 36 months" : `month ${r.breakEvenMonth}`}.</p>
</section>
      <p class="evidence"><b>How reliable are the numbers?</b> ${evidenceSentence}</p>
      <section class="avoid-break"><h3>Assumptions and method</h3>
        <ul class="assumptions">
          <li><b>Impact:</b> ${esc(DEFINITIONS.impact.formula)} (${TYPE_LABEL[DEFINITIONS.impact.type]}).</li>
          <li><b>Effort:</b> ${esc(DEFINITIONS.effort.formula)}.</li>
          <li><b>Quadrants:</b> thresholds at the portfolio medians${ctx.thresholds.impactCustom || ctx.thresholds.effortCustom ? " (adjusted by the user)" : ""}: impact ${eur(ctx.thresholds.impact)}, effort ${ctx.thresholds.effort.toFixed(2)}.</li>
          <li><b>Standardise first:</b> variation (CV) above ${CV_THRESHOLD} or a standardisation score of 2 or lower. Fewer than ${MIN_MEASUREMENTS} measurements are flagged as indicative.</li>
          <li><b>Scenarios (conservative / optimistic):</b> time saved ×${SCENARIO_FACTORS.conservative.saving} / ×${SCENARIO_FACTORS.optimistic.saving}, realisation ×${SCENARIO_FACTORS.conservative.realisation} / ×${SCENARIO_FACTORS.optimistic.realisation}, implementation cost ×${SCENARIO_FACTORS.conservative.implementation} / ×${SCENARIO_FACTORS.optimistic.implementation}. The conservative roadmap line also uses the lower-quartile minutes.</li>
          <li><b>Sensitivity bands</b> (judgement calls, not measurements): realisation ${pct(SENSITIVITY_RANGES.realisationPct.low)} to ${pct(SENSITIVITY_RANGES.realisationPct.high)} of your estimate, implementation cost ${pct(SENSITIVITY_RANGES.implementationCost.low)} to ${pct(SENSITIVITY_RANGES.implementationCost.high)}, AI API cost ${pct(SENSITIVITY_RANGES.aiApiCostYearly.low)} to ${pct(SENSITIVITY_RANGES.aiApiCostYearly.high)}.</li>
          <li><b>Capacity gain is not cash:</b> only the realisation factor share of the freed hours is counted as a saving.</li>
          <li>${esc(KPI_SOURCE)}. Horizon for ROI: ${ctx.portfolio.horizonYears} years.</li>
        </ul></section>
    </article>`;

  root.querySelector("#print-report")?.addEventListener("click", () => window.print());
  const fail = (el: HTMLElement) => (e: unknown) => { el.innerHTML = `<p class="error">The chart could not be drawn: ${esc(e instanceof Error ? e.message : e)}</p>`; };
  const a = root.querySelector<HTMLElement>("#report-pick");
  if (a) void embedChart(a, pickSpec(rows, ctx.thresholds, ctx.scale, window.matchMedia("(max-width:599px)").matches ? { compact: true, height: 340 } : { height: 380, plotWidth: 610 }), {}).catch(fail(a));
}
