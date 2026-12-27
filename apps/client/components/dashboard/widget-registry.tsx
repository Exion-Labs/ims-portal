"use client";

import React from "react";
import type { DashboardWidgetInstance } from "@ims/api-client";
import {
  InventoryValuationKpi,
  LowStockAlertsKpi,
  OpenPurchaseOrdersKpi,
  OpenSalesOrdersKpi,
  TodaysAppointmentsKpi,
} from "./widgets/kpi-widgets";
import { OrderVolume30dChart } from "./widgets/chart-widgets";
import {
  AppointmentsBoardPanel,
  LowStockListPanel,
  RecentOrdersPanel,
} from "./widgets/panel-widgets";

export function renderDashboardWidget(widget: DashboardWidgetInstance): React.ReactNode {
  const title = typeof widget.props?.title === "string" ? widget.props.title : undefined;

  switch (widget.type) {
    case "kpi.inventory_valuation":
      return <InventoryValuationKpi title={title} />;
    case "kpi.open_sales_orders":
      return <OpenSalesOrdersKpi title={title} />;
    case "kpi.open_purchase_orders":
      return <OpenPurchaseOrdersKpi title={title} />;
    case "kpi.low_stock_alerts":
      return <LowStockAlertsKpi title={title} />;
    case "kpi.todays_appointments":
      return <TodaysAppointmentsKpi title={title} />;
    case "chart.order_volume_30d":
      return <OrderVolume30dChart title={title} />;
    case "panel.appointments_board":
      return <AppointmentsBoardPanel />;
    case "panel.recent_orders":
      return <RecentOrdersPanel title={title} />;
    case "panel.low_stock_list":
      return <LowStockListPanel title={title} />;
    default:
      return null;
  }
}

export function getColSpanClass(w: number): string {
  if (w >= 12) return "col-span-1 sm:col-span-2 lg:col-span-12";
  if (w >= 8) return "col-span-1 sm:col-span-2 lg:col-span-8";
  if (w >= 6) return "col-span-1 sm:col-span-2 lg:col-span-6";
  if (w >= 4) return "col-span-1 sm:col-span-1 lg:col-span-4";
  return "col-span-1 sm:col-span-1 lg:col-span-3";
}
