"use client";

import React from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "./components/ui/button";
import { EmptyState } from "./primitives";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./components/ui/table";
import { RowNumber } from "./row-number-checkbox";
import { cn, useIsMobileBreakpoint } from "./utils";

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
  pageIndex,
  pageSize = 20,
  totalCount,
  onPageChange,
  hasMore,
  onLoadMore,
  isLoadingMore = false,
  scrollable = true,
  showRowNumbers = false,
}: {
  data: T[];
  getRowKey: (row: T) => string;
  columns: SubTableColumn<T>[];
  renderMobileCard: (row: T) => React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
  pageIndex?: number;
  pageSize?: number;
  totalCount?: number;
  onPageChange?: (pageIndex: number) => void;
  hasMore?: boolean;
  onLoadMore?: () => void;
  isLoadingMore?: boolean;
  scrollable?: boolean;
  /** Numbers the rows in their given order, continuing across pages. */
  showRowNumbers?: boolean;
}) {
  const isMobile = useIsMobileBreakpoint(767);

  const hasPagination =
    onPageChange !== undefined && pageIndex !== undefined && totalCount !== undefined;
  const totalPages =
    totalCount !== undefined && pageSize > 0 ? Math.max(1, Math.ceil(totalCount / pageSize)) : 1;

  if (data.length === 0) {
    if (hasPagination && pageIndex > 0) {
      const recoveryPage = Math.max(0, Math.min(pageIndex - 1, totalPages - 1));
      return (
        <div className={cn("p-2", className)}>
          <EmptyState
            title={`No records on page ${pageIndex + 1}`}
            description={
              totalCount > 0
                ? `${totalCount} record${totalCount === 1 ? "" : "s"} available on earlier page${totalPages === 1 ? "" : "s"}.`
                : emptyDescription
            }
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onPageChange(recoveryPage)}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous page</span>
              </Button>
            }
          />
        </div>
      );
    }

    return (
      <div className={cn("p-2", className)}>
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </div>
    );
  }

  return (
    <div className={cn("min-w-0 max-w-full", className)}>
      {isMobile ? (
        <div className="divide-y divide-border rounded-[8px] border border-border">
          {data.map((row) => (
            <div key={getRowKey(row)} className="p-3.5 text-[13px]">
              {renderMobileCard(row)}
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-[8px] border border-border">
          <Table
            containerClassName={
              scrollable ? "md:max-h-[min(60dvh,520px)] md:overflow-y-auto" : undefined
            }
          >
            <TableHeader
              className={
                scrollable
                  ? "md:sticky md:top-0 md:z-10 md:bg-card md:shadow-[0_1px_0_0_var(--border)]"
                  : undefined
              }
            >
              <TableRow className="hover:bg-transparent">
                {showRowNumbers && (
                  <TableHead className="w-px">
                    <span className="inline-block min-w-6 text-center">#</span>
                  </TableHead>
                )}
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
              {data.map((row, position) => (
                <TableRow key={getRowKey(row)}>
                  {showRowNumbers && (
                    <TableCell>
                      <RowNumber value={(pageIndex ?? 0) * pageSize + position + 1} />
                    </TableCell>
                  )}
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
      )}

      {hasPagination && pageIndex !== undefined && totalCount !== undefined && totalCount > pageSize && (
        <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px] text-muted-foreground">
          <div>
            Showing{" "}
            <span className="font-mono font-medium text-foreground">
              {pageIndex * pageSize + 1}–{Math.min((pageIndex + 1) * pageSize, totalCount)}
            </span>{" "}
            of <span className="font-mono font-medium text-foreground">{totalCount}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="h-9 px-2.5 sm:h-7 sm:px-2"
              disabled={pageIndex <= 0}
              onClick={() => onPageChange(pageIndex - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="font-mono text-foreground">
              {pageIndex + 1} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="h-9 px-2.5 sm:h-7 sm:px-2"
              disabled={(pageIndex + 1) * pageSize >= totalCount}
              onClick={() => onPageChange(pageIndex + 1)}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {hasMore && onLoadMore && (
        <div className="mt-2.5 flex justify-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoadingMore}
            onClick={onLoadMore}
          >
            {isLoadingMore && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            <span>{isLoadingMore ? "Loading…" : "Load more"}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
