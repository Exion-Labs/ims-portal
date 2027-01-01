"use client";

import React from "react";
import type { PaymentTerms } from "@ims/api-client";
import {
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ims/ui";

const TERMS_OPTIONS: { value: PaymentTerms; label: string; hint?: string }[] = [
  { value: "DUE_ON_RECEIPT", label: "Due on Receipt", hint: "Due on the order date." },
  { value: "NET_15", label: "Net 15", hint: "Due 15 days after the order date." },
  { value: "NET_30", label: "Net 30", hint: "Due 30 days after the order date." },
  { value: "NET_60", label: "Net 60", hint: "Due 60 days after the order date." },
  { value: "CUSTOM", label: "Custom Due Date" },
];

/**
 * The backend keeps any due date that it receives, so a date is sent only for custom terms.
 * For all other terms, null makes the backend calculate the date.
 */
export function dueDateForTerms(terms: PaymentTerms, dueDate: string | null): string | null {
  return terms === "CUSTOM" ? dueDate || null : null;
}

export interface PaymentTermsFieldsProps {
  terms: PaymentTerms;
  dueDate: string;
  onTermsChange: (terms: PaymentTerms) => void;
  onDueDateChange: (dueDate: string) => void;
}

/** Payment terms, with a due date input only when the user must choose the date. */
export function PaymentTermsFields({ terms, dueDate, onTermsChange, onDueDateChange }: PaymentTermsFieldsProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <FormField label="Payment Terms" required hint={TERMS_OPTIONS.find((o) => o.value === terms)?.hint}>
        <Select value={terms} onValueChange={(v) => onTermsChange(v as PaymentTerms)}>
          <SelectTrigger aria-label="Payment Terms">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TERMS_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      {terms === "CUSTOM" && (
        <FormField label="Due Date" required>
          <Input
            type="date"
            aria-label="Due Date"
            required
            value={dueDate}
            onChange={(e) => onDueDateChange(e.target.value)}
          />
        </FormField>
      )}
    </div>
  );
}
