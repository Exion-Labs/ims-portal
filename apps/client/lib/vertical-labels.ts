import type { BusinessVertical } from "@ims/api-client";

export interface VerticalLabels {
  catalogTitle: string;
  catalogShort: string;
  customersLabel: string;
  salesOrdersLabel: string;
  appointmentsLabel: string;
  dashboardSubtitle: string;
}

const DEFAULT_LABELS: VerticalLabels = {
  catalogTitle: "Parts Catalog",
  catalogShort: "Parts",
  customersLabel: "Customers",
  salesOrdersLabel: "Sales Orders",
  appointmentsLabel: "Appointments",
  dashboardSubtitle: "Overview of inventory, orders, and stock health",
};

const SALON_LABELS: VerticalLabels = {
  catalogTitle: "Services & Products",
  catalogShort: "Services",
  customersLabel: "Clients",
  salesOrdersLabel: "Bills / Orders",
  appointmentsLabel: "Appointments",
  dashboardSubtitle: "Overview of today's bookings, bills, and backbar stock",
};

export function getVerticalLabels(vertical?: BusinessVertical | string | null): VerticalLabels {
  if (vertical === "SALON") return SALON_LABELS;
  return DEFAULT_LABELS;
}

/** Salons do not ship orders, so a fulfilled bill reads as completed. */
export function getSalesOrderStatusLabel(
  status: string,
  vertical?: BusinessVertical | string | null
): string {
  return vertical === "SALON" && status === "SHIPPED" ? "COMPLETED" : status;
}

export function getVerticalDisplayName(vertical?: BusinessVertical | string | null): string {
  switch (vertical) {
    case "SALON":
      return "Salon & Wellness";
    case "FLOWER_DECOR":
      return "Flower & Event Decor";
    case "TRADE_SPAREPARTS":
    default:
      return "Spare Parts & Trade";
  }
}
