"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  CompanyView,
  ExchangeRateView,
  PageResponse,
} from "@ims/api-client";
import {
  Button,
  Checkbox,
  DataTable,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ErrorState,
  FilterChipGroup,
  FormField,
  FormModal,
  getApiFieldErrors,
  ImportWizard,
  Input,
  optionalPhoneSchema,
  optionalStrictEmailSchema,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  TruncatedText,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { oneOf, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { useEntitlements } from "@/lib/entitlements";
import { ListToolbar, ListToolbarMenuItem } from "@/components/list-toolbar";
import {
  FileSpreadsheet,
  MoreVertical,
  Plus,
} from "lucide-react";

type CompanyRole = "supplier" | "manufacturer" | "customer";

function CompaniesPageContent() {
  const { me, hasPermission, hasFeature } = useEntitlements();
  const baseCurrency = me?.baseCurrency ?? "LKR";

  const [companiesPage, setCompaniesPage] = useState<PageResponse<CompanyView> | null>(null);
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
    path: "/companies",
    sortable: ["name", "defaultCurrency", "email"],
    filters: {
      supplier: oneOf(["true"]),
      manufacturer: oneOf(["true"]),
      customer: oneOf(["true"]),
    },
    ready: !loading && companiesPage !== null,
  });
  const startRequest = useLatestRequest();

  const [showImporter, setShowImporter] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [companyForm, setCompanyForm] = useState({
    name: "",
    code: "",
    description: "",
    website: "",
    email: "",
    phone: "",
    taxId: "",
    supplier: false,
    manufacturer: false,
    customer: true,
    defaultPaymentTerms: "",
    creditLimit: "",
    creditHold: false,
    creditHoldReason: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [formFieldErrors, setFormFieldErrors] = useState<Record<string, string>>({});
  const [creatingCompany, setCreatingCompany] = useState(false);

  const loadCompanies = useCallback(async () => {
    const isCurrent = startRequest();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(pageIndex));
      params.set("size", String(pageSize));
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (filters.supplier) params.set("supplier", filters.supplier);
      if (filters.manufacturer) params.set("manufacturer", filters.manufacturer);
      if (filters.customer) params.set("customer", filters.customer);
      if (sorting.length > 0) {
        params.set("sort", `${sorting[0].id},${sorting[0].desc ? "desc" : "asc"}`);
      }

      const res = await apiFetch<PageResponse<CompanyView>>(`/api/v1/companies?${params.toString()}`);
      if (!isCurrent() || clampPage(res.totalElements)) return;
      setCompaniesPage(res);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to load companies");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [pageIndex, pageSize, sorting, searchQuery, filters.supplier, filters.manufacturer, filters.customer, clampPage, startRequest]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  async function handleCreateCompany(e: React.FormEvent) {
    e.preventDefault();
    const schema = z
      .object({
        name: trimmedRequired("Company Name", 200),
        email: optionalStrictEmailSchema,
        phone: optionalPhoneSchema,
        supplier: z.boolean(),
        manufacturer: z.boolean(),
        customer: z.boolean(),
      })
      .refine((d) => d.supplier || d.manufacturer || d.customer, {
        path: ["_form"],
        message: "Select at least one company role (Supplier, Manufacturer, or Customer)",
      });
    const parsed = validateWithZod(schema, companyForm);
    if (!parsed.ok) {
      setFormFieldErrors(parsed.fieldErrors);
      setFormError(parsed.firstError);
      return;
    }

    setFormError(null);
    setFormFieldErrors({});
    setCreatingCompany(true);
    try {
      await apiFetch<CompanyView>("/api/v1/companies", {
        method: "POST",
        body: JSON.stringify({
          name: parsed.data.name,
          code: null,
          description: null,
          website: null,
          email: parsed.data.email,
          phone: parsed.data.phone,
          taxId: null,
          defaultCurrency: baseCurrency,
          supplier: parsed.data.supplier,
          manufacturer: parsed.data.manufacturer,
          customer: parsed.data.customer,
          defaultPaymentTerms: companyForm.defaultPaymentTerms || null,
          creditLimit: companyForm.creditLimit.trim() !== "" ? Number(companyForm.creditLimit) : null,
          creditHold: companyForm.creditHold,
          creditHoldReason: companyForm.creditHoldReason.trim() || null,
        }),
      });
      setShowCreateModal(false);
      toast.success("Company created", { description: parsed.data.name });
      setCompanyForm({
        name: "",
        code: "",
        description: "",
        website: "",
        email: "",
        phone: "",
        taxId: "",
        supplier: false,
        manufacturer: false,
        customer: true,
        defaultPaymentTerms: "",
        creditLimit: "",
        creditHold: false,
        creditHoldReason: "",
      });
      await loadCompanies();
    } catch (err) {
      setFormFieldErrors(getApiFieldErrors(err));
      setFormError(err instanceof Error ? err.message : "Failed to create company");
      toastApiError(err, "Failed to create company");
    } finally {
      setCreatingCompany(false);
    }
  }

  const columns = useMemo<ColumnDef<CompanyView, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Company Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Link
              href={`/companies/${row.original.id}`}
              className="max-w-xs truncate text-[13px] font-semibold text-[var(--brand-primary)] hover:underline"
            >
              {row.original.name}
            </Link>
            {row.original.code && (
              <span className="shrink-0 rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                {row.original.code}
              </span>
            )}
          </div>
        ),
      },
      {
        id: "roles",
        header: "Partner Roles",
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="flex flex-nowrap gap-1">
              {c.supplier && <StatusBadge label="Supplier" tone="primary" showDot={false} />}
              {c.manufacturer && (
                <StatusBadge label="Manufacturer" tone="violet" showDot={false} />
              )}
              {c.customer && <StatusBadge label="Customer" tone="success" showDot={false} />}
              {c.internalCompany && (
                <StatusBadge label="Internal" tone="neutral" showDot={false} />
              )}
              {c.walkIn && <StatusBadge label="System" tone="neutral" showDot={false} />}
            </div>
          );
        },
      },
      {
        accessorKey: "defaultCurrency",
        header: "Default Currency",
        cell: ({ row }) => (
          <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[12px] font-medium text-[var(--text-primary)]">
            {row.original.defaultCurrency}
          </span>
        ),
      },
      {
        accessorKey: "email",
        header: "Contact",
        cell: ({ row }) => (
          <TruncatedText
            text={
              row.original.email?.trim() ||
              row.original.phone?.trim() ||
              row.original.website?.trim()
            }
            label="Contact"
            maxWidthClass="max-w-xs"
            className="text-[12px] text-[var(--text-secondary)]"
          />
        ),
      },
    ],
    []
  );

  const companyMenuItems = useMemo<ListToolbarMenuItem[]>(() => {
    const items: ListToolbarMenuItem[] = [];
    if (hasFeature("IMPORT_EXPORT") && hasPermission("COMPANY:CREATE") && hasPermission("COMPANY:UPDATE")) {
      items.push({
        key: "import",
        label: showImporter ? "Hide Importer" : "Import Supplier SKUs",
        icon: <FileSpreadsheet className="h-4 w-4 text-[var(--brand-primary)]" />,
        onClick: () => setShowImporter((v) => !v),
      });
    }
    return items;
  }, [hasFeature, hasPermission, showImporter]);

  return (
    <div className="flex flex-col gap-6 lg:h-full lg:min-h-0">
      <Dialog open={showImporter} onOpenChange={setShowImporter}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Import Supplier SKUs (CSV / XLSX)</DialogTitle>
          </DialogHeader>
          <ImportWizard
            targetType="SUPPLIER_PART"
            targetFields={[
              { key: "ipn", label: "Internal Part IPN", required: true },
              { key: "supplierName", label: "Supplier Company Name", required: true },
              { key: "sku", label: "Supplier SKU", required: true },
              { key: "packQuantity", label: "Pack Quantity", required: false },
              { key: "unitPrice", label: "Pack Price", required: false },
              { key: "currency", label: "Currency (USD, EUR, JPY)", required: false },
            ]}
          />
        </DialogContent>
      </Dialog>

      {/* Filter Bar */}
      <ListToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search company name or code…"
        hideActionsOnMobile
        mobileTopAction={
          companyMenuItems.length > 0 ? (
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
              <DropdownMenuContent align="end" className="w-52">
                {companyMenuItems.map((item) => (
                  <DropdownMenuItem
                    key={item.key}
                    disabled={item.disabled}
                    onSelect={() => item.onClick?.()}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : undefined
        }
        filters={
          <FilterChipGroup
            options={[
              { id: "supplier", label: "Suppliers" },
              { id: "manufacturer", label: "Manufacturers" },
              { id: "customer", label: "Customers" },
            ]}
            isSelected={(id) => filters[id as CompanyRole] === "true"}
            onToggle={(id) => {
              const role = id as CompanyRole;
              setFilters({ [role]: filters[role] ? "" : "true" });
            }}
          />
        }
        menuItems={companyMenuItems}
        primaryAction={
          hasPermission("COMPANY:CREATE")
            ? {
                label: "New Company",
                onClick: () => setShowCreateModal(true),
              }
            : undefined
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={loadCompanies} />
      ) : (
        <DataTable
          showRowNumbers
          fillHeight
          columns={columns}
          data={companiesPage?.content ?? []}
          isLoading={loading}
          emptyTitle="No companies registered yet"
          emptyDescription="Add suppliers, component manufacturers, and customers to build your sourcing and sales directory."
          emptyAction={
            hasPermission("COMPANY:CREATE") ? (
              <Button type="button" onClick={() => setShowCreateModal(true)}>
                <Plus className="h-4 w-4" />
                <span>Create Company</span>
              </Button>
            ) : undefined
          }
          pageIndex={pageIndex}
          pageSize={pageSize}
          onPageSizeChange={setPageSize}
          totalCount={companiesPage?.totalElements}
          onPageChange={setPageIndex}
          sorting={sorting}
          onSortingChange={setSorting}
          renderMobileCard={(c) => (
            <Link href={`/companies/${c.id}`} className="block space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold text-[var(--brand-primary)]">
                    {c.name}
                  </div>
                  {c.code && (
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">{c.code}</span>
                  )}
                </div>
                <span className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] font-medium">
                  {c.defaultCurrency}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {c.supplier && <StatusBadge label="Supplier" tone="primary" showDot={false} />}
                {c.manufacturer && (
                  <StatusBadge label="Manufacturer" tone="violet" showDot={false} />
                )}
                {c.customer && <StatusBadge label="Customer" tone="success" showDot={false} />}
                {c.internalCompany && (
                  <StatusBadge label="Internal" tone="neutral" showDot={false} />
                )}
                {c.walkIn && <StatusBadge label="System" tone="neutral" showDot={false} />}
              </div>
              {(c.email || c.phone || c.website) && (
                <div className="truncate text-[12px] text-[var(--text-secondary)]">
                  {c.email || c.phone || c.website}
                </div>
              )}
            </Link>
          )}
        />
      )}

      {/* Dialog: Create Company */}
      <FormModal
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
        title="New Company"
        error={formError}
        busy={creatingCompany}
        submitLabel={creatingCompany ? "Creating…" : "Create Company"}
        onSubmit={handleCreateCompany}
      >
        <FormField
          label="Company Name"
          required
          error={formFieldErrors.name}
        >
          <Input
            type="text"
            maxLength={200}
            required
            value={companyForm.name}
            onChange={(e) => {
              setCompanyForm({ ...companyForm, name: e.target.value });
              setFormFieldErrors((p) => ({ ...p, name: "" }));
            }}
            placeholder="Acme Trading Co."
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Email" error={formFieldErrors.email}>
            <Input
              type="email"
              maxLength={255}
              value={companyForm.email}
              onChange={(e) => {
                setCompanyForm({ ...companyForm, email: e.target.value });
                setFormFieldErrors((p) => ({ ...p, email: "" }));
              }}
            />
          </FormField>
          <FormField label="Phone" error={formFieldErrors.phone}>
            <Input
              type="tel"
              maxLength={80}
              value={companyForm.phone}
              onChange={(e) => {
                setCompanyForm({ ...companyForm, phone: e.target.value });
                setFormFieldErrors((p) => ({ ...p, phone: "" }));
              }}
              placeholder="+94 77 123 4567"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <FormField label="Default Payment Terms">
            <Select
              value={companyForm.defaultPaymentTerms || "__none__"}
              onValueChange={(v) =>
                setCompanyForm({ ...companyForm, defaultPaymentTerms: v === "__none__" ? "" : v })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Default (Pay now)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None (Pay now)</SelectItem>
                <SelectItem value="DUE_ON_RECEIPT">Pay now</SelectItem>
                <SelectItem value="NET_15">On credit, 15 days</SelectItem>
                <SelectItem value="NET_30">On credit, 30 days</SelectItem>
                <SelectItem value="NET_60">On credit, 60 days</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField label={`Credit Limit (${baseCurrency})`}>
            <Input
              type="number"
              step="0.01"
              min="0"
              placeholder="Unlimited"
              value={companyForm.creditLimit}
              onChange={(e) => setCompanyForm({ ...companyForm, creditLimit: e.target.value })}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          {[
            { key: "customer", label: "Customer" },
            { key: "supplier", label: "Supplier" },
            { key: "manufacturer", label: "Manufacturer" },
          ].map((r) => (
            <label
              key={r.key}
              className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-border px-3 py-2 text-[12px]"
            >
              <Checkbox
                checked={Boolean(companyForm[r.key as keyof typeof companyForm])}
                onCheckedChange={(v) =>
                  setCompanyForm({ ...companyForm, [r.key]: Boolean(v) })
                }
              />
              <span>{r.label}</span>
            </label>
          ))}
        </div>
      </FormModal>
    </div>
  );
}

export default function CompaniesPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading companies...</div>}>
      <CompaniesPageContent />
    </React.Suspense>
  );
}
