"use client";

import React from "react";
import { useDashboardData } from "../dashboard-data-context";

export function OrderVolume30dChart({ title }: { title?: string }) {
  const d = useDashboardData();
  const ordersIsLoading = (d.salesEnabled && d.salesLoading) || (d.purchasingEnabled && d.purchaseLoading);
  const ordersIsError = (d.salesEnabled && d.salesError) || (d.purchasingEnabled && d.purchaseError);

  const chartLeft = 36;
  const chartRight = 788;
  const chartTop = 22;
  const chartBottom = 160;
  const chartW = chartRight - chartLeft;
  const chartH = chartBottom - chartTop;
  const count = d.orderVolume30Days.days.length;
  const stepX = count > 1 ? chartW / (count - 1) : chartW;

  const soPoints = d.orderVolume30Days.days.map((day, idx) => ({
    x: chartLeft + idx * stepX,
    y: chartBottom - (day.so / d.orderVolume30Days.yMax) * chartH,
    day,
  }));
  const poPoints = d.orderVolume30Days.days.map((day, idx) => ({
    x: chartLeft + idx * stepX,
    y: chartBottom - (day.po / d.orderVolume30Days.yMax) * chartH,
    day,
  }));

  const buildPath = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const soLine = buildPath(soPoints);
  const poLine = buildPath(poPoints);
  const soArea = `${soLine} L${chartRight},${chartBottom} L${chartLeft},${chartBottom} Z`;
  const poArea = `${poLine} L${chartRight},${chartBottom} L${chartLeft},${chartBottom} Z`;
  const lastSo = soPoints[soPoints.length - 1];
  const lastPo = poPoints[poPoints.length - 1];

  return (
    <div className="rounded-[12px] border border-border bg-card shadow-xs">
      <div className="flex flex-col gap-3 border-b border-border px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-[15px] font-semibold text-foreground">
            {title || "30-Day Order Volume"}
          </h2>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            Daily Sales Orders &amp; Purchase Orders over the last 30 days
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3 text-[12px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-chart-1" />
              Sales Orders
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-chart-2" />
              Purchase Orders
            </span>
          </div>
          <div className="font-mono text-[13px] font-semibold tabular-nums text-foreground">
            {ordersIsLoading || ordersIsError
              ? "—"
              : `${d.orderVolume30Days.totalOrders} Total Orders`}
          </div>
        </div>
      </div>

      <div className="p-5">
        {ordersIsError ? (
          <div className="px-5 py-10 text-center text-[13px] text-muted-foreground">
            <div>Unable to load order volume data.</div>
            <button
              type="button"
              onClick={() => {
                if (d.salesError) d.refetchSales();
                if (d.purchaseError) d.refetchPurchase();
              }}
              className="mt-2 text-[12px] font-medium text-link hover:underline"
            >
              Retry
            </button>
          </div>
        ) : ordersIsLoading ? (
          <div className="px-5 py-10 text-center text-[13px] text-muted-foreground">
            Loading order volume…
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 800 185" className="h-[185px] w-full min-w-[540px]" role="img" aria-label="30-Day Order Volume">
              <defs>
                <linearGradient id="dash-so-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="dash-po-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-2)" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="var(--chart-2)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0, 1, 2, 3].map((step) => {
                const value = step * d.orderVolume30Days.yStep;
                const y = chartBottom - (value / d.orderVolume30Days.yMax) * chartH;
                return (
                  <g key={step}>
                    <line x1={chartLeft} y1={y} x2={chartRight} y2={y} className="stroke-border" strokeDasharray={step === 0 ? undefined : "3 3"} strokeWidth="1" />
                    <text x={chartLeft - 8} y={y + 3.5} textAnchor="end" className="fill-muted-foreground font-mono text-[10px]">
                      {value}
                    </text>
                  </g>
                );
              })}
              <path d={poArea} fill="url(#dash-po-area)" />
              <path d={soArea} fill="url(#dash-so-area)" />
              <path d={poLine} fill="none" stroke="var(--chart-2)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <path d={soLine} fill="none" stroke="var(--chart-1)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              {lastPo && <circle cx={lastPo.x} cy={lastPo.y} r="3.5" fill="var(--chart-2)" />}
              {lastSo && <circle cx={lastSo.x} cy={lastSo.y} r="3.5" fill="var(--chart-1)" />}
              {d.orderVolume30Days.days.map((day, idx) => {
                if (idx !== 0 && idx !== 7 && idx !== 14 && idx !== 21 && idx !== count - 1) return null;
                const x = chartLeft + idx * stepX;
                return (
                  <text key={day.key} x={x} y={178} textAnchor={idx === 0 ? "start" : idx === count - 1 ? "end" : "middle"} className="fill-muted-foreground font-mono text-[10px]">
                    {day.label}
                  </text>
                );
              })}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
