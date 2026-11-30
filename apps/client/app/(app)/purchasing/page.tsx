"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  apiFetch,
  OrderDiscountType,
  PageResponse,
  PurchaseOrderView,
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
  getApiFieldErrors,
  Input,
  optionalTrimmed,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatGrid,
  Tabs,
  TabsList,
  TabsTrigger,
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
import {
  isValidOrderDiscountPercent,
  ORDER_DISCOUNT_PERCENT_REFINE_PARAMS,
  OrderDiscountFields,
  orderDiscountFieldsSchema,
} from "@/components/order-discount-fields";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { MoreVertical, Package, Plus, RefreshCw, RotateCcw } from "lucide-react";

function PurchaseOrdersPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { me, hasPermission } = useEntitlements();

  const [activeTab, setActiveTab] = useState<"orders" | "returns">(
    searchParams.get("tab") === "returns" ? "returns" : "orders"
  );
  const [poPage, setPoPage] = useState<PageResponse<PurchaseOrderView> | null>(null);
  const [rtvPage, setRtvPage] = useState<PageResponse<PurchaseReturnOrderView> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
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
    discountType: "NONE" as OrderDiscountType,
    discountValue: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [formFieldErrors, setFormFieldErrors] = useState<Record<string, string>>({});
  const [creatingPo, setCreatingPo] = useState(false);

  const [showCreateRtv, setShowCreateRtv] = useState(false);
  const [rtvForm, setRtvForm] = useState({
    supplierId: "",
    resolutionType: "REPLACEMENT" as "REPLACEMENT" | "REFUND" | "CREDIT_NOTE" | "MIXED",
    currency: me?.baseCurrency ?? "USD",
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
      const params = new URLSearchParams();
      params.set("page", String(pageIndex));
      params.set("size", String(pageSize));
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (paymentFilter === "OVERDUE") {
        params.set("overdue", "true");
      } else if (paymentFilter) {
        params.set("paymentStatus", paymentFilter);
      }
      if (sorting.length > 0) {
        params.set("sort", `${sorting[0].id},${sorting[0].desc ? "desc" : "asc"}`);
      }

      if (activeTab === "returns") {
        const returns = await apiFetch<PageResponse<PurchaseReturnOrderView>>(
          `/api/v1/purchase-return-orders?${params.toString()}`
        );
        setRtvPage(returns);
      } else {
        const orders = await apiFetch<PageResponse<PurchaseOrderView>>(
          `/api/v1/purchase-orders?${params.toString()}`
        );
        setPoPage(orders);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load purchasing data");
    } finally {
      setLoading(false);
    }
  }, [activeTab, pageIndex, pageSize, sorting, searchQuery, statusFilter, paymentFilter]);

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
      ...orderDiscountFieldsSchema,
    }).refine(isValidOrderDiscountPercent, ORDER_DISCOUNT_PERCENT_REFINE_PARAMS);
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
        accessorKey: "paymentStatus",
        header: "Payment",
        cell: ({ row }) => (
          <PaymentStatusBadge
            paymentStatus={row.original.paymentStatus}
            overdue={row.original.overdue}
            daysOverdue={row.original.daysOverdue}
          />
        ),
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
            {Number(row.original.balanceDue ?? 0) > 0 && row.original.status !== "CANCELLED" && (
              <div className="text-[11px] text-amber-600">
                Due: {Number(row.original.balanceDue).toLocaleString()} {row.original.currency}
              </div>
            )}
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

  const openPlacedCount =
    poPage?.content.filter((o) => o.status === "PLACED" || o.status === "IN_PROGRESS").length ?? 0;

  return (
    <FeatureGate feature="PURCHASING" fallback="not-in-plan">
      <div className="space-y-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v as "orders" | "returns");
            setPageIndex(0);
            setStatusFilter("");
            setSorting([]);
          }}
        >
          <TabsList>
            <TabsTrigger value="orders">
              <Package className="h-3.5 w-3.5" />
              <span>Purchase Orders ({poPage?.totalElements ?? 0})</span>
            </TabsTrigger>
            <TabsTrigger value="returns">
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Supplier Returns / RTV ({rtvPage?.totalElements ?? 0})</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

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
            <div className="flex flex-wrap gap-2">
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
                  <SelectItem value="PLACED">PLACED</SelectItem>
                  <SelectItem value="IN_PROGRESS">IN_PROGRESS</SelectItem>
                  <SelectItem value="COMPLETE">COMPLETE</SelectItem>
                  <SelectItem value="ON_HOLD">ON_HOLD</SelectItem>
                  <SelectItem value="CANCELLED">CANCELLED</SelectItem>
                </SelectContent>
              </Select>
              {activeTab === "orders" && (
                <Select
                  value={paymentFilter || "__all__"}
                  onValueChange={(val) => {
                    setPaymentFilter(val === "__all__" ? "" : val);
                    setPageIndex(0);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[160px]">
                    <SelectValue placeholder="All Payments" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All Payments</SelectItem>
                    <SelectItem value="UNPAID">Unpaid</SelectItem>
                    <SelectItem value="PARTIALLY_PAID">Partially Paid</SelectItem>
                    <SelectItem value="PAID">Paid</SelectItem>
                    <SelectItem value="OVERDUE">Overdue Only</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          }
          primaryAction={
            hasPermission("ORDER:CREATE")
              ? {
                  label: activeTab === "returns" ? "New Supplier Return (RTV)" : "New Purchase Order",
                  onClick: () =>
                    activeTab === "returns"
                      ? (() => {
                          setRtvError(null);
                          setShowCreateRtv(true);
                        })()
                      : openCreateModal(),
                }
              : undefined
          }
        />

        {error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : activeTab === "returns" ? (
          <DataTable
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

          <OrderDiscountFields
            discountType={form.discountType}
            discountValue={form.discountValue}
            currency={form.currency}
            fixedOptionLabel={`Fixed Amount (${form.currency})`}
            error={formFieldErrors.discountValue}
            placeholder="0"
            onChange={({ discountType, discountValue }) =>
              setForm({ ...form, discountType, discountValue })
            }
          />
        </FormModal>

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
              const created = await apiFetch<PurchaseReturnOrderView>("/api/v1/purchase-return-orders", {
                method: "POST",
                body: JSON.stringify({
                  supplierId: rtvForm.supplierId,
                  resolutionType: rtvForm.resolutionType,
                  currency: rtvForm.currency || "USD",
                  description: rtvForm.description.trim() || null,
                  targetDate: rtvForm.targetDate || null,
                }),
              });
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

export default function PurchaseOrdersPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading purchasing...</div>}>
      <PurchaseOrdersPageContent />
    </React.Suspense>
  );
}
