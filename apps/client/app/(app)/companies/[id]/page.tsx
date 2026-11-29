"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AddressView,
  apiFetch,
  CompanyView,
  ContactView,
  ManufacturerPartView,
  PageResponse,
  PartView,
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
  StatusBadge,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { useEntitlements } from "@/lib/entitlements";
import { CurrencySelect } from "@/components/currency-select";
import { SupplierPartsSection } from "@/components/supplier-parts-section";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";

export default function CompanyDetailPage() {
  const params = useParams<{ id: string }>();
  const companyId = params.id;
  const { hasPermission } = useEntitlements();

  const [company, setCompany] = useState<CompanyView | null>(null);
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
    defaultCurrency: "USD",
    supplier: true,
    manufacturer: false,
    customer: false,
    internalCompany: false,
    active: true,
  });
  const [editCompanyError, setEditCompanyError] = useState<string | null>(null);
  const [savingCompany, setSavingCompany] = useState(false);

  const [contactForm, setContactForm] = useState({ name: "", roleTitle: "", email: "", phone: "" });
  const [addrForm, setAddrForm] = useState({ label: "HQ", line1: "", city: "", country: "US" });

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
    country: "US",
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load company details");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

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
      setAddrForm({ label: "Warehouse", line1: "", city: "", country: "US" });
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
      country: ad.country,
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

  return (
    <div className="space-y-6">
      <DetailPageHeader
        backLink={
          <Link
            href="/companies"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Companies</span>
          </Link>
        }
        code={company.code ?? undefined}
        title={company.name}
        badges={
          <>
            {company.supplier && <StatusBadge label="Supplier" tone="primary" />}
            {company.manufacturer && <StatusBadge label="Manufacturer" tone="violet" />}
            {company.customer && <StatusBadge label="Customer" tone="success" />}
            {company.internalCompany && <StatusBadge label="Internal" tone="neutral" />}
            {!company.active && <StatusBadge label="Inactive" tone="neutral" />}
            <span className="rounded border border-border bg-card px-2 py-0.5 font-mono text-[12px]">
              {company.defaultCurrency}
            </span>
          </>
        }
        subtitle={company.description}
        actions={
          hasPermission("COMPANY:UPDATE") ? (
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
                  defaultCurrency: company.defaultCurrency || "USD",
                  supplier: company.supplier,
                  manufacturer: company.manufacturer,
                  customer: company.customer,
                  internalCompany: company.internalCompany,
                  active: company.active,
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
          {hasPermission("COMPANY:UPDATE") && (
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
                {hasPermission("COMPANY:UPDATE") && (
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
          {hasPermission("COMPANY:UPDATE") && (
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
                {hasPermission("COMPANY:UPDATE") && (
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

      {/* Supplied Parts Catalog */}
      {company.supplier && (
        <SupplierPartsSection
          mode="by-company"
          companyId={company.id}
          companyName={company.name}
          defaultCurrency={company.defaultCurrency || "USD"}
          supplierParts={supplierPartsPage?.content ?? []}
          pageIndex={spPageIndex}
          pageSize={20}
          totalCount={supplierPartsPage?.totalElements}
          onPageChange={setSpPageIndex}
          canCreate={hasPermission("COMPANY:CREATE")}
          canUpdate={hasPermission("COMPANY:UPDATE")}
          onChanged={loadSupplierParts}
        />
      )}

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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label="Default Currency">
            <CurrencySelect
              value={editCompanyForm.defaultCurrency}
              onValueChange={(val) =>
                setEditCompanyForm({ ...editCompanyForm, defaultCurrency: val })
              }
            />
          </FormField>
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
    </div>
  );
}
