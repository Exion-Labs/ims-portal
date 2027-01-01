"use client";

import React from "react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { Check } from "lucide-react";

/** A checkbox that shows the row number inside its box. */
export function RowNumberCheckbox({
  rowNumber,
  checked,
  onCheckedChange,
}: {
  rowNumber: number;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <CheckboxPrimitive.Root
      checked={checked}
      onCheckedChange={(value) => onCheckedChange(value === true)}
      aria-label={`Select row ${rowNumber}`}
      className="relative inline-flex h-5 min-w-6 items-center justify-center rounded-[5px] border border-[var(--border-strong)] bg-card px-1 text-[11px] leading-none text-muted-foreground tabular-nums outline-none transition-colors after:absolute after:-inset-2 hover:border-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:font-bold data-[state=checked]:text-primary-foreground pointer-coarse:h-7 pointer-coarse:min-w-8"
    >
      {rowNumber}
      <CheckboxPrimitive.Indicator className="absolute -top-1.5 -right-1.5 flex size-3 items-center justify-center rounded-full border border-primary bg-card text-primary">
        <Check className="size-2" strokeWidth={4} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

/** The number of a row that cannot be selected. */
export function RowNumber({ value }: { value: number }) {
  return (
    <span className="inline-block min-w-6 text-center text-[11px] text-muted-foreground tabular-nums">{value}</span>
  );
}
