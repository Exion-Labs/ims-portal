"use client";

import React from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./components/ui/select";

export const CURRENCY_OPTIONS = [
  { code: "LKR", label: "LKR — Sri Lankan Rupee" },
  { code: "USD", label: "USD — US Dollar" },
  { code: "EUR", label: "EUR — Euro" },
  { code: "GBP", label: "GBP — British Pound" },
  { code: "JPY", label: "JPY — Japanese Yen" },
] as const;

export interface CurrencySelectProps {
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  compact?: boolean;
}

export function CurrencySelect({
  value,
  onValueChange,
  className,
  compact = false,
}: CurrencySelectProps) {
  const normalized = (value || "USD").trim().toUpperCase();
  const hasKnown = CURRENCY_OPTIONS.some((c) => c.code === normalized);
  const options = hasKnown
    ? [...CURRENCY_OPTIONS]
    : [{ code: normalized, label: normalized }, ...CURRENCY_OPTIONS];

  return (
    <Select value={normalized} onValueChange={onValueChange}>
      <SelectTrigger className={className}>
        <SelectValue placeholder="Currency" />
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
