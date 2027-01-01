import { useQuery } from "@tanstack/react-query";
import { apiFetch, type PartCostFiguresView } from "@ims/api-client";

export const PART_COST_FIGURES_KEY = "part-cost-figures";

/** The user needs STOCK:COST or FINANCE:VIEW. */
export function usePartCostFigures(partId: string, enabled = true) {
  return useQuery({
    queryKey: [PART_COST_FIGURES_KEY, partId],
    queryFn: () => apiFetch<PartCostFiguresView>(`/api/v1/parts/${partId}/cost-figures`),
    enabled: enabled && Boolean(partId),
    refetchOnMount: "always",
  });
}

export interface PartMargin {
  percent: number;
  basis: "average cost" | "Cost Price";
}

/**
 * The gross margin from the average cost of the stock, or from the typed Cost Price when there is no average.
 * Stock costs are in the base currency, so the average is not compared with a price in another currency.
 */
export function partMargin(input: {
  sellingPrice: number | null;
  costPrice: number | null;
  priceCurrency: string;
  figures?: PartCostFiguresView;
}): PartMargin | null {
  const { sellingPrice, costPrice, priceCurrency, figures } = input;
  if (sellingPrice === null || sellingPrice <= 0) return null;
  const average =
    figures && figures.currency.toUpperCase() === priceCurrency.toUpperCase() ? figures.averageCost : null;
  const cost = average ?? costPrice;
  if (cost === null) return null;
  return {
    percent: ((sellingPrice - cost) / sellingPrice) * 100,
    basis: average === null ? "Cost Price" : "average cost",
  };
}
