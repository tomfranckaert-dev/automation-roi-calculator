import { describe, it, expect } from "vitest";
import { toCsv } from "../src/csv";

const cols = [{ key: "name", label: "Name" }, { key: "impact", label: "Impact (EUR)" }];

describe("toCsv", () => {
  it("writes a header and rows with CRLF line endings", () => {
    expect(toCsv(cols, [{ name: "A", impact: 100 }, { name: "B", impact: -5.5 }])).toBe("Name,Impact (EUR)\r\nA,100\r\nB,-5.5\r\n");
  });
  it("quotes cells with commas, quotes and newlines (doubling quotes)", () => {
    expect(toCsv(cols, [{ name: 'Say "hi", ok\nnow', impact: 1 }])).toBe('Name,Impact (EUR)\r\n"Say ""hi"", ok\nnow",1\r\n');
  });
  it("neutralises spreadsheet formulas in text but keeps negative numbers", () => {
    const csv = toCsv(cols, [{ name: "=HYPERLINK(\"http://x\")", impact: -3 }, { name: "+1", impact: 2 }, { name: "@SUM(A1)", impact: 0 }, { name: "-cmd", impact: 1 }]);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("'+1");
    expect(csv).toContain("'@SUM(A1)");
    expect(csv).toContain("'-cmd");
    expect(csv).toContain(",-3\r\n");
  });
  it("writes empty cells for null, undefined and non-finite numbers", () => {
    expect(toCsv(cols, [{ name: null, impact: NaN }, {}])).toBe("Name,Impact (EUR)\r\n,\r\n,\r\n");
  });
  it("returns only the header for no rows", () => {
    expect(toCsv(cols, [])).toBe("Name,Impact (EUR)\r\n");
  });
});
