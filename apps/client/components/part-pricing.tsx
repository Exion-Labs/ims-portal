"use client";

import React from "react";
import Link from "next/link";
import type { PartCostFiguresView } from "@ims/api-client";
import { cn, formatMoney } from "@ims/ui";
import { RecordLink } from "@/components/record-link";
import { useEntitlements } from "@/lib/entitlements";
import { partMargin, usePartCostFigures } from "@/lib/part-cost-figures";

interface PartPricingProps {
  partId: string;
  unit: string;
  isService: boolean;
  currency: string;
  costPrice: number | null;
  sellingPrice: number | null;
  taxRate: number | null;
}

/** Services have no stock, and only some users may see what the stock cost. */
function useVisibleCostFigures(partId: string, isService: boolean) {
  const { hasFeature, hasPermission } = useEntitlements();
  const visible =
    !isService && hasFeature("STOCK") && (hasPermission("STOCK:COST") || hasPermission("FINANCE:VIEW"));
  return { visible, ...usePartCostFigures(partId, visible) };
}

function PriceBox({
  label,
  value,
  note,
  className,
}: {
  label: string;
  value: string;
  note?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="rounded-[8px] border border-border bg-background p-3">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={cn("mt-1 font-mono text-[16px] font-semibold text-foreground", className)}>{value}</div>
      {note && <div className="mt-1 text-[12px] text-muted-foreground">{note}</div>}
    </div>
  );
}

function averageCostBox(figures: PartCostFiguresView, unit: string, canEnterCost: boolean) {
  const { averageCost, unitsWithCost, unitsWithoutCost, currency } = figures;
  if (averageCost !== null) {
    return {
      value: `${currency} ${formatMoney(averageCost)}`,
      note: `From ${unitsWithCost} ${unit}.${unitsWithoutCost > 0 ? ` ${unitsWithoutCost} ${unit} have no cost.` : ""}`,
    };
  }
  if (unitsWithoutCost === 0) return { value: "No stock" };
  return {
    value: "Not known",
    note: canEnterCost ? (
      <Link href="/stock/missing-costs" className="font-medium text-primary hover:underline">
        Enter the missing cost
      </Link>
    ) : (
      `${unitsWithoutCost} ${unit} have no cost.`
    ),
  };
}

function lastPurchaseBox({ lastPurchase, currency }: PartCostFiguresView) {
  if (!lastPurchase) return { value: "No purchases yet" };
  return {
    value: `${currency} ${formatMoney(lastPurchase.unitCost)}`,
    note: (
      <>
        {lastPurchase.purchaseOrderId && (
          <>
            <RecordLink
              href={`/purchasing/${lastPurchase.purchaseOrderId}`}
              className="font-medium text-primary hover:underline"
            >
              {lastPurchase.poReference}
            </RecordLink>
            {", "}
          </>
        )}
        {lastPurchase.receivedOn}
      </>
    ),
  };
}

export function PartPricing({
  partId,
  unit,
  isService,
  currency,
  costPrice,
  sellingPrice,
  taxRate,
}: PartPricingProps) {
  const { hasPermission } = useEntitlements();
  const { visible, data: figures, isError } = useVisibleCostFigures(partId, isService);
  const price = (value: number | null) => (value !== null ? `${currency} ${formatMoney(value)}` : "Not set");
  // Without the figures, a margin from the Cost Price could be taken for the one from the average cost.
  const margin = visible && !figures ? null : partMargin({ sellingPrice, costPrice, priceCurrency: currency, figures });
  const pending = { value: isError ? "Unavailable" : "…" };

  return (
    <div className="mt-4 grid grid-cols-2 gap-3">
      <PriceBox label="Cost Price" value={price(costPrice)} />
      <PriceBox label="Selling Price" value={price(sellingPrice)} className="text-primary" />
      {visible && (
        <>
          <PriceBox
            label="Average Cost in Stock"
            {...(figures ? averageCostBox(figures, unit, hasPermission("STOCK:COST")) : pending)}
          />
          <PriceBox label="Last Purchase Cost" {...(figures ? lastPurchaseBox(figures) : pending)} />
        </>
      )}
      <PriceBox
        label="Gross Margin"
        value={margin ? `${margin.percent.toFixed(1)}%` : "—"}
        note={margin && `Based on ${margin.basis}`}
        className={
          margin && margin.percent < 0 ? "text-[var(--status-danger-fg)]" : "text-[var(--status-success-fg)]"
        }
      />
      <PriceBox label="Tax Rate" value={taxRate !== null ? `${taxRate}%` : "—"} />
    </div>
  );
}

/** Shows the calculated costs beside the price fields. It never fills in a field. */
export function PartCostHint({ partId, isService }: { partId: string; isService: boolean }) {
  const { data: figures } = useVisibleCostFigures(partId, isService);
  if (!figures) return null;
  const { averageCost, lastPurchase, currency } = figures;
  const costs = [
    averageCost !== null && `Average cost in stock: ${currency} ${formatMoney(averageCost)}.`,
    lastPurchase && `Last purchase cost: ${currency} ${formatMoney(lastPurchase.unitCost)}.`,
  ].filter(Boolean);
  if (costs.length === 0) return null;
  return <p className="text-[12px] text-muted-foreground">{costs.join(" ")}</p>;
}
