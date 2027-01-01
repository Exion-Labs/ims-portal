"use client";

import React, { useId, useRef } from "react";
import type { CustomerFinancialSummaryView, PaymentTerms } from "@ims/api-client";
import { cn, FormField, formatMoney, Input } from "@ims/ui";
import { CreditMeter } from "@/components/credit-meter";
import { addDays, formatDate } from "@/lib/finance";
import { creditDays, type PaymentSide } from "@/lib/payment-terms";

const CREDIT_OPTIONS: { value: PaymentTerms; label: string }[] = [
  { value: "NET_15", label: "15 days" },
  { value: "NET_30", label: "30 days" },
  { value: "NET_60", label: "60 days" },
  { value: "CUSTOM", label: "Choose a date" },
];

const TEXT = {
  sale: {
    question: "How will the customer pay?",
    later: "The customer pays later",
    delivery: "delivery",
    unpaid: "The order remains unpaid until you record the payment on the order.",
  },
  purchase: {
    question: "How will you pay the supplier?",
    later: "You pay the supplier later",
    delivery: "you receive the goods",
    unpaid: "The order remains unpaid until you record the payment to the supplier.",
  },
};

export interface PaymentTermsFieldsProps {
  side: PaymentSide;
  terms: PaymentTerms;
  dueDate: string;
  onTermsChange: (terms: PaymentTerms) => void;
  onDueDateChange: (dueDate: string) => void;
  /** Date of the latest delivery, from which the credit days count. */
  lastDeliveryDate?: string | null;
  /** Shows what the customer owes and the credit that remains. */
  customer?: CustomerFinancialSummaryView | null;
}

/** Asks whether the order is paid now or on credit, and for credit asks when payment is due. */
export function PaymentTermsFields({
  side,
  terms,
  dueDate,
  onTermsChange,
  onDueDateChange,
  lastDeliveryDate,
  customer,
}: PaymentTermsFieldsProps) {
  const id = useId();
  const text = TEXT[side];
  const onCredit = terms !== "DUE_ON_RECEIPT";
  const days = creditDays(terms);
  // Returning to credit restores the period that was selected before.
  const lastCredit = useRef<PaymentTerms>("NET_30");
  if (onCredit) lastCredit.current = terms;

  return (
    <fieldset className="space-y-3 rounded-lg border border-border px-3 pb-3">
      <legend className="px-1 text-[13px] font-medium text-foreground">{text.question}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Choice
          name={`${id}-how`}
          label="Pay now"
          note="Payment is due on the order date"
          checked={!onCredit}
          onSelect={() => onTermsChange("DUE_ON_RECEIPT")}
        />
        <Choice
          name={`${id}-how`}
          label="On credit"
          note={text.later}
          checked={onCredit}
          onSelect={() => onTermsChange(lastCredit.current)}
        />
      </div>

      {onCredit ? (
        <>
          <fieldset>
            <legend className="mb-1.5 text-xs text-muted-foreground">Pay within</legend>
            <div className="flex flex-wrap gap-2">
              {CREDIT_OPTIONS.map((o) => (
                <Choice
                  key={o.value}
                  compact
                  name={`${id}-days`}
                  label={o.label}
                  checked={terms === o.value}
                  onSelect={() => onTermsChange(o.value)}
                />
              ))}
            </div>
          </fieldset>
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
          {days !== null && (
            <p className="text-[13px]">
              {lastDeliveryDate ? (
                <>
                  Payment is due on <strong>{formatDate(addDays(lastDeliveryDate, days))}</strong>, {days} days after the
                  latest delivery.
                </>
              ) : (
                <>
                  Payment is due <strong>{days} days after {text.delivery}</strong>.
                </>
              )}
            </p>
          )}
          {customer && <CustomerCredit customer={customer} />}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">{text.unpaid}</p>
      )}
    </fieldset>
  );
}

function CustomerCredit({ customer }: { customer: CustomerFinancialSummaryView }) {
  const { creditLimit, creditPosition, defaultCurrency: currency } = customer;
  if (creditLimit == null || !creditPosition) {
    return <p className="text-xs text-muted-foreground">This customer has no credit limit.</p>;
  }
  const available = Number(creditPosition.availableCredit ?? 0);
  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
        <span>
          {customer.customerName} owes{" "}
          <strong className="font-mono">
            {currency} {formatMoney(creditPosition.creditUsed)}
          </strong>
        </span>
        <span className="text-muted-foreground">
          Limit <span className="font-mono">{formatMoney(creditLimit)}</span>
        </span>
      </div>
      <CreditMeter used={Number(creditPosition.creditUsed)} limit={Number(creditLimit)} />
      <p className={available < 0 ? "text-destructive" : "text-muted-foreground"}>
        {available < 0
          ? `The customer is ${currency} ${formatMoney(-available)} above the credit limit.`
          : `${currency} ${formatMoney(available)} of credit is available before this order.`}
      </p>
    </div>
  );
}

function Choice({
  name,
  label,
  note,
  checked,
  compact,
  onSelect,
}: {
  name: string;
  label: string;
  note?: string;
  checked: boolean;
  compact?: boolean;
  onSelect: () => void;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-2 rounded-lg border text-[13px] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
        compact ? "min-h-9 items-center px-3 py-1.5" : "px-3 py-2.5",
        checked ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
      )}
    >
      <input
        type="radio"
        name={name}
        aria-label={label}
        checked={checked}
        onChange={onSelect}
        className={cn("shrink-0 accent-[var(--primary)]", !compact && "mt-0.5")}
      />
      <span>
        <span className="font-medium">{label}</span>
        {note && <span className="block text-xs text-muted-foreground">{note}</span>}
      </span>
    </label>
  );
}
