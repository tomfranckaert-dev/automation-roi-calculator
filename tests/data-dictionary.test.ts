import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { DEFINITIONS } from "../src/metrics";

describe("docs/data-dictionary.md", () => {
  const doc = readFileSync("docs/data-dictionary.md", "utf-8");
  it("contains every metric definition (regenerate with: npx vite-node scripts/gen-data-dictionary.ts)", () => {
    for (const d of Object.values(DEFINITIONS)) {
      expect(doc, d.label).toContain(`| ${d.label} |`);
      expect(doc, d.label).toContain(d.formula.replace(/\|/g, "/"));
    }
  });
  it("states the method parameters as assumptions", () => {
    for (const term of ["1.5 × IQR", "CV 0.30", "Portfolio medians", "36 months", "Recommendation ranking"]) expect(doc).toContain(term);
  });
});
