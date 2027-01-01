"use client";

import React from "react";
import Link from "next/link";
import { StatusBadge } from "@ims/ui";
import { RecordLink } from "@/components/record-link";
import { getStatusTone } from "@/components/order-status-badge";
import { DashboardAppointmentsWidget } from "@/components/appointments/dashboard-appointments-widget";
import { useDashboardData } from "../dashboard-data-context";

function formatOrderAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "LKR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency || "LKR"} ${amount.toFixed(2)}`;
  }
}

function getOrderStatusLabel(status: string, kind: "SO" | "PO"): string {
  switch (status) {
    case "SHIPPED":
      return "Shipped";
    case "COMPLETE":
      return kind === "PO" ? "Received" : "Complete";
    case "PLACED":
    case "IN_PROGRESS":
      return kind === "PO" ? "In Transit" : "In Progress";
    case "PENDING":
      return "Pending";
    case "ON_HOLD":
      return "On Hold";
    case "CANCELLED":
      return "Cancelled";
    default:
      return status;
  }
}

export function RecentOrdersPanel({ title }: { title?: string }) {
  const d = useDashboardData();
  const isLoading = (d.salesEnabled && d.salesLoading) || (d.purchasingEnabled && d.purchaseLoading);
  const isError = (d.salesEnabled && d.salesError) || (d.purchasingEnabled && d.purchaseError);

  return (
    <div className="h-full rounded-[12px] border border-border bg-card shadow-xs">
      <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-foreground">
          {title || "Recent Orders"}
        </h2>
        <Link
          href={d.salesEnabled ? "/sales" : "/purchasing"}
          className="text-[12px] font-medium text-link hover:underline"
        >
          View all
        </Link>
      </div>
      {isError ? (
        <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
          Unable to load recent orders.
        </div>
      ) : isLoading ? (
        <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
          Loading recent orders…
        </div>
      ) : d.recentOrders.length === 0 ? (
        <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
          No recent orders yet.
        </div>
      ) : (
        <div className="divide-y divide-border">
          {d.recentOrders.map((order) => (
            <RecordLink
              key={`${order.kind}-${order.id}`}
              href={order.href}
              className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[13px] font-semibold text-foreground">
                    {order.reference}
                  </span>
                  <StatusBadge
                    label={getOrderStatusLabel(order.status, order.kind)}
                    tone={getStatusTone(order.status)}
                    showDot={false}
                  />
                </div>
                <div className="mt-0.5 truncate text-[12px] text-muted-foreground">
                  {order.partner}
                </div>
              </div>
              <div className="shrink-0 font-mono text-[13px] font-medium tabular-nums text-foreground">
                {formatOrderAmount(order.amount, order.currency)}
              </div>
            </RecordLink>
          ))}
        </div>
      )}
    </div>
  );
}

export function LowStockListPanel({ title }: { title?: string }) {
  const d = useDashboardData();
  const isLoading =
    (d.partsEnabled && d.partsLoading) ||
    (d.stockEnabled && d.parts.length > 0 && d.stockSummariesLoading);
  const isError = (d.partsEnabled && d.partsError) || (d.stockEnabled && d.stockSummariesError);

  return (
    <div className="h-full rounded-[12px] border border-border bg-card shadow-xs">
      <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-foreground">
          {title || "Low Stock Alerts"}
        </h2>
        <Link
          href="/stock"
          className="text-[12px] font-medium text-link hover:underline"
        >
          View stock
        </Link>
      </div>
      {isError ? (
        <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
          <div>Unable to load stock alerts.</div>
          <button
            type="button"
            onClick={d.refetchStockAlerts}
            className="mt-2 text-[12px] font-medium text-link hover:underline"
          >
            Retry
          </button>
        </div>
      ) : isLoading ? (
        <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
          Loading stock alerts…
        </div>
      ) : d.lowStockAlerts.items.length === 0 ? (
        <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
          All items are above minimum stock levels.
        </div>
      ) : (
        <div className="divide-y divide-border">
          {d.lowStockAlerts.items.slice(0, 6).map((item) => (
            <RecordLink
              key={item.id}
              href={`/parts/${item.id}`}
              className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40"
            >
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-foreground">
                  {item.name}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {item.ipn}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-[12px] tabular-nums text-muted-foreground">
                  {item.onHand} / {item.minimumStock}
                </span>
                <StatusBadge
                  label={item.critical ? "Critical" : "Low"}
                  tone={item.critical ? "danger" : "warning"}
                  showDot={false}
                />
              </div>
            </RecordLink>
          ))}
        </div>
      )}
    </div>
  );
}

export function AppointmentsBoardPanel() {
  return <DashboardAppointmentsWidget />;
}
