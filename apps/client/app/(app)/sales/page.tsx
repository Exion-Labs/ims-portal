"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import { apiFetch, CompanyView, PageResponse, ReturnOrderView, SalesOrderView } from "@ims/api-client";
import {
  Button,
  Combobox,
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
} from "@ims/ui";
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
  const [customers, setCustomers] = useState<CompanyView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [pageIndex, setPageIndex] = useState(0);

  const [showCreate, setShowCreate] = useState(false);
  const [showCreateRma, setShowCreateRma] = useState(false);
  const [rmaForm, setRmaForm] = useState({
    customerId: "",
    salesOrderId: "",
    description: "",
    targetDate: "",
    notes: "",
  });
  const [rmaError, setRmaError] = useState<string | null>(null);
  const [form, setForm] = useState({
    customerId: "",
    customerReference: "",
    description: "",
    currency: me?.baseCurrency ?? "USD",
    targetDate: "",
    notes: "",
  });
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(pageIndex));
      params.set("size", "25");
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (statusFilter) params.set("status", statusFilter);

      const [orders, custs, returns] = await Promise.all([
        apiFetch<PageResponse<SalesOrderView>>(`/api/v1/sales-orders?${params.toString()}`),
        apiFetch<PageResponse<CompanyView>>("/api/v1/companies?customer=true&size=200"),
        hasFeature("RETURNS")
          ? apiFetch<PageResponse<ReturnOrderView>>(`/api/v1/return-orders?${params.toString()}`).catch(() => null)
          : Promise.resolve(null),
      ]);
      setSoPage(orders);
      setCustomers(custs.content);
      setRmaPage(returns);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sales orders");
    } finally {
      setLoading(false);
    }
  }, [pageIndex, searchQuery, statusFilter, hasFeature]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    try {
      const created = await apiFetch<SalesOrderView>("/api/v1/sales-orders", {
        method: "POST",
        body: JSON.stringify({
          customerId: form.customerId,
          customerReference: form.customerReference || null,
          description: form.description || null,
          currency: form.currency || "USD",
          targetDate: form.targetDate || null,
          notes: form.notes || null,
        }),
      });
      setShowCreate(false);
      toast.success("Sales order created", { description: created.reference });
      router.push(`/sales/${created.id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create sales order");
      toastApiError(err, "Failed to create sales order");
    }
  }

  async function handleCreateRma(e: React.FormEvent) {
    e.preventDefault();
    setRmaError(null);
    try {
      const created = await apiFetch<ReturnOrderView>("/api/v1/return-orders", {
        method: "POST",
        body: JSON.stringify({
          customerId: rmaForm.customerId,
          salesOrderId: rmaForm.salesOrderId || null,
          description: rmaForm.description || null,
          targetDate: rmaForm.targetDate || null,
          notes: rmaForm.notes || null,
        }),
      });
      setShowCreateRma(false);
      toast.success("Return order created", { description: created.reference });
      router.push(`/sales/returns/${created.id}`);
    } catch (err) {
      setRmaError(err instanceof Error ? err.message : "Failed to create return order");
      toastApiError(err, "Failed to create return order");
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
        accessorKey: "currency",
        header: "Currency",
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.currency}</span>,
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
            onValueChange={(v) => setActiveTab(v as "orders" | "returns")}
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
            pageSize={25}
            totalCount={rmaPage?.totalElements ?? rmaItems.length}
            onPageChange={setPageIndex}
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
            pageSize={25}
            totalCount={soPage?.totalElements ?? items.length}
            onPageChange={setPageIndex}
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
                  <span className="font-mono">
                    {so.customerReference ? `Ref: ${so.customerReference}` : so.currency}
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
          submitDisabled={!form.customerId}
          submitLabel="Create Order"
          onSubmit={handleCreate}
        >
          <FormField label="Customer" required>
            <Combobox
              value={form.customerId}
              onValueChange={(val) => setForm({ ...form, customerId: val })}
              placeholder="Select customer…"
              searchPlaceholder="Search customers…"
              options={customers.map((c) => ({ value: c.id, label: c.name }))}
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
              value={form.targetDate}
              onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
            />
          </FormField>
        </FormModal>

        <FormModal
          open={showCreateRma}
          onOpenChange={setShowCreateRma}
          title="Create Return Order (RMA)"
          error={rmaError}
          submitDisabled={!rmaForm.customerId}
          submitLabel="Create RMA"
          onSubmit={handleCreateRma}
        >
          <FormField label="Customer" required>
            <Combobox
              value={rmaForm.customerId}
              onValueChange={(val) => setRmaForm({ ...rmaForm, customerId: val })}
              placeholder="Select customer…"
              searchPlaceholder="Search customers…"
              options={customers.map((c) => ({ value: c.id, label: c.name }))}
            />
          </FormField>
          <FormField label="Original Sales Order (Optional)">
            <Combobox
              value={rmaForm.salesOrderId}
              onValueChange={(val) => setRmaForm({ ...rmaForm, salesOrderId: val })}
              placeholder="Optional sales order…"
              searchPlaceholder="Search sales orders…"
              options={[
                { value: "", label: "None" },
                ...items.map((o) => ({ value: o.id, label: `${o.reference} — ${o.customerName}` })),
              ]}
            />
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

export default function SalesOrdersPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading sales...</div>}>
      <SalesOrdersPageContent />
    </React.Suspense>
  );
}
