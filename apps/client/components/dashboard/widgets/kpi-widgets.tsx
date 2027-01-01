"use client";

import React from "react";
import Link from "next/link";
import { CalendarClock, Package, PieChart, ShoppingCart, Wallet } from "lucide-react";
import { useDashboardData } from "../dashboard-data-context";

function formatCurrency(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "LKR",
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency || "LKR"} ${amount.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
}

function KpiSparkline({
  values,
  color,
  gradientId,
}: {
  values: number[];
  color: string;
  gradientId: string;
}) {
  const width = 68;
  const height = 28;
  const padY = 4;
  const series = values.length >= 2 ? values : [0, ...values];
  const max = Math.max(1, ...series);
  const stepX = width / (series.length - 1);

  const points = series.map((v, idx) => ({
    x: idx * stepX,
    y: height - padY - (v / max) * (height - padY * 2),
  }));

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;
  const last = points[points.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.8" fill={color} />
    </svg>
  );
}

/** Shows how many of the owned stock lots have a cost, and so count toward the inventory value. */
function CostCoverageBar({ withCost, total }: { withCost: number; total: number }) {
  const label = `${withCost} of ${total} stock lots have a cost`;
  return (
    <div
      role="progressbar"
      aria-label="Stock lots with a cost"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={withCost}
      aria-valuetext={label}
      title={label}
      className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-amber-500/25"
    >
      <div className="h-full rounded-full bg-emerald-600" style={{ width: `${(withCost / total) * 100}%` }} />
    </div>
  );
}

export function InventoryValuationKpi({ title }: { title?: string }) {
  const d = useDashboardData();
  const valuation = d.stockValuation;

  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-[12px] border border-border bg-card p-4 shadow-xs">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
          <Wallet className="h-4 w-4" />
        </span>
        <span className="truncate text-[12px] font-medium text-muted-foreground">
          {title || "Total Inventory Value"}
        </span>
      </div>
      {d.stockValuationError ? (
        <div>
          <div className="font-mono text-[20px] font-semibold tracking-tight text-destructive">
            Unavailable
          </div>
          <div className="mt-0.5 text-[12px] text-muted-foreground">
            {d.stockValuationErrorMessage || "Failed to load inventory data"}
          </div>
        </div>
      ) : !valuation ? (
        <div>
          <div className="font-mono text-[20px] font-semibold tracking-tight text-muted-foreground">—</div>
          <div className="mt-0.5 text-[12px] text-muted-foreground">Loading inventory…</div>
        </div>
      ) : (
        <div>
          <div className="truncate font-mono text-[20px] font-semibold leading-tight tracking-tight tabular-nums text-foreground">
            {formatCurrency(valuation.totalValue, valuation.currency)}
          </div>
          {valuation.lotsWithoutCost > 0 ? (
            <>
              <div className="mt-1 flex items-baseline justify-between gap-2 text-[12px]">
                <Link
                  href="/stock?cost=missing"
                  className="truncate font-medium text-amber-700 hover:underline dark:text-amber-400"
                >
                  Incomplete: {valuation.lotsWithoutCost} without a cost
                </Link>
                <span className="shrink-0 tabular-nums text-muted-foreground" aria-hidden="true">
                  {valuation.lotCount - valuation.lotsWithoutCost} of {valuation.lotCount}
                </span>
              </div>
              <CostCoverageBar withCost={valuation.lotCount - valuation.lotsWithoutCost} total={valuation.lotCount} />
            </>
          ) : (
            <div className="mt-1 truncate text-[12px] text-muted-foreground">
              {valuation.totalUnits.toLocaleString("en-US")} units in {valuation.lotCount} stock lots
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function OpenSalesOrdersKpi({ title }: { title?: string }) {
  const d = useDashboardData();
  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-[12px] border border-border bg-card p-4 shadow-xs">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-link/12 text-link">
          <Package className="h-4 w-4" />
        </span>
        <span className="truncate text-[12px] font-medium text-muted-foreground">
          {title || "Open Sales Orders"}
        </span>
      </div>
      {!d.salesEnabled ? (
        <div className="text-[12px] text-muted-foreground">Sales module disabled</div>
      ) : d.salesError ? (
        <div>
          <div className="font-mono text-[20px] font-semibold tracking-tight text-destructive">
            Unavailable
          </div>
          <div className="mt-0.5 text-[12px] text-muted-foreground">
            {d.salesErrorMessage || "Failed to load sales orders"}
          </div>
        </div>
      ) : d.salesLoading ? (
        <div className="text-[12px] text-muted-foreground">Loading sales orders…</div>
      ) : (
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="font-mono text-[22px] font-semibold leading-tight tracking-tight tabular-nums text-foreground">
              {d.openSalesMetrics.count}
            </div>
            <div className="mt-1 truncate text-[12px] text-muted-foreground">
              {formatCurrency(d.openSalesMetrics.pendingValue, d.baseCurrency)} pending shipment
            </div>
          </div>
          <KpiSparkline values={d.recentSoSpark} color="var(--chart-1)" gradientId="kpi-spark-so" />
        </div>
      )}
    </div>
  );
}

export function OpenPurchaseOrdersKpi({ title }: { title?: string }) {
  const d = useDashboardData();
  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-[12px] border border-border bg-card p-4 shadow-xs">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-amber-500/14 text-amber-700 dark:text-amber-400">
          <ShoppingCart className="h-4 w-4" />
        </span>
        <span className="truncate text-[12px] font-medium text-muted-foreground">
          {title || "Open Purchase Orders"}
        </span>
      </div>
      {!d.purchasingEnabled ? (
        <div className="text-[12px] text-muted-foreground">Purchasing module disabled</div>
      ) : d.purchaseError ? (
        <div>
          <div className="font-mono text-[20px] font-semibold tracking-tight text-destructive">
            Unavailable
          </div>
          <div className="mt-0.5 text-[12px] text-muted-foreground">
            {d.purchaseErrorMessage || "Failed to load purchase orders"}
          </div>
        </div>
      ) : d.purchaseLoading ? (
        <div className="text-[12px] text-muted-foreground">Loading purchase orders…</div>
      ) : (
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="font-mono text-[22px] font-semibold leading-tight tracking-tight tabular-nums text-foreground">
              {d.openPurchaseMetrics.count}
            </div>
            <div className="mt-1 truncate text-[12px] text-muted-foreground">
              {d.openPurchaseMetrics.inTransit} in transit, {d.openPurchaseMetrics.awaitingReceipt}{" "}
              awaiting receipt
            </div>
          </div>
          <KpiSparkline values={d.recentPoSpark} color="var(--chart-2)" gradientId="kpi-spark-po" />
        </div>
      )}
    </div>
  );
}

export function LowStockAlertsKpi({ title }: { title?: string }) {
  const d = useDashboardData();
  const isLoading =
    (d.partsEnabled && d.partsLoading) ||
    (d.stockEnabled && d.parts.length > 0 && d.stockSummariesLoading);
  const isError = (d.partsEnabled && d.partsError) || (d.stockEnabled && d.stockSummariesError);

  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-[12px] border border-border bg-card p-4 shadow-xs">
      <div className="flex items-center gap-2.5">
        <span
          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${
            d.lowStockAlerts.items.length > 0
              ? "bg-red-500/12 text-red-700 dark:text-red-400"
              : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
          }`}
        >
          <PieChart className="h-4 w-4" />
        </span>
        <span className="truncate text-[12px] font-medium text-muted-foreground">
          {title || "Low Stock Alerts"}
        </span>
      </div>
      {!d.partsEnabled || !d.stockEnabled ? (
        <div className="text-[12px] text-muted-foreground">Stock alerts unavailable</div>
      ) : isError ? (
        <div>
          <div className="font-mono text-[20px] font-semibold tracking-tight text-destructive">
            Unavailable
          </div>
          <div className="mt-0.5 text-[12px] text-muted-foreground">
            {d.partsErrorMessage || d.stockSummariesErrorMessage || "Failed to load stock alerts"}
          </div>
        </div>
      ) : isLoading ? (
        <div className="text-[12px] text-muted-foreground">Loading stock alerts…</div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-[22px] font-semibold leading-tight tracking-tight tabular-nums text-foreground">
              {d.lowStockAlerts.items.length}
            </span>
            <span className="font-mono text-[12px] font-medium tabular-nums text-muted-foreground">
              {d.stockHealthPct}% healthy
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full rounded-full transition-all ${
                d.lowStockAlerts.items.length > 0 ? "bg-amber-500" : "bg-[#047857]"
              }`}
              style={{ width: `${d.stockHealthPct}%` }}
            />
          </div>
          <div
            className={`truncate text-[12px] font-medium ${
              d.lowStockAlerts.items.length > 0
                ? "text-red-700 dark:text-red-400"
                : "text-emerald-700 dark:text-emerald-400"
            }`}
          >
            {d.lowStockAlerts.items.length > 0
              ? `${d.lowStockAlerts.criticalCount} critical, ${d.lowStockAlerts.belowMinCount} below minimum`
              : "All items above minimum"}
          </div>
        </div>
      )}
    </div>
  );
}

export function TodaysAppointmentsKpi({ title }: { title?: string }) {
  const d = useDashboardData();
  const scheduled = d.todaysAppointments.filter((a) => a.status === "SCHEDULED").length;
  const arrived = d.todaysAppointments.filter((a) => a.status === "ARRIVED").length;
  const completed = d.todaysAppointments.filter((a) => a.status === "COMPLETED").length;

  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-[12px] border border-border bg-card p-4 shadow-xs">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-violet-500/12 text-violet-700 dark:text-violet-400">
          <CalendarClock className="h-4 w-4" />
        </span>
        <span className="truncate text-[12px] font-medium text-muted-foreground">
          {title || "Today's Appointments"}
        </span>
      </div>
      {!d.appointmentsEnabled ? (
        <div className="text-[12px] text-muted-foreground">Appointments disabled</div>
      ) : d.appointmentsError ? (
        <div className="font-mono text-[20px] font-semibold tracking-tight text-destructive">
          Unavailable
        </div>
      ) : d.appointmentsLoading ? (
        <div className="text-[12px] text-muted-foreground">Loading bookings…</div>
      ) : (
        <div>
          <div className="font-mono text-[22px] font-semibold leading-tight tracking-tight tabular-nums text-foreground">
            {d.todaysAppointments.length}
          </div>
          <div className="mt-1 truncate text-[12px] text-muted-foreground">
            {scheduled} waiting · {arrived} arrived · {completed} done
          </div>
        </div>
      )}
    </div>
  );
}
