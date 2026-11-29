"use client";

import React from "react";
import { OrderDiscountType } from "@ims/api-client";
import {
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  z,
} from "@ims/ui";

export const orderDiscountFieldsSchema = {
  discountType: z.enum(["NONE", "PERCENT", "FIXED"]),
  discountValue: z
    .string()
    .trim()
    .transform((v) => (v === "" ? 0 : Number(v)))
    .refine((v) => Number.isFinite(v) && v >= 0, "Discount value must be >= 0"),
};

export function isValidOrderDiscountPercent(data: {
  readonly discountType: OrderDiscountType;
  readonly discountValue: number;
}): boolean {
  return data.discountType !== "PERCENT" || data.discountValue <= 100;
}

export const ORDER_DISCOUNT_PERCENT_REFINE_PARAMS = {
  path: ["discountValue"],
  message: "Percentage discount must be <= 100%",
};

export interface OrderDiscountFieldsProps {
  readonly discountType: OrderDiscountType;
  readonly discountValue: string;
  readonly currency: string;
  readonly onChange: (next: {
    discountType: OrderDiscountType;
    discountValue: string;
  }) => void;
  readonly error?: string;
  readonly typeLabel?: string;
  readonly percentValueLabel?: string;
  readonly fixedValueLabel?: string;
  readonly fixedOptionLabel?: string;
  readonly resetValueOnNone?: string;
  readonly placeholder?: string;
}

export function OrderDiscountFields({
  discountType,
  discountValue,
  currency,
  onChange,
  error,
  typeLabel = "Order Discount Type",
  percentValueLabel,
  fixedValueLabel,
  fixedOptionLabel,
  resetValueOnNone = "",
  placeholder,
}: Readonly<OrderDiscountFieldsProps>) {
  const resolvedFixedOption = fixedOptionLabel ?? `Fixed (${currency})`;
  const resolvedPercentLabel = percentValueLabel ?? "Discount (%)";
  const resolvedFixedLabel = fixedValueLabel ?? `Discount (${currency})`;
  const valueLabel =
    discountType === "PERCENT" ? resolvedPercentLabel : resolvedFixedLabel;

  return (
    <div className="grid grid-cols-2 gap-3">
      <FormField label={typeLabel}>
        <Select
          value={discountType}
          onValueChange={(val) => {
            const nextType = val as OrderDiscountType;
            onChange({
              discountType: nextType,
              discountValue: nextType === "NONE" ? resetValueOnNone : discountValue,
            });
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="NONE">No Discount</SelectItem>
            <SelectItem value="PERCENT">Percentage (%)</SelectItem>
            <SelectItem value="FIXED">{resolvedFixedOption}</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      <FormField label={valueLabel} error={error}>
        <Input
          type="number"
          step="any"
          min="0"
          max={discountType === "PERCENT" ? "100" : undefined}
          disabled={discountType === "NONE"}
          value={discountValue}
          onChange={(e) =>
            onChange({
              discountType,
              discountValue: e.target.value,
            })
          }
          placeholder={placeholder}
          className="font-mono"
        />
      </FormField>
    </div>
  );
}
