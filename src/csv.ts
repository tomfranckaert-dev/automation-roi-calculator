/**
 * CSV export for the "Show data" tables. Values come from user input (process names, departments),
 * so text cells that a spreadsheet could interpret as a formula are neutralised with a leading apostrophe.
 */
export interface CsvColumn {
  key: string;
  label: string;
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC 4180-style CSV with CRLF line endings. */
export function toCsv(columns: CsvColumn[], rows: Record<string, unknown>[]): string {
  const header = columns.map((c) => cell(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => cell(r[c.key])).join(","));
  return [header, ...body].join("\r\n") + "\r\n";
}
