import type { MissingCostPartView } from "@ims/api-client";
import { formatMoney, nonNegativeDecimalSchema, validateWithZod } from "@ims/ui";

export const MISSING_COSTS_URL = "/api/v1/stock/missing-costs";
export const MISSING_COSTS_KEY = ["stock", "missing-costs"];

export const countOf = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export type MissingCostGroup = "ready" | "check" | "none";

/** What the user changed on a part. Everything else comes from the catalog. */
export interface MissingCostEdit {
  cost?: string;
  selected?: boolean;
}

export interface MissingCostRow {
  part: MissingCostPartView;
  group: MissingCostGroup;
  /** Why the suggested cost needs a check. */
  warning: string | null;
  cost: string;
  /** The cost as a number, or null while it is blank or invalid. */
  value: number | null;
  error: string | null;
  selected: boolean;
}

function classify(part: MissingCostPartView, baseCurrency: string): Pick<MissingCostRow, "group" | "warning"> {
  if (part.costPrice == null) return { group: "none", warning: null };
  if (part.priceCurrency.toUpperCase() !== baseCurrency.toUpperCase()) {
    return {
      group: "check",
      warning: `The part is priced in another currency (${part.priceCurrency} ${formatMoney(part.costPrice)}). Enter the cost in ${baseCurrency}.`,
    };
  }
  if (part.costPrice === 0) {
    return { group: "check", warning: "The cost price is 0. Select this item only if the goods were free." };
  }
  if (part.sellingPrice != null && part.costPrice > part.sellingPrice) {
    return { group: "check", warning: "The cost is higher than the selling price. It may be the price of a full box." };
  }
  return { group: "ready", warning: null };
}

export function missingCostRow(part: MissingCostPartView, edit: MissingCostEdit, baseCurrency: string): MissingCostRow {
  const { group, warning } = classify(part, baseCurrency);
  const sameCurrency = part.priceCurrency.toUpperCase() === baseCurrency.toUpperCase();
  const cost = edit.cost ?? (part.costPrice != null && sameCurrency ? String(part.costPrice) : "");
  const parsed = cost.trim() === "" ? null : validateWithZod(nonNegativeDecimalSchema("Cost"), cost);
  const value = parsed?.ok ? parsed.data : null;
  return {
    part,
    group,
    warning,
    cost,
    value,
    error: parsed && !parsed.ok ? parsed.firstError : null,
    selected: value !== null && (edit.selected ?? group === "ready"),
  };
}

export function missingCostTotals(rows: MissingCostRow[]) {
  return {
    parts: rows.length,
    stockLots: rows.reduce((sum, r) => sum + r.part.stockItemIds.length, 0),
    value: rows.reduce((sum, r) => sum + r.part.unitsInStock * (r.value ?? 0), 0),
  };
}
