"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ColumnDef, SortingState } from "@tanstack/react-table";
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
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { CurrencySelect } from "@/components/currency-select";
import { ListToolbar } from "@/components/list-toolbar";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { MoreVertical, Plus, RefreshCw, RotateCcw } from "lucide-react";

export default function SupplierReturnsPage() {
  const router = useRouter();
  const { me, hasPermission } = useEntitlements();

  const [rtvPage, setRtvPage] = useState<PageResponse<PurchaseReturnOrderView> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sorting, setSorting] = useState<SortingState>([]);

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

  const loadData = useCallback(async () => {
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
      setRtvPage(returns);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load supplier returns");
    } finally {
      setLoading(false);
    }
  }, [pageIndex, pageSize, sorting, searchQuery, statusFilter]);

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
        cell: ({ row }) => <span className="font-medium">{row.original.supplierName}</span>,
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
              {Number(row.original.totalReturnValue ?? 0).toLocaleString()} {row.original.currency}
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
          onSearchChange={(val) => {
            setSearchQuery(val);
            setPageIndex(0);
          }}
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
                      setSearchQuery("");
                      setStatusFilter("");
                      setPageIndex(0);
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
                setStatusFilter(val === "__all__" ? "" : val);
                setPageIndex(0);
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
                  onClick: () => {
                    setRtvError(null);
                    setShowCreateRtv(true);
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
            columns={rtvColumns}
            data={rtvPage?.content ?? []}
            isLoading={loading}
            emptyTitle="No supplier returns (RTV) yet"
            emptyDescription="Create an RTV to return defective or excess stock back to a supplier."
            emptyAction={
              hasPermission("ORDER:CREATE") ? (
                <Button type="button" onClick={() => setShowCreateRtv(true)}>
                  <Plus className="h-4 w-4" />
                  <span>New Supplier Return (RTV)</span>
                </Button>
              ) : undefined
            }
            pageIndex={pageIndex}
            pageSize={pageSize}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPageIndex(0);
            }}
            totalCount={rtvPage?.totalElements}
            onPageChange={setPageIndex}
            sorting={sorting}
            onSortingChange={(next) => {
              setSorting(next);
              setPageIndex(0);
            }}
            renderMobileCard={(rtv) => (
              <Link href={`/purchasing/returns/${rtv.id}`} className="block space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-primary">
                      {rtv.reference}
                    </span>
                    <div className="truncate text-[14px] font-semibold text-foreground">
                      {rtv.supplierName}
                    </div>
                  </div>
                  <OrderStatusBadge status={rtv.status} />
                </div>
                <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                  <span>{rtv.resolutionType}</span>
                  <span className="font-mono font-semibold text-foreground">
                    {Number(rtv.totalReturnValue ?? 0).toLocaleString()} {rtv.currency}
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
                    currency: rtvForm.currency || "LKR",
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
          <div className="grid grid-cols-2 gap-3">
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
            <FormField label="Currency">
              <CurrencySelect
                value={rtvForm.currency}
                onValueChange={(val) => setRtvForm({ ...rtvForm, currency: val })}
              />
            </FormField>
          </div>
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
