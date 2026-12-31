"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch, type PartQuickSummaryView } from "@ims/api-client";
import { formatMoney } from "@ims/ui";

/** Shows the last purchase cost for reference. It never fills in the cost field. */
export function LastPurchaseCostHint({ partId }: { partId: string }) {
  const { data } = useQuery({
    queryKey: ["last-purchase-cost", partId],
    queryFn: () => apiFetch<PartQuickSummaryView>(`/api/v1/parts/${partId}/quick-summary`),
    enabled: Boolean(partId),
  });
  const last = data?.recentPurchases.find((p) => p.poStatus !== "PENDING");

  return (
    <p className="text-[11px] text-muted-foreground">
      Leave blank if the cost is unknown. Enter 0 only if the goods were free.
      {last && (
        <>
          {" "}
          Last purchase: {last.currency} {formatMoney(last.internalUnitCost)} per unit ({last.poReference},{" "}
          {last.orderDate}).
        </>
      )}
    </p>
  );
}
