"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  PageResponse,
  PartView,
  PurchaseOrderView,
  SalesOrderView,
  StockItemView,
  StockSummaryView,
} from "@ims/api-client";
import { Card, LoadingScreen } from "@ims/ui";
import { useEntitlements } from "@/lib/entitlements";
import { Boxes, Cpu, Package, ShoppingCart } from "lucide-react";

const OPEN_SO_STATUSES = new Set(["PENDING", "IN_PROGRESS"]);
const OPEN_PO_STATUSES = new Set(["PENDING", "PLACED", "IN_PROGRESS"]);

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

function getOrderStatusPill(status: string, kind: "SO" | "PO"): { label: string; className: string } {
  switch (status) {
    case "SHIPPED":
      return {
        label: "Shipped",
        className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
      };
    case "COMPLETE":
      return {
        label: kind === "PO" ? "Received" : "Complete",
        className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
      };
    case "PLACED":
    case "IN_PROGRESS":
      return {
        label: kind === "PO" ? "In Transit" : "In Progress",
        className: "bg-blue-50 text-[#1D4ED8] border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
      };
    case "PENDING":
      return {
        label: "Pending",
        className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
      };
    case "ON_HOLD":
      return {
        label: "On Hold",
        className: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
      };
    case "CANCELLED":
      return {
        label: "Cancelled",
        className: "bg-muted text-muted-foreground border-border",
      };
    default:
      return {
        label: status,
        className: "bg-muted text-muted-foreground border-border",
      };
  }
}

function toDayKey(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export default function DashboardPage() {
  const { me, isLoading, hasFeature } = useEntitlements();
  const baseCurrency = me?.baseCurrency ?? "LKR";

  const salesEnabled = !isLoading && hasFeature("SALES");
  const purchasingEnabled = !isLoading && hasFeature("PURCHASING");
  const partsEnabled = !isLoading && hasFeature("PARTS");
  const stockEnabled = !isLoading && hasFeature("STOCK");

  const { data: salesPage } = useQuery({
    queryKey: ["dashboard", "sales-orders"],
    queryFn: () => apiFetch<PageResponse<SalesOrderView>>("/api/v1/sales-orders?page=0&size=100"),
    enabled: salesEnabled,
  });

  const { data: purchasePage } = useQuery({
    queryKey: ["dashboard", "purchase-orders"],
    queryFn: () =>
      apiFetch<PageResponse<PurchaseOrderView>>("/api/v1/purchase-orders?page=0&size=100"),
    enabled: purchasingEnabled,
  });

  const { data: partsPage } = useQuery({
    queryKey: ["dashboard", "parts"],
    queryFn: () => apiFetch<PageResponse<PartView>>("/api/v1/parts?page=0&size=200"),
    enabled: partsEnabled,
  });

  const { data: stockItemsPage } = useQuery({
    queryKey: ["dashboard", "stock-items"],
    queryFn: () => apiFetch<PageResponse<StockItemView>>("/api/v1/stock-items?page=0&size=200"),
    enabled: stockEnabled,
  });

  const { data: stockSummaries } = useQuery({
    queryKey: ["dashboard", "stock-summaries"],
    queryFn: () => apiFetch<StockSummaryView[]>("/api/v1/stock/summaries"),
    enabled: stockEnabled,
  });

  const salesOrders = useMemo(() => salesPage?.content ?? [], [salesPage]);
  const purchaseOrders = useMemo(() => purchasePage?.content ?? [], [purchasePage]);
  const parts = useMemo(() => partsPage?.content ?? [], [partsPage]);
  const stockItems = useMemo(() => stockItemsPage?.content ?? [], [stockItemsPage]);

  const inventoryMetrics = useMemo(() => {
    let totalValue = 0;
    let totalUnits = 0;
    for (const item of stockItems) {
      totalUnits += item.quantity ?? 0;
      totalValue += (item.quantity ?? 0) * (item.purchasePrice ?? 0);
    }
    return {
      totalValue,
      totalUnits,
      partsCount: me?.usage?.MAX_PARTS ?? parts.length,
    };
  }, [stockItems, me?.usage?.MAX_PARTS, parts.length]);

  const openSalesMetrics = useMemo(() => {
    const open = salesOrders.filter((o) => OPEN_SO_STATUSES.has(o.status));
    const pendingValue = open.reduce(
      (sum, o) => sum + (o.totalAmountInBase ?? o.totalAmount ?? 0),
      0
    );
    return { count: open.length, pendingValue };
  }, [salesOrders]);

  const openPurchaseMetrics = useMemo(() => {
    const open = purchaseOrders.filter((o) => OPEN_PO_STATUSES.has(o.status));
    const inTransit = open.filter((o) => o.status === "PLACED" || o.status === "IN_PROGRESS").length;
    const awaitingReceipt = open.filter((o) => o.status === "PENDING").length;
    return { count: open.length, inTransit, awaitingReceipt };
  }, [purchaseOrders]);

  const lowStockAlerts = useMemo(() => {
    const summaryByPart = new Map<string, number>();
    for (const s of stockSummaries ?? []) {
      summaryByPart.set(s.partId, s.inStock ?? 0);
    }
    const alerts = parts
      .filter((p) => p.minimumStock > 0)
      .map((p) => {
        const onHand = summaryByPart.get(p.id) ?? 0;
        return {
          id: p.id,
          name: p.name,
          ipn: p.ipn,
          minimumStock: p.minimumStock,
          onHand,
          critical: onHand <= Math.floor(p.minimumStock * 0.3),
        };
      })
      .filter((p) => p.onHand < p.minimumStock)
      .sort((a, b) => Number(b.critical) - Number(a.critical) || a.onHand - b.onHand);

    const criticalCount = alerts.filter((a) => a.critical).length;
    const belowMinCount = alerts.length - criticalCount;
    return { items: alerts, criticalCount, belowMinCount };
  }, [parts, stockSummaries]);

  const orderVolume30Days = useMemo(() => {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const days: { key: string; label: string; so: number; po: number }[] = [];
    const indexByKey = new Map<string, number>();

    for (let i = 29; i >= 0; i--) {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
      indexByKey.set(key, days.length);
      days.push({ key, label, so: 0, po: 0 });
    }

    for (const so of salesOrders) {
      const key = toDayKey(so.orderDate ?? so.createdAt);
      if (key && indexByKey.has(key)) {
        days[indexByKey.get(key)!].so += 1;
      }
    }

    for (const po of purchaseOrders) {
      const key = toDayKey(po.createdAt);
      if (key && indexByKey.has(key)) {
        days[indexByKey.get(key)!].po += 1;
      }
    }

    const totalOrders = days.reduce((sum, d) => sum + d.so + d.po, 0);
    const maxDaily = Math.max(15, ...days.map((d) => d.so + d.po));
    const yStep = Math.ceil(maxDaily / 3 / 5) * 5;
    const yMax = yStep * 3;

    return { days, totalOrders, yMax, yStep };
  }, [salesOrders, purchaseOrders]);

  const recentOrders = useMemo(() => {
    const combined = [
      ...salesOrders.map((o) => ({
        id: o.id,
        kind: "SO" as const,
        reference: o.reference,
        partner: o.customerName,
        status: o.status,
        amount: o.totalAmount ?? 0,
        currency: o.currency || baseCurrency,
        href: `/sales/${o.id}`,
        sortDate: o.orderDate ?? o.createdAt ?? "",
      })),
      ...purchaseOrders.map((o) => ({
        id: o.id,
        kind: "PO" as const,
        reference: o.reference,
        partner: o.supplierName,
        status: o.status,
        amount: o.totalAmount ?? 0,
        currency: o.currency || baseCurrency,
        href: `/purchasing/${o.id}`,
        sortDate: o.createdAt ?? "",
      })),
    ];
    combined.sort((a, b) => b.sortDate.localeCompare(a.sortDate));
    return combined.slice(0, 5);
  }, [salesOrders, purchaseOrders, baseCurrency]);

  if (isLoading) {
    return <LoadingScreen fullScreen description="Loading dashboard…" />;
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[12px] border border-border bg-card p-4 shadow-xs">
          <div className="text-[12px] font-medium text-muted-foreground">
            Total Inventory Value
          </div>
          <div className="mt-1.5 font-mono text-[22px] font-semibold tracking-tight tabular-nums text-foreground">
            {formatCurrency(inventoryMetrics.totalValue, baseCurrency)}
          </div>
          <div className="mt-1 text-[12px] font-medium text-emerald-700 dark:text-emerald-400">
            {inventoryMetrics.totalUnits.toLocaleString("en-US")} units across{" "}
            {inventoryMetrics.partsCount} parts
          </div>
        </div>

        <div className="rounded-[12px] border border-border bg-card p-4 shadow-xs">
          <div className="text-[12px] font-medium text-muted-foreground">Open Sales Orders</div>
          <div className="mt-1.5 font-mono text-[22px] font-semibold tracking-tight tabular-nums text-foreground">
            {openSalesMetrics.count}
          </div>
          <div className="mt-1 text-[12px] text-muted-foreground">
            {formatCurrency(openSalesMetrics.pendingValue, baseCurrency)} pending shipment
          </div>
        </div>

        <div className="rounded-[12px] border border-border bg-card p-4 shadow-xs">
          <div className="text-[12px] font-medium text-muted-foreground">
            Open Purchase Orders
          </div>
          <div className="mt-1.5 font-mono text-[22px] font-semibold tracking-tight tabular-nums text-foreground">
            {openPurchaseMetrics.count}
          </div>
          <div className="mt-1 text-[12px] text-muted-foreground">
            {openPurchaseMetrics.inTransit} in transit, {openPurchaseMetrics.awaitingReceipt}{" "}
            awaiting receipt
          </div>
        </div>

        <div className="rounded-[12px] border border-border bg-card p-4 shadow-xs">
          <div className="text-[12px] font-medium text-muted-foreground">Low Stock Alerts</div>
          <div className="mt-1.5 font-mono text-[22px] font-semibold tracking-tight tabular-nums text-foreground">
            {lowStockAlerts.items.length}
          </div>
          <div
            className={`mt-1 text-[12px] font-medium ${
              lowStockAlerts.items.length > 0
                ? "text-red-700 dark:text-red-400"
                : "text-emerald-700 dark:text-emerald-400"
            }`}
          >
            {lowStockAlerts.items.length > 0
              ? `${lowStockAlerts.criticalCount} critical, ${lowStockAlerts.belowMinCount} below minimum`
              : "All parts above minimum"}
          </div>
        </div>
      </div>

      {/* Mobile Quick Business Actions */}
      {(hasFeature("PARTS") ||
        hasFeature("STOCK") ||
        hasFeature("SALES") ||
        hasFeature("PURCHASING")) && (
        <div className="space-y-2 md:hidden">
          <div className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
            Quick Business Actions
          </div>
          <div className="grid grid-cols-2 gap-3">
            {hasFeature("PARTS") && (
              <Link href="/parts" className="block">
                <Card className="h-full border-[var(--border-brand)] bg-[var(--brand-tint)]/40 p-3.5 transition-colors hover:border-primary">
                  <Cpu className="h-5 w-5 text-primary" />
                  <div className="mt-2 text-[14px] font-semibold text-foreground">
                    Check Items &amp; Price
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    Search SKUs &amp; prices
                  </p>
                </Card>
              </Link>
            )}
            {hasFeature("STOCK") && (
              <Link href="/stock" className="block">
                <Card className="h-full p-3.5 transition-colors hover:border-primary">
                  <Boxes className="h-5 w-5 text-primary" />
                  <div className="mt-2 text-[14px] font-semibold text-foreground">
                    Stock &amp; Scan
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    Count, adjust &amp; move
                  </p>
                </Card>
              </Link>
            )}
            {hasFeature("SALES") && (
              <Link href="/sales" className="block">
                <Card className="h-full p-3.5 transition-colors hover:border-primary">
                  <Package className="h-5 w-5 text-primary" />
                  <div className="mt-2 text-[14px] font-semibold text-foreground">
                    Sales Orders
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    Create &amp; ship orders
                  </p>
                </Card>
              </Link>
            )}
            {hasFeature("PURCHASING") && (
              <Link href="/purchasing" className="block">
                <Card className="h-full p-3.5 transition-colors hover:border-primary">
                  <ShoppingCart className="h-5 w-5 text-primary" />
                  <div className="mt-2 text-[14px] font-semibold text-foreground">
                    Purchase Orders
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    Receive inbound stock
                  </p>
                </Card>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* 30-Day Order Volume Chart */}
      <div className="rounded-[12px] border border-border bg-card p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-foreground">30-Day Order Volume</h2>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              Daily Sales Orders &amp; Purchase Orders over the last 30 days
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3 text-[12px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#1D4ED8]" />
                Sales Orders
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                Purchase Orders
              </span>
            </div>
            <div className="font-mono text-[13px] font-semibold tabular-nums text-foreground">
              {orderVolume30Days.totalOrders} Total Orders
            </div>
          </div>
        </div>

        <div className="w-full">
          <svg
            className="h-auto w-full"
            viewBox="0 0 800 195"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            role="img"
            aria-label="30-Day Order Volume Chart"
          >
            {[0, 1, 2, 3].map((stepIdx) => {
              const y = 160 - stepIdx * 45;
              const val = stepIdx * orderVolume30Days.yStep;
              return (
                <g key={stepIdx}>
                  <line
                    x1="36"
                    y1={y}
                    x2="788"
                    y2={y}
                    className="stroke-muted"
                    strokeWidth="1"
                  />
                  <text
                    x="26"
                    y={y + 4}
                    textAnchor="end"
                    fill="#71717A"
                    fontSize="11"
                    fontFamily="ui-monospace, monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {orderVolume30Days.days.map((day, idx) => {
              const x = 44 + idx * 25;
              const chartHeight = 135;
              const soHeight = Math.round((day.so / orderVolume30Days.yMax) * chartHeight);
              const poHeight = Math.round((day.po / orderVolume30Days.yMax) * chartHeight);
              const soY = 160 - soHeight;
              const poGap = day.so > 0 && day.po > 0 ? 2 : 0;
              const poY = soY - poGap - poHeight;
              const showLabel = idx === 0 || idx === 7 || idx === 14 || idx === 21 || idx === 29;

              return (
                <g key={day.key}>
                  {soHeight > 0 ? (
                    <rect x={x} y={soY} width="14" height={soHeight} rx="2" fill="#1D4ED8">
                      <title>{`${day.label}: ${day.so} Sales Orders`}</title>
                    </rect>
                  ) : null}
                  {poHeight > 0 ? (
                    <rect x={x} y={poY} width="14" height={poHeight} rx="2" fill="#10B981">
                      <title>{`${day.label}: ${day.po} Purchase Orders`}</title>
                    </rect>
                  ) : null}
                  {soHeight === 0 && poHeight === 0 ? (
                    <rect
                      x={x}
                      y={157}
                      width="14"
                      height="3"
                      rx="1.5"
                      className="fill-muted"
                    >
                      <title>{`${day.label}: 0 orders`}</title>
                    </rect>
                  ) : null}
                  {showLabel && (
                    <text
                      x={x + 7}
                      y="182"
                      textAnchor={idx === 29 ? "end" : idx === 0 ? "start" : "middle"}
                      fill="#71717A"
                      fontSize="11"
                    >
                      {day.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Bottom 2-Column Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Recent Sales & Purchase Orders */}
        <div className="min-w-0 overflow-hidden rounded-[12px] border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="text-[15px] font-semibold text-foreground">
              Recent Sales &amp; Purchase Orders
            </h2>
            <Link
              className="text-[12px] font-medium text-[#1D4ED8] hover:underline dark:text-blue-400"
              href={salesEnabled ? "/sales" : "/purchasing"}
            >
              View all
            </Link>
          </div>
          <div className="overflow-x-auto">
            {recentOrders.length === 0 ? (
              <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
                No recent sales or purchase orders yet.
              </div>
            ) : (
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-5 py-2.5">Reference</th>
                    <th className="px-4 py-2.5">Partner</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentOrders.map((order) => {
                    const pill = getOrderStatusPill(order.status, order.kind);
                    return (
                      <tr key={`${order.kind}-${order.id}`} className="hover:bg-muted/30">
                        <td className="px-5 py-3 font-mono font-medium text-foreground">
                          <Link href={order.href} className="hover:underline">
                            {order.reference}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-foreground">{order.partner}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${pill.className}`}
                          >
                            {pill.label}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-foreground">
                          {formatOrderAmount(order.amount, order.currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Low Stock & Reorder Alerts */}
        <div className="min-w-0 overflow-hidden rounded-[12px] border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="text-[15px] font-semibold text-foreground">
              Low Stock &amp; Reorder Alerts
            </h2>
            <Link
              className="text-[12px] font-medium text-[#1D4ED8] hover:underline dark:text-blue-400"
              href="/stock"
            >
              Manage stock
            </Link>
          </div>
          <div className="divide-y divide-border">
            {lowStockAlerts.items.length === 0 ? (
              <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
                All tracked parts are currently above their minimum stock threshold.
              </div>
            ) : (
              lowStockAlerts.items.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold text-foreground">
                      {item.name}
                    </div>
                    <div className="mt-0.5 text-[12px] text-muted-foreground">
                      Min: <span className="font-mono">{item.minimumStock}</span> · On Hand:{" "}
                      <span
                        className={`font-mono font-medium ${
                          item.critical
                            ? "text-red-700 dark:text-red-400"
                            : "text-amber-700 dark:text-amber-400"
                        }`}
                      >
                        {item.onHand}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {item.critical ? (
                      <span className="inline-flex items-center rounded-full border border-[var(--border-danger)] bg-[var(--status-danger-bg)] px-2.5 py-0.5 text-[11px] font-medium text-red-700 dark:text-red-400">
                        Critical
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                        Low Stock
                      </span>
                    )}
                    <Link
                      className="text-[12px] font-medium text-[#1D4ED8] hover:underline dark:text-blue-400"
                      href="/purchasing"
                    >
                      Reorder
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
