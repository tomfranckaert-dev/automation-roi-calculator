# Automation ROI Calculator

**Live demo:** https://tomfranckaert-dev.github.io/automation-roi-calculator/

## Executive summary
A small web tool that turns assumptions about a repetitive task into a business case for automating it: yearly savings, payback time, ROI and break-even, in three scenarios. Its key idea: **freed-up hours are not automatically cash savings**, so capacity gain and realisable savings are shown separately.

## Business problem
Automation proposals often claim "saves 20 hours a week" and multiply it by an hourly rate. That overstates the benefit: those hours only become savings if they lead to fewer hired hours, no overtime or an avoided hire. Decision makers need an honest, explainable number.

## Proposed solution
A transparent calculator with explicit inputs, a realisation factor, running costs (software, AI API, maintenance), scenarios and a sensitivity analysis showing which assumption matters most.

## Key features
- Inputs: minutes per task, frequency, hourly cost, % time saved, realisation factor, implementation/software/AI API/maintenance costs, horizon
- Outputs: capacity gain, realisable savings, net benefit per year, payback, ROI, break-even time saving
- Conservative / expected / optimistic scenarios (factors documented in `src/roi.ts`)
- Sensitivity analysis (each input ±20%)
- Markdown business-case export with all assumptions listed
- No backend, no accounts, nothing stored

## Screenshots
![Automation ROI Calculator](docs/screenshots/calculator.png)

## Architecture
Pure calculation module `src/roi.ts` (no DOM) · `src/markdown.ts` (export) · `src/main.ts` (UI only). See [docs/architecture.md](docs/architecture.md).

## Tech stack
TypeScript, Vite, Vitest, GitHub Actions, GitHub Pages.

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
npm test         # Vitest, 17 tests on all formulas, edge cases and scenarios
npm run typecheck
```

## Security considerations
Runs fully client-side; no data leaves the browser, no cookies, no storage. Inputs are validated before calculation.

## Business impact
Makes automation proposals defensible: every number traces back to a stated assumption. See [docs/business-case.md](docs/business-case.md).

## ROI assumptions
- Net result = realised savings × horizon − (implementation + running costs × horizon)
- ROI = net result / total cost
- Payback = implementation / net benefit per year × 12 (undefined if net benefit ≤ 0)
- Break-even time saving = saving % at which net result over the horizon is 0

## Limitations
- Linear model: no discounting (NPV), no ramp-up period, no inflation
- Realisation factor is a judgement, not a measurement
- Intangible benefits (quality, speed, error reduction) are not quantified

## Future improvements
See [docs/backlog.md](docs/backlog.md): PDF export, shareable URL, NPV.

## My contribution
Designed the model and wrote the calculation logic, tests and UI myself (with AI assistance for scaffolding); I can explain every formula.
