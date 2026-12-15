# Automation Opportunity Scanner

**Live demo:** https://tomfranckaert-dev.github.io/automation-roi-calculator/ (demo data is fictional)

![PICK chart: impact against effort per process](docs/screenshots/pick-chart.png)

## Executive summary
The Automation Opportunity Scanner helps a consultant or process owner decide **which processes to automate first**. It walks through six steps: **inventory** the processes, **measure a baseline** (real times, not guesses), **score feasibility**, read the **PICK chart** (impact against effort), build a **roadmap** with a 36-month cumulative view, and print a **one-page report** with the recommendation. It grew out of my ROI calculator, which is still there as the per-process detail view.

Its key ideas: freed-up hours are not automatically cash savings; medians and outlier flags instead of averages that hide a messy process; and every threshold is a stated assumption that you can see and change.

![Click-to-filter and guided tour](docs/screenshots/scanner-demo.gif)

## Business problem
Automation business cases are often built on "hours × rate" with guessed times, and candidates are not ranked against each other. The loudest idea gets built first, not the one with the best return per unit of effort, and a process with no standard way of working gets automated before it is fixed.

## Proposed solution
A static web app that makes the selection explicit and explainable: measured baselines with outlier flags, a variation check, a feasibility score, a PICK chart, a recommendation that respects the payback horizon, and a report you can hand to a decision-maker.

## Key features
- **Six-step flow:** processes, baseline, feasibility, PICK chart, roadmap, report
- **Baseline:** paste measured times (median, quartiles, outliers flagged and never dropped, re-include with a checkbox), or an estimated range (PERT), or a single estimate; the evidence level is shown everywhere
- **PICK chart** with adjustable thresholds; **recommendation** ranked by quadrant, then payback, then impact per effort; excluded processes are listed with the reason ("Not recommended now")
- **Roadmap:** three waves and a cumulative net-benefit line (expected vs conservative)
- **Dashboard interactions** (see [DASHBOARD-STANDARD.md](#dashboard-interactions)): department and quadrant filter chips, click-to-filter, hover highlight, drill-down Department › Process with a breadcrumb, tooltips with definitions and a comparison to the portfolio median, "Show data" + CSV per chart, a 6-step guided tour, filter and scenario state in the URL, a what-if realisation factor with a visible baseline and reset
- **One-page report** that prints to A4 ("Print / Save as PDF")
- **Demo-mode assistant** (no API key) that suggests feasibility scores with reasons and says what to measure next. It never invents times or money
- **Keyboard:** chart marks are tab stops, Enter or Space opens the process, focus is visible

## Screenshots
| Processes | Roadmap |
|---|---|
| ![Processes](docs/screenshots/processes.png) | ![Roadmap](docs/screenshots/roadmap.png) |

| One-page report | PICK chart on mobile |
|---|---|
| <img src="docs/screenshots/report.png" alt="One-page report" width="420"> | <img src="docs/screenshots/pick-chart-mobile.png" alt="PICK chart on mobile" width="300"> |

## How the method works
Every number below is an **assumption or a convention, not a measurement**. All of them are in code (`src/baseline.ts`, `src/portfolio.ts`, `src/roadmap.ts`, `src/report.ts`) and listed in [docs/data-dictionary.md](docs/data-dictionary.md).

| Step | Rule | Why |
|---|---|---|
| Typical time | Median of the measured minutes (PERT mean for a range) | A single long case does not distort it |
| Outliers | Tukey rule: below Q1 − 1.5 × IQR or above Q3 + 1.5 × IQR, **flagged, never deleted** | Standard rule of thumb; the user decides |
| Variation | CV = standard deviation ÷ mean; **above 0.30** means "standardise first" | Rule of thumb for "no standard way of working" |
| Evidence | Fewer than **5** measurements is labelled indicative; measured > range > single estimate | Honest about how weak a number is |
| Impact | Expected net benefit per year = realisable savings − running costs | Cash, not freed hours |
| Effort | 0.5 × (implementation cost ÷ highest cost) + 0.5 × complexity; complexity = (5 − mean of 5 feasibility scores) ÷ 4 | Simple and explainable; weights not calibrated on real projects |
| Quadrants | Thresholds default to the **portfolio medians** (adjustable) | One huge process does not move them |
| Recommendation | Rank by quadrant, then fastest payback, then impact per effort. **Excluded:** Kill, non-positive impact, and **payback beyond the horizon (3 years = 36 months)** | A project that does not pay back within the horizon is not recommended now |
| Scenarios | Conservative: time saved ×0.7, realisation ×0.6, implementation cost ×1.3 and lower-quartile minutes; optimistic: ×1.15 / ×1.1 / ×0.9 | Judgement calls |

## Architecture
```mermaid
flowchart LR
  D[Demo data / JSON import] --> ST[store + validation]
  ST --> PURE
  subgraph PURE[Pure modules, unit-tested]
    B[baseline] --> P[portfolio]
    R[roi] --> P
    P --> RM[roadmap]
    P --> F[filters + URL state]
    P --> M[metrics + definitions]
    P --> RP[report logic]
    P --> C[Vega-Lite specs]
  end
  PURE --> V[Views + app shell]
  V --> UI[Browser, static site]
```
More detail: [docs/architecture.md](docs/architecture.md).

## Tech stack
TypeScript, Vite, Vega-Lite (via `vega-embed`, loaded lazily), Vitest, Playwright (dev dependency, e2e), GitHub Actions, GitHub Pages. Styled with the TF Projects design tokens. No backend, no UI framework.

## Installation
```bash
npm install
```

## Quick start
```bash
npm run dev       # local dev server
npm run build     # type check + production build into dist/
npm run preview   # serve dist/
```
PowerShell and bash use the same commands. The demo portfolio loads automatically; use "Load demo data" on the Processes tab to reset it, or import your own JSON.

## Demo data
"Brightwater Services" is **fictional**: 8 invented processes generated by `data/demo-brightwater.ts` with a fixed random seed, so the numbers are reproducible. It contains no real company or customer data.

## Testing
```bash
npm test                          # Vitest: 173 unit tests (baseline, portfolio, roadmap, filters, URL state, metrics, report, charts compile with real Vega-Lite, storage validation, data dictionary)
npx playwright install chromium   # once
npm run test:e2e                  # Playwright smoke tests on the built site at 1280 px and 390 px
npm run typecheck
```
The e2e tests check: every tab renders without console errors; a department chip filters the PICK chart and the KPI tiles; clicking a PICK point opens the process detail; keyboard activation; the tour advances through 6 steps; the report shows a top 3 without Service request dispatching; the what-if slider changes and resets the numbers. CI runs all of it on every push.

## Dashboard interactions
The Scanner follows the portfolio's dashboard standard ("Tableau thinking, built in code"): filter and highlight actions, drill-down with a breadcrumb, a what-if parameter, tooltips with definitions, view data + CSV, a guided tour and a shareable URL. Filtering and URL state are pure, tested functions. Vega-Lite marks are not natively keyboard-focusable, so the app adds tab stops itself; "Show data" is the accessible alternative to every chart.

## Security considerations
Everything runs in your browser; data is saved in this browser only (localStorage) and in JSON files you export. Imported JSON is strictly validated (types, ranges, size limits, unknown keys dropped) and all user text is HTML-escaped before rendering; CSV export guards against formula injection. The only external request is loading fonts from Google Fonts (exposes the visitor's IP to Google; self-host the fonts if that matters). **No API key is ever used in the browser:** anything shipped to a browser can be read by anyone. A later live AI mode would go through a small local Node proxy that reads `ANTHROPIC_API_KEY` from `.env`. That proxy is documented, not built; the assistant runs in demo mode (`AI_MODE=demo`) without any key.

## Business impact
Turns an automation roadmap into something defensible: every recommendation traces back to a measurement or a stated assumption, and what is *not* recommended is shown with the reason. See [docs/business-case.md](docs/business-case.md). The euro figures in the demo come from invented inputs and are illustrations, not realised savings.

## ROI assumptions
Per process: net result = realised savings × horizon − (implementation + running costs × horizon); ROI = net result ÷ total cost; payback = implementation ÷ net benefit per year × 12; time saved per year = minutes ÷ 60 × tasks per month × 12 × time saved %. Scenario factors and sensitivity bands are my own estimates (`src/roi.ts`).

## Limitations
- Linear model: no discounting, no ramp-up period, no inflation; intangible benefits are not quantified
- The effort weights, CV threshold, scenario factors and sensitivity bands are judgement calls, not calibrated on real projects
- Time measurements must come from the user; with fewer than 5 cases the numbers are only indicative
- Interaction and layout were checked with automated tests in Chromium and by eye; I have not tested with a screen reader or in every browser
- The print layout relies on the browser's print dialog (the report is scaled to fit one A4 page; tested in Edge)
- Live AI mode is not built

## Future improvements
See [docs/backlog.md](docs/backlog.md): self-hosted fonts, filters in a drawer on mobile, live AI mode through a local proxy, configurable ranking weights, NPV.

## My contribution
I designed the method and the requirements (the six steps, the baseline rules, the effort and impact definitions, the thresholds and the payback horizon rule) and reviewed the results. The code was built with Claude Code, an AI coding assistant. I verified the formulas and can explain each one; the unit tests let you check them by hand.
