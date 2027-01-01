"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  CustomerReceivableAgingRow,
  ReceivablesOverviewResponse,
} from "@ims/api-client";
import {
  Button,
  DataTable,
  ErrorState,
  formatMoney,
  StatusBadge,
} from "@ims/ui";
import { RecordLink } from "@/components/record-link";
import { oneOf, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { CustomerStatementDialog } from "@/components/customer-statement-dialog";
import { ListToolbar } from "@/components/list-toolbar";
import { ReceiveCustomerPaymentDialog } from "@/components/receive-customer-payment-dialog";
import { CreditCard, FileText } from "lucide-react";

function ReceivablesPageContent() {
  const { me, hasPermission } = useEntitlements();

  const [receivables, setReceivables] = useState<ReceivablesOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { searchQuery, filters, setSearchQuery, setFilters } = useListUrlState({
    path: "/sales/receivables",
    filters: {
      overdue: oneOf(["true"]),
      creditAlert: oneOf(["true"]),
    },
    ready: !loading && receivables !== null,
  });
  const arOverdueOnly = filters.overdue === "true";
  const arCreditAlertOnly = filters.creditAlert === "true";
  const startRequest = useLatestRequest();

  const [showReceivePayment, setShowReceivePayment] = useState(false);
  const [receiveCustomer, setReceiveCustomer] = useState<{
    id: string;
    name: string;
    currency: string;
  } | null>(null);
  const [statementCustomerId, setStatementCustomerId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const isCurrent = startRequest();
    setLoading(true);
    setError(null);
    try {
      const arParams = new URLSearchParams();
      if (searchQuery.trim()) arParams.set("q", searchQuery.trim());
      if (arOverdueOnly) arParams.set("overdueOnly", "true");
      if (arCreditAlertOnly) arParams.set("creditAlertOnly", "true");
      const ar = await apiFetch<ReceivablesOverviewResponse>(
        `/api/v1/sales-orders/receivables-aging?${arParams.toString()}`
      );
      if (!isCurrent()) return;
      setReceivables(ar);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to load receivables");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [searchQuery, arOverdueOnly, arCreditAlertOnly, startRequest]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const arColumns = useMemo<ColumnDef<CustomerReceivableAgingRow, unknown>[]>(
    () => [
      {
        accessorKey: "customerName",
        header: "Customer",
        cell: ({ row }) => (
          <div>
            <RecordLink
              href={`/companies/${row.original.customerId}`}
              className="font-medium text-primary hover:underline"
            >
              {row.original.customerName}
            </RecordLink>
            <div className="mt-0.5 flex items-center gap-1.5">
              {row.original.creditHold && (
                <StatusBadge label="CREDIT HOLD" tone="danger" showDot={false} />
              )}
              {row.original.creditLimitExceeded && (
                <StatusBadge label="OVER LIMIT" tone="warning" showDot={false} />
              )}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "openReceivableInBase",
        meta: { align: "right" },
        header: () => <div className="text-right">Open AR</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs font-semibold">
            {receivables?.tenantBaseCurrency}{" "}
            {formatMoney(row.original.openReceivableInBase)}
          </div>
        ),
      },
      {
        accessorKey: "currentInBase",
        meta: { align: "right" },
        header: () => <div className="text-right">Current</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-muted-foreground">
            {formatMoney(row.original.currentInBase)}
          </div>
        ),
      },
      {
        accessorKey: "days1To30InBase",
        meta: { align: "right" },
        header: () => <div className="text-right">1–30d</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-[var(--status-warning-fg)]">
            {formatMoney(row.original.days1To30InBase)}
          </div>
        ),
      },
      {
        accessorKey: "days31To60InBase",
        meta: { align: "right" },
        header: () => <div className="text-right">31–60d</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-[var(--status-warning-fg)]">
            {formatMoney(row.original.days31To60InBase)}
          </div>
        ),
      },
      {
        accessorKey: "days61PlusInBase",
        meta: { align: "right" },
        header: () => <div className="text-right">60+d</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs font-semibold text-[var(--status-danger-fg)]">
            {formatMoney(row.original.days61PlusInBase)}
          </div>
        ),
      },
      {
        accessorKey: "availableCreditInBase",
        meta: { align: "right" },
        header: () => <div className="text-right">Avail. Credit</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-[var(--status-success-fg)]">
            {formatMoney(row.original.availableCreditInBase)}
          </div>
        ),
      },
      {
        id: "actions",
        header: "",
        // The payments of walk-in guests are recorded on their orders.
        cell: ({ row }) => row.original.walkIn ? null : (
          <div className="flex justify-end gap-1.5">
            {hasPermission("ORDER:UPDATE") && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setReceiveCustomer({
                    id: row.original.customerId,
                    name: row.original.customerName,
                    currency: row.original.defaultCurrency,
                  });
                  setShowReceivePayment(true);
                }}
              >
                <CreditCard className="h-3.5 w-3.5" /> Receive
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setStatementCustomerId(row.original.customerId)}
            >
              <FileText className="h-3.5 w-3.5" /> Statement
            </Button>
          </div>
        ),
      },
    ],
    [receivables?.tenantBaseCurrency, hasPermission]
  );

  return (
    <FeatureGate feature="SALES" fallback="not-in-plan">
      <div className="flex flex-col gap-6 lg:h-full lg:min-h-0">
        <ListToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search customer name or code..."
          hideActionsOnMobile
          filters={
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={arOverdueOnly}
                  onChange={(e) => setFilters({ overdue: e.target.checked ? "true" : "" })}
                />
                <span>Overdue Only</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={arCreditAlertOnly}
                  onChange={(e) => setFilters({ creditAlert: e.target.checked ? "true" : "" })}
                />
                <span>Credit Hold / Over Limit</span>
              </label>
            </div>
          }
          primaryAction={
            hasPermission("ORDER:UPDATE")
              ? {
                  label: "Receive Customer Payment",
                  onClick: () => {
                    setReceiveCustomer(null);
                    setShowReceivePayment(true);
                  },
                }
              : undefined
          }
        />

        {error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : (
          <DataTable
            showRowNumbers
            fillHeight
            headerStats={[
              {
                label: "Total Open AR",
                value: `${receivables?.tenantBaseCurrency ?? me?.baseCurrency ?? "LKR"} ${formatMoney(
                  receivables?.totalOpenReceivableInBase ?? 0
                )}`,
                mono: true,
              },
              {
                label: "Current",
                value: formatMoney(receivables?.totalCurrentInBase ?? 0),
                mono: true,
              },
              {
                label: "1–30 Days Overdue",
                value: formatMoney(receivables?.totalDays1To30InBase ?? 0),
                mono: true,
              },
              {
                label: "31+ Days Overdue",
                value: formatMoney(
                  Number(receivables?.totalDays31To60InBase ?? 0) +
                    Number(receivables?.totalDays61PlusInBase ?? 0)
                ),
                mono: true,
              },
            ]}
            columns={arColumns}
            data={receivables?.rows ?? []}
            isLoading={loading}
            emptyTitle="No open receivables or customer credits"
            emptyDescription="Credit balances and unapplied customer receipts will appear here."
          />
        )}

        <ReceiveCustomerPaymentDialog
          open={showReceivePayment}
          onOpenChange={setShowReceivePayment}
          defaultCustomerId={receiveCustomer?.id}
          defaultCustomerName={receiveCustomer?.name}
          defaultCurrency={receiveCustomer?.currency}
          onSuccess={() => loadData()}
        />

        {statementCustomerId && (
          <CustomerStatementDialog
            open={Boolean(statementCustomerId)}
            onOpenChange={(open) => {
              if (!open) setStatementCustomerId(null);
            }}
            customerId={statementCustomerId}
            sellerName={me?.tenantName ?? "IMS Store"}
          />
        )}
      </div>
    </FeatureGate>
  );
}

export default function ReceivablesPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading receivables...</div>}>
      <ReceivablesPageContent />
    </React.Suspense>
  );
}
