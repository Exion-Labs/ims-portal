"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  PageResponse,
  ReturnOrderView,
  SalesOrderView,
} from "@ims/api-client";
import {
  AsyncCombobox,
  Button,
  DataTable,
  ErrorState,
  FormField,
  FormModal,
  formatMoney,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  toastApiError,
  todayIsoDate,
  validateWithZod,
  z,
} from "@ims/ui";
import {
  fetchCompanyOptions,
  fetchSalesOrderOptions,
  resolveCompanyOption,
} from "@/lib/async-pickers";
import { buildOrderListParams } from "@/lib/order-list-params";
import { oneOf, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { WalkInBadge } from "@/components/walk-in-party";
import { customerLabel } from "@/lib/walk-in";
import { ListToolbar } from "@/components/list-toolbar";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { Plus } from "lucide-react";

function CustomerReturnsPageContent() {
  const router = useRouter();
  const { me, hasPermission } = useEntitlements();

  const [rmaPage, setRmaPage] = useState<PageResponse<ReturnOrderView> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const {
    searchQuery,
    pageIndex,
    pageSize,
    sorting,
    filters,
    setSearchQuery,
    setPageIndex,
    setPageSize,
    setSorting,
    setFilters,
    clampPage,
  } = useListUrlState({
    path: "/sales/returns",
    sortable: [
      "reference",
      "customerName",
      "description",
      "status",
      "resolutionType",
      "returnCreditTotal",
      "targetDate",
    ],
    filters: {
      status: oneOf(["PENDING", "IN_PROGRESS", "COMPLETE", "CANCELLED"]),
    },
    ready: !loading && rmaPage !== null,
  });
  const statusFilter = filters.status;
  const startRequest = useLatestRequest();

  const fetchCustomers = useMemo(() => fetchCompanyOptions({ customer: true }), []);

  const [showCreateRma, setShowCreateRma] = useState(false);
  const [currencyOverridden, setCurrencyOverridden] = useState(false);
  const [rmaForm, setRmaForm] = useState({
    customerId: "",
    salesOrderId: "",
    resolutionType: "REFUND" as "REFUND" | "EXCHANGE" | "MIXED" | "STORE_CREDIT",
    currency: me?.baseCurrency ?? "LKR",
    description: "",
    targetDate: "",
    notes: "",
  });
  // True after a walk-in order is selected. Its customer is the shared record, which the customer list leaves out.
  const [walkInOrder, setWalkInOrder] = useState(false);
  const [rmaError, setRmaError] = useState<string | null>(null);
  const [creatingRma, setCreatingRma] = useState(false);

  useEffect(() => {
    if (me?.baseCurrency && !currencyOverridden) {
      setRmaForm((prev) => ({ ...prev, currency: me.baseCurrency }));
    }
  }, [me?.baseCurrency, currencyOverridden]);

  function openCreateRmaModal() {
    setRmaError(null);
    setCurrencyOverridden(false);
    setRmaForm((prev) => ({
      ...prev,
      currency: me?.baseCurrency ?? "LKR",
    }));
    if (walkInOrder) {
      setWalkInOrder(false);
      setRmaForm((prev) => ({ ...prev, customerId: "", salesOrderId: "" }));
    }
    setShowCreateRma(true);
  }
  const fetchCustomerSalesOrders = useMemo(
    // Without a selected customer the search covers every order, so a walk-in order can be found by guest name.
    () => fetchSalesOrderOptions(walkInOrder ? undefined : rmaForm.customerId || undefined),
    [rmaForm.customerId, walkInOrder]
  );

  const loadData = useCallback(async () => {
    const isCurrent = startRequest();
    setLoading(true);
    setError(null);
    try {
      const params = buildOrderListParams({
        pageIndex,
        pageSize,
        searchQuery,
        statusFilter,
        sorting,
      });
      const returns = await apiFetch<PageResponse<ReturnOrderView>>(
        `/api/v1/return-orders?${params.toString()}`
      );
      if (!isCurrent() || clampPage(returns.totalElements)) return;
      setRmaPage(returns);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to load return orders");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [pageIndex, pageSize, sorting, searchQuery, statusFilter, clampPage, startRequest]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateRma(e: React.FormEvent) {
    e.preventDefault();
    const today = todayIsoDate();
    const schema = z.object({
      customerId: z.string().min(1, "Select a customer or the original sales order"),
      salesOrderId: z.string().transform((v) => v || null),
      resolutionType: z.enum(["REFUND", "EXCHANGE", "MIXED", "STORE_CREDIT"]),
      currency: z.string().trim().transform((v) => v || "LKR"),
      description: z.string().trim().max(500).transform((v) => v || null),
      targetDate: z
        .string()
        .refine((v) => v === "" || v >= today, "Target return date cannot be in the past")
        .transform((v) => v || null),
      notes: z.string().trim().max(2000).transform((v) => v || null),
    });
    const parsed = validateWithZod(schema, rmaForm);
    if (!parsed.ok) {
      setRmaError(parsed.firstError);
      return;
    }

    setRmaError(null);
    setCreatingRma(true);
    try {
      const created = await apiFetch<ReturnOrderView>("/api/v1/return-orders", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      setShowCreateRma(false);
      toast.success("Return order created", { description: created.reference });
      router.push(`/sales/returns/${created.id}`);
    } catch (err) {
      setRmaError(err instanceof Error ? err.message : "Failed to create return order");
      toastApiError(err, "Failed to create return order");
    } finally {
      setCreatingRma(false);
    }
  }

  const rmaColumns = useMemo<ColumnDef<ReturnOrderView, unknown>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "RMA Ref",
        cell: ({ row }) => (
          <Link
            href={`/sales/returns/${row.original.id}`}
            className="font-mono font-semibold text-primary hover:underline"
          >
            {row.original.reference}
          </Link>
        ),
      },
      {
        accessorKey: "customerName",
        header: "Customer",
        cell: ({ row }) => (
          <span className="inline-flex flex-wrap items-center gap-1.5 font-medium">
            {customerLabel(row.original)}
            <WalkInBadge order={row.original} />
          </span>
        ),
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">{row.original.description ?? "—"}</span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "resolutionType",
        header: "Resolution",
        cell: ({ row }) => (
          <div className="text-xs">
            <span className="font-medium">{row.original.resolutionType}</span>
            {row.original.replacementSalesOrderReference && (
              <div className="font-mono text-[11px] text-primary">
                → {row.original.replacementSalesOrderReference}
              </div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "returnCreditTotal",
        meta: { align: "right" },
        header: () => <div className="text-right">Credit Total</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs">
            <div className="font-semibold">
              {formatMoney(row.original.returnCreditTotal ?? 0)}{" "}
              {row.original.currency}
            </div>
            <div className="mt-0.5">
              <OrderStatusBadge status={row.original.settlementStatus} showDot={false} />
            </div>
          </div>
        ),
      },
      {
        accessorKey: "targetDate",
        header: "Target Date",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">{row.original.targetDate ?? "—"}</span>
        ),
      },
    ],
    []
  );

  const rmaItems = rmaPage?.content ?? [];

  return (
    <FeatureGate feature="RETURNS" fallback="not-in-plan">
      <div className="flex flex-col gap-6 lg:h-full lg:min-h-0">
        <ListToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search RMA reference or customer…"
          hideActionsOnMobile
          filters={
            <Select
              value={statusFilter || "__all__"}
              onValueChange={(val) => {
                setFilters({ status: val === "__all__" ? "" : val });
              }}
            >
              <SelectTrigger className="w-full sm:w-[150px]">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Statuses</SelectItem>
                <SelectItem value="PENDING">PENDING</SelectItem>
                <SelectItem value="IN_PROGRESS">IN_PROGRESS</SelectItem>
                <SelectItem value="COMPLETE">COMPLETE</SelectItem>
                <SelectItem value="CANCELLED">CANCELLED</SelectItem>
              </SelectContent>
            </Select>
          }
          primaryAction={
            hasPermission("ORDER:CREATE")
              ? {
                  label: "New Return (RMA)",
                  onClick: openCreateRmaModal,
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
            columns={rmaColumns}
            data={rmaItems}
            isLoading={loading}
            emptyTitle="No return orders (RMA)"
            emptyDescription="Create an RMA to receive and inspect returned items from a customer."
            emptyAction={
              hasPermission("ORDER:CREATE") ? (
                <Button type="button" onClick={openCreateRmaModal}>
                  <Plus className="h-4 w-4" />
                  <span>New Return (RMA)</span>
                </Button>
              ) : undefined
            }
            pageIndex={pageIndex}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            totalCount={rmaPage?.totalElements ?? rmaItems.length}
            onPageChange={setPageIndex}
            sorting={sorting}
            onSortingChange={setSorting}
            renderMobileCard={(rma) => (
              <Link href={`/sales/returns/${rma.id}`} className="block space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-primary">
                      {rma.reference}
                    </span>
                    <div className="truncate text-[14px] font-semibold">{customerLabel(rma)}</div>
                  </div>
                  <OrderStatusBadge status={rma.status} />
                </div>
                {rma.description && (
                  <div className="truncate text-[12px] text-muted-foreground">{rma.description}</div>
                )}
              </Link>
            )}
          />
        )}

        <FormModal
          open={showCreateRma}
          onOpenChange={setShowCreateRma}
          title="Create Return Order (RMA)"
          error={rmaError}
          busy={creatingRma}
          submitDisabled={!rmaForm.customerId}
          submitLabel={creatingRma ? "Creating…" : "Create RMA"}
          onSubmit={handleCreateRma}
        >
          <FormField label="Customer" required>
            <AsyncCombobox
              title="Select Customer"
              value={walkInOrder ? "" : rmaForm.customerId}
              fetchOptions={fetchCustomers}
              resolveSelected={resolveCompanyOption}
              onValueChange={(val) => {
                setWalkInOrder(false);
                setRmaForm({ ...rmaForm, customerId: val, salesOrderId: "" });
              }}
              placeholder={walkInOrder ? "Walk-in guest of the selected order" : "Select customer…"}
              searchPlaceholder="Search customers…"
            />
          </FormField>
          <FormField
            label={walkInOrder ? "Original Sales Order" : "Original Sales Order (Optional)"}
            hint="For a walk-in guest, search by order number or guest name."
          >
            <AsyncCombobox
              title="Select Sales Order"
              value={rmaForm.salesOrderId}
              fetchOptions={fetchCustomerSalesOrders}
              onValueChange={(val, opt) => {
                const order = opt?.meta as SalesOrderView | undefined;
                const guest = Boolean(order?.guestName);
                setWalkInOrder(guest);
                setRmaForm((prev) => ({
                  ...prev,
                  salesOrderId: val,
                  customerId: order?.customerId ?? (walkInOrder ? "" : prev.customerId),
                  resolutionType:
                    guest && prev.resolutionType === "STORE_CREDIT" ? "REFUND" : prev.resolutionType,
                }));
              }}
              placeholder="Select sales order…"
              searchPlaceholder="Search sales orders…"
            />
          </FormField>
          <FormField label="Resolution Type">
            <Select
              value={rmaForm.resolutionType}
              onValueChange={(val) =>
                setRmaForm({
                  ...rmaForm,
                  resolutionType: val as "REFUND" | "EXCHANGE" | "MIXED" | "STORE_CREDIT",
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="REFUND">Money Refund</SelectItem>
                <SelectItem value="EXCHANGE">Stock Replacement (Exchange)</SelectItem>
                <SelectItem value="MIXED">Mixed (Exchange + Refund/Top-Up)</SelectItem>
                {!walkInOrder && <SelectItem value="STORE_CREDIT">Store Credit</SelectItem>}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Description">
            <Input
              value={rmaForm.description}
              onChange={(e) => setRmaForm({ ...rmaForm, description: e.target.value })}
            />
          </FormField>
          <FormField label="Target Return Date">
            <Input
              type="date"
              value={rmaForm.targetDate}
              onChange={(e) => setRmaForm({ ...rmaForm, targetDate: e.target.value })}
            />
          </FormField>
        </FormModal>
      </div>
    </FeatureGate>
  );
}

export default function CustomerReturnsPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading returns...</div>}>
      <CustomerReturnsPageContent />
    </React.Suspense>
  );
}
