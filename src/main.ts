import "./style.css";
import { RoiInputs, calculateRoi, calculateScenarios, sensitivity, validateInputs } from "./roi";
import { toMarkdown } from "./markdown";

interface Field { key: keyof RoiInputs; label: string; step: string; group: string; pct?: boolean; hint?: string }

const FIELDS: Field[] = [
  { key: "minutesPerTask", group: "The task", label: "Minutes per task", step: "1" },
  { key: "tasksPerMonth", group: "The task", label: "Tasks per month", step: "1" },
  { key: "hourlyRate", group: "The task", label: "Hourly cost (€)", step: "1", hint: "Fully loaded cost, not just salary." },
  { key: "savingPct", group: "Automation effect", label: "Time saved (%)", step: "1", pct: true },
  { key: "realisationPct", group: "Automation effect", label: "Realisation factor (%)", step: "1", pct: true, hint: "Share of freed hours that becomes real cash savings (fewer hired hours, no overtime, avoided hire)." },
  { key: "implementationCost", group: "Costs", label: "Implementation (€, one-off)", step: "100" },
  { key: "softwareCostYearly", group: "Costs", label: "Software (€/year)", step: "50" },
  { key: "aiApiCostYearly", group: "Costs", label: "AI API (€/year)", step: "50" },
  { key: "maintenanceCostYearly", group: "Costs", label: "Maintenance (€/year)", step: "50" },
  { key: "horizonYears", group: "Evaluation", label: "Horizon (years)", step: "1" },
];

// Illustrative example values, not measured data.
const state: RoiInputs = {
  minutesPerTask: 6, tasksPerMonth: 800, hourlyRate: 45, savingPct: 0.7, realisationPct: 0.5,
  implementationCost: 6000, softwareCostYearly: 600, aiApiCostYearly: 300, maintenanceCostYearly: 1200, horizonYears: 3,
};

const eur = (n: number) => `€${Math.round(n).toLocaleString("en-GB")}`;
const pc = (n: number | null) => (n === null ? "n/a" : `${(n * 100).toFixed(0)}%`);
const months = (n: number | null) => (n === null ? "not reached" : `${n.toFixed(1)} months`);

const form = document.getElementById("form") as HTMLFormElement;
const results = document.getElementById("results") as HTMLElement;

let currentGroup = "";
for (const f of FIELDS) {
  if (f.group !== currentGroup) {
    currentGroup = f.group;
    const h = document.createElement("h3");
    h.textContent = currentGroup;
    form.appendChild(h);
  }
  const wrap = document.createElement("label");
  wrap.textContent = f.label;
  const input = document.createElement("input");
  input.type = "number"; input.step = f.step; input.min = "0"; input.id = f.key;
  input.value = String(f.pct ? state[f.key] * 100 : state[f.key]);
  input.addEventListener("input", () => {
    const v = input.valueAsNumber;
    state[f.key] = f.pct ? v / 100 : v;
    render();
  });
  wrap.appendChild(input);
  if (f.hint) { const s = document.createElement("small"); s.textContent = f.hint; wrap.appendChild(s); }
  form.appendChild(wrap);
}

function tornado(): string {
  const rows = sensitivity(state);
  const max = Math.max(...rows.map((r) => r.swing), 1);
  const name = (k: string) => FIELDS.find((f) => f.key === k)?.label ?? k;
  return rows.map((r) => `<div class="trow"><span>${name(r.key)}</span><div class="bar"><i style="width:${(r.swing / max) * 100}%"></i></div><b>${eur(r.swing)}</b></div>`).join("");
}

function render() {
  const errors = validateInputs(state);
  if (errors.length) { results.innerHTML = `<div class="error"><b>Check your inputs</b><ul>${errors.map((e) => `<li>${e}</li>`).join("")}</ul></div>`; return; }
  const r = calculateRoi(state);
  const sc = calculateScenarios(state);
  results.innerHTML = `
    <div class="cards">
      <div class="card"><span>Capacity gain / year</span><b>${eur(r.capacityGainPerYear)}</b><small>${r.hoursSavedPerYear.toFixed(0)} hours freed</small></div>
      <div class="card hl"><span>Realisable savings / year</span><b>${eur(r.realisedSavingsPerYear)}</b><small>after realisation factor</small></div>
      <div class="card"><span>Net benefit / year</span><b>${eur(r.netBenefitPerYear)}</b><small>after running costs</small></div>
      <div class="card"><span>Payback</span><b>${months(r.paybackMonths)}</b></div>
      <div class="card"><span>ROI over ${state.horizonYears} yr</span><b>${pc(r.roi)}</b><small>net ${eur(r.netResult)}</small></div>
      <div class="card"><span>Break-even time saving</span><b>${pc(r.breakEvenSavingPct)}</b><small>vs. assumed ${pc(state.savingPct)}</small></div>
    </div>
    <h2>Scenarios</h2><p class="note">Conservative: 70% of the time saving, 60% realisation, 30% higher implementation cost. Optimistic: 115% / 110% / 10% lower.</p>
    <table><thead><tr><th></th><th>Savings / yr</th><th>Net result</th><th>ROI</th><th>Payback</th></tr></thead><tbody>
      ${(["conservative", "expected", "optimistic"] as const).map((n) => `<tr><th>${n}</th><td>${eur(sc[n].realisedSavingsPerYear)}</td><td>${eur(sc[n].netResult)}</td><td>${pc(sc[n].roi)}</td><td>${months(sc[n].paybackMonths)}</td></tr>`).join("")}
    </tbody></table>
    <h2>What matters most</h2><p class="note">Effect on net result when each input changes by ±20%. Inputs that multiply together (hours, volume, rate, saving, realisation) always have an equal effect; the real differences show up against the cost items.</p>
    <div class="tornado">${tornado()}</div>
    <button id="export" type="button">Download business case (Markdown)</button>`;
  document.getElementById("export")?.addEventListener("click", () => {
    const blob = new Blob([toMarkdown(state, r)], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "business-case.md"; a.click();
    URL.revokeObjectURL(a.href);
  });
}
render();
