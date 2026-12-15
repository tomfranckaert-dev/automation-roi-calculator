/** Process detail: the original ROI calculator, fed by one process. Scenarios, tornado chart, Markdown export, print. */
import { sourceLabel, scenarioMinutes, baselineCv } from "../baseline";
import { TORNADO_COLUMNS, tornadoRows, tornadoSpec } from "../charts";
import { embedChart } from "../charting";
import { downloadText, esc } from "../dom";
import { buildHash } from "../filters";
import { eur, months, pct } from "../format";
import { toMarkdown } from "../markdown";
import { DEFINITIONS } from "../metrics";
import { roiInputs, type Process } from "../portfolio";
import { SCENARIO_FACTORS, calculateRoi, calculateScenarios, sensitivity, validateInputs } from "../roi";
import { updatePortfolio } from "../store";
import { breadcrumb, dataPanel, viewHeader, type Ctx } from "./shared";

interface F { key: string; label: string; step: string; hint?: string }

export function renderDetail(root: HTMLElement, ctx: Ctx): void {
  const p = ctx.portfolio.processes.find((x) => x.id === ctx.view.id);
  if (!p) {
    root.innerHTML = `${viewHeader("What is the business case?", "")}<p class="empty">This process does not exist (any more). <a href="#/processes">Back to the processes</a>.</p>`;
    return;
  }
  const horizon = () => ctx.portfolio.horizonYears;
  const min = scenarioMinutes(p.baseline).expected;
  const cv = baselineCv(p.baseline);

  const fields: F[] = [
    { key: "tasksPerMonth", label: "Tasks per month", step: "1" },
    { key: "hourlyRate", label: "Hourly cost (€)", step: "1", hint: "Fully loaded cost, not just salary." },
    { key: "savingPct", label: "Time saved (%)", step: "1" },
    { key: "realisationPct", label: "Realisation factor (%)", step: "1", hint: "Share of freed hours that becomes real cash savings." },
    { key: "implementationCost", label: "Implementation (€, one-off)", step: "100" },
    { key: "softwareCostYearly", label: "Software (€/year)", step: "50" },
    { key: "aiApiCostYearly", label: "AI API (€/year)", step: "50" },
    { key: "maintenanceCostYearly", label: "Maintenance (€/year)", step: "50" },
    { key: "horizonYears", label: "Horizon (years, whole portfolio)", step: "1" },
  ];
  const valueOf = (key: string): number => {
    switch (key) {
      case "savingPct": return Math.round(p.savingPct * 100);
      case "realisationPct": return Math.round(p.realisationPct * 100);
      case "horizonYears": return horizon();
      case "tasksPerMonth": case "hourlyRate": return p[key];
      default: return p.costs[key as keyof Process["costs"]];
    }
  };

  root.innerHTML = `
    ${breadcrumb([{ label: "Processes", href: buildHash({ ...ctx.view, route: "processes", id: null }) }, { label: p.name }])}
    ${viewHeader(`Is "${p.name}" worth automating?`, `${p.department}. ${p.description}`)}
    ${ctx.view.whatIf.realisationFactor !== 1 ? `<p class="note scenario">The scenario parameter (realisation ×${ctx.view.whatIf.realisationFactor.toFixed(2)}) is not applied on this page: it shows your own assumptions.</p>` : ""}
    <div class="grid detail-grid">
      <form id="detail-form" class="panel" aria-label="Assumptions" onsubmit="return false">
        <h3>Assumptions</h3>
        <div class="baseline-readout"><span>Minutes per task (from the baseline)</span><b>${min.toFixed(1)} min</b>
          <small>${esc(sourceLabel(p.baseline))}${cv !== null ? `, variation (CV) ${cv.toFixed(2)}` : ""}. <a href="${buildHash({ ...ctx.view, route: "processes", id: p.id })}">Edit the baseline</a></small></div>
        ${fields.map((f) => `<label>${esc(f.label)}<input type="number" name="${f.key}" step="${f.step}" min="0" value="${valueOf(f.key)}" />${f.hint ? `<small>${esc(f.hint)}</small>` : ""}</label>`).join("")}
      </form>
      <section id="detail-results" aria-live="polite"></section>
    </div>`;

  const form = root.querySelector<HTMLFormElement>("#detail-form")!;
  const results = root.querySelector<HTMLElement>("#detail-results")!;

  const renderResults = () => {
    const inputs = roiInputs(p, horizon(), "expected");
    const errors = validateInputs(inputs);
    if (errors.length) { results.innerHTML = `<div class="error"><b>Check your inputs</b><ul>${errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div>`; return; }
    const r = calculateRoi(inputs);
    const sc = calculateScenarios(inputs);
    const rows = tornadoRows(sensitivity(inputs), r.netResult);
    results.innerHTML = `
      <div class="kpis" aria-label="Key figures">
        <div class="kpi"><span class="kpi-label" title="${esc(DEFINITIONS.capacityGain.formula)}">Capacity gain per year</span><b>${eur(r.capacityGainPerYear)}</b><small>${r.hoursSavedPerYear.toFixed(0)} hours freed · not cash</small></div>
        <div class="kpi hl"><span class="kpi-label" title="${esc(DEFINITIONS.realisableSavings.formula)}">Realisable savings per year</span><b>${eur(r.realisedSavingsPerYear)}</b><small>after the realisation factor</small></div>
        <div class="kpi"><span class="kpi-label" title="${esc(DEFINITIONS.impact.formula)}">Net benefit per year (impact)</span><b>${eur(r.netBenefitPerYear)}</b><small>after running costs ${eur(r.runningCostsPerYear)}</small></div>
        <div class="kpi"><span class="kpi-label" title="${esc(DEFINITIONS.payback.formula)}">Payback</span><b>${months(r.paybackMonths)}</b><small>implementation ${eur(inputs.implementationCost)}</small></div>
        <div class="kpi"><span class="kpi-label" title="${esc(DEFINITIONS.roi.formula)}">ROI over ${horizon()} yr</span><b>${pct(r.roi)}</b><small>net ${eur(r.netResult)}</small></div>
        <div class="kpi"><span class="kpi-label">Break-even time saving</span><b>${pct(r.breakEvenSavingPct)}</b><small>vs. assumed ${pct(inputs.savingPct)}</small></div>
      </div>
      <h3>Scenarios</h3>
      <div class="table-wrap"><table><thead><tr><th></th><th>Savings / yr</th><th>Net result</th><th>ROI</th><th>Payback</th></tr></thead><tbody>
        ${(["conservative", "expected", "optimistic"] as const).map((n) => `<tr><th scope="row">${n}</th><td class="num">${eur(sc[n].realisedSavingsPerYear)}</td><td class="num">${eur(sc[n].netResult)}</td><td class="num">${pct(sc[n].roi)}</td><td class="num">${months(sc[n].paybackMonths)}</td></tr>`).join("")}</tbody></table></div>
      <div class="table-wrap"><table class="factors"><caption>Scenario factors applied to your inputs</caption><thead><tr><th></th><th>Time saved</th><th>Realisation</th><th>Implementation cost</th></tr></thead><tbody>
        ${(["conservative", "expected", "optimistic"] as const).map((n) => `<tr><th scope="row">${n}</th><td class="num">×${SCENARIO_FACTORS[n].saving}</td><td class="num">×${SCENARIO_FACTORS[n].realisation}</td><td class="num">×${SCENARIO_FACTORS[n].implementation}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">These factors are assumptions, not measurements. Here they change savings, realisation and cost only; the roadmap's conservative line also uses the lower-quartile minutes.</p>
      <h3>What matters most</h3>
      <p class="note">Net result over the horizon when each input moves across a realistic band (hover for the reason). Grey = downside, blue = upside, against your estimate (${eur(r.netResult)}). The bands are judgement calls, not measurements.</p>
      <div id="chart-sensitivity" class="chart" role="group" aria-label="Tornado chart of the sensitivity of the net result. The same data is available under Show data."></div>
      ${dataPanel("sensitivity", TORNADO_COLUMNS, rows.map((x) => ({ ...x })), "sensitivity.csv")}
      <div class="btn-row no-print"><button type="button" id="export-md">Download business case (Markdown)</button><button type="button" class="secondary" id="print-detail">Print / Save as PDF</button></div>`;
    const el = results.querySelector<HTMLElement>("#chart-sensitivity")!;
    embedChart(el, tornadoSpec(rows), {}).catch((e) => { el.innerHTML = `<p class="error">The chart could not be drawn: ${esc(e instanceof Error ? e.message : e)}. See Show data.</p>`; });
    results.querySelector("#export-md")?.addEventListener("click", () => downloadText(`business-case-${p.id}.md`, toMarkdown(inputs, r, `Business case: ${p.name}`), "text/markdown"));
    results.querySelector("#print-detail")?.addEventListener("click", () => window.print());
  };

  // Editing writes straight to the stored process and refreshes only the results (the form keeps focus).
  form.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    const v = t.valueAsNumber;
    if (!Number.isFinite(v)) return;
    updatePortfolio((pf) => {
      const q = pf.processes.find((x) => x.id === p.id)!;
      switch (t.name) {
        case "savingPct": q.savingPct = v / 100; p.savingPct = v / 100; break;
        case "realisationPct": q.realisationPct = v / 100; p.realisationPct = v / 100; break;
        case "horizonYears": pf.horizonYears = v; break;
        case "tasksPerMonth": case "hourlyRate": q[t.name] = v; p[t.name] = v; break;
        default: (q.costs as unknown as Record<string, number>)[t.name] = v; (p.costs as unknown as Record<string, number>)[t.name] = v;
      }
    });
    renderResults();
  });
  renderResults();
}
