import { RoiInputs, RoiResult, calculateScenarios, SCENARIO_FACTORS } from "./roi";

const eur = (n: number) => `€${Math.round(n).toLocaleString("en-GB")}`;
const pct = (n: number) => `${(n * 100).toFixed(0)}%`;

/** Builds a Markdown business case with all assumptions listed explicitly. */
export function toMarkdown(i: RoiInputs, r: RoiResult, title = "Automation business case"): string {
  const sc = calculateScenarios(i);
  const row = (name: keyof typeof sc) => {
    const x = sc[name];
    return `| ${name} | ${eur(x.realisedSavingsPerYear)} | ${eur(x.netResult)} | ${x.roi === null ? "n/a" : pct(x.roi)} | ${x.paybackMonths === null ? "never" : x.paybackMonths.toFixed(1) + " mo"} |`;
  };
  return `# ${title}

## Assumptions (user-provided, not measured)
- Task duration: ${i.minutesPerTask} min, ${i.tasksPerMonth} times per month (${r.hoursPerYear.toFixed(0)} h/year)
- Hourly cost: ${eur(i.hourlyRate)}
- Time saved by automation: ${pct(i.savingPct)}
- Realisation factor: ${pct(i.realisationPct)} of freed capacity becomes cash savings
- Implementation: ${eur(i.implementationCost)} one-off
- Running costs: software ${eur(i.softwareCostYearly)}, AI API ${eur(i.aiApiCostYearly)}, maintenance ${eur(i.maintenanceCostYearly)} per year
- Horizon: ${i.horizonYears} year(s)

## Result (expected scenario)
- Hours saved per year: ${r.hoursSavedPerYear.toFixed(0)} h
- Capacity gain (value of freed time): ${eur(r.capacityGainPerYear)} per year
- Realisable cost savings: ${eur(r.realisedSavingsPerYear)} per year
- Net benefit per year (after running costs): ${eur(r.netBenefitPerYear)}
- Net result over horizon: ${eur(r.netResult)}
- ROI: ${r.roi === null ? "n/a" : pct(r.roi)}
- Payback: ${r.paybackMonths === null ? "not reached" : r.paybackMonths.toFixed(1) + " months"}
- Break-even time saving: ${r.breakEvenSavingPct === null ? "not reachable" : pct(r.breakEvenSavingPct)}

## Scenarios
| Scenario | Realised savings / yr | Net result | ROI | Payback |
|---|---|---|---|---|
${row("conservative")}
${row("expected")}
${row("optimistic")}

Scenario factors (saving / realisation / implementation cost): ${(Object.keys(SCENARIO_FACTORS) as (keyof typeof SCENARIO_FACTORS)[]).map((k) => `${k} ×${SCENARIO_FACTORS[k].saving}/×${SCENARIO_FACTORS[k].realisation}/×${SCENARIO_FACTORS[k].implementation}`).join("; ")}.

> Capacity gain is not the same as cash savings. Only the realisation factor share is counted as a saving.
`;
}
