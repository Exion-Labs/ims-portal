"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
  StatusBadge,
} from "@ims/ui";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { CustomerStatementDialog } from "@/components/customer-statement-dialog";
import { ListToolbar } from "@/components/list-toolbar";
import { ReceiveCustomerPaymentDialog } from "@/components/receive-customer-payment-dialog";
import { CreditCard, FileText } from "lucide-react";

export default function ReceivablesPage() {
  const { me, hasPermission } = useEntitlements();

  const [receivables, setReceivables] = useState<ReceivablesOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [arOverdueOnly, setArOverdueOnly] = useState(false);
  const [arCreditAlertOnly, setArCreditAlertOnly] = useState(false);

  const [showReceivePayment, setShowReceivePayment] = useState(false);
  const [receiveCustomer, setReceiveCustomer] = useState<{
    id: string;
    name: string;
    currency: string;
  } | null>(null);
  const [statementCustomerId, setStatementCustomerId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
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
      setReceivables(ar);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load receivables");
    } finally {
      setLoading(false);
    }
  }, [searchQuery, arOverdueOnly, arCreditAlertOnly]);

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
            <Link
              href={`/companies/${row.original.customerId}`}
              className="font-medium text-primary hover:underline"
            >
              {row.original.customerName}
            </Link>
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
            {Number(row.original.openReceivableInBase).toLocaleString(undefined, {
              minimumFractionDigits: 2,
            })}
          </div>
        ),
      },
      {
        accessorKey: "currentInBase",
        meta: { align: "right" },
        header: () => <div className="text-right">Current</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-muted-foreground">
            {Number(row.original.currentInBase).toLocaleString(undefined, {
              minimumFractionDigits: 2,
            })}
          </div>
        ),
      },
      {
        accessorKey: "days1To30InBase",
        meta: { align: "right" },
        header: () => <div className="text-right">1–30d</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-amber-600">
            {Number(row.original.days1To30InBase).toLocaleString(undefined, {
              minimumFractionDigits: 2,
            })}
          </div>
        ),
      },
      {
        accessorKey: "days31To60InBase",
        meta: { align: "right" },
        header: () => <div className="text-right">31–60d</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-orange-600">
            {Number(row.original.days31To60InBase).toLocaleString(undefined, {
              minimumFractionDigits: 2,
            })}
          </div>
        ),
      },
      {
        accessorKey: "days61PlusInBase",
        meta: { align: "right" },
        header: () => <div className="text-right">60+d</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs font-semibold text-red-600">
            {Number(row.original.days61PlusInBase).toLocaleString(undefined, {
              minimumFractionDigits: 2,
            })}
          </div>
        ),
      },
      {
        accessorKey: "availableCreditInBase",
        meta: { align: "right" },
        header: () => <div className="text-right">Avail. Credit</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-emerald-600">
            {Number(row.original.availableCreditInBase).toLocaleString(undefined, {
              minimumFractionDigits: 2,
            })}
          </div>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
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
          onSearchChange={(val) => setSearchQuery(val)}
          searchPlaceholder="Search customer name or code..."
          hideActionsOnMobile
          filters={
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={arOverdueOnly}
                  onChange={(e) => setArOverdueOnly(e.target.checked)}
                />
                <span>Overdue Only</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={arCreditAlertOnly}
                  onChange={(e) => setArCreditAlertOnly(e.target.checked)}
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
            fillHeight
            headerStats={[
              {
                label: "Total Open AR",
                value: `${receivables?.tenantBaseCurrency ?? me?.baseCurrency ?? "LKR"} ${Number(
                  receivables?.totalOpenReceivableInBase ?? 0
                ).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
                mono: true,
              },
              {
                label: "Current",
                value: `${Number(receivables?.totalCurrentInBase ?? 0).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}`,
                mono: true,
              },
              {
                label: "1–30 Days Overdue",
                value: `${Number(receivables?.totalDays1To30InBase ?? 0).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}`,
                mono: true,
              },
              {
                label: "31+ Days Overdue",
                value: `${(
                  Number(receivables?.totalDays31To60InBase ?? 0) +
                  Number(receivables?.totalDays61PlusInBase ?? 0)
                ).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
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
