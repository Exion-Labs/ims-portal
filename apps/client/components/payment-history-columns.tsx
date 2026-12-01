"use client";

import React from "react";
import { StatusBadge, SubTableColumn } from "@ims/ui";

export interface PaymentHistoryRow {
  id: string;
  paymentMethod: string;
  voided: boolean;
  paidAt: string;
  amount: number | string;
  currency: string;
  reference?: string | null;
  receiptNumber?: string | null;
  sourceRmaReference?: string | null;
  sourceRtvReference?: string | null;
}

/**
 * Builds shared ResponsiveSubTable columns for sales and purchase order payment histories.
 */
export function buildPaymentHistoryColumns<T extends PaymentHistoryRow>({
  refHeader,
  getReference,
  renderActions,
}: {
  refHeader: string;
  getReference: (row: T) => string;
  renderActions: (row: T) => React.ReactNode;
}): SubTableColumn<T>[] {
  return [
    {
      key: "method",
      header: "Method",
      cell: (p) => (
        <div className="text-xs">
          <span className={`font-medium ${p.voided ? "line-through text-muted-foreground" : ""}`}>
            {p.paymentMethod}
          </span>
          {p.voided && <StatusBadge label="VOIDED" tone="danger" showDot={false} className="ml-1.5" />}
        </div>
      ),
    },
    {
      key: "ref",
      header: refHeader,
      cell: (p) => (
        <span className="font-mono text-xs text-muted-foreground">
          {getReference(p)}
        </span>
      ),
    },
    {
      key: "date",
      header: "Paid At",
      cell: (p) => <span className="text-xs text-muted-foreground">{p.paidAt.slice(0, 10)}</span>,
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (p) => (
        <span className={`font-mono text-xs font-semibold ${p.voided ? "line-through text-muted-foreground" : ""}`}>
          {Number(p.amount).toFixed(2)} {p.currency}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: renderActions,
    },
  ];
}
