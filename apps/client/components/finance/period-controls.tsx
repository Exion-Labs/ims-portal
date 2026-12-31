"use client";

import React from "react";
import type { FinancePeriod, SeasonView } from "@ims/api-client";
import { FormField, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ims/ui";
import type { PeriodPreset } from "@/lib/finance";

/** Selects a named period, a season, or any two dates. */
export function PeriodControls({
  period,
  presets,
  seasons,
  onChange,
}: {
  period: FinancePeriod;
  presets: PeriodPreset[];
  seasons: SeasonView[];
  onChange: (period: FinancePeriod) => void;
}) {
  const options = [
    ...presets,
    ...seasons.map((s) => ({ id: `season-${s.id}`, label: s.name, from: s.startDate, to: s.endDate })),
  ];
  const selected = options.find((o) => o.from === period.from && o.to === period.to)?.id ?? "custom";
  return (
    <>
      <FormField label="Period">
        <Select
          value={selected}
          onValueChange={(id) => {
            const option = options.find((o) => o.id === id);
            if (option) onChange({ from: option.from, to: option.to });
          }}
        >
          <SelectTrigger aria-label="Period" className="w-[190px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.label}
              </SelectItem>
            ))}
            {selected === "custom" && <SelectItem value="custom">Selected Dates</SelectItem>}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="From">
        <Input
          type="date"
          aria-label="From"
          value={period.from}
          onChange={(e) => e.target.value && onChange({ from: e.target.value, to: e.target.value > period.to ? e.target.value : period.to })}
        />
      </FormField>
      <FormField label="To">
        <Input
          type="date"
          aria-label="To"
          min={period.from}
          value={period.to}
          onChange={(e) => e.target.value && onChange({ from: e.target.value < period.from ? e.target.value : period.from, to: e.target.value })}
        />
      </FormField>
    </>
  );
}
