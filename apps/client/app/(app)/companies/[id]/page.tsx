"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AddressView,
  apiFetch,
  CompanyView,
  ContactView,
  CustomerFinancialSummaryView,
  CustomerPaymentReceiptView,
  ManufacturerPartView,
  PageResponse,
  PartView,
  SupplierFinancialSummaryView,
  SupplierPartView,
} from "@ims/api-client";
import {
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  DetailPageHeader,
  ErrorState,
  FormField,
  FormModal,
  getApiFieldErrors,
  httpUrlSchema,
  Input,
  isoCurrencySchema,
  optionalPhoneSchema,
  optionalStrictEmailSchema,
  optionalTrimmed,
  PageSkeleton,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { BackToListLink } from "@/components/back-to-list-link";
import { termsLabel } from "@/lib/payment-terms";
import { useEntitlements } from "@/lib/entitlements";
import { useRecordTitle } from "@/lib/record-title";
import { RefundCreditDialog } from "@/components/finance/refund-credit-dialog";
import { VoidPaymentDialog, type VoidTarget } from "@/components/finance/void-payment-dialog";
import { CustomerStatementDialog } from "@/components/customer-statement-dialog";
import { ReceiveCustomerPaymentDialog } from "@/components/receive-customer-payment-dialog";
import { SupplierPartsSection } from "@/components/supplier-parts-section";
import { CreditCard, FileText, Pencil, Trash2 } from "lucide-react";

export default function CompanyDetailPage() {
  const params = useParams<{ id: string }>();
  const companyId = params.id;
  const { me, hasPermission, hasFeature } = useEntitlements();
  // The plan can load after the page, and the financial section then has to load too.
  const hasSales = hasFeature("SALES");
  const hasPurchasing = hasFeature("PURCHASING");
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);
  const [refundReceipt, setRefundReceipt] = useState<CustomerPaymentReceiptView | null>(null);

  const [company, setCompany] = useState<CompanyView | null>(null);
  useRecordTitle(company?.name);
  const [customerSummary, setCustomerSummary] = useState<CustomerFinancialSummaryView | null>(null);
  const [supplierSummary, setSupplierSummary] = useState<SupplierFinancialSummaryView | null>(null);
  const [customerReceipts, setCustomerReceipts] = useState<CustomerPaymentReceiptView[]>([]);
  const [showReceivePayment, setShowReceivePayment] = useState(false);
  const [showStatement, setShowStatement] = useState(false);
  const [contacts, setContacts] = useState<ContactView[]>([]);
  const [addresses, setAddresses] = useState<AddressView[]>([]);
  const [supplierPartsPage, setSupplierPartsPage] = useState<PageResponse<SupplierPartView> | null>(null);
  const [spPageIndex, setSpPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showEditCompany, setShowEditCompany] = useState(false);
  const [editCompanyForm, setEditCompanyForm] = useState({
    name: "",
    code: "",
    description: "",
    website: "",
    email: "",
    phone: "",
    taxId: "",
    defaultCurrency: "LKR",
    supplier: true,
    manufacturer: false,
    customer: false,
    internalCompany: false,
    active: true,
    defaultPaymentTerms: "",
    creditLimit: "",
    creditHold: false,
    creditHoldReason: "",
  });
  const [editCompanyError, setEditCompanyError] = useState<string | null>(null);
  const [savingCompany, setSavingCompany] = useState(false);

  const [contactForm, setContactForm] = useState({ name: "", roleTitle: "", email: "", phone: "" });
  const [addrForm, setAddrForm] = useState({ label: "HQ", line1: "", city: "", country: "SL" });

  const [editingContact, setEditingContact] = useState<ContactView | null>(null);
  const [editContactForm, setEditContactForm] = useState({
    name: "",
    roleTitle: "",
    email: "",
    phone: "",
    primaryContact: false,
  });

  const [editingAddress, setEditingAddress] = useState<AddressView | null>(null);
  const [editAddrForm, setEditAddrForm] = useState({
    label: "",
    line1: "",
    line2: "",
    city: "",
    stateRegion: "",
    postalCode: "",
    country: "SL",
    primaryShipping: false,
    primaryBilling: false,
  });

  const [deleteTarget, setDeleteTarget] = useState<{
    type: "contact" | "address";
    id: string;
    label: string;
  } | null>(null);

  const loadSupplierParts = useCallback(async () => {
    try {
      const sps = await apiFetch<PageResponse<SupplierPartView>>(
        `/api/v1/companies/${companyId}/supplier-parts?page=${spPageIndex}&size=20`
      );
      setSupplierPartsPage(sps);
    } catch {
      // ignore if not supplier
    }
  }, [companyId, spPageIndex]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, cts, addrs] = await Promise.all([
        apiFetch<CompanyView>(`/api/v1/companies/${companyId}`),
        apiFetch<ContactView[]>(`/api/v1/companies/${companyId}/contacts`),
        apiFetch<AddressView[]>(`/api/v1/companies/${companyId}/addresses`),
      ]);
      setCompany(c);
      setContacts(cts);
      setAddresses(addrs);
      if (c.customer && hasSales) {
        Promise.all([
          apiFetch<CustomerFinancialSummaryView>(`/api/v1/sales-orders/customer-summary/${companyId}`).catch(() => null),
          apiFetch<PageResponse<CustomerPaymentReceiptView>>(`/api/v1/sales-orders/customer-receipts?customerId=${companyId}`)
            .then((page) => page.content)
            .catch(() => []),
        ])
          .then(([cs, rcpts]) => {
            setCustomerSummary(cs);
            setCustomerReceipts(rcpts);
          })
          .catch(() => {
            setCustomerSummary(null);
            setCustomerReceipts([]);
          });
      } else {
        setCustomerSummary(null);
        setCustomerReceipts([]);
      }
      if (c.supplier && hasPurchasing) {
        apiFetch<SupplierFinancialSummaryView>(`/api/v1/purchase-orders/supplier-summary/${companyId}`)
          .then(setSupplierSummary)
          .catch(() => setSupplierSummary(null));
      } else {
        setSupplierSummary(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load company details");
    } finally {
      setLoading(false);
    }
  }, [companyId, hasSales, hasPurchasing]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (company?.supplier) {
      loadSupplierParts();
    }
  }, [company?.supplier, loadSupplierParts]);

  async function handleUpdateCompany(e: React.FormEvent) {
    e.preventDefault();
    if (!company) return;
    const schema = z
      .object({
        name: trimmedRequired("Company Name", 200),
        code: optionalTrimmed(64),
        description: optionalTrimmed(500),
        website: httpUrlSchema({ max: 300 }),
        email: optionalStrictEmailSchema,
        phone: optionalPhoneSchema,
        taxId: optionalTrimmed(100),
        defaultCurrency: isoCurrencySchema,
      })
      .refine(
        () =>
          editCompanyForm.supplier ||
          editCompanyForm.manufacturer ||
          editCompanyForm.customer ||
          editCompanyForm.internalCompany,
        {
          path: ["_form"],
          message: "Select at least one company role",
        }
      );
    const parsed = validateWithZod(schema, editCompanyForm);
    if (!parsed.ok) {
      setEditCompanyError(parsed.firstError);
      return;
    }

    setEditCompanyError(null);
    setSavingCompany(true);
    try {
      const updated = await apiFetch<CompanyView>(`/api/v1/companies/${company.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ...parsed.data,
          supplier: editCompanyForm.supplier,
          manufacturer: editCompanyForm.manufacturer,
          customer: editCompanyForm.customer,
          internalCompany: editCompanyForm.internalCompany,
          active: editCompanyForm.active,
          defaultPaymentTerms: editCompanyForm.defaultPaymentTerms || "",
          creditLimit: editCompanyForm.creditLimit.trim() !== "" ? Number(editCompanyForm.creditLimit) : null,
          creditHold: editCompanyForm.creditHold,
          creditHoldReason: editCompanyForm.creditHoldReason.trim() || null,
        }),
      });
      setCompany(updated);
      setShowEditCompany(false);
      toast.success("Company updated", { description: updated.name });
      await loadAll();
    } catch (err) {
      setEditCompanyError(err instanceof Error ? err.message : "Failed to update company");
      toastApiError(err, "Failed to update company");
    } finally {
      setSavingCompany(false);
    }
  }

  async function handleAddContact(e: React.FormEvent) {
    e.preventDefault();
    const schema = z.object({
      name: trimmedRequired("Contact Name", 150),
      roleTitle: optionalTrimmed(120),
      email: optionalStrictEmailSchema,
      phone: optionalPhoneSchema,
    });
    const parsed = validateWithZod(schema, contactForm);
    if (!parsed.ok) {
      toast.error("Invalid contact", { description: parsed.firstError });
      return;
    }
    try {
      await apiFetch(`/api/v1/companies/${companyId}/contacts`, {
        method: "POST",
        body: JSON.stringify({ ...parsed.data, primaryContact: contacts.length === 0 }),
      });
      toast.success("Contact added", { description: parsed.data.name });
      setContactForm({ name: "", roleTitle: "", email: "", phone: "" });
      await loadAll();
    } catch (err) {
      toastApiError(err, "Failed to add contact");
    }
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    const schema = z.object({
      label: trimmedRequired("Label", 100),
      line1: trimmedRequired("Street Address", 250),
      city: optionalTrimmed(120),
      country: trimmedRequired("Country", 80),
    });
    const parsed = validateWithZod(schema, addrForm);
    if (!parsed.ok) {
      toast.error("Invalid address", { description: parsed.firstError });
      return;
    }
    try {
      await apiFetch(`/api/v1/companies/${companyId}/addresses`, {
        method: "POST",
        body: JSON.stringify({ ...parsed.data, primaryShipping: addresses.length === 0 }),
      });
      toast.success("Address added", { description: parsed.data.label });
      setAddrForm({ label: "Warehouse", line1: "", city: "", country: "SL" });
      await loadAll();
    } catch (err) {
      toastApiError(err, "Failed to add address");
    }
  }

  function openEditContact(ct: ContactView) {
    setEditingContact(ct);
    setEditContactForm({
      name: ct.name,
      roleTitle: ct.roleTitle ?? "",
      email: ct.email ?? "",
      phone: ct.phone ?? "",
      primaryContact: ct.primaryContact,
    });
  }

  async function handleUpdateContact(e: React.FormEvent) {
    e.preventDefault();
    if (!editingContact) return;
    try {
      await apiFetch(`/api/v1/companies/${companyId}/contacts/${editingContact.id}`, {
        method: "PUT",
        body: JSON.stringify(editContactForm),
      });
      toast.success("Contact updated", { description: editContactForm.name });
      setEditingContact(null);
      await loadAll();
    } catch (err) {
      toastApiError(err, "Failed to update contact");
    }
  }

  function openEditAddress(ad: AddressView) {
    setEditingAddress(ad);
    setEditAddrForm({
      label: ad.label,
      line1: ad.line1,
      line2: ad.line2 ?? "",
      city: ad.city ?? "",
      stateRegion: ad.stateRegion ?? "",
      postalCode: ad.postalCode ?? "",
      country: ad.country || "SL",
      primaryShipping: ad.primaryShipping,
      primaryBilling: ad.primaryBilling,
    });
  }

  async function handleUpdateAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAddress) return;
    try {
      await apiFetch(`/api/v1/companies/${companyId}/addresses/${editingAddress.id}`, {
        method: "PUT",
        body: JSON.stringify(editAddrForm),
      });
      toast.success("Address updated", { description: editAddrForm.label });
      setEditingAddress(null);
      await loadAll();
    } catch (err) {
      toastApiError(err, "Failed to update address");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const segment = deleteTarget.type === "contact" ? "contacts" : "addresses";
    try {
      await apiFetch(`/api/v1/companies/${companyId}/${segment}/${deleteTarget.id}`, {
        method: "DELETE",
      });
      toast.success(
        deleteTarget.type === "contact" ? "Contact deleted" : "Address deleted",
        { description: deleteTarget.label }
      );
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      toastApiError(
        err,
        deleteTarget.type === "contact" ? "Failed to delete contact" : "Failed to delete address"
      );
    }
  }

  if (loading) {
    return <PageSkeleton variant="detail" />;
  }
  if (error || !company) {
    return <ErrorState message={error ?? "Company not found"} onRetry={loadAll} />;
  }

  // The shared walk-in record holds the orders of unrelated people, so it has no profile to maintain.
  const canEdit = hasPermission("COMPANY:UPDATE") && !company.walkIn;

  return (
    <div className="space-y-6">
      <DetailPageHeader
        backLink={<BackToListLink href="/companies">Back to Companies</BackToListLink>}
        code={company.code ?? undefined}
        title={company.name}
        badges={
          <>
            {company.supplier && <StatusBadge label="Supplier" tone="primary" />}
            {company.manufacturer && <StatusBadge label="Manufacturer" tone="violet" />}
            {company.customer && <StatusBadge label="Customer" tone="success" />}
            {company.internalCompany && <StatusBadge label="Internal" tone="neutral" />}
            {company.walkIn && <StatusBadge label="System" tone="neutral" />}
            {!company.active && <StatusBadge label="Inactive" tone="neutral" />}
            <span className="rounded border border-border bg-card px-2 py-0.5 font-mono text-[12px]">
              {company.defaultCurrency}
            </span>
          </>
        }
        subtitle={company.description}
        actions={
          canEdit ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setEditCompanyForm({
                  name: company.name,
                  code: company.code ?? "",
                  description: company.description ?? "",
                  website: company.website ?? "",
                  email: company.email ?? "",
                  phone: company.phone ?? "",
                  taxId: company.taxId ?? "",
                  defaultCurrency: company.defaultCurrency || "LKR",
                  supplier: company.supplier,
                  manufacturer: company.manufacturer,
                  customer: company.customer,
                  internalCompany: company.internalCompany,
                  active: company.active,
                  defaultPaymentTerms: company.defaultPaymentTerms ?? "",
                  creditLimit: company.creditLimit != null ? String(company.creditLimit) : "",
                  creditHold: company.creditHold,
                  creditHoldReason: company.creditHoldReason ?? "",
                });
                setEditCompanyError(null);
                setShowEditCompany(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit Company</span>
            </Button>
          ) : undefined
        }
      />

      {/* Contacts & Addresses */}
      <div className="space-y-6">
        <Card>
          <h2 className="text-[15px] font-semibold text-foreground">Contacts ({contacts.length})</h2>
          {canEdit && (
            <form onSubmit={handleAddContact} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto]">
              <Input
                type="text"
                maxLength={150}
                required
                value={contactForm.name}
                onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                placeholder="Contact Name"
              />
              <Input
                type="email"
                maxLength={255}
                value={contactForm.email}
                onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                placeholder="Email"
              />
              <Input
                type="tel"
                maxLength={80}
                value={contactForm.phone}
                onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                placeholder="Phone"
              />
              <Input
                type="text"
                maxLength={120}
                value={contactForm.roleTitle}
                onChange={(e) => setContactForm({ ...contactForm, roleTitle: e.target.value })}
                placeholder="Role / Title"
              />
              <Button type="submit">+ Add Contact</Button>
            </form>
          )}
          <div className="mt-3 divide-y divide-border text-[13px]">
            {contacts.map((ct) => (
              <div key={ct.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-foreground">{ct.name}</span>
                    {ct.primaryContact && <StatusBadge label="Primary" tone="primary" showDot={false} />}
                  </div>
                  <div className="truncate text-[12px] text-muted-foreground">
                    {ct.roleTitle || "Contact"} · {ct.email || "—"}
                    {ct.phone ? ` · ${ct.phone}` : ""}
                  </div>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit ${ct.name}`}
                      onClick={() => openEditContact(ct)}
                    >
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${ct.name}`}
                      onClick={() =>
                        setDeleteTarget({ type: "contact", id: ct.id, label: ct.name })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-[15px] font-semibold text-foreground">Addresses ({addresses.length})</h2>
          {canEdit && (
            <form onSubmit={handleAddAddress} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
              <Input
                type="text"
                required
                value={addrForm.label}
                onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                placeholder="Label (HQ / Warehouse)"
              />
              <Input
                type="text"
                required
                value={addrForm.line1}
                onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
                placeholder="Street Address"
              />
              <Input
                type="text"
                value={addrForm.city}
                onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                placeholder="City"
              />
              <Button type="submit">+ Add Address</Button>
            </form>
          )}
          <div className="mt-3 divide-y divide-border text-[13px]">
            {addresses.map((ad) => (
              <div key={ad.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-foreground">{ad.label}</span>
                    {ad.primaryShipping && (
                      <StatusBadge label="Shipping" tone="primary" showDot={false} />
                    )}
                    {ad.primaryBilling && (
                      <StatusBadge label="Billing" tone="neutral" showDot={false} />
                    )}
                  </div>
                  <div className="truncate text-[12px] text-muted-foreground">
                    {[ad.line1, ad.line2, ad.city, ad.stateRegion, ad.postalCode, ad.country]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit ${ad.label}`}
                      onClick={() => openEditAddress(ad)}
                    >
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${ad.label}`}
                      onClick={() =>
                        setDeleteTarget({ type: "address", id: ad.id, label: ad.label })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Financial & Credit Account Card */}
      {((company.customer && customerSummary) || (company.supplier && supplierSummary)) && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Financial &amp; Credit Account</h2>
              <p className="text-xs text-muted-foreground">
                Default Terms: <strong>{termsLabel(company.defaultPaymentTerms)}</strong>
                {company.creditLimit != null && (
                  <> · Credit Limit: <strong className="font-mono">{company.defaultCurrency} {Number(company.creditLimit).toFixed(2)}</strong></>
                )}
                {company.creditHold && (
                  <StatusBadge label="CREDIT HOLD" tone="danger" showDot={false} className="ml-2" />
                )}
              </p>
            </div>
            {company.customer && !company.walkIn && hasFeature("SALES") && (
              <div className="flex flex-wrap gap-2">
                {hasPermission("ORDER:UPDATE") && (
                  <Button type="button" size="sm" onClick={() => setShowReceivePayment(true)}>
                    <CreditCard className="h-3.5 w-3.5" /> Receive Lump-Sum Payment
                  </Button>
                )}
                <Button type="button" size="sm" variant="outline" onClick={() => setShowStatement(true)}>
                  <FileText className="h-3.5 w-3.5" /> Print Statement
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            {company.customer && customerSummary && (
              <>
                <div className="rounded-md border p-3">
                  <div className="text-muted-foreground">Open Receivable (AR)</div>
                  <div className="font-mono text-sm font-bold">
                    {customerSummary.defaultCurrency} {Number(customerSummary.openReceivableInCustomerCurrency).toFixed(2)}
                  </div>
                </div>
                <div className="rounded-md border p-3">
                  <div className="text-muted-foreground">Overdue AR</div>
                  <div className="font-mono text-sm font-bold text-[var(--status-danger-fg)]">
                    {customerSummary.defaultCurrency} {Number(customerSummary.overdueReceivableInCustomerCurrency).toFixed(2)}
                  </div>
                </div>
                <div className="rounded-md border p-3">
                  <div className="text-muted-foreground">Available Customer Credit</div>
                  <div className="font-mono text-sm font-bold text-[var(--status-success-fg)]">
                    {customerSummary.defaultCurrency} {Number(customerSummary.totalAvailableCreditInCustomerCurrency).toFixed(2)}
                  </div>
                </div>
              </>
            )}
            {company.supplier && supplierSummary && (
              <>
                <div className="rounded-md border p-3">
                  <div className="text-muted-foreground">Open Payable (AP)</div>
                  <div className="font-mono text-sm font-bold">
                    {supplierSummary.defaultCurrency} {Number(supplierSummary.openPayableInSupplierCurrency).toFixed(2)}
                  </div>
                </div>
                <div className="rounded-md border p-3">
                  <div className="text-muted-foreground">Available Supplier Credit Notes</div>
                  <div className="font-mono text-sm font-bold text-[var(--status-success-fg)]">
                    {supplierSummary.defaultCurrency} {Number(supplierSummary.availableCreditNoteInSupplierCurrency).toFixed(2)}
                  </div>
                </div>
              </>
            )}
          </div>

          {company.customer && customerReceipts.length > 0 && (
            <div className="space-y-2 pt-2 border-t">
              <div className="text-xs font-semibold text-muted-foreground uppercase">Recent Customer Receipts</div>
              <div className="divide-y rounded-md border text-xs">
                {customerReceipts.slice(0, 5).map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5">
                    <div>
                      <span className={`font-mono font-semibold ${r.voided ? "line-through text-muted-foreground" : ""}`}>
                        {r.receiptNumber}
                      </span>
                      <span className="ml-2 text-muted-foreground">
                        {r.paymentMethod} · {r.receivedAt.slice(0, 10)}
                        {r.reference ? ` · Ref: ${r.reference}` : ""}
                      </span>
                      {r.voided && <StatusBadge label="VOIDED" tone="danger" showDot={false} className="ml-2" />}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold">
                        {r.currency} {Number(r.amount).toFixed(2)}
                        {Number(r.unappliedAmount) > 0 && !r.voided && (
                          <span className="ml-1.5 text-[var(--status-success-fg)] font-normal">
                            ({Number(r.unappliedAmount).toFixed(2)} unapplied)
                          </span>
                        )}
                      </span>
                      {hasPermission("ORDER:UPDATE") && !r.voided && Number(r.unappliedAmount) > 0 && (
                        <Button type="button" size="xs" variant="ghost" onClick={() => setRefundReceipt(r)}>
                          Pay Back
                        </Button>
                      )}
                      {hasPermission(r.creditNoteOrderId ? "FINANCE:ADMIN" : "ORDER:UPDATE") && !r.voided && (
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() =>
                            setVoidTarget(
                              r.creditNoteOrderId
                                ? {
                                    url: `/api/v1/sales-orders/credit-notes/${r.id}/void`,
                                    title: `Credit Note ${r.receiptNumber}`,
                                    movesMoney: false,
                                  }
                                : {
                                    url: `/api/v1/sales-orders/customer-receipts/${r.id}/void`,
                                    title: `Receipt ${r.receiptNumber}`,
                                    movesMoney: true,
                                  }
                            )
                          }
                        >
                          Void
                        </Button>
                      )}
                    </div>
                    {r.refunds?.map((refund) => (
                      <div key={refund.id} className="flex w-full items-center justify-between gap-2 pl-4 text-muted-foreground">
                        <span className={refund.voided ? "line-through" : ""}>
                          Paid back · {refund.paymentMethod} · {refund.refundedAt.slice(0, 10)}
                        </span>
                        <span className="flex items-center gap-3">
                          <span className={`font-mono ${refund.voided ? "line-through" : ""}`}>
                            {r.currency} {Number(refund.amount).toFixed(2)}
                          </span>
                          {hasPermission("ORDER:UPDATE") && !refund.voided && (
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              aria-label={`Void refund of ${r.receiptNumber}`}
                              onClick={() =>
                                setVoidTarget({
                                  url: `/api/v1/sales-orders/customer-receipts/${r.id}/refunds/${refund.id}/void`,
                                  title: `Refund of ${r.receiptNumber}`,
                                  movesMoney: true,
                                })
                              }
                            >
                              Void
                            </Button>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Supplied Parts Catalog */}
      {company.supplier && (
        <SupplierPartsSection
          mode="by-company"
          companyId={company.id}
          companyName={company.name}
          defaultCurrency={company.defaultCurrency || "LKR"}
          supplierParts={supplierPartsPage?.content ?? []}
          pageIndex={spPageIndex}
          pageSize={20}
          totalCount={supplierPartsPage?.totalElements}
          onPageChange={setSpPageIndex}
          canCreate={hasPermission("COMPANY:CREATE") && !company.walkIn}
          canUpdate={canEdit}
          onChanged={loadSupplierParts}
        />
      )}

      <VoidPaymentDialog target={voidTarget} onClose={() => setVoidTarget(null)} onVoided={loadAll} />
      {refundReceipt && <RefundCreditDialog receipt={refundReceipt} onClose={() => setRefundReceipt(null)} onRefunded={loadAll} />}

      {/* Dialog: Edit Company */}
      <FormModal
        open={showEditCompany}
        onOpenChange={setShowEditCompany}
        title="Edit Company"
        error={editCompanyError}
        busy={savingCompany}
        submitLabel={savingCompany ? "Saving…" : "Save Changes"}
        onSubmit={handleUpdateCompany}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Company Name" required>
            <Input
              type="text"
              required
              value={editCompanyForm.name}
              onChange={(e) => setEditCompanyForm({ ...editCompanyForm, name: e.target.value })}
            />
          </FormField>
          <FormField label="Code">
            <Input
              type="text"
              value={editCompanyForm.code}
              onChange={(e) => setEditCompanyForm({ ...editCompanyForm, code: e.target.value })}
              className="font-mono"
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Default Payment Terms">
            <Select
              value={editCompanyForm.defaultPaymentTerms || "__none__"}
              onValueChange={(val) =>
                setEditCompanyForm({
                  ...editCompanyForm,
                  defaultPaymentTerms: val === "__none__" ? "" : val,
                })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Pay now" />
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
          <FormField label={`Credit Limit (${editCompanyForm.defaultCurrency})`}>
            <Input
              type="number"
              step="0.01"
              min="0"
              placeholder="Unlimited"
              value={editCompanyForm.creditLimit}
              onChange={(e) => setEditCompanyForm({ ...editCompanyForm, creditLimit: e.target.value })}
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Credit Hold">
            <label className="flex items-center gap-2 text-xs pt-2 cursor-pointer">
              <Checkbox
                checked={editCompanyForm.creditHold}
                onCheckedChange={(checked) =>
                  setEditCompanyForm({ ...editCompanyForm, creditHold: Boolean(checked) })
                }
              />
              <span>Place customer on Credit Hold (blocks new orders &amp; shipments)</span>
            </label>
          </FormField>
          {editCompanyForm.creditHold && (
            <FormField label="Credit Hold Reason">
              <Input
                value={editCompanyForm.creditHoldReason}
                onChange={(e) =>
                  setEditCompanyForm({ ...editCompanyForm, creditHoldReason: e.target.value })
                }
                placeholder="e.g. Past due > 60 days"
              />
            </FormField>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Email">
            <Input
              type="email"
              value={editCompanyForm.email}
              onChange={(e) => setEditCompanyForm({ ...editCompanyForm, email: e.target.value })}
            />
          </FormField>
          <FormField label="Phone">
            <Input
              type="text"
              value={editCompanyForm.phone}
              onChange={(e) => setEditCompanyForm({ ...editCompanyForm, phone: e.target.value })}
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Website">
            <Input
              type="text"
              value={editCompanyForm.website}
              onChange={(e) => setEditCompanyForm({ ...editCompanyForm, website: e.target.value })}
            />
          </FormField>
          <FormField label="Tax ID">
            <Input
              type="text"
              value={editCompanyForm.taxId}
              onChange={(e) => setEditCompanyForm({ ...editCompanyForm, taxId: e.target.value })}
            />
          </FormField>
        </div>
        <FormField label="Description">
          <Input
            type="text"
            value={editCompanyForm.description}
            onChange={(e) => setEditCompanyForm({ ...editCompanyForm, description: e.target.value })}
          />
        </FormField>
        <div className="grid grid-cols-2 gap-2 pt-1 text-[12px] sm:grid-cols-3">
          {(
            [
              { key: "supplier", label: "Supplier" },
              { key: "manufacturer", label: "Manufacturer" },
              { key: "customer", label: "Customer" },
              { key: "internalCompany", label: "Internal" },
              { key: "active", label: "Active" },
            ] as const
          ).map((opt) => (
            <label key={opt.key} className="flex items-center gap-2">
              <Checkbox
                checked={editCompanyForm[opt.key]}
                onCheckedChange={(v) =>
                  setEditCompanyForm({ ...editCompanyForm, [opt.key]: Boolean(v) })
                }
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      </FormModal>

      {/* Dialog: Edit Contact */}
      <FormModal
        open={editingContact !== null}
        onOpenChange={(open) => !open && setEditingContact(null)}
        title="Edit Contact"
        maxWidthClass="sm:max-w-md"
        submitLabel="Save Changes"
        onSubmit={handleUpdateContact}
      >
        <FormField label="Name" required>
          <Input
            type="text"
            required
            value={editContactForm.name}
            onChange={(e) => setEditContactForm({ ...editContactForm, name: e.target.value })}
          />
        </FormField>
        <FormField label="Email">
          <Input
            type="email"
            value={editContactForm.email}
            onChange={(e) => setEditContactForm({ ...editContactForm, email: e.target.value })}
          />
        </FormField>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Role / Title">
            <Input
              type="text"
              value={editContactForm.roleTitle}
              onChange={(e) =>
                setEditContactForm({ ...editContactForm, roleTitle: e.target.value })
              }
            />
          </FormField>
          <FormField label="Phone">
            <Input
              type="text"
              value={editContactForm.phone}
              onChange={(e) =>
                setEditContactForm({ ...editContactForm, phone: e.target.value })
              }
            />
          </FormField>
        </div>
        <label className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-border px-3 py-2 text-[12px]">
          <Checkbox
            checked={editContactForm.primaryContact}
            onCheckedChange={(v) =>
              setEditContactForm({ ...editContactForm, primaryContact: Boolean(v) })
            }
          />
          <span>Primary contact</span>
        </label>
      </FormModal>

      {/* Dialog: Edit Address */}
      <FormModal
        open={editingAddress !== null}
        onOpenChange={(open) => !open && setEditingAddress(null)}
        title="Edit Address"
        maxWidthClass="sm:max-w-md"
        submitLabel="Save Changes"
        onSubmit={handleUpdateAddress}
      >
        <FormField label="Label" required>
          <Input
            type="text"
            required
            value={editAddrForm.label}
            onChange={(e) => setEditAddrForm({ ...editAddrForm, label: e.target.value })}
          />
        </FormField>
        <FormField label="Street Address" required>
          <Input
            type="text"
            required
            value={editAddrForm.line1}
            onChange={(e) => setEditAddrForm({ ...editAddrForm, line1: e.target.value })}
          />
        </FormField>
        <FormField label="Address Line 2">
          <Input
            type="text"
            value={editAddrForm.line2}
            onChange={(e) => setEditAddrForm({ ...editAddrForm, line2: e.target.value })}
          />
        </FormField>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="City">
            <Input
              type="text"
              value={editAddrForm.city}
              onChange={(e) => setEditAddrForm({ ...editAddrForm, city: e.target.value })}
            />
          </FormField>
          <FormField label="State / Region">
            <Input
              type="text"
              value={editAddrForm.stateRegion}
              onChange={(e) =>
                setEditAddrForm({ ...editAddrForm, stateRegion: e.target.value })
              }
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Postal Code">
            <Input
              type="text"
              value={editAddrForm.postalCode}
              onChange={(e) =>
                setEditAddrForm({ ...editAddrForm, postalCode: e.target.value })
              }
            />
          </FormField>
          <FormField label="Country">
            <Input
              type="text"
              value={editAddrForm.country}
              onChange={(e) =>
                setEditAddrForm({ ...editAddrForm, country: e.target.value.toUpperCase() })
              }
              className="font-mono"
            />
          </FormField>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-border px-3 py-2 text-[12px]">
            <Checkbox
              checked={editAddrForm.primaryShipping}
              onCheckedChange={(v) =>
                setEditAddrForm({ ...editAddrForm, primaryShipping: Boolean(v) })
              }
            />
            <span>Primary shipping</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-border px-3 py-2 text-[12px]">
            <Checkbox
              checked={editAddrForm.primaryBilling}
              onCheckedChange={(v) =>
                setEditAddrForm({ ...editAddrForm, primaryBilling: Boolean(v) })
              }
            />
            <span>Primary billing</span>
          </label>
        </div>
      </FormModal>

      {/* Confirm Delete Contact / Address */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.type === "contact" ? "contact" : "address"}?`}
        description={
          <>
            This will permanently remove <strong>{deleteTarget?.label}</strong> from this company.
          </>
        }
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
      />
      <ReceiveCustomerPaymentDialog
        open={showReceivePayment}
        onOpenChange={setShowReceivePayment}
        defaultCustomerId={company.id}
        defaultCustomerName={company.name}
        defaultCurrency={company.defaultCurrency}
        onSuccess={() => loadAll()}
      />

      <CustomerStatementDialog
        open={showStatement}
        onOpenChange={setShowStatement}
        customerId={company.id}
        sellerName={me?.tenantName ?? "IMS Store"}
      />
    </div>
  );
}
