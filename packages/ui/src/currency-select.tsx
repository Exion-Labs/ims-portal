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
] as const;

export interface CurrencySelectProps {
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  compact?: boolean;
}

export function CurrencySelect({
  value: _value,
  onValueChange,
  className,
  compact = false,
}: CurrencySelectProps) {
  return (
    <Select value={DEFAULT_CURRENCY} onValueChange={onValueChange} disabled>
      <SelectTrigger className={className} aria-label="Currency">
        <SelectValue placeholder={DEFAULT_CURRENCY} />
      </SelectTrigger>
      <SelectContent>
        {CURRENCY_OPTIONS.map((c) => (
          <SelectItem key={c.code} value={c.code}>
            {compact ? c.code : c.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
