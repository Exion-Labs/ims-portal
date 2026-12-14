"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  apiFetch,
  CompanyView,
  PartView,
  SupplierPartView,
} from "@ims/api-client";
import {
  AsyncCombobox,
  Button,
  Card,
  CurrencySelect,
  FormField,
  FormModal,
  getApiFieldErrors,
  Input,
  isoCurrencySchema,
  nonNegativeDecimalSchema,
  optionalNonNegativeDecimalSchema,
  positiveQtySchema,
  ResponsiveSubTable,
  SubTableColumn,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import {
  fetchCompanyOptions,
  fetchPartOptions,
  resolveCompanyOption,
  resolvePartOption,
} from "@/lib/async-pickers";
import { useSupplierSkuAvailability } from "@/lib/use-sku-availability";
import { Plus, X } from "lucide-react";

type SupplierPartsSectionProps =
  | {
      mode: "by-part";
      partId: string;
      partIpn: string;
      partUnit: string;
      defaultCurrency: string;
      suppliers?: CompanyView[];
      supplierParts: SupplierPartView[];
      pageIndex?: number;
      pageSize?: number;
      totalCount?: number;
      onPageChange?: (pageIndex: number) => void;
      canCreate: boolean;
      canUpdate: boolean;
      onChanged: () => Promise<void> | void;
    }
  | {
      mode: "by-company";
      companyId: string;
      companyName: string;
      defaultCurrency: string;
      parts?: PartView[];
      supplierParts: SupplierPartView[];
      pageIndex?: number;
      pageSize?: number;
      totalCount?: number;
      onPageChange?: (pageIndex: number) => void;
      canCreate: boolean;
      canUpdate: boolean;
      onChanged: () => Promise<void> | void;
    };

/**
 * Shared Supplier SKUs & Price Breaks section used on both Part Detail (by-part) and Company Detail (by-company).
 */
export function SupplierPartsSection(props: SupplierPartsSectionProps) {
  const {
    supplierParts,
    pageIndex,
    pageSize = 20,
    totalCount,
    onPageChange,
    canCreate,
    canUpdate,
    defaultCurrency,
    onChanged,
  } = props;

  const fetchSuppliers = useMemo(() => fetchCompanyOptions({ supplier: true }), []);
  const fetchPurchaseableParts = useMemo(() => fetchPartOptions({ purchaseable: true }), []);

  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState({
    targetId: "",
    sku: "",
    packQuantity: "",
    moq: "",
    unitPrice: "",
    currency: defaultCurrency || "LKR",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [formFieldErrors, setFormFieldErrors] = useState<Record<string, string>>({});
  const [createdSpId, setCreatedSpId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const resolvedSupplierId = props.mode === "by-part" ? form.targetId : props.companyId;
  const supplierSkuCheck = useSupplierSkuAvailability({
    supplierId: resolvedSupplierId,
    sku: form.sku,
    enabled: showAddModal,
  });
  const [saving, setSaving] = useState(false);

  const [priceBreakTarget, setPriceBreakTarget] = useState<SupplierPartView | null>(null);
  const [pbForm, setPbForm] = useState({
    minQuantity: "",
    unitPrice: "",
    currency: defaultCurrency || "LKR",
  });
  const [pbError, setPbError] = useState<string | null>(null);
  const [pbFieldErrors, setPbFieldErrors] = useState<Record<string, string>>({});
  const [savingPb, setSavingPb] = useState(false);

  function openAddModal() {
    setCreatedSpId(null);
    setFormFieldErrors({});
    if (props.mode === "by-part") {
      setForm({
        targetId: "",
        sku: `${props.partIpn}-SUP`,
        packQuantity: "",
        moq: "",
        unitPrice: "",
        currency: defaultCurrency || "LKR",
      });
    } else {
      setForm({
        targetId: "",
        sku: "",
        packQuantity: "",
        moq: "",
        unitPrice: "",
        currency: defaultCurrency || "LKR",
      });
    }
    setFormError(null);
    setShowAddModal(true);
  }

  async function handleCreateSupplierPart(e: React.FormEvent) {
    e.preventDefault();
    const schema = z.object({
      targetId: z.string().min(1, props.mode === "by-part" ? "Supplier is required" : "Part is required"),
      sku: trimmedRequired("Vendor SKU", 120),
      packQuantity: positiveQtySchema("Pack Size"),
      moq: positiveQtySchema("MOQ"),
      unitPrice: optionalNonNegativeDecimalSchema("Unit Price", { maxDecimals: 6 }),
      currency: isoCurrencySchema,
    });
    const parsed = validateWithZod(schema, {
      ...form,
      packQuantity: form.packQuantity.trim() || "1",
      moq: form.moq.trim() || "1",
    });
    if (!parsed.ok) {
      setFormFieldErrors(parsed.fieldErrors);
      setFormError(parsed.firstError);
      return;
    }

    setFormError(null);
    setFormFieldErrors({});
    setSaving(true);
    try {
      const partId = props.mode === "by-part" ? props.partId : parsed.data.targetId;
      const supplierId = props.mode === "by-part" ? parsed.data.targetId : props.companyId;
      let spId = createdSpId;
      if (!spId) {
        const created = await apiFetch<SupplierPartView>("/api/v1/supplier-parts", {
          method: "POST",
          body: JSON.stringify({
            partId,
            supplierId,
            sku: parsed.data.sku,
            packQuantity: parsed.data.packQuantity,
            moq: parsed.data.moq,
            multiple: 1,
            currency: parsed.data.currency,
          }),
        });
        spId = created.id;
        setCreatedSpId(spId);
      }
      if (parsed.data.unitPrice !== null) {
        await apiFetch(`/api/v1/supplier-parts/${spId}/price-breaks`, {
          method: "POST",
          body: JSON.stringify({
            minQuantity: parsed.data.moq,
            unitPrice: parsed.data.unitPrice,
            currency: parsed.data.currency,
          }),
        });
      }
      setCreatedSpId(null);
      setShowAddModal(false);
      await queryClient.invalidateQueries({ queryKey: ["sku-availability"] });
      toast.success(
        props.mode === "by-part" ? "Supplier linked" : "Supplied part linked",
        { description: parsed.data.sku }
      );
      await onChanged();
    } catch (err) {
      setFormFieldErrors(getApiFieldErrors(err));
      const msg = err instanceof Error ? err.message : "Failed to link supplier SKU";
      setFormError(msg);
      toastApiError(err, "Failed to link supplier SKU");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddPriceBreak(e: React.FormEvent) {
    e.preventDefault();
    if (!priceBreakTarget || pbForm.unitPrice.trim() === "") return;
    setPbError(null);
    setSavingPb(true);
    try {
      await apiFetch(`/api/v1/supplier-parts/${priceBreakTarget.id}/price-breaks`, {
        method: "POST",
        body: JSON.stringify({
          minQuantity: Number(pbForm.minQuantity || 1),
          unitPrice: Number(pbForm.unitPrice),
          currency: pbForm.currency.trim() || priceBreakTarget.currency || "LKR",
        }),
      });
      setPriceBreakTarget(null);
      toast.success("Price break saved");
      await onChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save price break";
      setPbError(msg);
      toastApiError(err, "Failed to save price break");
    } finally {
      setSavingPb(false);
    }
  }

  async function handleDeletePriceBreak(supplierPartId: string, priceBreakId: string) {
    try {
      await apiFetch<void>(
        `/api/v1/supplier-parts/${supplierPartId}/price-breaks/${priceBreakId}`,
        { method: "DELETE" }
      );
      toast.success("Price break removed");
      await onChanged();
    } catch (err) {
      toastApiError(err, "Failed to remove price break");
    }
  }

  function renderPriceBreaks(sp: SupplierPartView) {
    if (sp.priceBreaks.length === 0) return <span className="text-muted-foreground">—</span>;
    const unitLabel = props.mode === "by-part" ? props.partUnit : sp.partUnit;
    return (
      <div className="space-y-0.5 font-mono text-[12px]">
        {sp.priceBreaks.map((pb) => (
          <div key={pb.id} className="flex items-center gap-2">
            <span>
              ≥{pb.minQuantity}: {pb.unitPrice} {pb.currency} (
              <span className="font-semibold text-primary">
                {pb.convertedInternalUnitPriceInBase} {pb.tenantBaseCurrency}/{unitLabel}
              </span>
              )
            </span>
            {canUpdate && (
              <button
                type="button"
                onClick={() => handleDeletePriceBreak(sp.id, pb.id)}
                title="Remove price break"
                className="text-muted-foreground hover:text-[var(--status-danger-fg)]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }

  const columns: SubTableColumn<SupplierPartView>[] = [
    ...(props.mode === "by-part"
      ? [
          {
            key: "supplier",
            header: "Supplier",
            cell: (sp: SupplierPartView) => (
              <Link
                href={`/companies/${sp.supplierId}`}
                className="font-medium text-primary hover:underline"
              >
                {sp.supplierName}
              </Link>
            ),
          },
          {
            key: "sku",
            header: "Vendor SKU",
            cell: (sp: SupplierPartView) => <span className="font-mono font-semibold">{sp.sku}</span>,
          },
        ]
      : [
          {
            key: "sku",
            header: "Supplier SKU",
            cell: (sp: SupplierPartView) => <span className="font-mono font-semibold">{sp.sku}</span>,
          },
          {
            key: "part",
            header: "Internal Part",
            cell: (sp: SupplierPartView) => (
              <div>
                <Link
                  href={`/parts/${sp.partId}`}
                  className="font-mono text-primary hover:underline"
                >
                  {sp.partIpn}
                </Link>
                <span className="ml-2 text-[12px] text-muted-foreground">{sp.partName}</span>
              </div>
            ),
          },
        ]),
    {
      key: "pack",
      header: props.mode === "by-part" ? "Pack Size & MOQ" : "Pack Quantity",
      cell: (sp) => (
        <span className="font-mono text-[12px]">
          1 pack = {sp.packQuantity} {props.mode === "by-part" ? props.partUnit : sp.partUnit}
          {props.mode === "by-part" ? ` (MOQ ${sp.moq})` : ""}
        </span>
      ),
    },
    {
      key: "priceBreaks",
      header:
        props.mode === "by-part"
          ? "Price Breaks"
          : "Tiered Price Breaks (Converted to Base)",
      cell: renderPriceBreaks,
    },
    ...(canUpdate
      ? [
          {
            key: "actions",
            header: "Actions",
            align: "right" as const,
            cell: (sp: SupplierPartView) => (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setPbForm({
                    minQuantity: "1",
                    unitPrice: "",
                    currency: sp.currency || defaultCurrency || "LKR",
                  });
                  setPbError(null);
                  setPriceBreakTarget(sp);
                }}
              >
                <Plus className="h-3 w-3" />
                <span>Price Break</span>
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-foreground">
            {props.mode === "by-part"
              ? `Suppliers & Purchase Pricing (${supplierParts.length})`
              : `Supplier SKUs & Converted Price Breaks (${supplierParts.length})`}
          </h2>
          {props.mode === "by-part" && (
            <p className="text-[12px] text-muted-foreground">
              Vendor SKUs, minimum order quantities, and pack-to-unit conversions ({props.partUnit}).
            </p>
          )}
        </div>
        {canCreate && (
          <Button type="button" size="sm" onClick={openAddModal}>
            <Plus className="h-3.5 w-3.5" />
            <span>{props.mode === "by-part" ? "Add Supplier" : "Add Supplied Part"}</span>
          </Button>
        )}
      </div>

      <ResponsiveSubTable
        data={supplierParts}
        getRowKey={(sp) => sp.id}
        columns={columns}
        pageIndex={pageIndex}
        pageSize={pageSize}
        totalCount={totalCount}
        onPageChange={onPageChange}
        emptyTitle={
          props.mode === "by-part"
            ? "No suppliers linked to this item yet."
            : "No supplied parts linked to this vendor yet."
        }
        renderMobileCard={(sp) => (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold text-foreground">{sp.sku}</span>
              <span className="font-mono text-[12px] text-muted-foreground">
                1 pack = {sp.packQuantity}{" "}
                {props.mode === "by-part" ? props.partUnit : sp.partUnit}
              </span>
            </div>
            <div>
              {props.mode === "by-part" ? (
                <Link
                  href={`/companies/${sp.supplierId}`}
                  className="font-medium text-primary hover:underline"
                >
                  {sp.supplierName}
                </Link>
              ) : (
                <>
                  <Link
                    href={`/parts/${sp.partId}`}
                    className="font-mono text-primary hover:underline"
                  >
                    {sp.partIpn}
                  </Link>
                  <span className="ml-2 text-[12px] text-muted-foreground">{sp.partName}</span>
                </>
              )}
            </div>
            {sp.priceBreaks.length > 0 && <div className="pt-1">{renderPriceBreaks(sp)}</div>}
            {canUpdate && (
              <div className="pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPbForm({
                      minQuantity: "1",
                      unitPrice: "",
                      currency: sp.currency || defaultCurrency || "LKR",
                    });
                    setPbError(null);
                    setPriceBreakTarget(sp);
                  }}
                >
                  <Plus className="h-3 w-3" />
                  <span>Price Break</span>
                </Button>
              </div>
            )}
          </div>
        )}
      />

      <FormModal
        open={showAddModal}
        onOpenChange={setShowAddModal}
        title={
          props.mode === "by-part"
            ? `Add Supplier for ${props.partIpn}`
            : `Add Supplied Part for ${props.companyName}`
        }
        error={formError}
        busy={saving}
        submitDisabled={!form.targetId || !form.sku.trim() || supplierSkuCheck.isTaken}
        submitLabel={
          saving ? "Saving…" : props.mode === "by-part" ? "Save Supplier" : "Save Supplied Part"
        }
        onSubmit={handleCreateSupplierPart}
      >
        {props.mode === "by-part" ? (
          <FormField label="Supplier" required>
            <AsyncCombobox
              title="Select Supplier"
              value={form.targetId}
              fetchOptions={fetchSuppliers}
              resolveSelected={resolveCompanyOption}
              onValueChange={(val) => setForm({ ...form, targetId: val })}
              placeholder="Select supplier…"
              searchPlaceholder="Search suppliers…"
            />
          </FormField>
        ) : (
          <FormField label="Internal Part" required>
            <AsyncCombobox
              title="Select Internal Part"
              value={form.targetId}
              fetchOptions={fetchPurchaseableParts}
              resolveSelected={resolvePartOption}
              onValueChange={(val, opt) => {
                const ipn = opt?.label.split(" — ")[0] ?? "";
                setForm((prev) => ({
                  ...prev,
                  targetId: val,
                  sku: prev.sku || (ipn ? `${ipn}-SUP` : ""),
                }));
              }}
              placeholder="Select part…"
              searchPlaceholder="Search parts by SKU or name…"
            />
          </FormField>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField
            label="Vendor SKU"
            required
            reserveFeedbackSpace
            error={formFieldErrors.sku || supplierSkuCheck.conflictMessage || undefined}
            hint={!formFieldErrors.sku ? supplierSkuCheck.hintText : undefined}
          >
            <Input
              type="text"
              maxLength={120}
              required
              value={form.sku}
              onChange={(e) => {
                setForm({ ...form, sku: e.target.value.toUpperCase() });
                setFormFieldErrors((prev) => ({ ...prev, sku: "" }));
              }}
              placeholder="SUP-SKU-001"
              className="font-mono uppercase"
            />
          </FormField>
          <FormField
            label={`Pack Size (${props.mode === "by-part" ? props.partUnit : "units"} per pack)`}
          >
            <Input
              type="number"
              step="any"
              min="0.0001"
              value={form.packQuantity}
              onChange={(e) => setForm({ ...form, packQuantity: e.target.value })}
              placeholder="1"
              className="font-mono"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label="MOQ (packs)">
            <Input
              type="number"
              step="any"
              min="1"
              value={form.moq}
              onChange={(e) => setForm({ ...form, moq: e.target.value })}
              placeholder="1"
              className="font-mono"
            />
          </FormField>
          <FormField label="Unit Price (optional)">
            <Input
              type="number"
              step="any"
              min="0"
              value={form.unitPrice}
              onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
              placeholder="0.00"
              className="font-mono"
            />
          </FormField>
          <FormField label="Currency">
            <CurrencySelect
              value={form.currency}
              onValueChange={(val) => setForm({ ...form, currency: val })}
            />
          </FormField>
        </div>
      </FormModal>

      <FormModal
        open={priceBreakTarget !== null}
        onOpenChange={(open) => !open && setPriceBreakTarget(null)}
        title={`Add Price Break · ${priceBreakTarget?.sku ?? ""}`}
        maxWidthClass="sm:max-w-md"
        error={pbError}
        busy={savingPb}
        submitLabel={savingPb ? "Saving…" : "Save Price Break"}
        onSubmit={handleAddPriceBreak}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label="Min Qty (packs)" required>
            <Input
              type="number"
              step="any"
              min="1"
              value={pbForm.minQuantity}
              onChange={(e) => setPbForm({ ...pbForm, minQuantity: e.target.value })}
              placeholder="1"
              className="font-mono"
            />
          </FormField>
          <FormField label="Price / pack" required>
            <Input
              type="number"
              step="any"
              min="0"
              required
              value={pbForm.unitPrice}
              onChange={(e) => setPbForm({ ...pbForm, unitPrice: e.target.value })}
              className="font-mono"
            />
          </FormField>
          <FormField label="Currency">
            <CurrencySelect
              value={pbForm.currency}
              onValueChange={(val) => setPbForm({ ...pbForm, currency: val })}
            />
          </FormField>
        </div>
      </FormModal>
    </Card>
  );
}
