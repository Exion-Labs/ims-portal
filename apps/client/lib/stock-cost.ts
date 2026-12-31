import type { StockItemView } from "@ims/api-client";

/** Total value divided by total quantity, or null when any lot has an unknown cost. */
export function mergedUnitCost(items: Pick<StockItemView, "quantity" | "purchasePrice">[]): number | null {
  let quantity = 0;
  let value = 0;
  for (const item of items) {
    if (item.purchasePrice == null) return null;
    quantity += Number(item.quantity);
    value += Number(item.quantity) * Number(item.purchasePrice);
  }
  return quantity > 0 ? value / quantity : null;
}
