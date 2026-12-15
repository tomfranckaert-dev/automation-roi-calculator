# Architecture

```mermaid
flowchart LR
  UI[main.ts: form + rendering] -->|RoiInputs| V[validateInputs]
  V --> C[calculateRoi]
  C --> S[calculateScenarios]
  C --> T[sensitivity]
  C --> M[toMarkdown]
  S --> UI
  T --> UI
  M --> UI
```

**Design choice:** all maths lives in `roi.ts` with no DOM access, so it is unit-testable and explainable on its own. The UI only reads inputs and renders results.
