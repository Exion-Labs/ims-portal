"use client";

import React, { useEffect, useState } from "react";
import { ApiError, type CreditLimitDetails } from "@ims/api-client";
import { Alert, AlertDescription, Button, FormField, FormModal, formatMoney, Input } from "@ims/ui";
import { CreditMeter } from "@/components/credit-meter";

/** The amounts behind a credit limit rejection, or null when the error has another cause. */
export function creditLimitDetails(err: unknown): CreditLimitDetails | null {
  return err instanceof ApiError && err.code === "CREDIT_LIMIT_EXCEEDED"
    ? ((err.details as CreditLimitDetails | undefined) ?? null)
    : null;
}

export interface CreditLimitDialogProps {
  /** The dialog is open while this is set. */
  details: CreditLimitDetails | null;
  customerName: string;
  canApprove: boolean;
  busy: boolean;
  paymentLabel?: string;
  onClose: () => void;
  onPayment: () => void;
  onApprove: (reason: string) => void;
}

/** Explains why the order was stopped and offers the two ways to continue: a payment or an approval. */
export function CreditLimitDialog({
  details,
  customerName,
  canApprove,
  busy,
  paymentLabel = "Record Payment",
  onClose,
  onPayment,
  onApprove,
}: CreditLimitDialogProps) {
  const [reason, setReason] = useState("");
  useEffect(() => setReason(""), [details]);

  if (!details) return null;
  const money = (value: number) => `${details.currency} ${formatMoney(value)}`;
  const used = Number(details.creditUsed);
  const order = Number(details.orderBalance);
  const paymentButton = (
    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onPayment}>
      {paymentLabel}
    </Button>
  );

  return (
    <FormModal
      open
      onOpenChange={(open) => !open && onClose()}
      title="Credit Limit Exceeded"
      description={`This order would place ${customerName} ${money(details.exceededBy)} above the credit limit.`}
      maxWidthClass="sm:max-w-md"
      busy={busy}
      submitLabel={canApprove ? "Approve and Continue" : paymentLabel}
      submitDisabled={canApprove && !reason.trim()}
      onSubmit={(e) => {
        e.preventDefault();
        if (canApprove) onApprove(reason.trim());
        else onPayment();
      }}
    >
      <CreditMeter used={used} added={order} limit={Number(details.creditLimit)} />
      <dl className="space-y-1.5 text-[13px]">
        <Row label="Owed before this order" value={money(used)} />
        <Row label="This order" value={money(order)} />
        <Row label="Total with this order" value={money(used + order)} strong />
        <Row label="Credit limit" value={money(details.creditLimit)} />
      </dl>
      {canApprove ? (
        <>
          <FormField label="Reason for approval" required hint="The reason is saved in the audit log.">
            <Input maxLength={500} value={reason} aria-label="Reason for approval" onChange={(e) => setReason(e.target.value)} />
          </FormField>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {paymentButton}
            <span>A payment of at least {money(details.exceededBy)} also resolves this.</span>
          </div>
        </>
      ) : (
        <Alert>
          <AlertDescription>
            Collect at least <strong>{money(details.exceededBy)}</strong> now, or ask a user who may approve credit to
            approve this order.
          </AlertDescription>
        </Alert>
      )}
    </FormModal>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t border-border pt-1.5 font-semibold" : ""}`}>
      <dt>{label}</dt>
      <dd className="font-mono">{value}</dd>
    </div>
  );
}
