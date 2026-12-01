"use client";

import React from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ims/ui";

export interface PaymentFilterSelectProps {
  value: string;
  onChange: (value: string) => void;
}

/**
 * Dropdown filter for order payment status and overdue state.
 */
export function PaymentFilterSelect({ value, onChange }: PaymentFilterSelectProps) {
  return (
    <Select
      value={value || "__all__"}
      onValueChange={(val) => onChange(val === "__all__" ? "" : val)}
    >
      <SelectTrigger className="w-full sm:w-[160px]">
        <SelectValue placeholder="All Payments" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__all__">All Payments</SelectItem>
        <SelectItem value="UNPAID">Unpaid</SelectItem>
        <SelectItem value="PARTIALLY_PAID">Partially Paid</SelectItem>
        <SelectItem value="PAID">Paid</SelectItem>
        <SelectItem value="OVERDUE">Overdue Only</SelectItem>
      </SelectContent>
    </Select>
  );
}
