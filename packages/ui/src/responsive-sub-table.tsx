"use client";

import React from "react";
import { EmptyState } from "./primitives";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./components/ui/table";
import { cn } from "./utils";

export interface SubTableColumn<T> {
  key: string;
  header: React.ReactNode;
  align?: "left" | "right";
  cell: (row: T) => React.ReactNode;
  cellClassName?: string;
}

/**
 * Lightweight responsive table for detail-page child collections (mobile card list + desktop @ims/ui Table).
 */
export function ResponsiveSubTable<T>({
  data,
  getRowKey,
  columns,
  renderMobileCard,
  emptyTitle = "No records yet",
  emptyDescription = "",
  className,
}: {
  data: T[];
  getRowKey: (row: T) => string;
  columns: SubTableColumn<T>[];
  renderMobileCard: (row: T) => React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}) {
  if (data.length === 0) {
    return (
      <div className={cn("p-2", className)}>
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="divide-y divide-border rounded-[8px] border border-border md:hidden">
        {data.map((row) => (
          <div key={getRowKey(row)} className="p-3.5 text-[13px]">
            {renderMobileCard(row)}
          </div>
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-[8px] border border-border md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((col) => (
                <TableHead
                  key={col.key}
                  className={col.align === "right" ? "text-right" : undefined}
                >
                  {col.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((row) => (
              <TableRow key={getRowKey(row)}>
                {columns.map((col) => (
                  <TableCell
                    key={col.key}
                    className={cn(
                      col.align === "right" && "text-right",
                      col.cellClassName
                    )}
                  >
                    {col.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
