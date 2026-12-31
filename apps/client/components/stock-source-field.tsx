"use client";

import React from "react";
import { FormField } from "@ims/ui";
import { useEntitlements } from "@/lib/entitlements";

/** Stock from the owner is an investment in the business. Any other added stock counts as found, which changes the profit. */
export function StockSourceField({ byOwner, onChange }: { byOwner: boolean; onChange: (byOwner: boolean) => void }) {
  const { hasFeature } = useEntitlements();
  if (!hasFeature("ACCOUNTING")) return null;
  return (
    <FormField
      label="Where did it come from?"
      hint={
        byOwner
          ? "The value is recorded as money that the owner put into the business."
          : "The value is recorded as a gain from a stock count. Enter bought goods as a purchase order instead."
      }
    >
      <div className="flex flex-wrap gap-4 text-[13px]">
        <label className="flex items-center gap-1.5">
          <input type="radio" name="stock-source" checked={!byOwner} onChange={() => onChange(false)} /> Found or counted
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" name="stock-source" checked={byOwner} onChange={() => onChange(true)} /> Supplied by the owner
        </label>
      </div>
    </FormField>
  );
}
