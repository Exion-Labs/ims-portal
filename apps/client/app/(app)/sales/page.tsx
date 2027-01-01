"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  CustomerFinancialSummaryView,
  OrderDiscountType,
  PageResponse,
  PaymentTerms,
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
  formatMoney,
  Input,
  LoadingScreen,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TruncatedText,
  toast,
  toastApiError,
  todayIsoDate,
  validateWithZod,
  z,
} from "@ims/ui";
import {
  fetchCompanyOptions,
  resolveCompanyOption,
} from "@/lib/async-pickers";
import { buildOrderListParams } from "@/lib/order-list-params";
import { oneOf, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { ListToolbar } from "@/components/list-toolbar";
import { OrderAmountCell } from "@/components/order-amount-cell";
import { PaymentFilterSelect } from "@/components/payment-filter-select";
import { PaymentTermsFields } from "@/components/payment-terms-fields";
import { WalkInBadge, WalkInPartyFields } from "@/components/walk-in-party";
import { customerLabel, guestFields, NO_WALK_IN } from "@/lib/walk-in";
import { dueDateForTerms, dueLabel, termsLabel } from "@/lib/payment-terms";
import {
  isValidOrderDiscountPercent,
  ORDER_DISCOUNT_PERCENT_REFINE_PARAMS,
  OrderDiscountFields,
  orderDiscountFieldsSchema,
} from "@/components/order-discount-fields";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { getSalesOrderStatusLabel } from "@/lib/vertical-labels";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { Plus } from "lucide-react";

function SalesOrdersPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { me, hasPermission } = useEntitlements();

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab === "receivables") {
      router.replace("/sales/receivables");
    } else if (tab === "returns") {
      router.replace("/sales/returns");
    } else if (tab === "appointments") {
      router.replace("/sales/appointments");
    }
  }, [searchParams, router]);

  const [soPage, setSoPage] = useState<PageResponse<SalesOrderView> | null>(null);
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
    path: "/sales",
    sortable: [
      "reference",
      "customerName",
      "description",
      "status",
      "paymentStatus",
      "totalAmount",
      "dueDate",
    ],
    filters: {
      status: oneOf(["PENDING", "IN_PROGRESS", "SHIPPED", "CANCELLED"]),
      payment: oneOf(["UNPAID", "PARTIALLY_PAID", "PAID", "OVERDUE"]),
    },
    ready: !loading && soPage !== null,
  });
  const statusFilter = filters.status;
  const paymentFilter = filters.payment;
  const startRequest = useLatestRequest();

  const [selectedCustomerSummary, setSelectedCustomerSummary] = useState<CustomerFinancialSummaryView | null>(null);

  const fetchCustomers = useMemo(() => fetchCompanyOptions({ customer: true }), []);

  const [showCreate, setShowCreate] = useState(false);
  const [currencyOverridden, setCurrencyOverridden] = useState(false);
  const [form, setForm] = useState({
    customerId: "",
    customerReference: "",
    description: "",
    currency: me?.baseCurrency ?? "LKR",
    targetDate: "",
    notes: "",
    discountType: "NONE" as OrderDiscountType,
    discountValue: "",
    paymentTerms: "DUE_ON_RECEIPT" as PaymentTerms,
    dueDate: "",
  });
  const [party, setParty] = useState(NO_WALK_IN);
  // Saving the guest as a customer makes this an ordinary order.
  const isWalkInOrder = party.walkIn && !party.saveAsCompany;
  const [formError, setFormError] = useState<string | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [navigatingToOrder, setNavigatingToOrder] = useState(false);

  // Customer whose terms are already set, by default or by hand. A later reload must not replace them.
  const termsSetForCustomer = useRef<string | null>(null);

  function selectCustomer(customerId: string) {
    if (customerId === form.customerId) return;
    termsSetForCustomer.current = null;
    setForm((prev) => ({ ...prev, customerId, paymentTerms: "DUE_ON_RECEIPT", dueDate: "" }));
  }

  function openCreateModal() {
    setFormError(null);
    setCurrencyOverridden(false);
    setParty(NO_WALK_IN);
    setForm((prev) => ({
      ...prev,
      currency: me?.baseCurrency ?? "LKR",
    }));
    setShowCreate(true);
  }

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
        const applyDefaultTerms = termsSetForCustomer.current !== form.customerId;
        termsSetForCustomer.current = form.customerId;
        setForm((prev) => ({
          ...prev,
          ...(applyDefaultTerms && summary.defaultPaymentTerms
            ? { paymentTerms: summary.defaultPaymentTerms as PaymentTerms }
            : {}),
          ...(!currencyOverridden
            ? { currency: summary.defaultCurrency || me?.baseCurrency || "LKR" }
            : {}),
        }));
      })
      .catch(() => {
        if (active) setSelectedCustomerSummary(null);
      });
    return () => {
      active = false;
    };
  }, [showCreate, form.customerId, currencyOverridden, me?.baseCurrency]);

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
        paymentFilter,
        sorting,
      });
      const orders = await apiFetch<PageResponse<SalesOrderView>>(
        `/api/v1/sales-orders?${params.toString()}`
      );
      if (!isCurrent() || clampPage(orders.totalElements)) return;
      setSoPage(orders);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to load sales orders");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [pageIndex, pageSize, sorting, searchQuery, statusFilter, paymentFilter, clampPage, startRequest]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const today = todayIsoDate();
    const schema = z.object({
      customerId: party.walkIn ? z.string().transform(() => null) : z.string().min(1, "Customer is required"),
      customerReference: z.string().trim().max(128).transform((v) => v || null),
      description: z.string().trim().max(500).transform((v) => v || null),
      currency: z.string().trim().transform((v) => v || "LKR"),
      targetDate: z
        .string()
        .refine((v) => v === "" || v >= today, "Target ship date cannot be in the past")
        .transform((v) => v || null),
      notes: z.string().trim().max(2000).transform((v) => v || null),
      paymentTerms: z.enum(["DUE_ON_RECEIPT", "NET_15", "NET_30", "NET_60", "CUSTOM"]),
      dueDate: z.string().transform((v) => v || null),
      ...orderDiscountFieldsSchema,
    })
      .refine(isValidOrderDiscountPercent, ORDER_DISCOUNT_PERCENT_REFINE_PARAMS)
      .refine((v) => v.paymentTerms !== "CUSTOM" || v.dueDate, {
        message: "Choose the date on which payment is due",
        path: ["dueDate"],
      });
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
        body: JSON.stringify({
          ...parsed.data,
          dueDate: dueDateForTerms(parsed.data.paymentTerms, parsed.data.dueDate),
          ...(isWalkInOrder ? { paymentTerms: null, dueDate: null } : {}),
          ...(party.walkIn ? { ...guestFields(party), saveAsCustomer: party.saveAsCompany } : {}),
        }),
      });
      setShowCreate(false);
      setNavigatingToOrder(true);
      toast.success("Sales order created", { description: created.reference });
      router.push(`/sales/${created.id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create sales order");
      toastApiError(err, "Failed to create sales order");
    } finally {
      setCreatingOrder(false);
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
            <div className="flex flex-wrap items-center gap-1.5 font-medium">
              {customerLabel(row.original)}
              <WalkInBadge order={row.original} />
            </div>
            {row.original.customerReference && (
              <div className="text-xs text-muted-foreground font-mono">Ref: {row.original.customerReference}</div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => (
          <TruncatedText
            text={row.original.description}
            label="Description"
            maxWidthClass="max-w-xs"
            className="text-sm text-muted-foreground"
          />
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <OrderStatusBadge
            status={row.original.status}
            label={getSalesOrderStatusLabel(row.original.status, me?.businessVertical)}
          />,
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
        meta: { align: "right" },
        header: () => <div className="text-right">Order Total / Due</div>,
        cell: ({ row }) => (
          <OrderAmountCell
            totalAmount={row.original.totalAmount}
            currency={row.original.currency}
            balanceDue={row.original.balanceDue}
            status={row.original.status}
            totalDiscountAmount={row.original.totalDiscountAmount}
          />
        ),
      },
      {
        accessorKey: "dueDate",
        header: "Due Date",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className={row.original.overdue ? "text-[var(--status-danger-fg)] font-medium" : "text-muted-foreground"}>
              {dueLabel(row.original) ?? "—"}
            </div>
            <div className="text-[10px] text-muted-foreground">{termsLabel(row.original.paymentTerms)}</div>
          </div>
        ),
      },
    ],
    []
  );

  const items = soPage?.content ?? [];

  return (
    <FeatureGate feature="SALES" fallback="not-in-plan">
      {(creatingOrder || navigatingToOrder) && (
        <LoadingScreen
          overlay
          title="Creating Sales Order"
          description="Preparing order workspace…"
        />
      )}
      <div className="flex flex-col gap-6 lg:h-full lg:min-h-0">
        <ListToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search SO reference, customer PO, or walk-in name..."
          hideActionsOnMobile
          filters={
            <div className="flex flex-wrap gap-2">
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
                  <SelectItem value="SHIPPED">SHIPPED</SelectItem>
                  <SelectItem value="CANCELLED">CANCELLED</SelectItem>
                </SelectContent>
              </Select>
              <PaymentFilterSelect
                value={paymentFilter}
                onChange={(val) => {
                  setFilters({ payment: val });
                }}
              />
            </div>
          }
          primaryAction={
            hasPermission("ORDER:CREATE")
              ? {
                  label: "New Sales Order",
                  onClick: openCreateModal,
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
              { label: "Total", value: soPage?.totalElements ?? 0 },
              { label: "Pending", value: items.filter((s) => s.status === "PENDING").length },
              { label: "Shipped", value: items.filter((s) => s.status === "SHIPPED").length },
            ]}
            columns={columns}
            data={items}
            isLoading={loading}
            emptyTitle="No sales orders found"
            emptyDescription="Create a sales order for a customer company."
            emptyAction={
              hasPermission("ORDER:CREATE") ? (
                <Button type="button" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" />
                  <span>New Sales Order</span>
                </Button>
              ) : undefined
            }
            pageIndex={pageIndex}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            totalCount={soPage?.totalElements ?? items.length}
            onPageChange={setPageIndex}
            sorting={sorting}
            onSortingChange={setSorting}
            renderMobileCard={(so) => (
              <Link href={`/sales/${so.id}`} className="block space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-primary">
                      {so.reference}
                    </span>
                    <div className="flex items-center gap-1.5 text-[14px] font-semibold">
                      <span className="truncate">{customerLabel(so)}</span>
                      <WalkInBadge order={so} />
                    </div>
                  </div>
                  <OrderStatusBadge
                    status={so.status}
                    label={getSalesOrderStatusLabel(so.status, me?.businessVertical)}
                  />
                </div>
                {so.description && (
                  <div className="truncate text-[12px] text-muted-foreground">{so.description}</div>
                )}
                <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                  <span className="font-mono font-semibold text-foreground">
                    {formatMoney(so.totalAmount ?? 0)} {so.currency}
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
          submitDisabled={
            party.walkIn
              ? !party.guestName.trim()
              : !form.customerId || Boolean(selectedCustomerSummary?.creditHold)
          }
          submitLabel={creatingOrder ? "Creating…" : "Create Order"}
          onSubmit={handleCreate}
        >
          <WalkInPartyFields
            party="customer"
            value={party}
            onChange={(next) => {
              // The terms and notices of a selected customer do not apply to a guest.
              if (next.walkIn !== party.walkIn) selectCustomer("");
              setParty(next);
            }}
          >
            <FormField label="Customer" required>
              <AsyncCombobox
                title="Select Customer"
                value={form.customerId}
                fetchOptions={fetchCustomers}
                resolveSelected={resolveCompanyOption}
                onValueChange={selectCustomer}
                placeholder="Select customer…"
                searchPlaceholder="Search customers…"
              />
            </FormField>
            {selectedCustomerSummary && (selectedCustomerSummary.creditHold || selectedCustomerSummary.overdueOrderCount > 0) && (
              <Alert variant={selectedCustomerSummary.creditHold ? "destructive" : "default"}>
                <AlertDescription className="text-xs">
                  {selectedCustomerSummary.creditHold ? (
                    <>
                      <strong>Credit Hold Active:</strong> New orders are blocked for this customer.
                      {selectedCustomerSummary.creditHoldReason ? ` (${selectedCustomerSummary.creditHoldReason})` : ""}
                    </>
                  ) : (
                    <>
                      <strong>Overdue Payments:</strong> This customer has{" "}
                      {selectedCustomerSummary.overdueOrderCount} overdue invoice(s) worth{" "}
                      {selectedCustomerSummary.defaultCurrency}{" "}
                      {formatMoney(selectedCustomerSummary.overdueReceivableInCustomerCurrency)}.
                    </>
                  )}
                </AlertDescription>
              </Alert>
            )}
          </WalkInPartyFields>
          {isWalkInOrder ? (
            <p className="text-xs text-muted-foreground">
              A walk-in guest pays in full before the goods or services are handed over.
            </p>
          ) : (
            <PaymentTermsFields
              side="sale"
              customer={selectedCustomerSummary}
              terms={form.paymentTerms}
              dueDate={form.dueDate}
              onTermsChange={(paymentTerms) => {
                termsSetForCustomer.current = form.customerId;
                setForm((prev) => ({ ...prev, paymentTerms }));
              }}
              onDueDateChange={(dueDate) => setForm((prev) => ({ ...prev, dueDate }))}
            />
          )}
          <FormField label="Customer PO Ref">
            <Input
              value={form.customerReference}
              onChange={(e) => setForm({ ...form, customerReference: e.target.value })}
            />
          </FormField>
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
      </div>
    </FeatureGate>
  );
}

export default function SalesOrdersPage() {
  return (
    <React.Suspense fallback={<LoadingScreen description="Loading sales orders…" />}>
      <SalesOrdersPageContent />
    </React.Suspense>
  );
}
