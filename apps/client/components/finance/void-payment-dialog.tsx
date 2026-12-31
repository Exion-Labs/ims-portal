"use client";

import React, { useState } from "react";
import { apiFetch } from "@ims/api-client";
import { FormField, FormModal, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, toast } from "@ims/ui";
import { usePaymentAccounts } from "./money-account-field";

export interface VoidTarget {
  url: string;
  title: string;
  /** False when the entry used credit or an advance, so no money has to come back. */
  movesMoney: boolean;
}

const MISTAKE = "mistake";

/** Voids a payment. Once the books have started, it also asks whether the money went back through an account. */
export function VoidPaymentDialog({
  target,
  onClose,
  onVoided,
}: {
  target: VoidTarget | null;
  onClose: () => void;
  onVoided: () => void | Promise<void>;
}) {
  return target ? <Form key={target.url} target={target} onClose={onClose} onVoided={onVoided} /> : null;
}

function Form({ target, onClose, onVoided }: { target: VoidTarget; onClose: () => void; onVoided: () => void | Promise<void> }) {
  const { booksStarted, accounts } = usePaymentAccounts();
  const [reason, setReason] = useState("");
  const [returned, setReturned] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const asksAccount = booksStarted && target.movesMoney;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason.trim()) {
      setError("Enter the reason.");
      return;
    }
    if (asksAccount && !returned) {
      setError("Select what happened to the money.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await apiFetch(target.url, {
        method: "POST",
        body: JSON.stringify({
          reason: reason.trim(),
          ...(asksAccount && returned !== MISTAKE ? { moneyAccountId: returned } : {}),
        }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to void");
      setBusy(false);
      return;
    }
    toast.success("Voided", { description: target.title });
    onClose();
    await onVoided();
  }

  return (
    <FormModal
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Void ${target.title}`}
      maxWidthClass="sm:max-w-md"
      error={error}
      busy={busy}
      submitVariant="destructive"
      submitLabel={busy ? "Voiding…" : "Void"}
      onSubmit={handleSubmit}
    >
      <FormField label="Reason" required>
        <Input aria-label="Reason" maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      {asksAccount && (
        <FormField
          label="What happened to the money?"
          required
          hint="For a check returned by the bank, select the bank if the check had cleared, or the account for checks not yet cleared if it had not."
        >
          <Select value={returned} onValueChange={setReturned}>
            <SelectTrigger aria-label="What happened to the money?">
              <SelectValue placeholder="Select an answer" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={MISTAKE}>The entry was a mistake</SelectItem>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  It was returned through {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      )}
    </FormModal>
  );
}
