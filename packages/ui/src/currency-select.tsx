"use client";

import React from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./components/ui/select";

export const DEFAULT_CURRENCY = "LKR" as const;

export const CURRENCY_OPTIONS = [
  { code: "LKR", label: "LKR — Sri Lankan Rupee" },
  { code: "USD", label: "USD — US Dollar" },
  { code: "EUR", label: "EUR — Euro" },
  { code: "GBP", label: "GBP — British Pound" },
] as const;

export interface CurrencySelectProps {
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  compact?: boolean;
  disabled?: boolean;
}

export function CurrencySelect({
  value,
  onValueChange,
  className,
  compact = false,
  disabled = false,
}: CurrencySelectProps) {
  const normalizedValue = value?.trim().toUpperCase() || DEFAULT_CURRENCY;
  const hasOption = CURRENCY_OPTIONS.some((c) => c.code === normalizedValue);
  const options = hasOption
    ? CURRENCY_OPTIONS
    : [...CURRENCY_OPTIONS, { code: normalizedValue, label: normalizedValue }];

  return (
    <Select value={normalizedValue} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger className={className} aria-label="Currency">
        <SelectValue placeholder={DEFAULT_CURRENCY} />
      </SelectTrigger>
      <SelectContent>
        {options.map((c) => (
          <SelectItem key={c.code} value={c.code}>
            {compact ? c.code : c.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
