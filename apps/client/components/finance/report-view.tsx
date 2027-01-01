"use client";

import React from "react";
import Link from "next/link";
import { Alert, AlertDescription, cn, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@ims/ui";
import { RecordLink } from "@/components/record-link";
import { formatCell, type ReportTable } from "@/lib/report-table";

const isAmount = (type?: string) => type !== undefined && type !== "text";

/** The report on the screen. Classes that start with "rpt" style the printed page. */
export const ReportView = React.forwardRef<HTMLDivElement, { table: ReportTable; heading: string[] }>(function ReportView(
  { table, heading },
  ref
) {
  return (
    <div ref={ref} className="space-y-3">
      <div className="rpt-heading hidden">
        {heading.map((line, i) => (i === 0 ? <h1 key={line}>{line}</h1> : <div key={line}>{line}</div>))}
      </div>
      {table.warnings?.map((w) => (
        <Alert key={w.text} variant="warning" className="rpt-warning">
          <AlertDescription>
            {w.href ? (
              <Link href={w.href} className="underline underline-offset-2">
                {w.text}
              </Link>
            ) : (
              w.text
            )}
          </AlertDescription>
        </Alert>
      ))}
      <div className="overflow-hidden rounded-[12px] border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              {table.columns.map((c, i) => (
                <TableHead key={`${c.label}-${i}`} className={cn(isAmount(c.type) && "num text-right")}>
                  {c.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={table.columns.length} className="py-8 text-center text-muted-foreground">
                  There is nothing to show for this selection.
                </TableCell>
              </TableRow>
            )}
            {table.rows.map((row, r) => (
              <TableRow
                key={r}
                className={cn(
                  row.kind && `rpt-${row.kind}`,
                  row.kind === "section" && "bg-muted/40 hover:bg-muted/40",
                  row.kind === "subtotal" && "font-semibold",
                  row.kind === "total" && "border-t-2 border-t-foreground/40 font-bold"
                )}
              >
                {row.cells.map((cell, c) => {
                  const type = table.columns[c]?.type;
                  const content = formatCell(cell, type);
                  return (
                    <TableCell
                      key={c}
                      className={cn(
                        isAmount(type) && "num text-right font-mono whitespace-nowrap tabular-nums",
                        row.kind === "section" && "text-[12px] font-semibold text-muted-foreground",
                        c === 0 && table.columns.length > 1 && "min-w-[160px]"
                      )}
                    >
                      {c === 0 && row.href ? (
                        <RecordLink href={row.href} className="text-primary hover:underline">
                          {content}
                        </RecordLink>
                      ) : (
                        content
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {table.notes?.map((n) => (
        <p key={n} className="rpt-note text-[12px] text-muted-foreground">
          {n}
        </p>
      ))}
    </div>
  );
});

export const REPORT_PRINT_CSS = `
  a { color: inherit; text-decoration: none; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  th.num { text-align: right; }
  td, th { padding: 5px 6px; }
  .rpt-section td { font-weight: 600; color: #4b5563; padding-top: 12px; }
  .rpt-subtotal td { font-weight: 600; }
  .rpt-total td { font-weight: 700; border-top: 2px solid #111827; }
  .rpt-warning { border: 1px solid #d97706; padding: 8px; margin-top: 12px; }
  .rpt-note { font-size: 11px; color: #6b7280; }
`;
