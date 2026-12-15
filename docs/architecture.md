# Architecture: Automation Opportunity Scanner

The ROI calculator evolves into a portfolio tool: **inventory → baseline → feasibility → PICK chart → roadmap → report**.
The original calculator stays as the per-process detail view.

```mermaid
flowchart TD
  subgraph Pure["Pure modules (no DOM, unit-tested)"]
    B[baseline.ts<br/>parse, median, IQR outliers, CV, PERT]
    R[roi.ts<br/>ROI, scenarios, sensitivity]
    P[portfolio.ts<br/>impact, effort, PICK quadrant, flags]
    RM[roadmap.ts<br/>waves, cumulative benefit]
    A[assistant.ts<br/>demo questionnaire]
    S[storage.ts<br/>JSON export/import + validation]
    C[charts.ts<br/>Vega-Lite specs: PICK, roadmap, tornado]
    F[filters.ts<br/>applyFilters, what-if, URL state]
    M[metrics.ts<br/>definitions, medians, KPI tiles]
    RP[report.ts<br/>top 3, not recommended]
  end
  D[data/demo-brightwater.ts<br/>seeded fictional data] --> ST
  ST[store.ts<br/>state + localStorage] --> V
  B --> P
  R --> P
  P --> RM
  P --> C
  P --> F
  P --> M
  P --> RP
  F --> V
  M --> V
  RP --> V
  C --> CH[charting.ts<br/>lazy vega-embed, highlight, keyboard]
  CH --> V
  RM --> C
  A --> V
  S --> ST
  V[views: processes, matrix, roadmap, report, process detail] --> UI[Browser, hash routing]
```

## Data model
`Portfolio { schemaVersion, name, horizonYears, thresholds {impact|null, effort|null}, waveStarts {wave1, wave2, backlog}, processes[] }`
`Process { id, name, department, description, tasksPerMonth, hourlyRate, baseline, savingPct, realisationPct, costs, feasibility }`
`Baseline = measured {values[], reincluded[]} | range {min, likely, max} | single {minutes}`
`Feasibility { standardisation (null = suggested from CV), dataQuality, systems, exceptions, risk }`, each 1 to 5, where **5 is most favourable** (easiest to automate).

## Method (all thresholds are stated assumptions)
- **Baseline.** Measured: median, Q1, Q3, Tukey outliers (1.5 × IQR, flagged, never dropped silently; can be re-included), clean standard deviation and coefficient of variation (CV). Flags: n < 5, CV > 0.30. Range: PERT mean (min + 4·likely + max) / 6. Single estimate: weakest evidence label.
- **Scenario minutes.** Measured: Q1 / median / Q3. Range: min / PERT / max.
- **Impact** = expected net benefit per year from `roi.ts` (realisable savings minus running costs).
- **Effort** = 0.5 × normalised implementation cost (cost ÷ highest cost in the portfolio) + 0.5 × complexity, where complexity = (5 − mean of the five feasibility scores) ÷ 4.
- **PICK quadrant.** Thresholds default to the portfolio medians (user-adjustable). High impact = impact ≥ threshold; low effort = effort ≤ threshold. Implement (high/low), Challenge (high/high), Possible (low/low), Kill (low/high).
- **Standardise first** when CV > 0.30 or the effective standardisation score ≤ 2.
- **Roadmap.** Wave 1 = Implement without the flag; wave 2 = Challenge, plus Implement items that must standardise first; backlog = Possible; Kill = excluded. Default start months 0 / 3 / 6 (editable). Cumulative net benefit over 36 months: implementation cost at the wave start, net monthly benefit afterwards. Conservative = Q1/min minutes plus the conservative scenario factors; expected = median/PERT minutes.

## Dashboard layer (DASHBOARD-STANDARD.md)
- **Charts** are Vega-Lite specs built by pure functions in `charts.ts` (tests compile every spec with the real `vega-lite`). `charting.ts` loads `vega-embed` lazily (separate chunk), wires hover highlight (others dim to 30%), click actions and keyboard access (marks become tab stops; Enter or Space activates).
- **Filters** are pure: `applyFilters(analyses, state)`; state (departments, quadrants, what-if realisation factor) round-trips through the URL hash (`#/matrix?dept=Finance&quad=kill&real=1.2`).
- **Metrics** have one definition source (`DEFINITIONS` in `metrics.ts`) used by tooltips and by `docs/data-dictionary.md` (generated; a test fails when they drift apart).
- **Recommendation** (`report.ts`): ranked by quadrant, then payback, then impact per unit of effort; Kill, non-positive impact and payback beyond the horizon are listed as "Not recommended now" with a reason.
- **Guided tour**: 6 steps (`tour.ts`) that navigate to the right view and highlight the target.

## Views (hash routing)
`#/processes` table + add/edit form + baseline input + assistant · `#/matrix` PICK chart · `#/roadmap` waves + cumulative chart · `#/report` one page, print CSS · `#/process/<id>` the calculator (scenarios, sensitivity, Markdown export).

## Security and privacy
Everything runs in the browser. State lives in `localStorage` (wrapped in try/catch) and in exported JSON files; nothing is sent anywhere except the Google Fonts request. Imported JSON is validated (types, ranges, sizes) and all user text is HTML-escaped before rendering. The AI assistant is rule-based (demo mode) and cannot output times or money. A later live mode would run through a small local Node proxy that reads `ANTHROPIC_API_KEY` from `.env`, so no key is ever in the browser; it is documented but not built.
