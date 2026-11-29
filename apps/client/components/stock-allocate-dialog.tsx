"use client";

import React, { useMemo } from "react";
import { StockItemView } from "@ims/api-client";
import { AsyncCombobox, Combobox, FormField, FormModal, Input } from "@ims/ui";
import { fetchStockItemOptions, resolveStockItemOption } from "@/lib/async-pickers";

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

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      maxWidthClass="sm:max-w-md"
      busy={busy}
      submitDisabled={!stockItemId}
      submitLabel="Allocate"
      onSubmit={onSubmit}
    >
      {extraFields}

      <FormField label="Stock Item" required>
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
      </FormField>

      <FormField label="Quantity" required hint={helperText}>
        <Input
          type="number"
          step="any"
          min="0.0001"
          max={maxQuantity}
          required
          value={quantity}
          onChange={(e) => onQuantityChange(e.target.value)}
        />
      </FormField>
    </FormModal>
  );
}
