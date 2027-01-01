"use client";

import React, { useId, useMemo, useState } from "react";
import { RecordLink } from "./record-link";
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
  ConfirmDialog,
  FormField,
  FormModal,
  formatMoney,
  formatMoneyInput,
  getApiFieldErrors,
  Input,
  isoCurrencySchema,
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
import { StockSummaryPopover } from "@/components/stock-summary-popover";
import { Pencil, Plus, Trash2, X } from "lucide-react";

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
  const fieldIdPrefix = useId();
  const editSkuInputId = `${fieldIdPrefix}-edit-sku`;
  const editPackQtyInputId = `${fieldIdPrefix}-edit-pack-qty`;
  const editMoqInputId = `${fieldIdPrefix}-edit-moq`;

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

  const [editingSp, setEditingSp] = useState<SupplierPartView | null>(null);
  const [editForm, setEditForm] = useState({
    sku: "",
    packQuantity: "",
    moq: "",
    currency: defaultCurrency || "LKR",
  });
  const [editError, setEditError] = useState<string | null>(null);
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SupplierPartView | null>(null);
  const [deletingSp, setDeletingSp] = useState(false);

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
      unitPrice: optionalNonNegativeDecimalSchema("Unit Price", { maxDecimals: 2 }),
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

  const effectivePbCurrency =
    pbForm.currency.trim() || priceBreakTarget?.currency || defaultCurrency || "LKR";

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
          currency: effectivePbCurrency,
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

  function openEditModal(sp: SupplierPartView) {
    setEditingSp(sp);
    setEditForm({
      sku: sp.sku,
      packQuantity: String(sp.packQuantity),
      moq: String(sp.moq),
      currency: sp.currency || defaultCurrency || "LKR",
    });
    setEditError(null);
    setEditFieldErrors({});
  }

  async function handleUpdateSupplierPart(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSp) return;
    const schema = z.object({
      sku: trimmedRequired("Vendor SKU", 120),
      packQuantity: positiveQtySchema("Pack Size"),
      moq: positiveQtySchema("MOQ"),
      currency: isoCurrencySchema,
    });
    const parsed = validateWithZod(schema, {
      ...editForm,
      packQuantity: editForm.packQuantity.trim() || "1",
      moq: editForm.moq.trim() || "1",
    });
    if (!parsed.ok) {
      setEditFieldErrors(parsed.fieldErrors);
      setEditError(parsed.firstError);
      return;
    }

    setEditError(null);
    setEditFieldErrors({});
    setSavingEdit(true);
    try {
      await apiFetch<SupplierPartView>(`/api/v1/supplier-parts/${editingSp.id}`, {
        method: "PUT",
        body: JSON.stringify({
          sku: parsed.data.sku,
          packQuantity: parsed.data.packQuantity,
          moq: parsed.data.moq,
          currency: parsed.data.currency,
        }),
      });
      toast.success("Supplier SKU updated", { description: parsed.data.sku });
      setEditingSp(null);
      await onChanged();
    } catch (err) {
      setEditFieldErrors(getApiFieldErrors(err));
      const msg = err instanceof Error ? err.message : "Failed to update supplier SKU";
      setEditError(msg);
      toastApiError(err, "Failed to update supplier SKU");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDeleteSupplierPart() {
    if (!deleteTarget) return;
    setDeletingSp(true);
    try {
      await apiFetch<void>(`/api/v1/supplier-parts/${deleteTarget.id}`, {
        method: "DELETE",
      });
      toast.success("Supplier SKU removed", { description: deleteTarget.sku });
      const shouldStepBackPage =
        supplierParts.length === 1 &&
        pageIndex !== undefined &&
        pageIndex > 0 &&
        onPageChange !== undefined;
      setDeleteTarget(null);
      if (shouldStepBackPage) {
        onPageChange(pageIndex - 1);
      } else {
        await onChanged();
      }
    } catch (err) {
      toastApiError(err, "Failed to remove supplier SKU");
    } finally {
      setDeletingSp(false);
    }
  }

  function renderPriceBreaks(sp: SupplierPartView) {
    if (sp.priceBreaks.length === 0) return <span className="text-muted-foreground">—</span>;
    const unitLabel = props.mode === "by-part" ? props.partUnit : sp.partUnit;
    return (
      <div className="space-y-0.5 font-mono text-[12px]">
        {sp.priceBreaks.map((pb) => (
          <div key={pb.id} className="flex items-center gap-2">
            {canUpdate ? (
              <button
                type="button"
                onClick={() => {
                  setPbForm({
                    minQuantity: String(pb.minQuantity),
                    unitPrice: formatMoneyInput(pb.unitPrice),
                    currency: pb.currency || sp.currency || defaultCurrency || "LKR",
                  });
                  setPbError(null);
                  setPriceBreakTarget(sp);
                }}
                title="Click to edit price break"
                className="text-left hover:underline"
              >
                ≥{pb.minQuantity}: {formatMoney(pb.unitPrice)} {pb.currency} (
                <span className="font-semibold text-primary">
                  {formatMoney(pb.convertedInternalUnitPriceInBase)} {pb.tenantBaseCurrency}/{unitLabel}
                </span>
                )
              </button>
            ) : (
              <span>
                ≥{pb.minQuantity}: {formatMoney(pb.unitPrice)} {pb.currency} (
                <span className="font-semibold text-primary">
                  {formatMoney(pb.convertedInternalUnitPriceInBase)} {pb.tenantBaseCurrency}/{unitLabel}
                </span>
                )
              </span>
            )}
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
              <RecordLink
                href={`/companies/${sp.supplierId}`}
                className="font-medium text-primary hover:underline"
              >
                {sp.supplierName}
              </RecordLink>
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
                <RecordLink
                  href={`/parts/${sp.partId}`}
                  className="font-mono text-primary hover:underline"
                >
                  {sp.partIpn}
                </RecordLink>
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
              <div className="flex items-center justify-end gap-1">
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
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Edit ${sp.sku}`}
                  title="Edit supplier item"
                  onClick={() => openEditModal(sp)}
                >
                  <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove ${sp.sku}`}
                  title="Remove supplier item"
                  onClick={() => setDeleteTarget(sp)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              </div>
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
                <RecordLink
                  href={`/companies/${sp.supplierId}`}
                  className="font-medium text-primary hover:underline"
                >
                  {sp.supplierName}
                </RecordLink>
              ) : (
                <>
                  <RecordLink
                    href={`/parts/${sp.partId}`}
                    className="font-mono text-primary hover:underline"
                  >
                    {sp.partIpn}
                  </RecordLink>
                  <span className="ml-2 text-[12px] text-muted-foreground">{sp.partName}</span>
                </>
              )}
            </div>
            {sp.priceBreaks.length > 0 && <div className="pt-1">{renderPriceBreaks(sp)}</div>}
            {canUpdate && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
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
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Edit ${sp.sku}`}
                  onClick={() => openEditModal(sp)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive-outline"
                  aria-label={`Remove ${sp.sku}`}
                  onClick={() => setDeleteTarget(sp)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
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
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1">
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
              </div>
              {form.targetId && (
                <StockSummaryPopover partId={form.targetId} context="purchasing" />
              )}
            </div>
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
          <FormField label={`Unit Price (${defaultCurrency || "LKR"}) (optional)`}>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={form.unitPrice}
              onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
              placeholder="0.00"
              className="font-mono"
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
          <FormField label={`Price / pack (${effectivePbCurrency})`} required>
            <Input
              type="number"
              step="0.01"
              min="0"
              required
              value={pbForm.unitPrice}
              onChange={(e) => setPbForm({ ...pbForm, unitPrice: e.target.value })}
              className="font-mono"
            />
          </FormField>
        </div>
      </FormModal>

      <FormModal
        open={editingSp !== null}
        onOpenChange={(open) => !open && setEditingSp(null)}
        title={`Edit Supplier SKU · ${editingSp?.sku ?? ""}`}
        maxWidthClass="sm:max-w-md"
        error={editError}
        busy={savingEdit}
        submitDisabled={!editForm.sku.trim()}
        submitLabel={savingEdit ? "Saving…" : "Save Changes"}
        onSubmit={handleUpdateSupplierPart}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField
            label="Vendor SKU"
            htmlFor={editSkuInputId}
            required
            error={editFieldErrors.sku}
          >
            <Input
              id={editSkuInputId}
              type="text"
              maxLength={120}
              required
              value={editForm.sku}
              onChange={(e) => setEditForm({ ...editForm, sku: e.target.value })}
              className="font-mono"
            />
          </FormField>
          <FormField
            label={`Pack Size (${props.mode === "by-part" ? props.partUnit : editingSp?.partUnit ?? "units"}/pack)`}
            htmlFor={editPackQtyInputId}
            error={editFieldErrors.packQuantity}
          >
            <Input
              id={editPackQtyInputId}
              type="number"
              step="any"
              min="0.0001"
              value={editForm.packQuantity}
              onChange={(e) => setEditForm({ ...editForm, packQuantity: e.target.value })}
              className="font-mono"
            />
          </FormField>
        </div>
        <FormField label="MOQ (packs)" htmlFor={editMoqInputId} error={editFieldErrors.moq}>
          <Input
            id={editMoqInputId}
            type="number"
            step="any"
            min="1"
            value={editForm.moq}
            onChange={(e) => setEditForm({ ...editForm, moq: e.target.value })}
            className="font-mono"
          />
        </FormField>
      </FormModal>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Remove supplier SKU ${deleteTarget?.sku ?? ""}?`}
        description={
          <>
            This will permanently unlink <strong>{deleteTarget?.sku}</strong> (
            {deleteTarget?.partIpn} — {deleteTarget?.partName}) and its price breaks.
          </>
        }
        confirmLabel={deletingSp ? "Removing…" : "Remove"}
        onConfirm={handleConfirmDeleteSupplierPart}
      />
    </Card>
  );
}
