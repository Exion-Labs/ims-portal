import { formatMoney } from "@ims/ui";

export type ReportCell = string | number | null;

export interface ReportColumn {
  label: string;
  /** Text by default. Amounts have two decimals, and quantities keep the decimals they have. */
  type?: "text" | "money" | "quantity" | "percent";
}

export interface ReportRow {
  /** A section is a heading without amounts. */
  kind?: "section" | "subtotal" | "total";
  cells: ReportCell[];
  /** The page behind the first cell. */
  href?: string;
}

/** One table is used for the screen, the printed page, and the file, so all three show the same figures. */
export interface ReportTable {
  columns: ReportColumn[];
  rows: ReportRow[];
  /** Shown above the table, such as a warning that the figures are incomplete. */
  warnings?: { text: string; href?: string }[];
  notes?: string[];
}

export function formatCell(value: ReportCell, type: ReportColumn["type"]): string {
  if (value === null || value === "") return "";
  if (typeof value !== "number") return value;
  switch (type) {
    case "money":
      return value < 0 ? `(${formatMoney(-value)})` : formatMoney(value);
    case "percent":
      return `${value.toFixed(1)}%`;
    default:
      return value.toLocaleString("en-US", { maximumFractionDigits: 4 });
  }
}

/** A spreadsheet runs text that starts with one of these characters as a formula. Numbers are written as they are. */
function csvCell(value: ReportCell): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function toCsv(table: ReportTable, heading: string[]): string {
  const lines = [
    ...heading.map((line) => csvCell(line)),
    ...(table.warnings ?? []).map((w) => csvCell(w.text)),
    "",
    table.columns.map((c) => csvCell(c.label)).join(","),
    ...table.rows.map((row) => row.cells.map(csvCell).join(",")),
    ...(table.notes?.length ? ["", ...table.notes.map((n) => csvCell(n))] : []),
  ];
  return lines.join("\r\n");
}

export function downloadCsv(csv: string, fileName: string): void {
  // The byte order mark makes Excel read the file as UTF-8.
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
