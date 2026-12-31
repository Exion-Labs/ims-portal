import React from "react";
import { cn, formatMoney } from "@ims/ui";

/** Shows the credit in use, and optionally the amount that this order adds, against the credit limit. */
export function CreditMeter({ used, added = 0, limit }: { used: number; added?: number; limit: number }) {
  const total = used + added;
  const over = total > limit;
  const width = (value: number) => `${Math.min(100, (Math.max(0, value) / Math.max(limit, total, 1)) * 100)}%`;
  return (
    <div
      role="img"
      aria-label={`${formatMoney(total)} of ${formatMoney(limit)} used`}
      className="flex h-2 overflow-hidden rounded-full bg-muted"
    >
      <span className={over ? "bg-destructive" : "bg-primary"} style={{ width: width(used) }} />
      {added > 0 && (
        <span className={cn("border-l border-background", over ? "bg-destructive/60" : "bg-primary/50")} style={{ width: width(added) }} />
      )}
    </div>
  );
}
