# Automation ROI Calculator

**Live demo:** https://tomfranckaert-dev.github.io/automation-roi-calculator/

## Executive summary
A small web tool that turns assumptions about a repetitive task into a business case for automating it: yearly savings, payback time, ROI and break-even, in three scenarios. Its key idea: **freed-up hours are not automatically cash savings**, so capacity gain and realisable savings are shown separately.

## Business problem
Automation proposals often claim "saves 20 hours a week" and multiply it by an hourly rate. That overstates the benefit: those hours only become savings if they lead to fewer hired hours, no overtime or an avoided hire. Decision makers need an honest, explainable number.

## Proposed solution
A transparent calculator with explicit inputs, a realisation factor, running costs (software, AI API, maintenance), scenarios and a sensitivity analysis showing which assumption matters most. The sensitivity bands and scenario factors are judgement calls and are labelled as such in the UI.

## Key features
- Inputs: minutes per task, frequency, hourly cost, % time saved, realisation factor, implementation/software/AI API/maintenance costs, horizon
- Outputs: capacity gain, realisable savings, net benefit per year, payback, ROI, break-even time saving
- Conservative / expected / optimistic scenarios, with the factors shown under the table (defined in `src/roi.ts`)
- Tornado-style sensitivity analysis: each input moves across its own realistic band, so the chart shows which assumption drives the result
- Markdown business-case export and a print-friendly view ("Print / Save as PDF")
- Responsive layout (desktop and mobile) in the TF Projects visual identity
- No backend, no accounts, nothing stored

## Screenshots
**Desktop**

![Automation ROI Calculator, desktop view](docs/screenshots/calculator-desktop.png)

**Mobile**

<img src="docs/screenshots/calculator-mobile.png" alt="Automation ROI Calculator, mobile view" width="320">

## Architecture
Pure calculation module `src/roi.ts` (no DOM) · `src/markdown.ts` (export) · `src/main.ts` (UI only). See [docs/architecture.md](docs/architecture.md).

## Tech stack
TypeScript, Vite, Vitest, GitHub Actions, GitHub Pages. Styled with the TF Projects design tokens (`src/tokens.css`).

## Installation
```bash
npm install
```

## Quick start
```bash
npm run dev      # local dev server
npm run build    # production build into dist/
```
PowerShell and bash use the same commands.

## Demo data
The pre-filled values are illustrative examples, not measured data.

## Testing
```bash
npm test         # Vitest, 22 tests on formulas, edge cases, scenarios and sensitivity
npm run typecheck
```

## Security considerations
Runs fully client-side: your inputs never leave the browser, and there are no cookies or storage. The only external request is loading the Manrope, Inter and JetBrains Mono fonts from Google Fonts (via `src/tokens.css`), which exposes the visitor's IP address to Google; self-host the fonts if that matters. Inputs are validated before calculation.

## Business impact
Makes automation proposals defensible: every number traces back to a stated assumption. See [docs/business-case.md](docs/business-case.md).

## ROI assumptions
- Net result = realised savings × horizon − (implementation + running costs × horizon)
- ROI = net result / total cost
- Payback = implementation / net benefit per year × 12 (undefined if net benefit ≤ 0)
- Break-even time saving = saving % at which net result over the horizon is 0
- Time saved per year = minutes per task ÷ 60 × tasks per month × 12 × time saved %
- Sensitivity bands (e.g. realisation 0.4×–1.6×, AI API cost 0.5×–3×) are documented in `SENSITIVITY_RANGES` in `src/roi.ts`

## Limitations
- Linear model: no discounting (NPV), no ramp-up period, no inflation
- Realisation factor is a judgement, not a measurement
- Intangible benefits (quality, speed, error reduction) are not quantified
- Sensitivity bands and scenario factors are my own estimates, not empirical data
- The print layout relies on the browser's print dialog; I have not tested every browser

## Future improvements
See [docs/backlog.md](docs/backlog.md): shareable URL, NPV/discounting, ramp-up period.

## My contribution
I designed the model and the requirements: which inputs matter, the split between capacity gain and realisable savings, the scenarios and the sensitivity bands. The code was built with Claude Code (an AI coding assistant). I reviewed and checked all of it, including the formulas, which I can explain and verify by hand against the unit tests.
