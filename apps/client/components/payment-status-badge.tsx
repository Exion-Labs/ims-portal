"use client";

import React from "react";
import { BadgeTone, StatusBadge } from "@ims/ui";

const PAYMENT_TONE_MAP: Record<string, BadgeTone> = {
  PAID: "success",
  PARTIALLY_PAID: "warning",
  UNPAID: "neutral",
};

const PAYMENT_LABEL_MAP: Record<string, string> = {
  PAID: "PAID",
  PARTIALLY_PAID: "PARTIAL",
  UNPAID: "UNPAID",
};

export function PaymentStatusBadge({
  paymentStatus,
  overdue = false,
  daysOverdue = 0,
  className,
}: {
  paymentStatus: string;
  overdue?: boolean;
  daysOverdue?: number;
  className?: string;
}) {
  const key = (paymentStatus || "UNPAID").toUpperCase();
  const tone = PAYMENT_TONE_MAP[key] ?? "neutral";
  const label = PAYMENT_LABEL_MAP[key] ?? key;

  return (
    <span className={`inline-flex items-center gap-1.5 ${className ?? ""}`}>
      <StatusBadge label={label} tone={tone} showDot />
      {overdue && key !== "PAID" && (
        <StatusBadge
          label={daysOverdue > 0 ? `OVERDUE ${daysOverdue}d` : "OVERDUE"}
          tone="danger"
          showDot={false}
        />
      )}
    </span>
  );
}
