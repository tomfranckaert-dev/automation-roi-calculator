/** Application shell: hash routing, navigation, department/quadrant chips, what-if parameter, hover highlight, guided tour. */
import "./tokens.css";
import "./style.css";
import { departmentScale } from "./charts";
import { disposeCharts, setHighlight } from "./charting";
import { esc } from "./dom";
import {
  DEFAULT_WHATIF, QUADRANTS, WHATIF_MAX, WHATIF_MIN, applyFilters, applyWhatIf, buildHash, hasFilters, parseHash, toggleDepartment, toggleQuadrant,
  type Route, type ViewState,
} from "./filters";
import { portfolioMedians } from "./metrics";
import { analysePortfolio, type Portfolio } from "./portfolio";
import { planRoadmap } from "./roadmap";
import { getPortfolio, updatePortfolio } from "./store";
import { TOUR_STEPS, tourHash } from "./tour";
import { QUADRANT_LABEL } from "./charts";
import { renderDetail } from "./views/detail";
import { renderMatrix } from "./views/matrix";
import { renderProcesses } from "./views/processes";
import { renderReport } from "./views/report";
import { renderRoadmap } from "./views/roadmap";
import { bindCsvButtons, type Ctx } from "./views/shared";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const app = $("app");
const nav = $("nav");
const filtersEl = $("filters");
const tourEl = $("tour");

const NAV: { route: Route; label: string }[] = [
  { route: "processes", label: "Processes" }, { route: "matrix", label: "PICK chart" },
  { route: "roadmap", label: "Roadmap" }, { route: "report", label: "Report" },
];

let current: Ctx | null = null;
let tourStep: number | null = null;

function departmentsOf(pf: Portfolio): string[] {
  return [...new Set(pf.processes.map((p) => p.department).filter((d) => d !== ""))].sort();
}

function go(next: ViewState): void {
  const h = buildHash(next);
  const before = location.hash;
  location.hash = h;
  if (location.hash === before) render(); // same view: no hashchange event
}

function render(): void {
  disposeCharts();
  const pf = getPortfolio();
  const departments = departmentsOf(pf);
  const view = parseHash(location.hash, departments);
  const adjusted = applyWhatIf(pf, view.whatIf);
  const analysis = analysePortfolio(adjusted);
  const filtered = applyFilters(analysis.analyses, view.filters);
  const ctx: Ctx = {
    view, portfolio: pf, adjusted, all: analysis.analyses, thresholds: analysis.thresholds, medians: portfolioMedians(analysis.analyses),
    filtered, roadmap: planRoadmap(filtered, pf.waveStarts), scale: departmentScale(departments), departments,
    navigate: (patch) => go({ ...view, ...patch }),
    update: (fn) => { updatePortfolio(fn); render(); },
    rerender: render,
  };
  current = ctx;

  renderChrome(ctx);
  switch (view.route) {
    case "processes": renderProcesses(app, ctx); break;
    case "matrix": renderMatrix(app, ctx); break;
    case "roadmap": renderRoadmap(app, ctx); break;
    case "report": renderReport(app, ctx); break;
    case "detail": renderDetail(app, ctx); break;
  }
  const q = app.querySelector(".question")?.textContent;
  document.title = `${q ? `${q} | ` : ""}Automation Opportunity Scanner`;
  if (tourStep !== null) showTourCard();
}

// ---------- Navigation and filter bar ----------

function renderChrome(ctx: Ctx): void {
  const v = ctx.view;
  nav.innerHTML = NAV.map((n) => `<a href="${buildHash({ ...v, route: n.route, id: null })}"${v.route === n.route || (v.route === "detail" && n.route === "processes") ? ' aria-current="page"' : ""}>${n.label}</a>`).join("");

  if (v.route === "detail") { filtersEl.innerHTML = ""; return; }
  const f = v.filters;
  const chip = (kind: "dept" | "quad", value: string, label: string, pressed: boolean, swatch = "") =>
    `<button type="button" class="chip" data-${kind}="${esc(value)}" aria-pressed="${pressed}">${swatch}${esc(label)}</button>`;
  const deptChips = ctx.departments.map((d) => {
    const colour = ctx.scale.range[ctx.scale.domain.indexOf(d)] ?? "#363D45";
    return chip("dept", d, d, f.departments.includes(d), `<i class="swatch" style="background:${colour}" aria-hidden="true"></i>`);
  }).join("");
  const quadChips = QUADRANTS.map((q) => chip("quad", q, QUADRANT_LABEL[q], f.quadrants.includes(q))).join("");
  const k = v.whatIf.realisationFactor;
  filtersEl.innerHTML = `<div class="filterbar" role="group" aria-label="Filters and scenario">
    <div class="chips"><span class="fb-label">Department</span>${deptChips || "<small>none yet</small>"}</div>
    <div class="chips"><span class="fb-label">Quadrant</span>${quadChips}</div>
    <div class="whatif${k !== 1 ? " active" : ""}"><label><span class="fb-label">Scenario: realisation ×</span>
      <input type="range" id="whatif" min="${WHATIF_MIN}" max="${WHATIF_MAX}" step="0.05" value="${k}" aria-describedby="whatif-note" /> <output id="whatif-out">${k.toFixed(2)}×</output></label>
      <small id="whatif-note">Scenario. Your assumptions: 1.00×.</small>
      <button type="button" class="secondary small" id="whatif-reset"${k === 1 ? " disabled" : ""}>Reset scenario</button></div>
    ${hasFilters(f) || k !== 1 ? `<button type="button" class="secondary small" id="reset-all">Reset all</button>` : ""}
    <small class="fb-help">Click a chip to filter every view. Esc clears the filters.</small></div>`;
}

filtersEl.addEventListener("click", (e) => {
  if (!current) return;
  const t = e.target as HTMLElement;
  const v = current.view;
  const dept = t.closest<HTMLElement>("[data-dept]");
  const quad = t.closest<HTMLElement>("[data-quad]");
  if (dept) return go({ ...v, filters: toggleDepartment(v.filters, dept.dataset.dept!) });
  if (quad) return go({ ...v, filters: toggleQuadrant(v.filters, quad.dataset.quad as never) });
  if (t.closest("#reset-all")) return go({ ...v, filters: { departments: [], quadrants: [] }, whatIf: DEFAULT_WHATIF });
  if (t.closest("#whatif-reset")) return go({ ...v, whatIf: DEFAULT_WHATIF });
});
filtersEl.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === "whatif") $("whatif-out").textContent = `${Number(t.value).toFixed(2)}×`;
});
filtersEl.addEventListener("change", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === "whatif" && current) go({ ...current.view, whatIf: { realisationFactor: Number(t.value) } });
});

// ---------- Hover highlight on DOM elements, CSV buttons, Escape ----------

app.addEventListener("mouseover", (e) => { const el = (e.target as HTMLElement).closest<HTMLElement>("[data-hl]"); if (el) setHighlight(el.dataset.hl ?? null); });
app.addEventListener("mouseout", (e) => { if ((e.target as HTMLElement).closest("[data-hl]")) setHighlight(null); });
app.addEventListener("focusin", (e) => { const el = (e.target as HTMLElement).closest<HTMLElement>("[data-hl]"); if (el) setHighlight(el.dataset.hl ?? null); });
app.addEventListener("focusout", () => setHighlight(null));
bindCsvButtons(document.body);

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !current) return;
  if (tourStep !== null) { closeTour(); return; }
  if (hasFilters(current.view.filters)) go({ ...current.view, filters: { departments: [], quadrants: [] } });
});

// ---------- Guided tour ----------

function startTour(): void { tourStep = 0; gotoStep(0); }

function gotoStep(i: number): void {
  tourStep = i;
  if (!current) return;
  const step = TOUR_STEPS[i]!;
  const h = tourHash(step, getPortfolio(), current.view.filters, current.view.whatIf);
  const before = location.hash;
  location.hash = h;
  if (location.hash === before) render();
}

function closeTour(): void {
  tourStep = null;
  tourEl.hidden = true;
  document.querySelectorAll(".tour-target").forEach((el) => el.classList.remove("tour-target"));
}

function showTourCard(): void {
  if (tourStep === null) return;
  const step = TOUR_STEPS[tourStep]!;
  document.querySelectorAll(".tour-target").forEach((el) => el.classList.remove("tour-target"));
  const target = document.querySelector<HTMLElement>(step.target);
  target?.classList.add("tour-target");
  target?.scrollIntoView({ behavior: "smooth", block: "center" });
  const last = tourStep === TOUR_STEPS.length - 1;
  tourEl.hidden = false;
  tourEl.innerHTML = `<p class="tour-count">Step ${tourStep + 1} of ${TOUR_STEPS.length}</p><h3>${esc(step.title)}</h3><p>${esc(step.text)}</p>
    ${target ? "" : `<p class="note">Add a process first to see this part.</p>`}
    <div class="btn-row"><button type="button" class="secondary small" id="tour-back"${tourStep === 0 ? " disabled" : ""}>Back</button>
    <button type="button" class="small" id="tour-next">${last ? "Finish" : "Next"}</button>
    <button type="button" class="secondary small" id="tour-close">Close</button></div>`;
  $("tour-back").addEventListener("click", () => gotoStep(tourStep! - 1));
  $("tour-next").addEventListener("click", () => (last ? closeTour() : gotoStep(tourStep! + 1)));
  $("tour-close").addEventListener("click", closeTour);
}

$("tour-start").addEventListener("click", startTour);
window.addEventListener("hashchange", render);
window.matchMedia("(max-width:599px)").addEventListener("change", render);
render();
