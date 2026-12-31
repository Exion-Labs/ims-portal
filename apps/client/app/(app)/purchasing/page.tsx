"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  OrderDiscountType,
  PageResponse,
  PaymentTerms,
  PurchaseOrderView,
  SupplierFinancialSummaryView,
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
  getApiFieldErrors,
  Input,
  optionalTrimmed,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  TruncatedText,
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
import { buildOrderListParams } from "@/lib/order-list-params";
import { oneOf, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { ListToolbar } from "@/components/list-toolbar";
import { OrderAmountCell } from "@/components/order-amount-cell";
import { PaymentFilterSelect } from "@/components/payment-filter-select";
import {
  isValidOrderDiscountPercent,
  ORDER_DISCOUNT_PERCENT_REFINE_PARAMS,
  OrderDiscountFields,
  orderDiscountFieldsSchema,
} from "@/components/order-discount-fields";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { PaymentTermsFields } from "@/components/payment-terms-fields";
import { WalkInBadge, WalkInPartyFields } from "@/components/walk-in-party";
import { guestFields, NO_WALK_IN, supplierLabel } from "@/lib/walk-in";
import { dueDateForTerms } from "@/lib/payment-terms";
import { MoreVertical, Plus, RefreshCw, RotateCcw } from "lucide-react";

function PurchaseOrdersPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { me, hasPermission } = useEntitlements();

  useEffect(() => {
    if (searchParams.get("tab") === "returns") {
      router.replace("/purchasing/returns");
    }
  }, [searchParams, router]);

  const [poPage, setPoPage] = useState<PageResponse<PurchaseOrderView> | null>(null);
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
    path: "/purchasing",
    sortable: ["reference", "supplierName", "status", "paymentStatus", "totalAmount", "targetDate"],
    filters: {
      status: oneOf(["PENDING", "PLACED", "IN_PROGRESS", "COMPLETE", "ON_HOLD", "CANCELLED"]),
      payment: oneOf(["UNPAID", "PARTIALLY_PAID", "PAID", "OVERDUE"]),
    },
    ready: !loading && poPage !== null,
  });
  const statusFilter = filters.status;
  const paymentFilter = filters.payment;
  const startRequest = useLatestRequest();

  const [showCreate, setShowCreate] = useState(false);
  const [currencyOverridden, setCurrencyOverridden] = useState(false);
  const [form, setForm] = useState({
    supplierId: "",
    description: "",
    supplierReference: "",
    currency: me?.baseCurrency ?? "LKR",
    destinationLocationId: "",
    targetDate: "",
    notes: "",
    discountType: "NONE" as OrderDiscountType,
    discountValue: "",
    paymentTerms: "DUE_ON_RECEIPT" as PaymentTerms,
    dueDate: "",
  });
  // Supplier whose terms are already set, by default or by hand. A later reload must not replace them.
  const termsSetForSupplier = useRef<string | null>(null);
  const [party, setParty] = useState(NO_WALK_IN);
  // Saving the seller as a supplier makes this an ordinary order.
  const isWalkInOrder = party.walkIn && !party.saveAsCompany;
  const [formError, setFormError] = useState<string | null>(null);
  const [formFieldErrors, setFormFieldErrors] = useState<Record<string, string>>({});
  const [creatingPo, setCreatingPo] = useState(false);

  const fetchSuppliers = useMemo(() => fetchCompanyOptions({ supplier: true }), []);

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
      const orders = await apiFetch<PageResponse<PurchaseOrderView>>(
        `/api/v1/purchase-orders?${params.toString()}`
      );
      if (!isCurrent() || clampPage(orders.totalElements)) return;
      setPoPage(orders);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to load purchasing data");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [pageIndex, pageSize, sorting, searchQuery, statusFilter, paymentFilter, clampPage, startRequest]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!showCreate || !form.supplierId) return;
    let active = true;
    apiFetch<SupplierFinancialSummaryView>(
      `/api/v1/purchase-orders/supplier-summary/${form.supplierId}`
    )
      .then((summary) => {
        if (!active) return;
        const applyDefaultTerms = termsSetForSupplier.current !== form.supplierId;
        termsSetForSupplier.current = form.supplierId;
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
        // Keep current currency fallback if summary lookup fails.
      });
    return () => {
      active = false;
    };
  }, [showCreate, form.supplierId, currencyOverridden, me?.baseCurrency]);

  function openCreateModal() {
    setFormError(null);
    setFormFieldErrors({});
    setCurrencyOverridden(false);
    termsSetForSupplier.current = null;
    setParty(NO_WALK_IN);
    setForm({
      supplierId: "",
      description: "",
      supplierReference: "",
      currency: me?.baseCurrency ?? "LKR",
      destinationLocationId: "",
      targetDate: "",
      notes: "",
      discountType: "NONE",
      discountValue: "",
      paymentTerms: "DUE_ON_RECEIPT",
      dueDate: "",
    });
    setShowCreate(true);
  }

  async function handleCreatePo(e: React.FormEvent) {
    e.preventDefault();
    const today = todayIsoDate();
    const schema = z.object({
      supplierId: party.walkIn ? z.string().transform(() => null) : z.string().min(1, "Supplier is required"),
      description: optionalTrimmed(500),
      supplierReference: optionalTrimmed(120),
      currency: z.string().transform((v) => v || null),
      destinationLocationId: z.string().transform((v) => v || null),
      targetDate: z
        .string()
        .refine((v) => v === "" || v >= today, "Target date cannot be in the past")
        .transform((v) => v || null),
      notes: optionalTrimmed(2000),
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
        body: JSON.stringify({
          ...parsed.data,
          dueDate: dueDateForTerms(parsed.data.paymentTerms, parsed.data.dueDate),
          ...(isWalkInOrder ? { paymentTerms: null, dueDate: null } : {}),
          ...(party.walkIn ? { ...guestFields(party), saveAsSupplier: party.saveAsCompany } : {}),
        }),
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
          <div className="flex items-center gap-1.5">
            <TruncatedText
              text={supplierLabel(row.original)}
              label="Supplier"
              maxWidthClass="max-w-xs"
              className="font-medium text-[var(--text-primary)]"
            />
            <WalkInBadge order={row.original} />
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
        meta: { align: "right" },
        header: () => <div className="text-right">Order Total</div>,
        cell: ({ row }) => (
          <OrderAmountCell
            totalAmount={row.original.totalAmount}
            currency={row.original.currency}
            balanceDue={row.original.balanceDue}
            status={row.original.status}
            totalDiscountAmount={row.original.totalDiscountAmount}
            tenantBaseCurrency={row.original.tenantBaseCurrency}
            totalAmountInBase={row.original.totalAmountInBase}
            className="text-[12px]"
          />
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
          searchPlaceholder="Search PO reference, description, vendor reference, or walk-in name…"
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
                  <SelectItem value="PLACED">PLACED</SelectItem>
                  <SelectItem value="IN_PROGRESS">IN_PROGRESS</SelectItem>
                  <SelectItem value="COMPLETE">COMPLETE</SelectItem>
                  <SelectItem value="ON_HOLD">ON_HOLD</SelectItem>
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
            showRowNumbers
            fillHeight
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
            onPageSizeChange={setPageSize}
            totalCount={poPage?.totalElements}
            onPageChange={setPageIndex}
            sorting={sorting}
            onSortingChange={setSorting}
            renderMobileCard={(po) => (
              <Link href={`/purchasing/${po.id}`} className="block space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-primary">
                      {po.reference}
                    </span>
                    <div className="flex items-center gap-1.5 text-[14px] font-semibold text-foreground">
                      <span className="truncate">{supplierLabel(po)}</span>
                      <WalkInBadge order={po} />
                    </div>
                  </div>
                  <OrderStatusBadge status={po.status} />
                </div>
                <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                  <span>{po.lines.length} line(s){po.targetDate ? ` · Due ${po.targetDate}` : ""}</span>
                  <span className="font-mono font-semibold text-foreground">
                    {formatMoney(po.totalAmount)} {po.currency}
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
          submitDisabled={party.walkIn ? !party.guestName.trim() : !form.supplierId}
          submitLabel={creatingPo ? "Creating…" : "Create PO"}
          onSubmit={handleCreatePo}
        >
          <WalkInPartyFields
            party="supplier"
            value={party}
            onChange={(next) => {
              // The terms of a selected supplier do not apply to a walk-in seller.
              if (next.walkIn !== party.walkIn) {
                termsSetForSupplier.current = null;
                setForm((prev) => ({ ...prev, supplierId: "", paymentTerms: "DUE_ON_RECEIPT", dueDate: "" }));
              }
              setParty(next);
            }}
          >
            <FormField label="Supplier" required error={formFieldErrors.supplierId}>
              <AsyncCombobox
                title="Select Supplier"
                value={form.supplierId}
                fetchOptions={fetchSuppliers}
                resolveSelected={resolveCompanyOption}
                onValueChange={(val) => {
                  if (val !== form.supplierId) {
                    termsSetForSupplier.current = null;
                    setForm({ ...form, supplierId: val, paymentTerms: "DUE_ON_RECEIPT", dueDate: "" });
                  }
                }}
                placeholder="Select supplier…"
                searchPlaceholder="Search suppliers…"
              />
            </FormField>
          </WalkInPartyFields>

          {isWalkInOrder ? (
            <p className="text-xs text-muted-foreground">
              A walk-in seller is paid in full before the items are received.
            </p>
          ) : (
            <PaymentTermsFields
              side="purchase"
              terms={form.paymentTerms}
              dueDate={form.dueDate}
              onTermsChange={(paymentTerms) => {
                termsSetForSupplier.current = form.supplierId;
                setForm((prev) => ({ ...prev, paymentTerms }));
              }}
              onDueDateChange={(dueDate) => setForm((prev) => ({ ...prev, dueDate }))}
            />
          )}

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
