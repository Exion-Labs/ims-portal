"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import { apiFetch, PageResponse, ReturnOrderView, SalesOrderView } from "@ims/api-client";
import {
  AsyncCombobox,
  Button,
  DataTable,
  ErrorState,
  FormField,
  FormModal,
  Input,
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
  fetchSalesOrderOptions,
  resolveCompanyOption,
} from "@/lib/async-pickers";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { CurrencySelect } from "@/components/currency-select";
import { ListToolbar } from "@/components/list-toolbar";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { Package, Plus, RotateCcw } from "lucide-react";

function SalesOrdersPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { me, hasPermission, hasFeature } = useEntitlements();

  const [activeTab, setActiveTab] = useState<"orders" | "returns">(
    searchParams.get("tab") === "returns" && hasFeature("RETURNS") ? "returns" : "orders"
  );
  const [soPage, setSoPage] = useState<PageResponse<SalesOrderView> | null>(null);
  const [rmaPage, setRmaPage] = useState<PageResponse<ReturnOrderView> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sorting, setSorting] = useState<SortingState>([]);

  const fetchCustomers = useMemo(() => fetchCompanyOptions({ customer: true }), []);

  const [showCreate, setShowCreate] = useState(false);
  const [showCreateRma, setShowCreateRma] = useState(false);
  const [rmaForm, setRmaForm] = useState({
    customerId: "",
    salesOrderId: "",
    resolutionType: "REFUND" as "REFUND" | "EXCHANGE" | "MIXED" | "STORE_CREDIT",
    currency: me?.baseCurrency ?? "USD",
    description: "",
    targetDate: "",
    notes: "",
  });
  const [rmaError, setRmaError] = useState<string | null>(null);
  const [creatingRma, setCreatingRma] = useState(false);
  const fetchCustomerSalesOrders = useMemo(
    () => fetchSalesOrderOptions(rmaForm.customerId || undefined),
    [rmaForm.customerId]
  );
  const [form, setForm] = useState({
    customerId: "",
    customerReference: "",
    description: "",
    currency: me?.baseCurrency ?? "USD",
    targetDate: "",
    notes: "",
    discountType: "NONE" as "NONE" | "PERCENT" | "FIXED",
    discountValue: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);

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

      if (activeTab === "returns" && hasFeature("RETURNS")) {
        const returns = await apiFetch<PageResponse<ReturnOrderView>>(
          `/api/v1/return-orders?${params.toString()}`
        );
        setRmaPage(returns);
      } else {
        const orders = await apiFetch<PageResponse<SalesOrderView>>(
          `/api/v1/sales-orders?${params.toString()}`
        );
        setSoPage(orders);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sales orders");
    } finally {
      setLoading(false);
    }
  }, [activeTab, pageIndex, pageSize, sorting, searchQuery, statusFilter, hasFeature]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const today = todayIsoDate();
    const schema = z.object({
      customerId: z.string().min(1, "Customer is required"),
      customerReference: z.string().trim().max(128).transform((v) => v || null),
      description: z.string().trim().max(500).transform((v) => v || null),
      currency: z.string().trim().transform((v) => v || "USD"),
      targetDate: z
        .string()
        .refine((v) => v === "" || v >= today, "Target ship date cannot be in the past")
        .transform((v) => v || null),
      notes: z.string().trim().max(2000).transform((v) => v || null),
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
      setFormError(parsed.firstError);
      return;
    }

    setFormError(null);
    setCreatingOrder(true);
    try {
      const created = await apiFetch<SalesOrderView>("/api/v1/sales-orders", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      setShowCreate(false);
      toast.success("Sales order created", { description: created.reference });
      router.push(`/sales/${created.id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create sales order");
      toastApiError(err, "Failed to create sales order");
    } finally {
      setCreatingOrder(false);
    }
  }

  async function handleCreateRma(e: React.FormEvent) {
    e.preventDefault();
    const today = todayIsoDate();
    const schema = z.object({
      customerId: z.string().min(1, "Customer is required"),
      salesOrderId: z.string().transform((v) => v || null),
      resolutionType: z.enum(["REFUND", "EXCHANGE", "MIXED", "STORE_CREDIT"]),
      currency: z.string().trim().transform((v) => v || "USD"),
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

  const columns = useMemo<ColumnDef<SalesOrderView, unknown>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "Reference",
        cell: ({ row }) => (
          <Link href={`/sales/${row.original.id}`} className="font-mono font-semibold text-primary hover:underline">
            {row.original.reference}
          </Link>
        ),
      },
      {
        accessorKey: "customerName",
        header: "Customer",
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.customerName}</div>
            {row.original.customerReference && (
              <div className="text-xs text-muted-foreground font-mono">Ref: {row.original.customerReference}</div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => <span className="text-sm text-muted-foreground">{row.original.description ?? "—"}</span>,
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "totalAmount",
        header: () => <div className="text-right">Order Total</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs">
            <div className="font-semibold">
              {Number(row.original.totalAmount ?? 0).toLocaleString()} {row.original.currency}
            </div>
            {row.original.totalDiscountAmount > 0 && (
              <div className="text-[11px] text-[var(--status-success-fg)]">
                Disc: -{Number(row.original.totalDiscountAmount).toLocaleString()} {row.original.currency}
              </div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "targetDate",
        header: "Target Date",
        cell: ({ row }) => <span className="text-xs text-muted-foreground">{row.original.targetDate ?? "—"}</span>,
      },
    ],
    []
  );

  const rmaColumns = useMemo<ColumnDef<ReturnOrderView, unknown>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "RMA Ref",
        cell: ({ row }) => (
          <Link href={`/sales/returns/${row.original.id}`} className="font-mono font-semibold text-primary hover:underline">
            {row.original.reference}
          </Link>
        ),
      },
      {
        accessorKey: "customerName",
        header: "Customer",
        cell: ({ row }) => <span className="font-medium">{row.original.customerName}</span>,
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => <span className="text-sm text-muted-foreground">{row.original.description ?? "—"}</span>,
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
        header: () => <div className="text-right">Credit Total</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs">
            <div className="font-semibold">
              {Number(row.original.returnCreditTotal ?? 0).toLocaleString()} {row.original.currency}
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
        cell: ({ row }) => <span className="text-xs text-muted-foreground">{row.original.targetDate ?? "—"}</span>,
      },
    ],
    []
  );

  const items = soPage?.content ?? [];
  const rmaItems = rmaPage?.content ?? [];

  return (
    <FeatureGate feature="SALES" fallback="not-in-plan">
      <div className="space-y-6">
        {hasFeature("RETURNS") && (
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
                <span>Sales Orders ({soPage?.totalElements ?? items.length})</span>
              </TabsTrigger>
              <TabsTrigger value="returns">
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Returns / RMA ({rmaPage?.totalElements ?? rmaItems.length})</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        <StatGrid
          columns={3}
          items={[
            { label: "Total Sales Orders", value: soPage?.totalElements ?? 0 },
            { label: "Pending (Page)", value: items.filter((s) => s.status === "PENDING").length },
            { label: "Shipped (Page)", value: items.filter((s) => s.status === "SHIPPED").length },
          ]}
        />

        <ListToolbar
          searchQuery={searchQuery}
          onSearchChange={(val) => {
            setSearchQuery(val);
            setPageIndex(0);
          }}
          searchPlaceholder="Search SO reference or customer PO..."
          hideActionsOnMobile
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
                <SelectItem value="IN_PROGRESS">IN_PROGRESS</SelectItem>
                <SelectItem value="SHIPPED">SHIPPED</SelectItem>
                <SelectItem value="CANCELLED">CANCELLED</SelectItem>
              </SelectContent>
            </Select>
          }
          primaryAction={
            hasPermission("ORDER:CREATE")
              ? {
                  label: activeTab === "returns" ? "New Return (RMA)" : "New Sales Order",
                  onClick: () => (activeTab === "returns" ? setShowCreateRma(true) : setShowCreate(true)),
                }
              : undefined
          }
        />

        {error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : activeTab === "returns" ? (
          <DataTable
            columns={rmaColumns}
            data={rmaItems}
            isLoading={loading}
            emptyTitle="No return orders (RMA)"
            emptyDescription="Create an RMA to receive and inspect returned items from a customer."
            emptyAction={
              hasPermission("ORDER:CREATE") ? (
                <Button type="button" onClick={() => setShowCreateRma(true)}>
                  <Plus className="h-4 w-4" />
                  <span>New Return (RMA)</span>
                </Button>
              ) : undefined
            }
            pageIndex={pageIndex}
            pageSize={pageSize}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPageIndex(0);
            }}
            totalCount={rmaPage?.totalElements ?? rmaItems.length}
            onPageChange={setPageIndex}
            sorting={sorting}
            onSortingChange={(next) => {
              setSorting(next);
              setPageIndex(0);
            }}
            renderMobileCard={(rma) => (
              <Link href={`/sales/returns/${rma.id}`} className="block space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-primary">
                      {rma.reference}
                    </span>
                    <div className="truncate text-[14px] font-semibold">{rma.customerName}</div>
                  </div>
                  <OrderStatusBadge status={rma.status} />
                </div>
                {rma.description && (
                  <div className="truncate text-[12px] text-muted-foreground">{rma.description}</div>
                )}
              </Link>
            )}
          />
        ) : (
          <DataTable
            columns={columns}
            data={items}
            isLoading={loading}
            emptyTitle="No sales orders found"
            emptyDescription="Create a sales order for a customer company."
            emptyAction={
              hasPermission("ORDER:CREATE") ? (
                <Button type="button" onClick={() => setShowCreate(true)}>
                  <Plus className="h-4 w-4" />
                  <span>New Sales Order</span>
                </Button>
              ) : undefined
            }
            pageIndex={pageIndex}
            pageSize={pageSize}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPageIndex(0);
            }}
            totalCount={soPage?.totalElements ?? items.length}
            onPageChange={setPageIndex}
            sorting={sorting}
            onSortingChange={(next) => {
              setSorting(next);
              setPageIndex(0);
            }}
            renderMobileCard={(so) => (
              <Link href={`/sales/${so.id}`} className="block space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-primary">
                      {so.reference}
                    </span>
                    <div className="truncate text-[14px] font-semibold">{so.customerName}</div>
                  </div>
                  <OrderStatusBadge status={so.status} />
                </div>
                {so.description && (
                  <div className="truncate text-[12px] text-muted-foreground">{so.description}</div>
                )}
                <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                  <span className="font-mono font-semibold text-foreground">
                    {Number(so.totalAmount ?? 0).toLocaleString()} {so.currency}
                  </span>
                  <span>{so.targetDate ? `Ship by ${so.targetDate}` : "No target date"}</span>
                </div>
              </Link>
            )}
          />
        )}

        <FormModal
          open={showCreate}
          onOpenChange={setShowCreate}
          title="Create Sales Order"
          error={formError}
          busy={creatingOrder}
          submitDisabled={!form.customerId}
          submitLabel={creatingOrder ? "Creating…" : "Create Order"}
          onSubmit={handleCreate}
        >
          <FormField label="Customer" required>
            <AsyncCombobox
              title="Select Customer"
              value={form.customerId}
              fetchOptions={fetchCustomers}
              resolveSelected={resolveCompanyOption}
              onValueChange={(val) => setForm({ ...form, customerId: val })}
              placeholder="Select customer…"
              searchPlaceholder="Search customers…"
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Customer PO Ref">
              <Input
                value={form.customerReference}
                onChange={(e) => setForm({ ...form, customerReference: e.target.value })}
              />
            </FormField>
            <FormField label="Currency">
              <CurrencySelect
                value={form.currency}
                onValueChange={(val) => setForm({ ...form, currency: val })}
              />
            </FormField>
          </div>
          <FormField label="Description">
            <Input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </FormField>
          <FormField label="Target Ship Date">
            <Input
              type="date"
              min={todayIsoDate()}
              value={form.targetDate}
              onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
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
                  <SelectItem value="FIXED">Fixed ({form.currency})</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label={form.discountType === "PERCENT" ? "Discount (%)" : `Discount (${form.currency})`}>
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
              value={rmaForm.customerId}
              fetchOptions={fetchCustomers}
              resolveSelected={resolveCompanyOption}
              onValueChange={(val) => setRmaForm({ ...rmaForm, customerId: val, salesOrderId: "" })}
              placeholder="Select customer…"
              searchPlaceholder="Search customers…"
            />
          </FormField>
          <FormField label="Original Sales Order (Optional)">
            <AsyncCombobox
              title="Select Sales Order"
              value={rmaForm.salesOrderId}
              fetchOptions={fetchCustomerSalesOrders}
              onValueChange={(val) => setRmaForm({ ...rmaForm, salesOrderId: val })}
              placeholder="Optional sales order…"
              searchPlaceholder="Search sales orders…"
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Resolution Type">
              <Select
                value={rmaForm.resolutionType}
                onValueChange={(val) =>
                  setRmaForm({ ...rmaForm, resolutionType: val as "REFUND" | "EXCHANGE" | "MIXED" | "STORE_CREDIT" })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="REFUND">Money Refund</SelectItem>
                  <SelectItem value="EXCHANGE">Stock Replacement (Exchange)</SelectItem>
                  <SelectItem value="MIXED">Mixed (Exchange + Refund/Top-Up)</SelectItem>
                  <SelectItem value="STORE_CREDIT">Store Credit</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Currency">
              <CurrencySelect
                value={rmaForm.currency}
                onValueChange={(val) => setRmaForm({ ...rmaForm, currency: val })}
              />
            </FormField>
          </div>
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

export default function SalesOrdersPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading sales...</div>}>
      <SalesOrdersPageContent />
    </React.Suspense>
  );
}
