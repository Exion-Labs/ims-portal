"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { apiFetch, type DataReviewItemView, type StockValuationView } from "@ims/api-client";
import { Button, DataTable, ErrorState, formatMoney } from "@ims/ui";
import { RecordLink } from "@/components/record-link";
import { DataReviewDialog } from "@/components/data-review-dialog";
import { DATA_REVIEW_TYPES } from "@/lib/data-review";
import { useEntitlements } from "@/lib/entitlements";

const money = (value: number | null | undefined, currency?: string | null) =>
  value == null ? "—" : `${currency ?? ""} ${formatMoney(value)}`.trim();

export default function DataReviewPage() {
  const { hasFeature, hasPermission } = useEntitlements();
  const canView = hasPermission("FINANCE:VIEW");
  const [selected, setSelected] = useState<DataReviewItemView | null>(null);

  const review = useQuery({
    queryKey: ["data-review"],
    queryFn: () => apiFetch<DataReviewItemView[]>("/api/v1/data-review"),
    enabled: canView,
  });
  const valuation = useQuery({
    queryKey: ["data-review", "stock-valuation"],
    queryFn: () => apiFetch<StockValuationView>("/api/v1/stock/valuation"),
    enabled: canView && hasFeature("STOCK"),
  });
  const lotsWithoutCost = valuation.data?.lotsWithoutCost ?? 0;

  const columns = useMemo<ColumnDef<DataReviewItemView, unknown>[]>(
    () => [
      {
        id: "type",
        header: "Issue",
        accessorFn: (row) => DATA_REVIEW_TYPES[row.type].label,
      },
      {
        accessorKey: "reference",
        header: "Record",
        cell: ({ row }) => (
          <div>
            <RecordLink
              href={DATA_REVIEW_TYPES[row.original.type].href(row.original.documentId)}
              className="font-mono font-medium text-primary hover:underline"
            >
              {row.original.reference}
            </RecordLink>
            <div className="text-[12px] text-muted-foreground">{row.original.description}</div>
          </div>
        ),
      },
      {
        accessorKey: "quantity",
        header: "Quantity",
        meta: { align: "right" },
        cell: ({ row }) => row.original.quantity ?? "—",
      },
      {
        accessorKey: "currentPrice",
        header: "Current Price",
        meta: { align: "right" },
        cell: ({ row }) => money(row.original.currentPrice, row.original.currency),
      },
      {
        accessorKey: "amount",
        header: "Amount",
        meta: { align: "right" },
        cell: ({ row }) => money(row.original.amount, row.original.currency),
      },
      {
        id: "actions",
        header: "",
        meta: { align: "right" },
        cell: ({ row }) =>
          row.original.canResolve ? (
            <Button size="sm" variant="outline" onClick={() => setSelected(row.original)}>
              Review
            </Button>
          ) : null,
      },
    ],
    []
  );

  if (!canView) {
    return <ErrorState message="You need the FINANCE:VIEW permission to open this page." />;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div>
        <h1 className="text-lg font-semibold text-foreground">Data Review</h1>
        <p className="text-[13px] text-muted-foreground">
          These records were saved under earlier rules and may give wrong balances or stock values. Nothing changes until
          you decide on each one.
        </p>
      </div>
      {lotsWithoutCost > 0 && (
        <p className="text-[13px]">
          <Link href="/stock?cost=missing" className="font-medium text-amber-700 hover:underline dark:text-amber-400">
            {lotsWithoutCost} stock {lotsWithoutCost === 1 ? "lot has" : "lots have"} no cost. Enter the cost in Stock &amp;
            Locations.
          </Link>
        </p>
      )}
      {review.isError ? (
        <ErrorState message={review.error.message} onRetry={() => void review.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={review.data ?? []}
          isLoading={review.isLoading}
          emptyTitle="No records need a review"
          emptyDescription="All older records have been reviewed."
        />
      )}
      {selected && (
        <DataReviewDialog
          key={`${selected.type}-${selected.entityId}`}
          item={selected}
          onClose={() => setSelected(null)}
          onSaved={() => {
            setSelected(null);
            void review.refetch();
          }}
        />
      )}
    </div>
  );
}
