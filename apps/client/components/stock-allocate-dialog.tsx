"use client";

import React, { useMemo } from "react";
import { StockItemView } from "@ims/api-client";
import { AsyncCombobox, Combobox, FormField, FormModal, Input } from "@ims/ui";
import { fetchStockItemOptions, resolveStockItemOption } from "@/lib/async-pickers";
import { StockSummaryPopover } from "@/components/stock-summary-popover";

export interface StockAllocateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  partId?: string;
  availableStock?: StockItemView[];
  stockItemId: string;
  onStockItemChange: (id: string) => void;
  quantity: string;
  onQuantityChange: (qty: string) => void;
  maxQuantity?: number;
  helperText?: string;
  error?: string | null;
  fieldErrors?: Record<string, string>;
  busy?: boolean;
  onSubmit: (e: React.FormEvent) => void | Promise<void>;
  extraFields?: React.ReactNode;
}

/**
 * Shared stock lot allocation modal used across Build Order Detail and Sales Order Detail.
 */
export function StockAllocateDialog({
  open,
  onOpenChange,
  title,
  partId,
  availableStock = [],
  stockItemId,
  onStockItemChange,
  quantity,
  onQuantityChange,
  maxQuantity,
  helperText,
  error,
  fieldErrors,
  busy = false,
  onSubmit,
  extraFields,
}: StockAllocateDialogProps) {
  const fetchOptions = useMemo(
    () =>
      partId
        ? fetchStockItemOptions({
            partId,
            status: "OK",
            inWarehouseOnly: true,
            building: false,
          })
        : null,
    [partId]
  );

  const selectedStock = availableStock.find((s) => s.id === stockItemId);
  const isSerialized = Boolean(selectedStock?.serialNumber);
  const lotMax = selectedStock ? Number(selectedStock.quantity) : undefined;
  const effectiveMax =
    maxQuantity !== undefined && lotMax !== undefined
      ? Math.min(maxQuantity, lotMax)
      : maxQuantity ?? lotMax;

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      maxWidthClass="sm:max-w-md"
      error={error}
      busy={busy}
      submitDisabled={!stockItemId || (effectiveMax !== undefined && effectiveMax <= 0)}
      submitLabel="Allocate"
      onSubmit={onSubmit}
    >
      {extraFields}

      <FormField label="Stock Item" required error={fieldErrors?.stockItemId}>
        <div className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1">
            {fetchOptions ? (
              <AsyncCombobox
                title="Select Stock Item"
                value={stockItemId}
                fetchOptions={fetchOptions}
                resolveSelected={resolveStockItemOption}
                onValueChange={onStockItemChange}
                placeholder="Select available stock…"
                searchPlaceholder="Search serial, batch, or location…"
              />
            ) : (
              <Combobox
                value={stockItemId}
                onValueChange={onStockItemChange}
                placeholder="Select available stock…"
                searchPlaceholder="Search stock lots…"
                options={availableStock.map((s) => ({
                  value: s.id,
                  label: `${s.locationPathString ?? "Unassigned"} · Qty: ${s.quantity}${s.serialNumber ? ` · SN: ${s.serialNumber}` : ""}${s.batchCode ? ` · Batch: ${s.batchCode}` : ""}`,
                }))}
              />
            )}
          </div>
          {(partId || selectedStock?.partId) && (
            <StockSummaryPopover
              partId={partId ?? selectedStock?.partId ?? ""}
              stockItemId={stockItemId || null}
              context="allocate"
            />
          )}
        </div>
      </FormField>

      <FormField label="Quantity" required hint={helperText} error={fieldErrors?.quantity}>
        <Input
          type="number"
          step={isSerialized ? "1" : "any"}
          min={isSerialized ? "1" : "0.0001"}
          max={isSerialized ? 1 : effectiveMax}
          required
          value={quantity}
          onChange={(e) => onQuantityChange(e.target.value)}
        />
      </FormField>
    </FormModal>
  );
}
