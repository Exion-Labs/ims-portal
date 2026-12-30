"use client";

import React from "react";
import { formatMoney } from "@ims/ui";

export interface OrderAmountCellProps {
  totalAmount?: number | string | null;
  currency: string;
  balanceDue?: number | string | null;
  status: string;
  totalDiscountAmount?: number | string | null;
  tenantBaseCurrency?: string | null;
  totalAmountInBase?: number | string | null;
  className?: string;
}

/**
 * Renders an order's total, remaining balance due, discount, and optional base-currency equivalent.
 */
export function OrderAmountCell({
  totalAmount,
  currency,
  balanceDue,
  status,
  totalDiscountAmount,
  tenantBaseCurrency,
  totalAmountInBase,
  className = "text-xs",
}: OrderAmountCellProps) {
  const due = Number(balanceDue ?? 0);
  const discount = Number(totalDiscountAmount ?? 0);

  return (
    <div className={`text-right font-mono ${className}`}>
      <div className="font-semibold text-[var(--text-primary)]">
        {formatMoney(totalAmount ?? 0)} {currency}
      </div>
      {due > 0 && status !== "CANCELLED" && (
        <div className="text-[11px] text-[var(--status-warning-fg)]">
          Due: {formatMoney(due)} {currency}
        </div>
      )}
      {discount > 0 && (
        <div className="text-[11px] text-[var(--status-success-fg)]">
          Disc: -{formatMoney(discount)} {currency}
        </div>
      )}
      {tenantBaseCurrency && currency !== tenantBaseCurrency && totalAmountInBase != null && (
        <div className="text-[11px] text-[var(--text-muted)]">
          ≈ {formatMoney(totalAmountInBase)} {tenantBaseCurrency}
        </div>
      )}
    </div>
  );
}
