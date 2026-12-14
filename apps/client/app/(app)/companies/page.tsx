"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  apiFetch,
  CompanyView,
  ExchangeRateView,
  PageResponse,
} from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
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
  isoCurrencySchema,
  optionalPhoneSchema,
  optionalStrictEmailSchema,
  optionalTrimmed,
  positiveQtySchema,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  strictEmailSchema,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TruncatedText,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { CurrencySelect } from "@/components/currency-select";
import { ListToolbar, ListToolbarMenuItem } from "@/components/list-toolbar";
import {
  Coins,
  FileSpreadsheet,
  MoreVertical,
  Plus,
} from "lucide-react";

export default function CompaniesPage() {
  const { me, hasPermission, hasFeature } = useEntitlements();

  const [companiesPage, setCompaniesPage] = useState<PageResponse<CompanyView> | null>(null);
  const [rates, setRates] = useState<ExchangeRateView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterSupplier, setFilterSupplier] = useState<boolean | null>(null);
  const [filterManufacturer, setFilterManufacturer] = useState<boolean | null>(null);
  const [filterCustomer, setFilterCustomer] = useState<boolean | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sorting, setSorting] = useState<SortingState>([]);

  const [showImporter, setShowImporter] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showRatesModal, setShowRatesModal] = useState(false);

  const [companyForm, setCompanyForm] = useState({
    name: "",
    code: "",
    description: "",
    website: "",
    email: "",
    phone: "",
    taxId: "",
    defaultCurrency: "LKR",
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

  const [rateCurrency, setRateCurrency] = useState("EUR");
  const [rateValue, setRateValue] = useState("0.92");
  const [rateError, setRateError] = useState<string | null>(null);
  const [savingRate, setSavingRate] = useState(false);

  const loadRates = useCallback(async () => {
    try {
      const ratesRes = await apiFetch<ExchangeRateView[]>("/api/v1/currencies/rates");
      setRates(ratesRes);
    } catch {
      // ignore rates fetch error
    }
  }, []);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(pageIndex));
      params.set("size", String(pageSize));
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (filterSupplier !== null) params.set("supplier", String(filterSupplier));
      if (filterManufacturer !== null) params.set("manufacturer", String(filterManufacturer));
      if (filterCustomer !== null) params.set("customer", String(filterCustomer));
      if (sorting.length > 0) {
        params.set("sort", `${sorting[0].id},${sorting[0].desc ? "desc" : "asc"}`);
      }

      const res = await apiFetch<PageResponse<CompanyView>>(`/api/v1/companies?${params.toString()}`);
      setCompaniesPage(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load companies");
    } finally {
      setLoading(false);
    }
  }, [pageIndex, pageSize, sorting, searchQuery, filterSupplier, filterManufacturer, filterCustomer]);

  useEffect(() => {
    loadRates();
  }, [loadRates]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  async function handleCreateCompany(e: React.FormEvent) {
    e.preventDefault();
    const schema = z
      .object({
        name: trimmedRequired("Company Name", 200),
        defaultCurrency: isoCurrencySchema,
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
          defaultCurrency: parsed.data.defaultCurrency,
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
        defaultCurrency: "LKR",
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

  async function handleSaveRate(e: React.FormEvent) {
    e.preventDefault();
    const base = me?.baseCurrency ?? "USD";
    const schema = z
      .object({
        targetCurrency: isoCurrencySchema,
        rate: positiveQtySchema("Exchange Rate", { maxDecimals: 6 }),
      })
      .refine((d) => d.targetCurrency !== base, {
        path: ["targetCurrency"],
        message: `Target currency must differ from base currency (${base})`,
      });
    const parsed = validateWithZod(schema, { targetCurrency: rateCurrency, rate: rateValue });
    if (!parsed.ok) {
      setRateError(parsed.firstError);
      return;
    }
    setRateError(null);
    setSavingRate(true);
    try {
      await apiFetch("/api/v1/currencies/rates", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      toast.success("Exchange rate updated", {
        description: `1 ${base} = ${parsed.data.rate} ${parsed.data.targetCurrency}`,
      });
      await loadCompanies();
    } catch (err) {
      setRateError(err instanceof Error ? err.message : "Failed to update exchange rate");
      toastApiError(err, "Failed to update exchange rate");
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
    if (hasFeature("MULTI_CURRENCY") || hasPermission("COMPANY:UPDATE")) {
      items.push({
        key: "exchange-rates",
        label: "Exchange Rates",
        icon: <Coins className="h-4 w-4 text-[var(--brand-primary)]" />,
        onClick: () => setShowRatesModal(true),
      });
    }
    if (hasFeature("IMPORT_EXPORT")) {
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
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPageIndex(0);
        }}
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
            isSelected={(id) =>
              id === "supplier"
                ? filterSupplier === true
                : id === "manufacturer"
                  ? filterManufacturer === true
                  : filterCustomer === true
            }
            onToggle={(id) => {
              if (id === "supplier") setFilterSupplier((v) => (v === true ? null : true));
              else if (id === "manufacturer") setFilterManufacturer((v) => (v === true ? null : true));
              else setFilterCustomer((v) => (v === true ? null : true));
              setPageIndex(0);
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
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPageIndex(0);
          }}
          totalCount={companiesPage?.totalElements}
          onPageChange={setPageIndex}
          sorting={sorting}
          onSortingChange={(next) => {
            setSorting(next);
            setPageIndex(0);
          }}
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
        <div className="grid grid-cols-3 gap-3">
          <FormField
            label="Company Name"
            required
            className="col-span-2"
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
              placeholder="Mouser Electronics"
            />
          </FormField>
          <FormField label="Currency" error={formFieldErrors.defaultCurrency}>
            <CurrencySelect
              value={companyForm.defaultCurrency}
              onValueChange={(val) =>
                setCompanyForm({ ...companyForm, defaultCurrency: val })
              }
            />
          </FormField>
        </div>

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
                <SelectValue placeholder="Default (Due on Receipt)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None (Due on Receipt)</SelectItem>
                <SelectItem value="DUE_ON_RECEIPT">Due on Receipt</SelectItem>
                <SelectItem value="NET_15">Net 15</SelectItem>
                <SelectItem value="NET_30">Net 30</SelectItem>
                <SelectItem value="NET_60">Net 60</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField label={`Credit Limit (${companyForm.defaultCurrency})`}>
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

      {/* Dialog: Exchange Rates */}
      <Dialog open={showRatesModal} onOpenChange={setShowRatesModal}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Exchange Rates (1 USD = X Target)</DialogTitle>
            <DialogDescription>
              Tenant base currency:{" "}
              <strong className="font-mono">{me?.baseCurrency ?? "USD"}</strong>
            </DialogDescription>
          </DialogHeader>

          {rateError && (
            <Alert variant="destructive">
              <AlertDescription>{rateError}</AlertDescription>
            </Alert>
          )}

          <FeatureGate feature="MULTI_CURRENCY">
            <form onSubmit={handleSaveRate} className="flex gap-2">
              <CurrencySelect
                value={rateCurrency}
                onValueChange={setRateCurrency}
                className="w-40"
              />
              <Input
                type="number"
                step="any"
                min="0.000001"
                required
                value={rateValue}
                onChange={(e) => setRateValue(e.target.value)}
                placeholder="0.92"
                className="flex-1 font-mono"
              />
              <Button type="submit" size="sm" disabled={savingRate}>
                {savingRate ? "Updating…" : "Update Rate"}
              </Button>
            </form>
          </FeatureGate>

          <div className="max-h-64 overflow-y-auto rounded-[8px] border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pair</TableHead>
                  <TableHead className="text-right">Rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rates.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono font-medium">
                      1 {r.baseCurrency} → {r.targetCurrency}
                    </TableCell>
                    <TableCell className="text-right font-mono text-primary">
                      {Number(r.rate).toFixed(4)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
