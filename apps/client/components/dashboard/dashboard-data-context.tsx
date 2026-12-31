"use client";

import React, { createContext, useContext, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  AppointmentView,
  DashboardWidgetInstance,
  PageResponse,
  PartView,
  PurchaseOrderView,
  SalesOrderView,
  StockItemView,
  StockSummaryView,
} from "@ims/api-client";
import { useEntitlements } from "@/lib/entitlements";
import {
  getLocalDayBoundsISO,
  getTodayLocalISO,
  toLocalDateISO,
} from "@/components/appointments/appointment-helpers";

const OPEN_SO_STATUSES = new Set(["PENDING", "IN_PROGRESS"]);
const OPEN_PO_STATUSES = new Set(["PENDING", "PLACED", "IN_PROGRESS"]);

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

function toDayKey(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function toTimestamp(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  const ts = Date.parse(dateStr);
  return Number.isNaN(ts) ? 0 : ts;
}

export interface LowStockAlertItem {
  id: string;
  name: string;
  ipn: string;
  minimumStock: number;
  onHand: number;
  critical: boolean;
}

export interface OrderVolumeDay {
  key: string;
  label: string;
  so: number;
  po: number;
}

export interface RecentOrderItem {
  id: string;
  kind: "SO" | "PO";
  reference: string;
  partner: string;
  status: string;
  amount: number;
  currency: string;
  href: string;
  sortDate: string;
}

export interface DashboardDataContextValue {
  baseCurrency: string;
  salesEnabled: boolean;
  purchasingEnabled: boolean;
  partsEnabled: boolean;
  stockEnabled: boolean;
  appointmentsEnabled: boolean;

  salesOrders: SalesOrderView[];
  salesLoading: boolean;
  salesError: boolean;
  salesErrorMessage?: string;
  refetchSales: () => void;

  purchaseOrders: PurchaseOrderView[];
  purchaseLoading: boolean;
  purchaseError: boolean;
  purchaseErrorMessage?: string;
  refetchPurchase: () => void;

  parts: PartView[];
  partsLoading: boolean;
  partsError: boolean;
  partsErrorMessage?: string;
  refetchParts: () => void;

  stockItems: StockItemView[];
  stockItemsLoading: boolean;
  stockItemsError: boolean;
  stockItemsErrorMessage?: string;

  stockSummariesLoading: boolean;
  stockSummariesError: boolean;
  stockSummariesErrorMessage?: string;
  refetchStockAlerts: () => void;

  todaysAppointments: AppointmentView[];
  appointmentsLoading: boolean;
  appointmentsError: boolean;

  inventoryMetrics: { totalValue: number; totalUnits: number; partsCount: number };
  openSalesMetrics: { count: number; pendingValue: number };
  openPurchaseMetrics: { count: number; inTransit: number; awaitingReceipt: number };
  lowStockAlerts: { items: LowStockAlertItem[]; criticalCount: number; belowMinCount: number };
  stockHealthPct: number;
  orderVolume30Days: { days: OrderVolumeDay[]; totalOrders: number; yMax: number; yStep: number };
  recentSoSpark: number[];
  recentPoSpark: number[];
  combinedOrderSpark: number[];
  recentOrders: RecentOrderItem[];
}

const DashboardDataContext = createContext<DashboardDataContextValue | null>(null);

export function useDashboardData(): DashboardDataContextValue {
  const ctx = useContext(DashboardDataContext);
  if (!ctx) {
    throw new Error("useDashboardData must be used inside DashboardDataProvider");
  }
  return ctx;
}

export function DashboardDataProvider({
  widgets,
  children,
}: {
  widgets: DashboardWidgetInstance[];
  children: React.ReactNode;
}) {
  const { me, isLoading, hasFeature, hasPermission } = useEntitlements();
  const baseCurrency = me?.baseCurrency ?? "LKR";

  const activeTypes = useMemo(() => new Set(widgets.map((w) => w.type)), [widgets]);

  const needSales =
    activeTypes.has("kpi.open_sales_orders") ||
    activeTypes.has("kpi.inventory_valuation") ||
    activeTypes.has("chart.order_volume_30d") ||
    activeTypes.has("panel.recent_orders");
  const needPurchasing =
    activeTypes.has("kpi.open_purchase_orders") ||
    activeTypes.has("kpi.inventory_valuation") ||
    activeTypes.has("chart.order_volume_30d") ||
    activeTypes.has("panel.recent_orders");
  const needParts =
    activeTypes.has("kpi.inventory_valuation") ||
    activeTypes.has("kpi.low_stock_alerts") ||
    activeTypes.has("panel.low_stock_list");
  const needStockItems = activeTypes.has("kpi.inventory_valuation");
  const needStockSummaries =
    activeTypes.has("kpi.low_stock_alerts") || activeTypes.has("panel.low_stock_list");
  const needAppointmentsKpi = activeTypes.has("kpi.todays_appointments");

  const salesEnabled = !isLoading && hasFeature("SALES");
  const purchasingEnabled = !isLoading && hasFeature("PURCHASING");
  const partsEnabled = !isLoading && hasFeature("PARTS");
  const stockEnabled = !isLoading && hasFeature("STOCK");
  const appointmentsEnabled =
    !isLoading && hasFeature("APPOINTMENTS") && hasPermission("ORDER:VIEW");

  const salesQ = useQuery({
    queryKey: ["dashboard", "sales-orders"],
    queryFn: () => fetchAllPages<SalesOrderView>("/api/v1/sales-orders", 100),
    enabled: salesEnabled && needSales,
  });

  const poQ = useQuery({
    queryKey: ["dashboard", "purchase-orders"],
    queryFn: () => fetchAllPages<PurchaseOrderView>("/api/v1/purchase-orders", 100),
    enabled: purchasingEnabled && needPurchasing,
  });

  const partsQ = useQuery({
    queryKey: ["dashboard", "parts"],
    queryFn: () => fetchAllPages<PartView>("/api/v1/parts", 200),
    enabled: partsEnabled && needParts,
  });

  const stockItemsQ = useQuery({
    queryKey: ["dashboard", "stock-items"],
    queryFn: () => fetchAllPages<StockItemView>("/api/v1/stock-items", 200),
    enabled: stockEnabled && needStockItems,
  });

  const parts = partsQ.data ?? [];
  const partIds = useMemo(() => parts.map((p) => p.id), [parts]);

  const stockSummariesQ = useQuery({
    queryKey: ["dashboard", "stock-summaries", partIds],
    queryFn: async () => {
      const merged: Record<string, StockSummaryView> = {};
      for (let i = 0; i < partIds.length; i += 500) {
        const batch = partIds.slice(i, i + 500);
        const res = await apiFetch<Record<string, StockSummaryView>>(
          "/api/v1/stock/summaries",
          { method: "POST", body: JSON.stringify({ partIds: batch }) }
        );
        Object.assign(merged, res);
      }
      return merged;
    },
    enabled: stockEnabled && needStockSummaries && partIds.length > 0,
  });

  const todayISO = getTodayLocalISO();
  const appointmentsQ = useQuery({
    queryKey: ["dashboard", "appointments-today", todayISO],
    queryFn: async () => {
      const { from, to } = getLocalDayBoundsISO(todayISO);
      const items: AppointmentView[] = [];
      let totalPages = 1;
      for (let page = 0; page < totalPages; page++) {
        const params = new URLSearchParams({
          from,
          to,
          page: String(page),
          size: "200",
          sort: "scheduledAt,asc",
        });
        const res = await apiFetch<PageResponse<AppointmentView>>(
          `/api/v1/appointments?${params.toString()}`
        );
        items.push(...(res?.content ?? []));
        totalPages = res?.totalPages ?? 1;
      }
      return items;
    },
    enabled: appointmentsEnabled && needAppointmentsKpi,
  });

  const salesOrders = salesQ.data ?? [];
  const purchaseOrders = poQ.data ?? [];
  const stockItems = stockItemsQ.data ?? [];
  const stockSummaries = stockSummariesQ.data;

  const todaysAppointments = useMemo(() => {
    const all = appointmentsQ.data ?? [];
    return all.filter((a) => toLocalDateISO(new Date(a.scheduledAt)) === todayISO);
  }, [appointmentsQ.data, todayISO]);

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
    const inTransit = open.filter(
      (o) => o.status === "PLACED" || o.status === "IN_PROGRESS"
    ).length;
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

  const stockHealthPct = useMemo(() => {
    const total = parts.filter((p) => p.itemType !== "SERVICE").length;
    if (total === 0) return 100;
    const healthy = Math.max(0, total - lowStockAlerts.items.length);
    return Math.round((healthy / total) * 100);
  }, [parts, lowStockAlerts.items.length]);

  const orderVolume30Days = useMemo(() => {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const days: OrderVolumeDay[] = [];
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
      if (key && indexByKey.has(key)) days[indexByKey.get(key)!].so += 1;
    }
    for (const po of purchaseOrders) {
      const key = toDayKey(po.createdAt);
      if (key && indexByKey.has(key)) days[indexByKey.get(key)!].po += 1;
    }

    const totalOrders = days.reduce((sum, d) => sum + d.so + d.po, 0);
    const maxDaily = Math.max(15, ...days.map((d) => d.so + d.po));
    const yStep = Math.ceil(maxDaily / 3 / 5) * 5;
    const yMax = yStep * 3;
    return { days, totalOrders, yMax, yStep };
  }, [salesOrders, purchaseOrders]);

  const { recentSoSpark, recentPoSpark, combinedOrderSpark } = useMemo(() => {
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

  const recentOrders = useMemo(() => {
    const combined: RecentOrderItem[] = [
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

  const value: DashboardDataContextValue = {
    baseCurrency,
    salesEnabled,
    purchasingEnabled,
    partsEnabled,
    stockEnabled,
    appointmentsEnabled,
    salesOrders,
    salesLoading: salesQ.isLoading,
    salesError: salesQ.isError,
    salesErrorMessage: salesQ.error?.message,
    refetchSales: () => void salesQ.refetch(),
    purchaseOrders,
    purchaseLoading: poQ.isLoading,
    purchaseError: poQ.isError,
    purchaseErrorMessage: poQ.error?.message,
    refetchPurchase: () => void poQ.refetch(),
    parts,
    partsLoading: partsQ.isLoading,
    partsError: partsQ.isError,
    partsErrorMessage: partsQ.error?.message,
    refetchParts: () => void partsQ.refetch(),
    stockItems,
    stockItemsLoading: stockItemsQ.isLoading,
    stockItemsError: stockItemsQ.isError,
    stockItemsErrorMessage: stockItemsQ.error?.message,
    stockSummariesLoading: stockSummariesQ.isLoading,
    stockSummariesError: stockSummariesQ.isError,
    stockSummariesErrorMessage: stockSummariesQ.error?.message,
    refetchStockAlerts: () => {
      if (partsQ.isError) void partsQ.refetch();
      if (stockSummariesQ.isError) void stockSummariesQ.refetch();
    },
    todaysAppointments,
    appointmentsLoading: appointmentsQ.isLoading,
    appointmentsError: appointmentsQ.isError,
    inventoryMetrics,
    openSalesMetrics,
    openPurchaseMetrics,
    lowStockAlerts,
    stockHealthPct,
    orderVolume30Days,
    recentSoSpark,
    recentPoSpark,
    combinedOrderSpark,
    recentOrders,
  };

  return (
    <DashboardDataContext.Provider value={value}>{children}</DashboardDataContext.Provider>
  );
}
