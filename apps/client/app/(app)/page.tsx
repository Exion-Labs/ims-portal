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
import { Card, LoadingScreen, StatusBadge } from "@ims/ui";
import { getStatusTone } from "@/components/order-status-badge";
import { DashboardAppointmentsWidget } from "@/components/appointments/dashboard-appointments-widget";
import { useEntitlements } from "@/lib/entitlements";
import { Boxes, Cpu, Package, PieChart, ShoppingCart, Wallet } from "lucide-react";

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

type PaginatedResult<T> = PageResponse<T> & { last?: boolean };

async function fetchAllPages<T>(
  basePath: string,
  pageSize = 200,
  maxPages = 50
): Promise<T[]> {
  const items: T[] = [];
  for (let page = 0; page < maxPages; page++) {
    const separator = basePath.includes("?") ? "&" : "?";
    const res = await apiFetch<PaginatedResult<T>>(
      `${basePath}${separator}page=${page}&size=${pageSize}&sort=createdAt,desc`
    );
    const content = res?.content ?? [];
    items.push(...content);
    const totalPages = res?.totalPages ?? 1;
    if (res?.last === true || page >= totalPages - 1 || content.length === 0) {
      break;
    }
  }
  return items;
}

function toTimestamp(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  const ts = Date.parse(dateStr);
  return Number.isNaN(ts) ? 0 : ts;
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

  const points = series.map((v, idx) => {
    const x = idx * stepX;
    const y = height - padY - (v / max) * (height - padY * 2);
    return { x, y };
  });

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

function toDayKey(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export default function DashboardPage() {
  const { me, isLoading, hasFeature, hasPermission } = useEntitlements();
  const baseCurrency = me?.baseCurrency ?? "LKR";

  const salesEnabled = !isLoading && hasFeature("SALES");
  const appointmentsEnabled =
    !isLoading && hasFeature("APPOINTMENTS") && hasPermission("ORDER:VIEW");
  const purchasingEnabled = !isLoading && hasFeature("PURCHASING");
  const partsEnabled = !isLoading && hasFeature("PARTS");
  const stockEnabled = !isLoading && hasFeature("STOCK");

  const {
    data: salesOrders = [],
    isLoading: salesLoading,
    isError: salesError,
    error: salesErrorObj,
    refetch: refetchSales,
  } = useQuery({
    queryKey: ["dashboard", "sales-orders"],
    queryFn: () => fetchAllPages<SalesOrderView>("/api/v1/sales-orders", 100),
    enabled: salesEnabled,
  });

  const {
    data: purchaseOrders = [],
    isLoading: purchaseLoading,
    isError: purchaseError,
    error: purchaseErrorObj,
    refetch: refetchPurchase,
  } = useQuery({
    queryKey: ["dashboard", "purchase-orders"],
    queryFn: () => fetchAllPages<PurchaseOrderView>("/api/v1/purchase-orders", 100),
    enabled: purchasingEnabled,
  });

  const {
    data: parts = [],
    isLoading: partsLoading,
    isError: partsError,
    error: partsErrorObj,
    refetch: refetchParts,
  } = useQuery({
    queryKey: ["dashboard", "parts"],
    queryFn: () => fetchAllPages<PartView>("/api/v1/parts", 200),
    enabled: partsEnabled,
  });

  const {
    data: stockItems = [],
    isLoading: stockItemsLoading,
    isError: stockItemsError,
    error: stockItemsErrorObj,
    refetch: refetchStockItems,
  } = useQuery({
    queryKey: ["dashboard", "stock-items"],
    queryFn: () => fetchAllPages<StockItemView>("/api/v1/stock-items", 200),
    enabled: stockEnabled,
  });

  const partIds = useMemo(() => parts.map((p) => p.id), [parts]);

  const {
    data: stockSummaries,
    isLoading: stockSummariesLoading,
    isError: stockSummariesError,
    error: stockSummariesErrorObj,
    refetch: refetchStockSummaries,
  } = useQuery({
    queryKey: ["dashboard", "stock-summaries", partIds],
    queryFn: async () => {
      const merged: Record<string, StockSummaryView> = {};
      for (let i = 0; i < partIds.length; i += 500) {
        const batch = partIds.slice(i, i + 500);
        const res = await apiFetch<Record<string, StockSummaryView>>(
          "/api/v1/stock/summaries",
          {
            method: "POST",
            body: JSON.stringify({ partIds: batch }),
          }
        );
        Object.assign(merged, res);
      }
      return merged;
    },
    enabled: stockEnabled && partIds.length > 0,
  });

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
    if (!stockSummaries) {
      return { items: [], criticalCount: 0, belowMinCount: 0 };
    }
    const alerts = parts
      .filter((p) => p.minimumStock > 0)
      .map((p) => {
        const onHand = stockSummaries[p.id]?.inStock ?? 0;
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
        sortDate: o.createdAt ?? o.orderDate ?? "",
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
    combined.sort(
      (a, b) =>
        toTimestamp(b.sortDate) - toTimestamp(a.sortDate) ||
        b.sortDate.localeCompare(a.sortDate)
    );
    return combined.slice(0, 5);
  }, [salesOrders, purchaseOrders, baseCurrency]);

  const { recentSoSpark, recentPoSpark, combinedOrderSpark } = useMemo(() => {
    // Bucket 30 days into 10 x 3-day intervals so sparklines stay smooth and match the 30-day chart
    const bucket = (arr: number[]) => {
      const out: number[] = [];
      for (let i = 0; i < arr.length; i += 3) {
        out.push(arr.slice(i, i + 3).reduce((sum, n) => sum + n, 0));
      }
      return out;
    };
    return {
      recentSoSpark: bucket(orderVolume30Days.days.map((d) => d.so)),
      recentPoSpark: bucket(orderVolume30Days.days.map((d) => d.po)),
      combinedOrderSpark: bucket(orderVolume30Days.days.map((d) => d.so + d.po)),
    };
  }, [orderVolume30Days.days]);
  const stockHealthPct = useMemo(() => {
    const total = parts.length;
    if (total === 0) return 100;
    const healthy = Math.max(0, total - lowStockAlerts.items.length);
    return Math.round((healthy / total) * 100);
  }, [parts.length, lowStockAlerts.items.length]);

  const inventoryIsLoading =
    (stockEnabled && stockItemsLoading) || (partsEnabled && partsLoading);
  const inventoryIsError =
    (stockEnabled && stockItemsError) || (partsEnabled && partsError);

  const ordersIsLoading =
    (salesEnabled && salesLoading) || (purchasingEnabled && purchaseLoading);
  const ordersIsError =
    (salesEnabled && salesError) || (purchasingEnabled && purchaseError);

  const lowStockIsLoading =
    (partsEnabled && partsLoading) ||
    (stockEnabled && partIds.length > 0 && stockSummariesLoading);
  const lowStockIsError =
    (partsEnabled && partsError) || (stockEnabled && stockSummariesError);

  if (isLoading) {
    return <LoadingScreen fullScreen description="Loading dashboard…" />;
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Inventory Value */}
        <div className="flex flex-col justify-between gap-3 rounded-[12px] border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
              <Wallet className="h-4 w-4" />
            </span>
            <span className="truncate text-[12px] font-medium text-muted-foreground">
              Total Inventory Value
            </span>
          </div>
          {inventoryIsError ? (
            <div>
              <div className="font-mono text-[20px] font-semibold tracking-tight text-destructive">
                Unavailable
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">
                {(stockItemsErrorObj || partsErrorObj)?.message ?? "Failed to load inventory data"}
              </div>
            </div>
          ) : inventoryIsLoading ? (
            <div>
              <div className="font-mono text-[20px] font-semibold tracking-tight text-muted-foreground">
                —
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">Loading inventory…</div>
            </div>
          ) : (
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-mono text-[20px] font-semibold leading-tight tracking-tight tabular-nums text-foreground">
                  {formatCurrency(inventoryMetrics.totalValue, baseCurrency)}
                </div>
                <div className="mt-1 truncate text-[12px] text-muted-foreground">
                  {inventoryMetrics.totalUnits.toLocaleString("en-US")} units across{" "}
                  {inventoryMetrics.partsCount} parts
                </div>
              </div>
              <KpiSparkline
                values={combinedOrderSpark}
                color="#047857"
                gradientId="kpi-spark-inv"
              />
            </div>
          )}
        </div>

        {/* Open Sales Orders */}
        <div className="flex flex-col justify-between gap-3 rounded-[12px] border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-blue-500/12 text-blue-700 dark:text-blue-400">
              <Package className="h-4 w-4" />
            </span>
            <span className="truncate text-[12px] font-medium text-muted-foreground">
              Open Sales Orders
            </span>
          </div>
          {!salesEnabled ? (
            <div>
              <div className="font-mono text-[20px] font-semibold tracking-tight text-muted-foreground">
                —
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">Sales module disabled</div>
            </div>
          ) : salesError ? (
            <div>
              <div className="font-mono text-[20px] font-semibold tracking-tight text-destructive">
                Unavailable
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">
                {salesErrorObj?.message ?? "Failed to load sales orders"}
              </div>
            </div>
          ) : salesLoading ? (
            <div>
              <div className="font-mono text-[20px] font-semibold tracking-tight text-muted-foreground">
                —
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">Loading sales orders…</div>
            </div>
          ) : (
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-[22px] font-semibold leading-tight tracking-tight tabular-nums text-foreground">
                  {openSalesMetrics.count}
                </div>
                <div className="mt-1 truncate text-[12px] text-muted-foreground">
                  {formatCurrency(openSalesMetrics.pendingValue, baseCurrency)} pending shipment
                </div>
              </div>
              <KpiSparkline
                values={recentSoSpark}
                color="#1D4ED8"
                gradientId="kpi-spark-so"
              />
            </div>
          )}
        </div>

        {/* Open Purchase Orders */}
        <div className="flex flex-col justify-between gap-3 rounded-[12px] border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-amber-500/14 text-amber-700 dark:text-amber-400">
              <ShoppingCart className="h-4 w-4" />
            </span>
            <span className="truncate text-[12px] font-medium text-muted-foreground">
              Open Purchase Orders
            </span>
          </div>
          {!purchasingEnabled ? (
            <div>
              <div className="font-mono text-[20px] font-semibold tracking-tight text-muted-foreground">
                —
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">
                Purchasing module disabled
              </div>
            </div>
          ) : purchaseError ? (
            <div>
              <div className="font-mono text-[20px] font-semibold tracking-tight text-destructive">
                Unavailable
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">
                {purchaseErrorObj?.message ?? "Failed to load purchase orders"}
              </div>
            </div>
          ) : purchaseLoading ? (
            <div>
              <div className="font-mono text-[20px] font-semibold tracking-tight text-muted-foreground">
                —
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">
                Loading purchase orders…
              </div>
            </div>
          ) : (
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-[22px] font-semibold leading-tight tracking-tight tabular-nums text-foreground">
                  {openPurchaseMetrics.count}
                </div>
                <div className="mt-1 truncate text-[12px] text-muted-foreground">
                  {openPurchaseMetrics.inTransit} in transit, {openPurchaseMetrics.awaitingReceipt}{" "}
                  awaiting receipt
                </div>
              </div>
              <KpiSparkline
                values={recentPoSpark}
                color="#D97706"
                gradientId="kpi-spark-po"
              />
            </div>
          )}
        </div>

        {/* Low Stock Alerts (Stock Health bar) */}
        <div className="flex flex-col justify-between gap-3 rounded-[12px] border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${
                lowStockAlerts.items.length > 0
                  ? "bg-red-500/12 text-red-700 dark:text-red-400"
                  : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
              }`}
            >
              <PieChart className="h-4 w-4" />
            </span>
            <span className="truncate text-[12px] font-medium text-muted-foreground">
              Low Stock Alerts
            </span>
          </div>
          {!partsEnabled || !stockEnabled ? (
            <div>
              <div className="font-mono text-[20px] font-semibold tracking-tight text-muted-foreground">
                —
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">
                Stock alerts unavailable
              </div>
            </div>
          ) : lowStockIsError ? (
            <div>
              <div className="font-mono text-[20px] font-semibold tracking-tight text-destructive">
                Unavailable
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">
                {(partsErrorObj || stockSummariesErrorObj)?.message ?? "Failed to load stock alerts"}
              </div>
            </div>
          ) : lowStockIsLoading ? (
            <div>
              <div className="font-mono text-[20px] font-semibold tracking-tight text-muted-foreground">
                —
              </div>
              <div className="mt-0.5 text-[12px] text-muted-foreground">Loading stock alerts…</div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[22px] font-semibold leading-tight tracking-tight tabular-nums text-foreground">
                  {lowStockAlerts.items.length}
                </span>
                <span className="font-mono text-[12px] font-medium tabular-nums text-muted-foreground">
                  {stockHealthPct}% healthy
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-all ${
                    lowStockAlerts.items.length > 0 ? "bg-amber-500" : "bg-[#047857]"
                  }`}
                  style={{ width: `${stockHealthPct}%` }}
                />
              </div>
              <div
                className={`truncate text-[12px] font-medium ${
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
          )}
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

      {/* Appointments Widget (gated on APPOINTMENTS feature toggle) */}
      {appointmentsEnabled && <DashboardAppointmentsWidget />}

      {/* 30-Day Order Volume Chart */}
      <div className="rounded-[12px] border border-border bg-card shadow-xs">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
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
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#047857]" />
                Purchase Orders
              </span>
            </div>
            <div className="font-mono text-[13px] font-semibold tabular-nums text-foreground">
              {ordersIsLoading || ordersIsError
                ? "—"
                : `${orderVolume30Days.totalOrders} Total Orders`}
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
                  if (salesError) void refetchSales();
                  if (purchaseError) void refetchPurchase();
                }}
                className="mt-2 text-[12px] font-medium text-[#1D4ED8] hover:underline dark:text-blue-400"
              >
                Retry
              </button>
            </div>
          ) : ordersIsLoading ? (
            <div className="px-5 py-10 text-center text-[13px] text-muted-foreground">
              Loading order volume…
            </div>
          ) : (() => {
            const chartLeft = 36;
            const chartRight = 788;
            const chartTop = 22;
            const chartBottom = 160;
            const chartW = chartRight - chartLeft;
            const chartH = chartBottom - chartTop;
            const count = orderVolume30Days.days.length;
            const stepX = count > 1 ? chartW / (count - 1) : chartW;

            const soPoints = orderVolume30Days.days.map((day, idx) => ({
              x: chartLeft + idx * stepX,
              y: chartBottom - (day.so / orderVolume30Days.yMax) * chartH,
              day,
            }));
            const poPoints = orderVolume30Days.days.map((day, idx) => ({
              x: chartLeft + idx * stepX,
              y: chartBottom - (day.po / orderVolume30Days.yMax) * chartH,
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
              <div className="w-full">
                <svg
                  className="h-auto w-full"
                  viewBox="0 0 800 190"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  role="img"
                  aria-label="30-Day Order Volume Chart"
                >
                  <defs>
                    <linearGradient id="chart-area-so" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="chart-area-po" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#047857" stopOpacity="0.20" />
                      <stop offset="100%" stopColor="#047857" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {[0, 1, 2, 3].map((stepIdx) => {
                    const y = chartBottom - stepIdx * (chartH / 3);
                    const val = stepIdx * orderVolume30Days.yStep;
                    return (
                      <g key={stepIdx}>
                        <line
                          x1={chartLeft}
                          y1={y}
                          x2={chartRight}
                          y2={y}
                          className="stroke-border"
                          strokeWidth="1"
                          strokeDasharray={stepIdx === 0 ? undefined : "3 3"}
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

                  <path d={soArea} fill="url(#chart-area-so)" />
                  <path
                    d={soLine}
                    fill="none"
                    stroke="#1D4ED8"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  <path d={poArea} fill="url(#chart-area-po)" />
                  <path
                    d={poLine}
                    fill="none"
                    stroke="#047857"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {soPoints.map((pt, idx) => (
                    <circle
                      key={`so-${pt.day.key}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={idx === count - 1 ? 3.5 : 3}
                      fill="#1D4ED8"
                      fillOpacity={idx === count - 1 || pt.day.so > 0 ? 1 : 0}
                    >
                      <title>{`${pt.day.label}: ${pt.day.so} Sales Orders, ${pt.day.po} Purchase Orders`}</title>
                    </circle>
                  ))}

                  {poPoints.map((pt, idx) => (
                    <circle
                      key={`po-${pt.day.key}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={idx === count - 1 ? 3.5 : 2.5}
                      fill="#047857"
                      fillOpacity={idx === count - 1 || pt.day.po > 0 ? 1 : 0}
                    >
                      <title>{`${pt.day.label}: ${pt.day.so} Sales Orders, ${pt.day.po} Purchase Orders`}</title>
                    </circle>
                  ))}

                  {lastSo && <circle cx={lastSo.x} cy={lastSo.y} r="3.5" fill="#1D4ED8" />}
                  {lastPo && <circle cx={lastPo.x} cy={lastPo.y} r="3.5" fill="#047857" />}

                  {orderVolume30Days.days.map((day, idx) => {
                    const showLabel =
                      idx === 0 || idx === 7 || idx === 14 || idx === 21 || idx === 29;
                    if (!showLabel) return null;
                    const x = chartLeft + idx * stepX;
                    return (
                      <text
                        key={`lbl-${day.key}`}
                        x={x}
                        y="180"
                        textAnchor={idx === 29 ? "end" : idx === 0 ? "start" : "middle"}
                        fill="#71717A"
                        fontSize="11"
                      >
                        {day.label}
                      </text>
                    );
                  })}
                </svg>
              </div>
            );
          })()}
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
            {ordersIsError ? (
              <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
                <div>Unable to load recent orders.</div>
                <button
                  type="button"
                  onClick={() => {
                    if (salesError) void refetchSales();
                    if (purchaseError) void refetchPurchase();
                  }}
                  className="mt-2 text-[12px] font-medium text-[#1D4ED8] hover:underline dark:text-blue-400"
                >
                  Retry
                </button>
              </div>
            ) : ordersIsLoading ? (
              <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
                Loading recent orders…
              </div>
            ) : recentOrders.length === 0 ? (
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
                  {recentOrders.map((order) => (
                    <tr key={`${order.kind}-${order.id}`} className="hover:bg-muted/30">
                      <td className="px-5 py-3 font-mono font-medium text-foreground">
                        <Link href={order.href} className="hover:underline">
                          {order.reference}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-foreground">{order.partner}</td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={getOrderStatusLabel(order.status, order.kind)}
                          tone={getStatusTone(order.status)}
                        />
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-foreground">
                        {formatOrderAmount(order.amount, order.currency)}
                      </td>
                    </tr>
                  ))}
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
            {!partsEnabled || !stockEnabled ? (
              <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
                Stock alerts are unavailable for your current plan.
              </div>
            ) : lowStockIsError ? (
              <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
                <div>Unable to load low stock alerts.</div>
                <button
                  type="button"
                  onClick={() => {
                    if (partsError) void refetchParts();
                    if (stockSummariesError) void refetchStockSummaries();
                    if (stockItemsError) void refetchStockItems();
                  }}
                  className="mt-2 text-[12px] font-medium text-[#1D4ED8] hover:underline dark:text-blue-400"
                >
                  Retry
                </button>
              </div>
            ) : lowStockIsLoading ? (
              <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
                Loading low stock alerts…
              </div>
            ) : lowStockAlerts.items.length === 0 ? (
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
                            ? "text-[var(--status-danger-fg)]"
                            : "text-[var(--status-warning-fg)]"
                        }`}
                      >
                        {item.onHand}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {item.critical ? (
                      <StatusBadge label="Critical" tone="danger" />
                    ) : (
                      <StatusBadge label="Low Stock" tone="warning" />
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
