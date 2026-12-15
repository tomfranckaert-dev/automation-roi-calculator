/** Processes view: table of all processes, import/export, and the add/edit form with baseline, feasibility and assistant. */
import { DEFAULT_ANSWERS, QUESTIONS, getAssistant, type AssistantAnswers } from "../assistant";
import { CV_THRESHOLD, MIN_MEASUREMENTS, fromRange, parseMeasurements, summarise } from "../baseline";
import { QUADRANT_LABEL } from "../charts";
import { esc, downloadText, truncate } from "../dom";
import { buildHash } from "../filters";
import { eur } from "../format";
import { kpiTiles, DEFINITIONS } from "../metrics";
import { FEASIBILITY_KEYS, suggestStandardisation, type Process } from "../portfolio";
import { baselineCv, scenarioMinutes, type Baseline } from "../baseline";
import { emptyPortfolio, newProcess, resetToDemo, setPortfolio } from "../store";
import { exportPortfolio, importPortfolio, validatePortfolio } from "../storage";
import { breadcrumb, kpiRow, registerDataset, viewHeader, type Ctx } from "./shared";

const FEAS_HELP: Record<string, { label: string; low: string; high: string }> = {
  standardisation: { label: "Standardisation", low: "1: everyone does it their own way", high: "5: documented standard that people follow" },
  dataQuality: { label: "Data quality", low: "1: scans, handwriting, free text", high: "5: structured digital data" },
  systems: { label: "Systems", low: "1: four or more systems, no APIs", high: "5: one system with an API" },
  exceptions: { label: "Exceptions", low: "1: over 20% of cases deviate", high: "5: under 5% deviate" },
  risk: { label: "Risk", low: "1: mandatory human check, high stakes", high: "5: low stakes, no review needed" },
};

export function renderProcesses(root: HTMLElement, ctx: Ctx): void {
  const editing = ctx.view.id ? ctx.portfolio.processes.find((p) => p.id === ctx.view.id) ?? null : null;
  const rows = [...ctx.filtered].sort((a, b) => b.impact - a.impact);
  const procById = new Map(ctx.portfolio.processes.map((p) => [p.id, p]));

  const columns = [
    { key: "name", label: "Process" }, { key: "department", label: "Department" }, { key: "tasks", label: "Tasks per month" },
    { key: "minutes", label: "Minutes per task (expected)" }, { key: "evidence", label: "Evidence" }, { key: "impact", label: "Impact (EUR per year)" },
    { key: "quadrant", label: "PICK quadrant" }, { key: "standardise", label: "Standardise first" },
  ];
  const csvRows = rows.map((a) => {
    const p = procById.get(a.id)!;
    return { id: a.id, name: a.name, department: a.department, tasks: p.tasksPerMonth, minutes: Number(scenarioMinutes(p.baseline).expected.toFixed(1)), evidence: a.source, impact: Math.round(a.impact), quadrant: QUADRANT_LABEL[a.quadrant], standardise: a.standardiseFirst ? "yes" : "no" };
  });
  registerDataset("processes", columns, csvRows, "processes.csv");

  const tableRows = rows.map((a) => {
    const p = procById.get(a.id)!;
    return `<tr data-hl="${esc(a.id)}"${a.error ? ' class="row-error"' : ""}>
      <th scope="row"><a href="${buildHash({ ...ctx.view, route: "processes", id: a.id })}">${esc(a.name)}</a><small>${esc(truncate(p.description, 80))}</small></th>
      <td>${esc(a.department)}</td><td class="num">${p.tasksPerMonth.toLocaleString("en-GB")}</td>
      <td class="num">${scenarioMinutes(p.baseline).expected.toFixed(1)}</td>
      <td>${esc(a.source)}${a.cv !== null ? `<small>variation (CV) ${a.cv.toFixed(2)}</small>` : ""}</td>
      <td class="num">${eur(a.impact)}</td>
      <td><span class="badge q-${a.quadrant}">${QUADRANT_LABEL[a.quadrant]}</span>${a.standardiseFirst ? ' <span class="badge flag" title="Improve the process before automating it">standardise first</span>' : ""}</td>
      <td><a href="#/process/${encodeURIComponent(a.id)}">Business case</a></td></tr>`;
  }).join("");

  root.innerHTML = `
    ${viewHeader("Which processes do we have, and how well are they measured?", "Every process you might automate, with its measured or estimated time and a PICK quadrant. Click a name to edit it, or open its business case.")}
    ${kpiRow(kpiTiles(ctx.filtered, ctx.all))}
    <section class="panel">
      <div class="panel-head"><h3>Processes</h3>
        <div class="btn-row">
          <button type="button" id="add-process">Add process</button>
          <button type="button" class="secondary" data-csv="processes">Download CSV</button>
        </div></div>
      ${rows.length === 0 ? `<p class="empty">${ctx.all.length === 0 ? "No processes yet. Add one, or load the demo data." : "No processes match the active filters. Use Reset all."}</p>` : `
      <div class="table-wrap"><table id="process-table"><caption class="sr-only">Processes with evidence, impact and PICK quadrant</caption>
        <thead><tr><th scope="col">Process</th><th scope="col">Department</th><th scope="col" class="num" title="${esc(DEFINITIONS.minutes.formula)}">Tasks per month</th><th scope="col" class="num" title="${esc(DEFINITIONS.minutes.formula)}">Minutes per task</th>
        <th scope="col" title="${esc(DEFINITIONS.evidence.formula)}">Evidence</th><th scope="col" class="num" title="${esc(DEFINITIONS.impact.formula)}">Impact per year</th><th scope="col" title="${esc(DEFINITIONS.quadrant.formula)}">PICK</th><th scope="col"></th></tr></thead>
        <tbody>${tableRows}</tbody></table></div>`}
      <p class="note">Impact is the expected net benefit per year. Hover over a column title for its definition. Figures are based on your inputs; see the data dictionary.</p>
    </section>
    <section class="panel data-tools"><h3>Your data</h3>
      <p class="note">Saved in this browser only (localStorage). Nothing is sent anywhere. Export a JSON file to keep or share your analysis.</p>
      <div class="btn-row">
        <button type="button" class="secondary" id="export-json">Export JSON</button>
        <label class="file-btn secondary">Import JSON<input type="file" id="import-json" accept="application/json,.json" /></label>
        <button type="button" class="secondary" id="load-demo">Load demo data (fictional)</button>
        <button type="button" class="secondary" id="start-empty">Start empty</button>
      </div>
      <div id="data-message" role="alert"></div>
    </section>
    <div id="edit-slot"></div>`;

  // ----- table and data actions -----
  const slot = root.querySelector<HTMLElement>("#edit-slot")!;
  root.querySelector("#add-process")?.addEventListener("click", () => {
    const p = newProcess(ctx.portfolio, ctx.view.filters.departments[0] ?? ctx.departments[0] ?? "General");
    ctx.update((pf) => { pf.processes.push(p); });
    ctx.navigate({ route: "processes", id: p.id });
  });
  const msg = root.querySelector<HTMLElement>("#data-message")!;
  root.querySelector("#export-json")?.addEventListener("click", () => downloadText("opportunity-scanner.json", exportPortfolio(ctx.portfolio), "application/json"));
  root.querySelector("#load-demo")?.addEventListener("click", () => {
    if (confirm("Replace your current data with the fictional demo portfolio?")) { resetToDemo(); ctx.navigate({ route: "processes", id: null, filters: { departments: [], quadrants: [] } }); }
  });
  root.querySelector("#start-empty")?.addEventListener("click", () => {
    if (confirm("Remove all processes and start with an empty portfolio? Export first if you want to keep them.")) { setPortfolio(emptyPortfolio()); ctx.navigate({ route: "processes", id: null, filters: { departments: [], quadrants: [] } }); }
  });
  root.querySelector<HTMLInputElement>("#import-json")?.addEventListener("change", async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const r = importPortfolio(await file.text());
    if (r.ok) { setPortfolio(r.portfolio); ctx.navigate({ route: "processes", id: null, filters: { departments: [], quadrants: [] } }); }
    else msg.innerHTML = `<div class="error"><b>Import failed. Nothing was changed.</b><ul>${r.errors.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
  });

  if (editing) renderEditor(slot, ctx, editing);
}

// ---------- Editor ----------

const num = (v: FormDataEntryValue | null) => (v === null || String(v).trim() === "" ? NaN : Number(String(v).replace(",", ".")));

function field(name: string, label: string, value: number | string, opts: { step?: string; hint?: string; type?: string } = {}): string {
  return `<label>${esc(label)}<input name="${name}" type="${opts.type ?? "number"}" ${opts.type === "text" ? "" : `step="${opts.step ?? "any"}" inputmode="decimal"`} value="${esc(value)}" />${opts.hint ? `<small>${esc(opts.hint)}</small>` : ""}</label>`;
}

function baselineValues(b: Baseline): { kind: Baseline["kind"]; text: string; min: number; likely: number; max: number; single: number; reincluded: number[] } {
  return {
    kind: b.kind, text: b.kind === "measured" ? b.values.join(" ") : "",
    min: b.kind === "range" ? b.min : 5, likely: b.kind === "range" ? b.likely : 10, max: b.kind === "range" ? b.max : 20,
    single: b.kind === "single" ? b.minutes : b.kind === "measured" ? Number(scenarioMinutes(b).expected.toFixed(1)) : 10,
    reincluded: b.kind === "measured" ? b.reincluded : [],
  };
}

function renderEditor(slot: HTMLElement, ctx: Ctx, p: Process): void {
  const bv = baselineValues(p.baseline);
  const cv = baselineCv(p.baseline);
  const autoStd = suggestStandardisation(cv);
  const feas = p.feasibility;
  const feasRow = (k: (typeof FEASIBILITY_KEYS)[number]) => {
    const h = FEAS_HELP[k]!;
    const current = k === "standardisation" ? (feas.standardisation === null ? "auto" : String(feas.standardisation)) : String(feas[k]);
    const opts = [1, 2, 3, 4, 5].map((n) => `<option value="${n}"${current === String(n) ? " selected" : ""}>${n}</option>`).join("");
    const auto = k === "standardisation" ? `<option value="auto"${current === "auto" ? " selected" : ""}>Suggested from variation (now ${autoStd})</option>` : "";
    return `<div class="feas-row"><label>${h.label}<select name="f_${k}">${auto}${opts}</select></label><small>${esc(h.low)} · ${esc(h.high)}</small></div>`;
  };
  const answerSel = QUESTIONS.map((q) => `<label>${esc(q.text)}<select name="a_${q.key}">${q.options.map((o) => `<option value="${o.value}"${DEFAULT_ANSWERS[q.key] === o.value ? " selected" : ""}>${esc(o.label)}</option>`).join("")}</select></label>`).join("");

  slot.innerHTML = `
  <section class="panel editor" id="edit-panel">
    ${breadcrumb([{ label: "Processes", href: buildHash({ ...ctx.view, route: "processes", id: null }) }, { label: p.name }])}
    <h3>Edit process</h3>
    <form id="process-form" novalidate>
      <fieldset><legend>The process</legend>
        <div class="grid-2">${field("name", "Name", p.name, { type: "text" })}${field("department", "Department", p.department, { type: "text" })}</div>
        <label>Description<textarea name="description" rows="3" maxlength="2000">${esc(p.description)}</textarea><small>What comes in, what goes out, who does it. The assistant reads this.</small></label>
        <div class="grid-2">${field("tasksPerMonth", "Tasks per month", p.tasksPerMonth, { hint: "Check the real volume in a system export or logbook." })}${field("hourlyRate", "Hourly cost (€)", p.hourlyRate, { hint: "Fully loaded cost, not just salary." })}</div>
      </fieldset>

      <fieldset id="baseline-panel"><legend>Baseline: how long does one task take?</legend>
        <label>How was it determined?
          <select name="baselineKind">
            <option value="measured"${bv.kind === "measured" ? " selected" : ""}>Measured (a series of real cases)</option>
            <option value="range"${bv.kind === "range" ? " selected" : ""}>Estimated range (minimum, most likely, maximum)</option>
            <option value="single"${bv.kind === "single" ? " selected" : ""}>Single estimate (weakest evidence)</option>
          </select></label>
        <div data-kind="measured"${bv.kind === "measured" ? "" : " hidden"}>
          <label>Measured minutes per case<textarea name="measurements" rows="3" placeholder="e.g. 8.5 9 10 7,5 9.5">${esc(bv.text)}</textarea>
          <small>One number per line, or separated by spaces or semicolons. Decimal comma allowed. Aim for at least ${MIN_MEASUREMENTS}, ideally 10.</small></label>
        </div>
        <div data-kind="range"${bv.kind === "range" ? "" : " hidden"}><div class="grid-3">${field("min", "Minimum (min)", bv.min)}${field("likely", "Most likely (min)", bv.likely)}${field("max", "Maximum (min)", bv.max)}</div></div>
        <div data-kind="single"${bv.kind === "single" ? "" : " hidden"}>${field("single", "Minutes per task", bv.single, { hint: "A single number is the weakest evidence and is labelled that way everywhere." })}</div>
        <div id="baseline-preview" class="preview" aria-live="polite"></div>
      </fieldset>

      <fieldset id="feasibility-panel"><legend>Feasibility scores (1 to 5, where 5 is easiest)</legend>
        ${FEASIBILITY_KEYS.map(feasRow).join("")}
        <details class="assistant" id="assistant-panel"><summary>Suggest scores with the assistant (demo mode)</summary>
          <p class="note">A guided questionnaire that runs in your browser. It suggests scores with reasons and tells you what to measure next. It never suggests times or amounts: measuring is for people.</p>
          <div class="grid-2">${answerSel}</div>
          <div class="btn-row"><button type="button" class="secondary" id="run-assistant">Suggest scores</button></div>
          <div id="assistant-result"></div>
        </details>
      </fieldset>

      <fieldset><legend>Benefit and cost assumptions</legend>
        <div class="grid-2">${field("savingPct", "Time saved by automation (%)", Math.round(p.savingPct * 100), { step: "1" })}${field("realisationPct", "Realisation factor (%)", Math.round(p.realisationPct * 100), { step: "1", hint: "Share of freed hours that becomes real cash savings." })}</div>
        <div class="grid-2">${field("implementationCost", "Implementation (€, one-off)", p.costs.implementationCost)}${field("softwareCostYearly", "Software (€/year)", p.costs.softwareCostYearly)}${field("aiApiCostYearly", "AI API (€/year)", p.costs.aiApiCostYearly)}${field("maintenanceCostYearly", "Maintenance (€/year)", p.costs.maintenanceCostYearly)}</div>
      </fieldset>

      <div id="form-errors" role="alert"></div>
      <div class="btn-row">
        <button type="submit">Save</button>
        <a class="btn secondary" href="${buildHash({ ...ctx.view, route: "processes", id: null })}">Cancel</a>
        <a class="btn secondary" href="#/process/${encodeURIComponent(p.id)}">Business case</a>
        <button type="button" class="danger" id="delete-process">Delete process</button>
      </div>
    </form>
  </section>`;

  const form = slot.querySelector<HTMLFormElement>("#process-form")!;
  const kindSel = form.elements.namedItem("baselineKind") as HTMLSelectElement;
  const preview = form.querySelector<HTMLElement>("#baseline-preview")!;
  const reincluded = new Set<number>(bv.reincluded);

  const readBaseline = (): { baseline: Baseline | null; errors: string[] } => {
    const fd = new FormData(form);
    const kind = kindSel.value;
    if (kind === "measured") {
      const r = parseMeasurements(String(fd.get("measurements") ?? ""));
      if (r.values.length === 0) return { baseline: null, errors: r.errors.length ? r.errors : ["Enter at least one measurement"] };
      return { baseline: { kind: "measured", values: r.values, reincluded: [...reincluded] }, errors: r.errors };
    }
    if (kind === "range") return { baseline: { kind: "range", min: num(fd.get("min")), likely: num(fd.get("likely")), max: num(fd.get("max")) }, errors: [] };
    return { baseline: { kind: "single", minutes: num(fd.get("single")) }, errors: [] };
  };

  const renderPreview = () => {
    form.querySelectorAll<HTMLElement>("[data-kind]").forEach((el) => { el.hidden = el.dataset.kind !== kindSel.value; });
    const { baseline, errors } = readBaseline();
    const errHtml = errors.length ? `<div class="error"><ul>${errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div>` : "";
    if (!baseline) { preview.innerHTML = errHtml; return; }
    try {
      if (baseline.kind === "measured") {
        const s = summarise(baseline.values, baseline.reincluded);
        const outl = s.outlierIndices.map((i) => `<label class="check"><input type="checkbox" data-outlier="${i}"${reincluded.has(i) ? " checked" : ""}/> Include ${baseline.values[i]} min (case ${i + 1}) in the spread. It is flagged, not removed: it can be real information.</label>`).join("");
        preview.innerHTML = `${errHtml}<table class="mini"><tbody>
          <tr><th>Cases (n)</th><td>${s.n}</td><th>Median</th><td><b>${s.median.toFixed(1)} min</b></td></tr>
          <tr><th>Mean</th><td>${s.mean.toFixed(1)} min</td><th>Q1 – Q3</th><td>${s.q1.toFixed(1)} – ${s.q3.toFixed(1)} min</td></tr>
          <tr><th>Variation (CV)</th><td>${s.cv === null ? "n/a" : s.cv.toFixed(2)}</td><th>Outliers</th><td>${s.outlierIndices.length}</td></tr></tbody></table>
          ${s.flags.tooFew ? `<p class="warn">Fewer than ${MIN_MEASUREMENTS} measurements: indicative only.</p>` : ""}
          ${s.flags.highVariation ? `<p class="warn">No standard way of working (variation above ${CV_THRESHOLD}): standardise first.</p>` : ""}${outl}
          <p class="note">The median is used for the business case because one slow case should not inflate it.</p>`;
        preview.querySelectorAll<HTMLInputElement>("[data-outlier]").forEach((cb) => cb.addEventListener("change", () => {
          const i = Number(cb.dataset.outlier);
          if (cb.checked) reincluded.add(i); else reincluded.delete(i);
          renderPreview();
        }));
      } else if (baseline.kind === "range") {
        const r = fromRange(baseline.min, baseline.likely, baseline.max);
        preview.innerHTML = `<p>Estimated mean (PERT): <b>${r.mean.toFixed(1)} min</b>, variation ${r.cv === null ? "n/a" : r.cv.toFixed(2)}.</p>${r.cv !== null && r.cv > CV_THRESHOLD ? `<p class="warn">Wide range: standardise first, then measure.</p>` : ""}<p class="note">Estimated, not measured. Measure real cases to strengthen the evidence.</p>`;
      } else {
        preview.innerHTML = `<p class="warn">Single estimate: the weakest evidence. Measure at least ${MIN_MEASUREMENTS} real cases when you can.</p>`;
      }
    } catch (e) {
      preview.innerHTML = `<div class="error">${esc(e instanceof Error ? e.message : String(e))}</div>`;
    }
  };
  kindSel.addEventListener("change", renderPreview);
  form.querySelector<HTMLElement>("[name=measurements]")?.addEventListener("input", () => { reincluded.clear(); renderPreview(); });
  ["min", "likely", "max", "single"].forEach((n) => form.querySelector<HTMLElement>(`[name=${n}]`)?.addEventListener("input", renderPreview));
  renderPreview();

  // ----- assistant -----
  const result = form.querySelector<HTMLElement>("#assistant-result")!;
  let suggestion: Awaited<ReturnType<ReturnType<typeof getAssistant>["suggest"]>> | null = null;
  form.querySelector("#run-assistant")?.addEventListener("click", async () => {
    const fd = new FormData(form);
    const answers = Object.fromEntries(QUESTIONS.map((q) => [q.key, String(fd.get(`a_${q.key}`))])) as unknown as AssistantAnswers;
    const { baseline } = readBaseline();
    suggestion = await getAssistant("demo").suggest({
      description: String(fd.get("description") ?? ""), answers,
      baselineKind: baseline?.kind ?? "single", measurementCount: baseline?.kind === "measured" ? baseline.values.length : 0,
    });
    const s = suggestion;
    result.innerHTML = `<h4>Suggested scores</h4><table class="mini"><tbody>${FEASIBILITY_KEYS.map((k) => `<tr><th>${FEAS_HELP[k]!.label}</th><td><b>${s.feasibility[k] ?? "auto"}</b></td><td>${esc(s.reasons[k])}</td></tr>`).join("")}</tbody></table>
      <h4>What to measure next</h4><ul>${s.measureNext.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>
      <button type="button" class="secondary" id="apply-suggestion">Apply these scores to the form</button>`;
    result.querySelector("#apply-suggestion")?.addEventListener("click", () => {
      for (const k of FEASIBILITY_KEYS) {
        const sel = form.elements.namedItem(`f_${k}`) as HTMLSelectElement;
        sel.value = s.feasibility[k] === null ? "auto" : String(s.feasibility[k]);
      }
    });
  });

  // ----- save / delete -----
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const { baseline, errors: bErr } = readBaseline();
    const stdRaw = String(fd.get("f_standardisation"));
    const candidate: Process = {
      id: p.id, name: String(fd.get("name") ?? "").trim(), department: String(fd.get("department") ?? "").trim(), description: String(fd.get("description") ?? ""),
      tasksPerMonth: num(fd.get("tasksPerMonth")), hourlyRate: num(fd.get("hourlyRate")),
      baseline: baseline ?? { kind: "single", minutes: NaN },
      savingPct: num(fd.get("savingPct")) / 100, realisationPct: num(fd.get("realisationPct")) / 100,
      costs: { implementationCost: num(fd.get("implementationCost")), softwareCostYearly: num(fd.get("softwareCostYearly")), aiApiCostYearly: num(fd.get("aiApiCostYearly")), maintenanceCostYearly: num(fd.get("maintenanceCostYearly")) },
      feasibility: {
        standardisation: stdRaw === "auto" ? null : Number(stdRaw), dataQuality: Number(fd.get("f_dataQuality")), systems: Number(fd.get("f_systems")),
        exceptions: Number(fd.get("f_exceptions")), risk: Number(fd.get("f_risk")),
      },
    };
    const check = validatePortfolio({ ...ctx.portfolio, processes: [candidate] });
    const errors = [...bErr.filter((x) => !x.includes("is not a number") || !baseline), ...(check.ok ? [] : check.errors.map((x) => x.replace(/^processes\[0\]\./, "")))];
    const box = form.querySelector<HTMLElement>("#form-errors")!;
    if (!check.ok || !baseline || bErr.length) {
      box.innerHTML = `<div class="error"><b>Please fix:</b><ul>${[...new Set(errors)].map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
      return;
    }
    ctx.update((pf) => { pf.processes = pf.processes.map((x) => (x.id === p.id ? check.portfolio.processes[0]! : x)); });
    ctx.navigate({ route: "processes", id: null });
  });
  form.querySelector("#delete-process")?.addEventListener("click", () => {
    if (!confirm(`Delete "${p.name}"? This cannot be undone.`)) return;
    ctx.update((pf) => { pf.processes = pf.processes.filter((x) => x.id !== p.id); });
    ctx.navigate({ route: "processes", id: null });
  });
  slot.scrollIntoView({ behavior: "smooth", block: "start" });
}
