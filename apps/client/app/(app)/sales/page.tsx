"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  apiFetch,
  CustomerFinancialSummaryView,
  CustomerReceivableAgingRow,
  OrderDiscountType,
  PageResponse,
  PaymentTerms,
  ReceivablesOverviewResponse,
  ReturnOrderView,
  SalesOrderView,
} from "@ims/api-client";
import {
  Alert,
  AlertDescription,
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
  StatusBadge,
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
import { CustomerStatementDialog } from "@/components/customer-statement-dialog";
import { ListToolbar } from "@/components/list-toolbar";
import {
  isValidOrderDiscountPercent,
  ORDER_DISCOUNT_PERCENT_REFINE_PARAMS,
  OrderDiscountFields,
  orderDiscountFieldsSchema,
} from "@/components/order-discount-fields";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { ReceiveCustomerPaymentDialog } from "@/components/receive-customer-payment-dialog";
import { CreditCard, FileText, Package, Plus, RotateCcw, Wallet } from "lucide-react";

function SalesOrdersPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { me, hasPermission, hasFeature } = useEntitlements();

  const initialTab = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState<"orders" | "receivables" | "returns">(
    initialTab === "returns" && hasFeature("RETURNS")
      ? "returns"
      : initialTab === "receivables"
        ? "receivables"
        : "orders"
  );
  const [soPage, setSoPage] = useState<PageResponse<SalesOrderView> | null>(null);
  const [rmaPage, setRmaPage] = useState<PageResponse<ReturnOrderView> | null>(null);
  const [receivables, setReceivables] = useState<ReceivablesOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [arOverdueOnly, setArOverdueOnly] = useState(false);
  const [arCreditAlertOnly, setArCreditAlertOnly] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sorting, setSorting] = useState<SortingState>([]);

  const [showReceivePayment, setShowReceivePayment] = useState(false);
  const [receiveCustomer, setReceiveCustomer] = useState<{ id: string; name: string; currency: string } | null>(null);
  const [statementCustomerId, setStatementCustomerId] = useState<string | null>(null);
  const [selectedCustomerSummary, setSelectedCustomerSummary] = useState<CustomerFinancialSummaryView | null>(null);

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
    discountType: "NONE" as OrderDiscountType,
    discountValue: "",
    paymentTerms: "DUE_ON_RECEIPT" as PaymentTerms,
    dueDate: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);

  useEffect(() => {
    if (!showCreate || !form.customerId) {
      setSelectedCustomerSummary(null);
      return;
    }
    let active = true;
    apiFetch<CustomerFinancialSummaryView>(`/api/v1/sales-orders/customer-summary/${form.customerId}`)
      .then((summary) => {
        if (!active) return;
        setSelectedCustomerSummary(summary);
        if (summary.defaultPaymentTerms) {
          setForm((prev) => ({
            ...prev,
            paymentTerms: summary.defaultPaymentTerms as PaymentTerms,
            currency: summary.defaultCurrency || prev.currency,
          }));
        }
      })
      .catch(() => {
        if (active) setSelectedCustomerSummary(null);
      });
    return () => {
      active = false;
    };
  }, [showCreate, form.customerId]);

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

      if (activeTab === "returns" && hasFeature("RETURNS")) {
        const returns = await apiFetch<PageResponse<ReturnOrderView>>(
          `/api/v1/return-orders?${params.toString()}`
        );
        setRmaPage(returns);
      } else if (activeTab === "receivables") {
        const arParams = new URLSearchParams();
        if (searchQuery.trim()) arParams.set("q", searchQuery.trim());
        if (arOverdueOnly) arParams.set("overdueOnly", "true");
        if (arCreditAlertOnly) arParams.set("creditAlertOnly", "true");
        const ar = await apiFetch<ReceivablesOverviewResponse>(
          `/api/v1/sales-orders/receivables-aging?${arParams.toString()}`
        );
        setReceivables(ar);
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
  }, [activeTab, pageIndex, pageSize, sorting, searchQuery, statusFilter, paymentFilter, arOverdueOnly, arCreditAlertOnly, hasFeature]);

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
      paymentTerms: z.enum(["DUE_ON_RECEIPT", "NET_15", "NET_30", "NET_60", "CUSTOM"]),
      dueDate: z.string().transform((v) => v || null),
      ...orderDiscountFieldsSchema,
    }).refine(isValidOrderDiscountPercent, ORDER_DISCOUNT_PERCENT_REFINE_PARAMS);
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
        accessorKey: "totalAmount",
        header: () => <div className="text-right">Order Total / Due</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs">
            <div className="font-semibold">
              {Number(row.original.totalAmount ?? 0).toLocaleString()} {row.original.currency}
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
          </div>
        ),
      },
      {
        accessorKey: "dueDate",
        header: "Due Date",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className={row.original.overdue ? "text-red-600 font-medium" : "text-muted-foreground"}>
              {row.original.dueDate ?? "—"}
            </div>
            <div className="text-[10px] text-muted-foreground">{row.original.paymentTerms}</div>
          </div>
        ),
      },
    ],
    []
  );

  const arColumns = useMemo<ColumnDef<CustomerReceivableAgingRow, unknown>[]>(
    () => [
      {
        accessorKey: "customerName",
        header: "Customer",
        cell: ({ row }) => (
          <div>
            <Link href={`/companies/${row.original.customerId}`} className="font-medium text-primary hover:underline">
              {row.original.customerName}
            </Link>
            <div className="flex items-center gap-1.5 mt-0.5">
              {row.original.creditHold && <StatusBadge label="CREDIT HOLD" tone="danger" showDot={false} />}
              {row.original.creditLimitExceeded && <StatusBadge label="OVER LIMIT" tone="warning" showDot={false} />}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "openReceivableInBase",
        header: () => <div className="text-right">Open AR</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono font-semibold text-xs">
            {receivables?.tenantBaseCurrency} {Number(row.original.openReceivableInBase).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        ),
      },
      {
        accessorKey: "currentInBase",
        header: () => <div className="text-right">Current</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-muted-foreground">
            {Number(row.original.currentInBase).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        ),
      },
      {
        accessorKey: "days1To30InBase",
        header: () => <div className="text-right">1–30d</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-amber-600">
            {Number(row.original.days1To30InBase).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        ),
      },
      {
        accessorKey: "days31To60InBase",
        header: () => <div className="text-right">31–60d</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-orange-600">
            {Number(row.original.days31To60InBase).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        ),
      },
      {
        accessorKey: "days61PlusInBase",
        header: () => <div className="text-right">60+d</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-red-600 font-semibold">
            {Number(row.original.days61PlusInBase).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        ),
      },
      {
        accessorKey: "availableCreditInBase",
        header: () => <div className="text-right">Avail. Credit</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs text-emerald-600">
            {Number(row.original.availableCreditInBase).toLocaleString(undefined, { minimumFractionDigits: 2 })}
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
        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v as "orders" | "receivables" | "returns");
            setPageIndex(0);
            setStatusFilter("");
            setPaymentFilter("");
            setSorting([]);
          }}
        >
          <TabsList>
            <TabsTrigger value="orders">
              <Package className="h-3.5 w-3.5" />
              <span>Sales Orders ({soPage?.totalElements ?? items.length})</span>
            </TabsTrigger>
            <TabsTrigger value="receivables">
              <Wallet className="h-3.5 w-3.5" />
              <span>Receivables (AR)</span>
            </TabsTrigger>
            {hasFeature("RETURNS") && (
              <TabsTrigger value="returns">
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Returns / RMA ({rmaPage?.totalElements ?? rmaItems.length})</span>
              </TabsTrigger>
            )}
          </TabsList>
        </Tabs>

        {activeTab === "receivables" ? (
          <StatGrid
            columns={4}
            items={[
              {
                label: "Total Open AR",
                value: `${receivables?.tenantBaseCurrency ?? "USD"} ${Number(receivables?.totalOpenReceivableInBase ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
                mono: true,
              },
              {
                label: "Current",
                value: `${Number(receivables?.totalCurrentInBase ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
                mono: true,
              },
              {
                label: "1–30 Days Overdue",
                value: `${Number(receivables?.totalDays1To30InBase ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
                mono: true,
              },
              {
                label: "31+ Days Overdue",
                value: `${(Number(receivables?.totalDays31To60InBase ?? 0) + Number(receivables?.totalDays61PlusInBase ?? 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
                mono: true,
              },
            ]}
          />
        ) : (
          <StatGrid
            columns={3}
            items={[
              { label: "Total Sales Orders", value: soPage?.totalElements ?? 0 },
              { label: "Pending (Page)", value: items.filter((s) => s.status === "PENDING").length },
              { label: "Shipped (Page)", value: items.filter((s) => s.status === "SHIPPED").length },
            ]}
          />
        )}

        <ListToolbar
          searchQuery={searchQuery}
          onSearchChange={(val) => {
            setSearchQuery(val);
            setPageIndex(0);
          }}
          searchPlaceholder={
            activeTab === "receivables"
              ? "Search customer name or code..."
              : "Search SO reference or customer PO..."
          }
          hideActionsOnMobile
          filters={
            activeTab === "receivables" ? (
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={arOverdueOnly}
                    onChange={(e) => setArOverdueOnly(e.target.checked)}
                  />
                  <span>Overdue Only</span>
                </label>
                <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={arCreditAlertOnly}
                    onChange={(e) => setArCreditAlertOnly(e.target.checked)}
                  />
                  <span>Credit Hold / Over Limit</span>
                </label>
              </div>
            ) : (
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
                    <SelectItem value="IN_PROGRESS">IN_PROGRESS</SelectItem>
                    <SelectItem value="SHIPPED">SHIPPED</SelectItem>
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
            )
          }
          primaryAction={
            activeTab === "receivables"
              ? hasPermission("ORDER:UPDATE")
                ? {
                    label: "Receive Customer Payment",
                    onClick: () => {
                      setReceiveCustomer(null);
                      setShowReceivePayment(true);
                    },
                  }
                : undefined
              : hasPermission("ORDER:CREATE")
                ? {
                    label: activeTab === "returns" ? "New Return (RMA)" : "New Sales Order",
                    onClick: () => (activeTab === "returns" ? setShowCreateRma(true) : setShowCreate(true)),
                  }
                : undefined
          }
        />

        {error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : activeTab === "receivables" ? (
          <DataTable
            columns={arColumns}
            data={receivables?.rows ?? []}
            isLoading={loading}
            emptyTitle="No open receivables or customer credits"
            emptyDescription="Credit balances and unapplied customer receipts will appear here."
          />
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
          submitDisabled={!form.customerId || Boolean(selectedCustomerSummary?.creditHold)}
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
          {selectedCustomerSummary && (selectedCustomerSummary.creditHold || selectedCustomerSummary.creditLimitExceeded || selectedCustomerSummary.overdueOrderCount > 0) && (
            <Alert variant={selectedCustomerSummary.creditHold ? "destructive" : "default"}>
              <AlertDescription className="text-xs">
                {selectedCustomerSummary.creditHold ? (
                  <>
                    <strong>Credit Hold Active:</strong> New orders are blocked for this customer.
                    {selectedCustomerSummary.creditHoldReason ? ` (${selectedCustomerSummary.creditHoldReason})` : ""}
                  </>
                ) : (
                  <>
                    <strong>Credit Warning:</strong> Open AR is {selectedCustomerSummary.defaultCurrency}{" "}
                    {Number(selectedCustomerSummary.openReceivableInCustomerCurrency).toFixed(2)}
                    {selectedCustomerSummary.creditLimit != null &&
                      ` (Credit Limit: ${selectedCustomerSummary.defaultCurrency} ${Number(selectedCustomerSummary.creditLimit).toFixed(2)})`}
                    {selectedCustomerSummary.overdueOrderCount > 0 &&
                      ` · ${selectedCustomerSummary.overdueOrderCount} overdue invoice(s)`}
                  </>
                )}
              </AlertDescription>
            </Alert>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Payment Terms">
              <Select
                value={form.paymentTerms}
                onValueChange={(val) => setForm({ ...form, paymentTerms: val as PaymentTerms })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DUE_ON_RECEIPT">Due on Receipt</SelectItem>
                  <SelectItem value="NET_15">Net 15</SelectItem>
                  <SelectItem value="NET_30">Net 30</SelectItem>
                  <SelectItem value="NET_60">Net 60</SelectItem>
                  <SelectItem value="CUSTOM">Custom Due Date</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Due Date">
              <Input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            </FormField>
          </div>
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
          <OrderDiscountFields
            discountType={form.discountType}
            discountValue={form.discountValue}
            currency={form.currency}
            placeholder="0"
            onChange={({ discountType, discountValue }) =>
              setForm({ ...form, discountType, discountValue })
            }
          />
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

export default function SalesOrdersPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading sales...</div>}>
      <SalesOrdersPageContent />
    </React.Suspense>
  );
}
