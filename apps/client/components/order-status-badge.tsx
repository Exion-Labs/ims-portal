"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";
import { BadgeTone, StatusBadge } from "@ims/ui";

const STATUS_TONE_MAP: Record<string, BadgeTone> = {
  PENDING: "neutral",
  DRAFT: "neutral",
  PLACED: "primary",
  IN_PROGRESS: "warning",
  PRODUCTION: "warning",
  IN_TRANSIT: "warning",
  ON_HOLD: "warning",
  ATTENTION: "warning",
  QUARANTINED: "warning",
  RETURNED: "warning",
  COMPLETE: "success",
  SETTLED: "success",
  PARTIALLY_SETTLED: "warning",
  UNSETTLED: "neutral",
  SHIPPED: "success",
  OK: "success",
  ACTIVE: "success",
  PASS: "success",
  CANCELLED: "danger",
  DAMAGED: "danger",
  REJECTED: "danger",
  LOST: "danger",
  DESTROYED: "danger",
  FAIL: "danger",
  REVOKED: "danger",
  SUSPENDED: "danger",
  INVITED: "warning",
};

export function getStatusTone(status: string): BadgeTone {
  return STATUS_TONE_MAP[status.toUpperCase()] ?? "neutral";
}

export function OrderStatusBadge({
  status,
  label,
  showDot = true,
  className,
}: {
  status: string;
  /** Display text when it differs from the stored status. */
  label?: string;
  showDot?: boolean;
  className?: string;
}) {
  return (
    <StatusBadge
      label={label ?? status}
      tone={getStatusTone(status)}
      showDot={showDot}
      className={className}
    />
  );
}

export function OrderStatusStepper({
  steps,
  currentStatus,
}: {
  steps: readonly string[];
  currentStatus: string;
}) {
  const currentIdx = steps.indexOf(currentStatus);

  return (
    <div className="grid grid-cols-4 gap-1.5 rounded-[12px] border border-border bg-card p-2 sm:gap-2 sm:p-3">
      {steps.map((step, idx) => {
        const reached = currentIdx >= idx;
        return (
          <div
            key={step}
            className={`flex min-w-0 items-center justify-center gap-1 rounded-[8px] px-1.5 py-2 text-[10px] font-medium sm:justify-start sm:gap-2 sm:px-3 sm:text-[12px] ${
              reached
                ? "bg-[var(--brand-tint)] text-[var(--brand-primary)]"
                : "bg-background text-muted-foreground"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            <span className="truncate">{step}</span>
          </div>
        );
      })}
    </div>
  );
}
