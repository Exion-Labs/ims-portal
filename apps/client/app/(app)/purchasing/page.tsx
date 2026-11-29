"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  apiFetch,
  PageResponse,
  PurchaseOrderView,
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
  getApiFieldErrors,
  Input,
  optionalTrimmed,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatGrid,
  toast,
  toastApiError,
  todayIsoDate,
  validateWithZod,
  z,
} from "@ims/ui";
import {
  fetchCompanyOptions,
  fetchLocationOptions,
  resolveCompanyOption,
  resolveLocationOption,
} from "@/lib/async-pickers";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { CurrencySelect } from "@/components/currency-select";
import { ListToolbar } from "@/components/list-toolbar";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { MoreVertical, Plus, RefreshCw, RotateCcw } from "lucide-react";

export default function PurchaseOrdersPage() {
  const router = useRouter();
  const { me, hasPermission } = useEntitlements();

  const [poPage, setPoPage] = useState<PageResponse<PurchaseOrderView> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sorting, setSorting] = useState<SortingState>([]);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    supplierId: "",
    description: "",
    supplierReference: "",
    currency: me?.baseCurrency ?? "USD",
    destinationLocationId: "",
    targetDate: "",
    notes: "",
    discountType: "NONE" as "NONE" | "PERCENT" | "FIXED",
    discountValue: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [formFieldErrors, setFormFieldErrors] = useState<Record<string, string>>({});
  const [creatingPo, setCreatingPo] = useState(false);

  const fetchSuppliers = useMemo(() => fetchCompanyOptions({ supplier: true }), []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(pageIndex));
      params.set("size", String(pageSize));
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (sorting.length > 0) {
        params.set("sort", `${sorting[0].id},${sorting[0].desc ? "desc" : "asc"}`);
      }

      const orders = await apiFetch<PageResponse<PurchaseOrderView>>(
        `/api/v1/purchase-orders?${params.toString()}`
      );
      setPoPage(orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load purchase orders");
    } finally {
      setLoading(false);
    }
  }, [pageIndex, pageSize, sorting, searchQuery, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreateModal() {
    setFormError(null);
    setFormFieldErrors({});
    setForm({
      supplierId: "",
      description: "",
      supplierReference: "",
      currency: me?.baseCurrency ?? "USD",
      destinationLocationId: "",
      targetDate: "",
      notes: "",
      discountType: "NONE",
      discountValue: "",
    });
    setShowCreate(true);
  }

  async function handleCreatePo(e: React.FormEvent) {
    e.preventDefault();
    const today = todayIsoDate();
    const schema = z.object({
      supplierId: z.string().min(1, "Supplier is required"),
      description: optionalTrimmed(500),
      supplierReference: optionalTrimmed(120),
      currency: z.string().transform((v) => v || null),
      destinationLocationId: z.string().transform((v) => v || null),
      targetDate: z
        .string()
        .refine((v) => v === "" || v >= today, "Target date cannot be in the past")
        .transform((v) => v || null),
      notes: optionalTrimmed(2000),
      discountType: z.enum(["NONE", "PERCENT", "FIXED"]),
      discountValue: z
        .string()
        .trim()
        .transform((v) => (v === "" ? 0 : Number(v)))
        .refine((v) => Number.isFinite(v) && v >= 0, "Discount value must be >= 0"),
    }).refine(
      (d) => d.discountType !== "PERCENT" || d.discountValue <= 100,
      { path: ["discountValue"], message: "Percentage discount must be <= 100%" }
    );
    const parsed = validateWithZod(schema, form);
    if (!parsed.ok) {
      setFormFieldErrors(parsed.fieldErrors);
      setFormError(parsed.firstError);
      return;
    }

    setFormError(null);
    setFormFieldErrors({});
    setCreatingPo(true);
    try {
      const created = await apiFetch<PurchaseOrderView>("/api/v1/purchase-orders", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      setShowCreate(false);
      toast.success("Purchase order created", { description: created.reference });
      router.push(`/purchasing/${created.id}`);
    } catch (err) {
      setFormFieldErrors(getApiFieldErrors(err));
      setFormError(err instanceof Error ? err.message : "Failed to create purchase order");
      toastApiError(err, "Failed to create purchase order");
    } finally {
      setCreatingPo(false);
    }
  }

  const columns = useMemo<ColumnDef<PurchaseOrderView, unknown>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "PO Reference",
        cell: ({ row }) => (
          <Link
            href={`/purchasing/${row.original.id}`}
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
          <div>
            <div className="font-medium text-[var(--text-primary)]">{row.original.supplierName}</div>
            {row.original.description && (
              <div className="max-w-xs truncate text-[12px] text-[var(--text-muted)]">
                {row.original.description}
              </div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
      },
      {
        id: "lines",
        header: "Lines",
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-[var(--text-secondary)]">
            {row.original.lines.length} line(s)
          </span>
        ),
      },
      {
        accessorKey: "totalAmount",
        header: () => <div className="text-right">Order Total</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-[12px]">
            <div className="font-semibold text-[var(--text-primary)]">
              {Number(row.original.totalAmount).toLocaleString()} {row.original.currency}
            </div>
            {row.original.totalDiscountAmount > 0 && (
              <div className="text-[11px] text-[var(--status-success-fg)]">
                Disc: -{Number(row.original.totalDiscountAmount).toLocaleString()} {row.original.currency}
              </div>
            )}
            {row.original.currency !== row.original.tenantBaseCurrency && (
              <div className="text-[11px] text-[var(--text-muted)]">
                ≈ {Number(row.original.totalAmountInBase).toLocaleString()}{" "}
                {row.original.tenantBaseCurrency}
              </div>
            )}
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

  const openPlacedCount =
    poPage?.content.filter((o) => o.status === "PLACED" || o.status === "IN_PROGRESS").length ?? 0;

  return (
    <FeatureGate feature="PURCHASING" fallback="not-in-plan">
      <div className="space-y-6">
        <StatGrid
          columns={4}
          items={[
            {
              label: "Total Purchase Orders",
              value: poPage?.totalElements ?? 0,
              hint: "All inbound orders",
            },
            {
              label: "Open / Placed",
              value: openPlacedCount,
              hint: "Awaiting warehouse receiving",
            },
          ]}
        />

        <ListToolbar
          searchQuery={searchQuery}
          onSearchChange={(val) => {
            setSearchQuery(val);
            setPageIndex(0);
          }}
          searchPlaceholder="Search PO reference, description, or vendor reference…"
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
                  <span>Refresh Orders</span>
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
              <SelectTrigger className="w-full sm:w-[160px]">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Statuses</SelectItem>
                <SelectItem value="PENDING">PENDING</SelectItem>
                <SelectItem value="PLACED">PLACED</SelectItem>
                <SelectItem value="IN_PROGRESS">IN_PROGRESS</SelectItem>
                <SelectItem value="COMPLETE">COMPLETE</SelectItem>
                <SelectItem value="ON_HOLD">ON_HOLD</SelectItem>
                <SelectItem value="CANCELLED">CANCELLED</SelectItem>
              </SelectContent>
            </Select>
          }
          primaryAction={
            hasPermission("ORDER:CREATE")
              ? {
                  label: "New Purchase Order",
                  onClick: openCreateModal,
                }
              : undefined
          }
        />

        {error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : (
          <DataTable
            columns={columns}
            data={poPage?.content ?? []}
            isLoading={loading}
            emptyTitle="No purchase orders yet"
            emptyDescription="Create a purchase order for a supplier to track inbound stock and receiving."
            emptyAction={
              hasPermission("ORDER:CREATE") ? (
                <Button type="button" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" />
                  <span>Create Purchase Order</span>
                </Button>
              ) : undefined
            }
            pageIndex={pageIndex}
            pageSize={pageSize}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPageIndex(0);
            }}
            totalCount={poPage?.totalElements}
            onPageChange={setPageIndex}
            sorting={sorting}
            onSortingChange={(next) => {
              setSorting(next);
              setPageIndex(0);
            }}
            renderMobileCard={(po) => (
              <Link href={`/purchasing/${po.id}`} className="block space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-primary">
                      {po.reference}
                    </span>
                    <div className="truncate text-[14px] font-semibold text-foreground">
                      {po.supplierName}
                    </div>
                  </div>
                  <OrderStatusBadge status={po.status} />
                </div>
                <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                  <span>{po.lines.length} line(s){po.targetDate ? ` · Due ${po.targetDate}` : ""}</span>
                  <span className="font-mono font-semibold text-foreground">
                    {Number(po.totalAmount).toLocaleString()} {po.currency}
                  </span>
                </div>
              </Link>
            )}
          />
        )}

        <FormModal
          open={showCreate}
          onOpenChange={setShowCreate}
          title="New Purchase Order"
          error={formError}
          busy={creatingPo}
          submitDisabled={!form.supplierId}
          submitLabel={creatingPo ? "Creating…" : "Create PO"}
          onSubmit={handleCreatePo}
        >
          <FormField label="Supplier" required error={formFieldErrors.supplierId}>
            <AsyncCombobox
              title="Select Supplier"
              value={form.supplierId}
              fetchOptions={fetchSuppliers}
              resolveSelected={resolveCompanyOption}
              onValueChange={(val) => {
                setForm({ ...form, supplierId: val });
                if (val) {
                  apiFetch<{ defaultCurrency?: string }>(`/api/v1/companies/${val}`)
                    .then((c) => {
                      if (c.defaultCurrency) {
                        setForm((prev) => ({ ...prev, currency: c.defaultCurrency! }));
                      }
                    })
                    .catch(() => {});
                }
              }}
              placeholder="Select supplier…"
              searchPlaceholder="Search suppliers…"
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Currency">
              <CurrencySelect
                value={form.currency}
                onValueChange={(val) => setForm({ ...form, currency: val })}
              />
            </FormField>
            <FormField label="Default Receiving Bin">
              <AsyncCombobox
                title="Select Receiving Bin"
                value={form.destinationLocationId}
                fetchOptions={fetchLocationOptions}
                resolveSelected={resolveLocationOption}
                onValueChange={(val) => setForm({ ...form, destinationLocationId: val })}
                placeholder="Select bin at receive time"
                searchPlaceholder="Search bins…"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Supplier Reference" error={formFieldErrors.supplierReference}>
              <Input
                type="text"
                maxLength={120}
                value={form.supplierReference}
                onChange={(e) => setForm({ ...form, supplierReference: e.target.value })}
                placeholder="Vendor quote / ref #"
              />
            </FormField>
            <FormField label="Target Delivery Date" error={formFieldErrors.targetDate}>
              <Input
                type="date"
                min={todayIsoDate()}
                value={form.targetDate}
                onChange={(e) => {
                  setForm({ ...form, targetDate: e.target.value });
                  setFormFieldErrors((p) => ({ ...p, targetDate: "" }));
                }}
              />
            </FormField>
          </div>

          <FormField label="Description" error={formFieldErrors.description}>
            <Input
              type="text"
              maxLength={500}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Monthly component replenishment"
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Order Discount Type">
              <Select
                value={form.discountType}
                onValueChange={(val) =>
                  setForm({
                    ...form,
                    discountType: val as "NONE" | "PERCENT" | "FIXED",
                    discountValue: val === "NONE" ? "" : form.discountValue,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">No Discount</SelectItem>
                  <SelectItem value="PERCENT">Percentage (%)</SelectItem>
                  <SelectItem value="FIXED">Fixed Amount ({form.currency})</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label={form.discountType === "PERCENT" ? "Discount (%)" : `Discount (${form.currency})`} error={formFieldErrors.discountValue}>
              <Input
                type="number"
                step="any"
                min="0"
                max={form.discountType === "PERCENT" ? "100" : undefined}
                disabled={form.discountType === "NONE"}
                value={form.discountValue}
                onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                placeholder="0"
                className="font-mono"
              />
            </FormField>
          </div>
        </FormModal>
      </div>
    </FeatureGate>
  );
}
