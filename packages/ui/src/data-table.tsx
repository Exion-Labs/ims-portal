"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  RowSelectionState,
  SortingState,
  useReactTable,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  SlidersHorizontal,
} from "lucide-react";
import { cn, useIsMobileBreakpoint } from "./utils";
import { EmptyState } from "./primitives";
import { BoxesLoader } from "./boxes-loader";
import { RowNumber, RowNumberCheckbox } from "./row-number-checkbox";
import { Button } from "./components/ui/button";
import { Checkbox } from "./components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "./components/ui/dropdown-menu";
import { Input } from "./components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./components/ui/table";

export interface DataTableStatItem {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: "default" | "warning" | "danger" | "success";
  mono?: boolean;
}

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, any>[];
  data: TData[];
  isLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  showColumnToggle?: boolean;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  filterChips?: React.ReactNode;
  headerStats?: DataTableStatItem[];
  onExportCsv?: () => void;
  enableRowSelection?: boolean | ((row: TData) => boolean);
  onSelectedRowsChange?: (rows: TData[]) => void;
  selectionResetKey?: unknown;
  /**
   * Numbers the displayed rows, continuing across pages. With selection, the number is inside the checkbox.
   * "fixed" keeps the original number of each row when the table is sorted, for lines that are also printed.
   */
  showRowNumbers?: boolean | "fixed";
  getRowId?: (row: TData, index: number) => string;
  rightActions?: React.ReactNode;
  pageIndex?: number;
  pageSize?: number;
  pageSizeOptions?: number[];
  onPageSizeChange?: (pageSize: number) => void;
  totalCount?: number;
  onPageChange?: (pageIndex: number) => void;
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  scrollable?: boolean;
  fillHeight?: boolean;
  className?: string;
  renderMobileCard?: (
    row: TData,
    meta: { isSelected: boolean; toggleSelected: () => void; canSelect: boolean }
  ) => React.ReactNode;
}

export function DataTable<TData>({
  columns,
  data,
  isLoading = false,
  emptyTitle = "No records found",
  emptyDescription = "Adjust your search or filters to find what you're looking for.",
  emptyAction,
  showColumnToggle = true,
  searchPlaceholder = "Filter rows…",
  searchValue,
  onSearchChange,
  filterChips,
  headerStats,
  onExportCsv,
  enableRowSelection = false,
  onSelectedRowsChange,
  selectionResetKey,
  showRowNumbers = false,
  getRowId,
  rightActions,
  pageIndex,
  pageSize = 25,
  pageSizeOptions = [25, 50, 100],
  onPageSizeChange,
  totalCount,
  onPageChange,
  sorting: controlledSorting,
  onSortingChange,
  scrollable,
  fillHeight = false,
  className,
  renderMobileCard,
}: DataTableProps<TData>) {
  const isMobile = useIsMobileBreakpoint(767);
  const tableTopRef = useRef<HTMLDivElement | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>({});

  const [rowNumbersVisible, setRowNumbersVisible] = useState(true);

  const isManualSorting = Boolean(onSortingChange);
  const sorting = controlledSorting ?? internalSorting;
  const useScrollableDesktop = scrollable ?? true;

  const resolvedGetRowId = useMemo(() => {
    if (getRowId) return getRowId;
    return (row: TData, index: number) => {
      const candidate = (row as { id?: unknown } | null)?.id;
      return typeof candidate === "string" && candidate.length > 0 ? candidate : String(index);
    };
  }, [getRowId]);

  const hasRowSelection = enableRowSelection !== false;

  const numbered = Boolean(showRowNumbers) && rowNumbersVisible;
  const fixedNumbers = showRowNumbers === "fixed";
  const firstRowNumber = (pageIndex ?? 0) * pageSize + 1;
  // Displayed position of each row. row.index is the position before sorting.
  const rowPositionsRef = useRef(new Map<string, number>());

  const tableColumns = useMemo<ColumnDef<TData, any>[]>(() => {
    const rowNumber = (row: { id: string; index: number }) =>
      firstRowNumber + (fixedNumbers ? row.index : (rowPositionsRef.current.get(row.id) ?? 0));
    if (!hasRowSelection) {
      if (!numbered) return columns;
      const numberColumn: ColumnDef<TData, any> = {
        id: "rowNumber",
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="inline-block min-w-6 text-center">#</span>,
        cell: ({ row }) => <RowNumber value={rowNumber(row)} />,
      };
      return [numberColumn, ...columns];
    }
    const selectColumn: ColumnDef<TData, any> = {
      id: "select",
      enableSorting: false,
      enableHiding: false,
      header: ({ table }) => (
        <Checkbox
          checked={
            table.getIsAllPageRowsSelected()
              ? true
              : table.getIsSomePageRowsSelected()
                ? "indeterminate"
                : false
          }
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(Boolean(value))}
          aria-label="Select all"
        />
      ),
      cell: ({ row }) => {
        if (numbered && !row.getCanSelect()) return <RowNumber value={rowNumber(row)} />;
        if (numbered) {
          return (
            <RowNumberCheckbox
              rowNumber={rowNumber(row)}
              checked={row.getIsSelected()}
              onCheckedChange={(value) => row.toggleSelected(value)}
            />
          );
        }
        return (
          <Checkbox
            checked={row.getIsSelected()}
            disabled={!row.getCanSelect()}
            onCheckedChange={(value) => row.toggleSelected(Boolean(value))}
            aria-label="Select row"
          />
        );
      },
    };
    return [selectColumn, ...columns];
  }, [columns, hasRowSelection, numbered, fixedNumbers, firstRowNumber]);

  const onSelectedRowsChangeRef = useRef(onSelectedRowsChange);
  onSelectedRowsChangeRef.current = onSelectedRowsChange;

  const prevResetKeyRef = useRef(selectionResetKey);
  const lastReportedRowsRef = useRef<TData[]>([]);

  useEffect(() => {
    if (prevResetKeyRef.current !== selectionResetKey) {
      prevResetKeyRef.current = selectionResetKey;
      lastReportedRowsRef.current = [];
      setRowSelection({});
      onSelectedRowsChangeRef.current?.([]);
      return;
    }

    if (!hasRowSelection) return;
    const currentKeys = Object.keys(rowSelection);
    if (currentKeys.length === 0) return;

    const visibleIds = new Set(data.map((item, idx) => resolvedGetRowId(item, idx)));
    const next: RowSelectionState = {};
    let dropped = false;
    for (const key of currentKeys) {
      if (rowSelection[key] && visibleIds.has(key)) {
        next[key] = true;
      } else if (rowSelection[key]) {
        dropped = true;
      }
    }
    if (dropped) {
      setRowSelection(next);
    }
    if (onSelectedRowsChangeRef.current) {
      const selected = data.filter((item, idx) => Boolean(next[resolvedGetRowId(item, idx)]));
      const prev = lastReportedRowsRef.current;
      const changed =
        prev.length !== selected.length ||
        selected.some((row, idx) => !Object.is(row, prev[idx]));
      if (changed) {
        lastReportedRowsRef.current = selected;
        onSelectedRowsChangeRef.current(selected);
      }
    }
  }, [data, hasRowSelection, resolvedGetRowId, selectionResetKey]);

  const table = useReactTable({
    data,
    columns: tableColumns,
    getRowId: resolvedGetRowId,
    state: {
      sorting,
      rowSelection,
      columnVisibility,
    },
    manualSorting: isManualSorting,
    enableRowSelection:
      typeof enableRowSelection === "function"
        ? (row) => enableRowSelection(row.original)
        : enableRowSelection,
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      if (onSortingChange) {
        onSortingChange(next);
      } else {
        setInternalSorting(next);
      }
    },
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: (updater) => {
      const next = typeof updater === "function" ? updater(rowSelection) : updater;
      setRowSelection(next);
      if (onSelectedRowsChange) {
        const selected = data.filter((item, idx) => Boolean(next[resolvedGetRowId(item, idx)]));
        lastReportedRowsRef.current = selected;
        onSelectedRowsChange(selected);
      }
    },
    getCoreRowModel: getCoreRowModel(),
    ...(isManualSorting ? {} : { getSortedRowModel: getSortedRowModel() }),
  });

  rowPositionsRef.current = new Map(table.getRowModel().rows.map((row, position) => [row.id, position]));

  const sortableColumns = useMemo(() => {
    return table
      .getAllLeafColumns()
      .filter((col) => col.getCanSort() && typeof col.columnDef.header === "string")
      .map((col) => ({
        id: col.id,
        label: String(col.columnDef.header),
      }));
  }, [table]);

  function handlePageChange(nextPage: number) {
    if (!onPageChange) return;
    onPageChange(nextPage);
    if (tableScrollRef.current) {
      tableScrollRef.current.scrollTop = 0;
    }
    if (isMobile) {
      tableTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handlePageSizeChange(nextSize: number) {
    if (!onPageSizeChange) return;
    onPageSizeChange(nextSize);
    if (tableScrollRef.current) {
      tableScrollRef.current.scrollTop = 0;
    }
  }

  const totalPages =
    totalCount !== undefined && pageSize > 0 ? Math.max(1, Math.ceil(totalCount / pageSize)) : 1;
  const hasPagination =
    onPageChange !== undefined && pageIndex !== undefined && totalCount !== undefined;
  const showMobileCards = Boolean(renderMobileCard) && isMobile;

  const hasToolbar = Boolean(
    onSearchChange ||
      filterChips ||
      (headerStats && headerStats.length > 0) ||
      onExportCsv ||
      rightActions ||
      showColumnToggle ||
      (showMobileCards && sortableColumns.length > 0)
  );

  const currentSortValue =
    sorting.length > 0 ? `${sorting[0].id}:${sorting[0].desc ? "desc" : "asc"}` : "__default__";

  return (
    <div
      ref={tableTopRef}
      className={cn(
        "flex min-w-0 max-w-full flex-col overflow-hidden rounded-[12px] border border-border bg-card",
        fillHeight && "lg:min-h-0 lg:flex-1",
        className
      )}
    >
      {hasToolbar && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-border px-3 py-3 sm:gap-3 sm:px-4">
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {onSearchChange && (
              <Input
                type="search"
                value={searchValue ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-background focus-visible:bg-card sm:w-64"
              />
            )}
            {filterChips}
            {headerStats && headerStats.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {headerStats.map((stat, idx) => {
                  const valueColor =
                    stat.tone === "danger"
                      ? "text-[var(--status-danger-fg)]"
                      : stat.tone === "warning"
                        ? "text-[var(--status-warning-fg)]"
                        : stat.tone === "success"
                          ? "text-[var(--status-success-fg)]"
                          : "text-foreground";
                  return (
                    <div
                      key={stat.label}
                      title={stat.hint}
                      className={cn(
                        "inline-flex items-center gap-1.5 text-[12px]",
                        idx > 0 && "sm:border-l sm:border-border sm:pl-3"
                      )}
                    >
                      <span className="font-medium text-muted-foreground">{stat.label}</span>
                      <span
                        className={cn(
                          "font-semibold tracking-tight tabular-nums",
                          valueColor,
                          stat.mono && "font-mono"
                        )}
                      >
                        {stat.value}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
            {showMobileCards && sortableColumns.length > 0 && (
              <Select
                value={currentSortValue}
                onValueChange={(val) => {
                  const next: SortingState =
                    val === "__default__"
                      ? []
                      : [{ id: val.split(":")[0], desc: val.split(":")[1] === "desc" }];
                  if (onSortingChange) {
                    onSortingChange(next);
                  } else {
                    setInternalSorting(next);
                  }
                }}
              >
                <SelectTrigger className="h-9 w-auto min-w-[140px] text-[12px] md:hidden">
                  <SelectValue placeholder="Sort by…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default__">Default order</SelectItem>
                  {sortableColumns.map((col) => (
                    <React.Fragment key={col.id}>
                      <SelectItem value={`${col.id}:asc`}>{col.label} (A–Z / Low)</SelectItem>
                      <SelectItem value={`${col.id}:desc`}>{col.label} (Z–A / High)</SelectItem>
                    </React.Fragment>
                  ))}
                </SelectContent>
              </Select>
            )}

            {showColumnToggle && !showMobileCards && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="Choose columns"
                    className={renderMobileCard ? "hidden md:inline-flex" : undefined}
                  >
                    <SlidersHorizontal className="size-4 text-muted-foreground" />
                    <span>Columns</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuLabel>Visible Columns</DropdownMenuLabel>
                  {showRowNumbers && (
                    <DropdownMenuCheckboxItem
                      checked={rowNumbersVisible}
                      onCheckedChange={(checked) => setRowNumbersVisible(Boolean(checked))}
                    >
                      <span className="truncate">Row number</span>
                    </DropdownMenuCheckboxItem>
                  )}
                  {table
                    .getAllLeafColumns()
                    .filter((col) => col.getCanHide())
                    .map((col) => (
                      <DropdownMenuCheckboxItem
                        key={col.id}
                        checked={col.getIsVisible()}
                        onCheckedChange={(checked) => col.toggleVisibility(Boolean(checked))}
                      >
                        <span className="truncate">{col.id}</span>
                      </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {onExportCsv && (
              <Button type="button" variant="outline" size="sm" onClick={onExportCsv}>
                <Download className="size-4 text-muted-foreground" />
                <span>Export</span>
              </Button>
            )}
            {rightActions}
          </div>
        </div>
      )}

      {showMobileCards && renderMobileCard ? (
        <div className="divide-y divide-border md:hidden">
          {isLoading ? (
            <div className="px-4 py-10">
              <BoxesLoader size="md" label="Loading records…" />
            </div>
          ) : table.getRowModel().rows.length === 0 ? (
            <div className="p-4">
              <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
            </div>
          ) : (
            table.getRowModel().rows.map((row) => (
              <div
                key={row.id}
                className={cn("p-3.5", row.getIsSelected() && "bg-accent/60")}
              >
                {renderMobileCard(row.original, {
                  isSelected: row.getIsSelected(),
                  toggleSelected: () => row.toggleSelected(),
                  canSelect: row.getCanSelect(),
                })}
              </div>
            ))
          )}
        </div>
      ) : (
        <div
          className={cn(
            "flex min-w-0 flex-col",
            useScrollableDesktop &&
              (fillHeight
                ? "lg:min-h-0 lg:flex-1"
                : !isLoading && table.getRowModel().rows.length > 0 && "md:max-h-[calc(100dvh-280px)]")
          )}
        >
          <Table
            containerRef={tableScrollRef}
            containerClassName={
              useScrollableDesktop
                ? fillHeight
                  ? isLoading || table.getRowModel().rows.length === 0
                    ? "shrink-0 overflow-y-hidden"
                    : "md:max-h-[calc(100dvh-280px)] md:overflow-y-auto lg:max-h-none lg:min-h-0 lg:flex-1"
                  : isLoading || table.getRowModel().rows.length === 0
                    ? "shrink-0 overflow-y-hidden"
                    : "md:max-h-[calc(100dvh-280px)] md:overflow-y-auto"
                : undefined
            }
          >
            <TableHeader
              className={
                useScrollableDesktop
                  ? "md:sticky md:top-0 md:z-10 md:bg-card md:shadow-[0_1px_0_0_var(--border)]"
                  : undefined
              }
            >
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="hover:bg-transparent">
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    const align = (
                      header.column.columnDef.meta as { align?: "left" | "right" } | undefined
                    )?.align;
                    const isRight = align === "right";
                    return (
                      <TableHead key={header.id} className={isRight ? "text-right" : undefined}>
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className={cn(
                              "inline-flex w-full items-center gap-1 hover:text-foreground",
                              isRight ? "justify-end" : "justify-start"
                            )}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {sorted === "asc" ? (
                              <ArrowUp className="h-3.5 w-3.5 shrink-0 text-primary" />
                            ) : sorted === "desc" ? (
                              <ArrowDown className="h-3.5 w-3.5 shrink-0 text-primary" />
                            ) : (
                              <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                            )}
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            {!isLoading && table.getRowModel().rows.length > 0 && (
              <TableBody>
                {table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                    className={cn(row.getIsSelected() && "bg-accent/60")}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const align = (
                        cell.column.columnDef.meta as { align?: "left" | "right" } | undefined
                      )?.align;
                      return (
                        <TableCell
                          key={cell.id}
                          className={cn("whitespace-nowrap", align === "right" && "text-right")}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            )}
          </Table>

          {isLoading ? (
            <div
              className={cn(
                "flex w-full flex-1 items-center justify-center px-4 py-12",
                fillHeight ? "min-h-0 overflow-y-auto" : "min-h-[240px]"
              )}
            >
              <BoxesLoader size="md" label="Loading records…" />
            </div>
          ) : table.getRowModel().rows.length === 0 ? (
            <div
              className={cn(
                "flex w-full flex-1",
                fillHeight ? "min-h-0 overflow-y-auto" : "min-h-[240px]"
              )}
            >
              <EmptyState
                title={emptyTitle}
                description={emptyDescription}
                action={emptyAction}
                className={cn("w-full flex-1 rounded-none border-0", !fillHeight && "h-full")}
              />
            </div>
          ) : null}
        </div>
      )}

      {hasPagination && pageIndex !== undefined && totalCount !== undefined && (
        <div className="flex shrink-0 flex-col gap-2.5 border-t border-border px-3 py-3 text-[12px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              Showing{" "}
              <span className="font-mono font-medium text-foreground">
                {totalCount === 0 ? 0 : pageIndex * pageSize + 1}
              </span>{" "}
              –{" "}
              <span className="font-mono font-medium text-foreground">
                {Math.min((pageIndex + 1) * pageSize, totalCount)}
              </span>{" "}
              of <span className="font-mono font-medium text-foreground">{totalCount}</span>
            </div>

            {onPageSizeChange && (
              <div className="flex items-center gap-1.5">
                <span className="hidden sm:inline">Rows:</span>
                <Select
                  value={String(pageSize)}
                  onValueChange={(val) => handlePageSizeChange(Number(val))}
                >
                  <SelectTrigger className="h-8 w-[74px] text-[12px] sm:h-7">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {pageSizeOptions.map((opt) => (
                      <SelectItem key={opt} value={String(opt)}>
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 min-w-20 sm:h-7 sm:min-w-0 sm:px-2"
              disabled={pageIndex <= 0}
              onClick={() => handlePageChange(pageIndex - 1)}
            >
              <ChevronLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="sm:hidden">Prev</span>
            </Button>

            <span className="font-mono text-[12px] text-foreground">
              Page {pageIndex + 1} of {totalPages}
            </span>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 min-w-20 sm:h-7 sm:min-w-0 sm:px-2"
              disabled={(pageIndex + 1) * pageSize >= totalCount}
              onClick={() => handlePageChange(pageIndex + 1)}
            >
              <span className="sm:hidden">Next</span>
              <ChevronRight className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
