"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  PageResponse,
  PurchaseReturnOrderView,
} from "@ims/api-client";
import {
  AsyncCombobox,
  Button,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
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
} from "@ims/ui";
import { fetchCompanyOptions, resolveCompanyOption } from "@/lib/async-pickers";
import { buildOrderListParams } from "@/lib/order-list-params";
import { oneOf, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { WalkInBadge } from "@/components/walk-in-party";
import { supplierLabel } from "@/lib/walk-in";
import { ListToolbar } from "@/components/list-toolbar";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { MoreVertical, Plus, RefreshCw, RotateCcw } from "lucide-react";

function SupplierReturnsPageContent() {
  const router = useRouter();
  const { me, hasPermission } = useEntitlements();

  const [rtvPage, setRtvPage] = useState<PageResponse<PurchaseReturnOrderView> | null>(null);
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
    path: "/purchasing/returns",
    sortable: ["reference", "supplierName", "resolutionType", "status", "totalReturnValue", "targetDate"],
    filters: {
      status: oneOf(["PENDING", "IN_PROGRESS", "COMPLETE", "CANCELLED"]),
    },
    ready: !loading && rtvPage !== null,
  });
  const statusFilter = filters.status;
  const startRequest = useLatestRequest();

  const [showCreateRtv, setShowCreateRtv] = useState(false);
  const [rtvForm, setRtvForm] = useState({
    supplierId: "",
    resolutionType: "REPLACEMENT" as "REPLACEMENT" | "REFUND" | "CREDIT_NOTE" | "MIXED",
    currency: me?.baseCurrency ?? "LKR",
    description: "",
    targetDate: "",
  });
  const [rtvError, setRtvError] = useState<string | null>(null);
  const [creatingRtv, setCreatingRtv] = useState(false);

  const fetchSuppliers = useMemo(() => fetchCompanyOptions({ supplier: true }), []);

  useEffect(() => {
    if (me?.baseCurrency) {
      setRtvForm((prev) => ({ ...prev, currency: me.baseCurrency }));
    }
  }, [me?.baseCurrency]);

  function openCreateRtvModal() {
    setRtvError(null);
    setRtvForm((prev) => ({
      ...prev,
      currency: me?.baseCurrency ?? "LKR",
    }));
    setShowCreateRtv(true);
  }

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
      const returns = await apiFetch<PageResponse<PurchaseReturnOrderView>>(
        `/api/v1/purchase-return-orders?${params.toString()}`
      );
      if (!isCurrent() || clampPage(returns.totalElements)) return;
      setRtvPage(returns);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to load supplier returns");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [pageIndex, pageSize, sorting, searchQuery, statusFilter, clampPage, startRequest]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rtvColumns = useMemo<ColumnDef<PurchaseReturnOrderView, unknown>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "RTV Ref",
        cell: ({ row }) => (
          <Link
            href={`/purchasing/returns/${row.original.id}`}
            className="font-mono text-[13px] font-semibold text-[var(--brand-primary)] hover:underline"
          >
            {row.original.reference}
          </Link>
        ),
      },
      {
        accessorKey: "supplierName",
        header: "Supplier",
        cell: ({ row }) => (
          <span className="inline-flex flex-wrap items-center gap-1.5 font-medium">
            {supplierLabel(row.original)}
            <WalkInBadge order={row.original} />
          </span>
        ),
      },
      {
        accessorKey: "resolutionType",
        header: "Resolution",
        cell: ({ row }) => <span className="text-xs font-medium">{row.original.resolutionType}</span>,
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "totalReturnValue",
        meta: { align: "right" },
        header: () => <div className="text-right">Return Value</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs">
            <div className="font-semibold">
              {formatMoney(row.original.totalReturnValue ?? 0)} {row.original.currency}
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
          <span className="font-mono text-[12px] text-[var(--text-secondary)]">
            {row.original.targetDate ?? "—"}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <FeatureGate feature="PURCHASING" fallback="not-in-plan">
      <div className="flex flex-col gap-6 lg:h-full lg:min-h-0">
        <ListToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search RTV reference or supplier…"
          hideActionsOnMobile
          mobileTopAction={
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="More actions"
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onSelect={() => loadData()}>
                  <RefreshCw className="h-4 w-4 text-primary" />
                  <span>Refresh</span>
                </DropdownMenuItem>
                {(searchQuery || statusFilter) && (
                  <DropdownMenuItem
                    onSelect={() => {
                      setFilters({ q: "", status: "" });
                    }}
                  >
                    <RotateCcw className="h-4 w-4 text-muted-foreground" />
                    <span>Clear Filters</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          }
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
                  label: "New Supplier Return (RTV)",
                  onClick: openCreateRtvModal,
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
            columns={rtvColumns}
            data={rtvPage?.content ?? []}
            isLoading={loading}
            emptyTitle="No supplier returns (RTV) yet"
            emptyDescription="Create an RTV to return defective or excess stock back to a supplier."
            emptyAction={
              hasPermission("ORDER:CREATE") ? (
                <Button type="button" onClick={openCreateRtvModal}>
                  <Plus className="h-4 w-4" />
                  <span>New Supplier Return (RTV)</span>
                </Button>
              ) : undefined
            }
            pageIndex={pageIndex}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            totalCount={rtvPage?.totalElements}
            onPageChange={setPageIndex}
            sorting={sorting}
            onSortingChange={setSorting}
            renderMobileCard={(rtv) => (
              <Link href={`/purchasing/returns/${rtv.id}`} className="block space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-primary">
                      {rtv.reference}
                    </span>
                    <div className="truncate text-[14px] font-semibold text-foreground">
                      {supplierLabel(rtv)}
                    </div>
                  </div>
                  <OrderStatusBadge status={rtv.status} />
                </div>
                <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                  <span>{rtv.resolutionType}</span>
                  <span className="font-mono font-semibold text-foreground">
                    {formatMoney(rtv.totalReturnValue ?? 0)} {rtv.currency}
                  </span>
                </div>
              </Link>
            )}
          />
        )}

        <FormModal
          open={showCreateRtv}
          onOpenChange={setShowCreateRtv}
          title="New Supplier Return (RTV)"
          error={rtvError}
          busy={creatingRtv}
          submitDisabled={!rtvForm.supplierId}
          submitLabel={creatingRtv ? "Creating…" : "Create RTV"}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!rtvForm.supplierId) {
              setRtvError("Supplier is required");
              return;
            }
            setRtvError(null);
            setCreatingRtv(true);
            try {
              const created = await apiFetch<PurchaseReturnOrderView>(
                "/api/v1/purchase-return-orders",
                {
                  method: "POST",
                  body: JSON.stringify({
                    supplierId: rtvForm.supplierId,
                    resolutionType: rtvForm.resolutionType,
                    currency: me?.baseCurrency || rtvForm.currency || "LKR",
                    description: rtvForm.description.trim() || null,
                    targetDate: rtvForm.targetDate || null,
                  }),
                }
              );
              setShowCreateRtv(false);
              toast.success("Supplier return created", { description: created.reference });
              router.push(`/purchasing/returns/${created.id}`);
            } catch (err) {
              setRtvError(err instanceof Error ? err.message : "Failed to create supplier return");
              toastApiError(err, "Failed to create supplier return");
            } finally {
              setCreatingRtv(false);
            }
          }}
        >
          <FormField label="Supplier" required>
            <AsyncCombobox
              title="Select Supplier"
              value={rtvForm.supplierId}
              fetchOptions={fetchSuppliers}
              resolveSelected={resolveCompanyOption}
              onValueChange={(val) => setRtvForm({ ...rtvForm, supplierId: val })}
              placeholder="Select supplier…"
              searchPlaceholder="Search suppliers…"
            />
          </FormField>
          <FormField label="Resolution Type">
            <Select
              value={rtvForm.resolutionType}
              onValueChange={(v) =>
                setRtvForm({
                  ...rtvForm,
                  resolutionType: v as "REPLACEMENT" | "REFUND" | "CREDIT_NOTE" | "MIXED",
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="REPLACEMENT">Supplier Replacement</SelectItem>
                <SelectItem value="REFUND">Supplier Refund</SelectItem>
                <SelectItem value="CREDIT_NOTE">Credit Note</SelectItem>
                <SelectItem value="MIXED">Mixed</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Description">
            <Input
              value={rtvForm.description}
              onChange={(e) => setRtvForm({ ...rtvForm, description: e.target.value })}
            />
          </FormField>
          <FormField label="Target Return Date">
            <Input
              type="date"
              value={rtvForm.targetDate}
              onChange={(e) => setRtvForm({ ...rtvForm, targetDate: e.target.value })}
            />
          </FormField>
        </FormModal>
      </div>
    </FeatureGate>
  );
}

export default function SupplierReturnsPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading supplier returns...</div>}>
      <SupplierReturnsPageContent />
    </React.Suspense>
  );
}
