"use client";

import React, { useState } from "react";
import { apiFetch, type CustomerPaymentReceiptView } from "@ims/api-client";
import { FormField, FormModal, formatMoney, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, toast } from "@ims/ui";
import { parseAmount } from "./finance-form";
import { useMoneyAccount } from "./money-account-field";
import { MONEY_METHODS } from "@/lib/finance";

/** Pays the unused credit of a receipt or credit note back to the customer. */
export function RefundCreditDialog({
  receipt,
  onClose,
  onRefunded,
}: {
  receipt: CustomerPaymentReceiptView;
  onClose: () => void;
  onRefunded: () => void | Promise<void>;
}) {
  const [amount, setAmount] = useState(Number(receipt.unappliedAmount).toFixed(2));
  const [method, setMethod] = useState("CASH");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const account = useMoneyAccount(method);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const value = parseAmount(amount);
    if (value === null || value > Number(receipt.unappliedAmount)) {
      setError(`Enter an amount greater than 0 and at most ${formatMoney(receipt.unappliedAmount)}.`);
      return;
    }
    if (account.missing) {
      setError("Select the cash or bank account.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await apiFetch(`/api/v1/sales-orders/customer-receipts/${receipt.id}/refunds`, {
        method: "POST",
        body: JSON.stringify({ amount: value, paymentMethod: method, reference: reference.trim() || null, ...account.body }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record the refund");
      setBusy(false);
      return;
    }
    toast.success("Refund recorded", { description: receipt.receiptNumber });
    onClose();
    await onRefunded();
  }

  return (
    <FormModal
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Pay Back Credit · ${receipt.receiptNumber}`}
      maxWidthClass="sm:max-w-md"
      error={error}
      busy={busy}
      submitLabel={busy ? "Saving…" : "Record Refund"}
      onSubmit={handleSubmit}
    >
      <FormField label={`Amount (${receipt.currency})`} required>
        <Input inputMode="decimal" aria-label="Amount" className="font-mono" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </FormField>
      <FormField label="Payment Method" required>
        <Select value={method} onValueChange={setMethod}>
          <SelectTrigger aria-label="Payment Method">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MONEY_METHODS.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      {account.field}
      <FormField label="Reference">
        <Input aria-label="Reference" maxLength={128} value={reference} onChange={(e) => setReference(e.target.value)} />
      </FormField>
    </FormModal>
  );
}
