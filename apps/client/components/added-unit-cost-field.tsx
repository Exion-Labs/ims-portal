"use client";

import React from "react";
import type { StockItemView } from "@ims/api-client";
import { FormField, Input, formatMoney } from "@ims/ui";
import { canEnterAddedUnitCost } from "@/lib/stock-cost";

/** Optional cost of units added to a lot. A blank field keeps the lot's own cost. */
export function AddedUnitCostField({
  item,
  mode,
  quantity,
  value,
  onChange,
}: {
  item: StockItemView;
  mode: string;
  quantity: string;
  value: string;
  onChange: (value: string) => void;
}) {
  if (!canEnterAddedUnitCost(item, mode, quantity)) return null;
  return (
    <FormField label="Unit Cost of the Added Units">
      <Input
        type="number"
        step="any"
        min="0"
        aria-label="Unit Cost of the Added Units"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono"
      />
      <p className="mt-1 text-[12px] text-muted-foreground">
        {item.purchasePrice == null
          ? "Leave blank if the cost is unknown."
          : `Leave blank to use the cost of this lot (${item.currency ?? ""} ${formatMoney(item.purchasePrice)}). A different cost gives the lot a weighted average cost.`}
      </p>
    </FormField>
  );
}
