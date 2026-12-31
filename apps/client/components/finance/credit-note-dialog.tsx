"use client";

import React, { useState } from "react";
import { apiFetch, type SalesOrderView } from "@ims/api-client";
import { FormField, FormModal, formatMoney, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, toast } from "@ims/ui";
import { parseAmount } from "./finance-form";
import { useMoneyAccount } from "./money-account-field";
import { MONEY_METHODS } from "@/lib/finance";

const KEEP = "keep";

/** Reduces the price of goods already delivered. Goods that come back are recorded as a customer return instead. */
export function CreditNoteDialog({ order, onClose, onIssued }: { order: SalesOrderView; onClose: () => void; onIssued: () => void | Promise<void> }) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [method, setMethod] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const value = parseAmount(amount);
  const toOrder = Math.min(value ?? 0, Number(order.balanceDue ?? 0));
  const unused = Math.round(((value ?? 0) - toOrder) * 100) / 100;
  const paysBack = unused > 0 && method !== "" && method !== KEEP;
  const account = useMoneyAccount(method, paysBack);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem =
      value === null
        ? "Enter an amount greater than 0, with at most two decimals."
        : !reason.trim()
          ? "Enter the reason."
          : unused > 0 && !method
            ? "Select what happens to the amount already paid."
            : account.missing
              ? "Select the cash or bank account."
              : null;
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await apiFetch(`/api/v1/sales-orders/${order.id}/credit-notes`, {
        method: "POST",
        body: JSON.stringify({ amount: value, reason: reason.trim(), ...(paysBack ? { refundMethod: method, ...account.body } : {}) }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to issue the credit note");
      setBusy(false);
      return;
    }
    toast.success("Credit note issued", { description: order.reference });
    onClose();
    await onIssued();
  }

  return (
    <FormModal
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Issue Credit Note · ${order.reference}`}
      description="Reduces the price of goods or services already delivered. If goods come back, record a customer return instead."
      maxWidthClass="sm:max-w-md"
      error={error}
      busy={busy}
      submitLabel={busy ? "Saving…" : "Issue Credit Note"}
      onSubmit={handleSubmit}
    >
      <FormField label={`Amount (${order.currency})`} required>
        <Input inputMode="decimal" aria-label="Amount" className="font-mono" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </FormField>
      <FormField label="Reason" required>
        <Input aria-label="Reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      {value !== null && toOrder > 0 && (
        <p className="text-[13px] text-muted-foreground">
          {order.currency} {formatMoney(toOrder)} reduces the amount still owed on this order.
        </p>
      )}
      {unused > 0 && (
        <FormField label={`Already Paid: ${order.currency} ${formatMoney(unused)}`} required>
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger aria-label="Already paid amount">
              <SelectValue placeholder="Select what happens to it" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={KEEP}>Keep as customer credit</SelectItem>
              {MONEY_METHODS.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  Pay back now: {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      )}
      {account.field}
    </FormModal>
  );
}
