"use client";

import { formatMoney } from "@ims/ui";
import { usePartCostFigures } from "@/lib/part-cost-figures";

/** Shows the cost of the last received purchase for reference. It never fills in the cost field. */
export function LastPurchaseCostHint({ partId }: { partId: string }) {
  const { data } = usePartCostFigures(partId);
  const last = data?.lastPurchase;

  return (
    <p className="text-[11px] text-muted-foreground">
      Leave blank if the cost is unknown. Enter 0 only if the goods were free.
      {last && (
        <>
          {" "}
          Last purchase: {data.currency} {formatMoney(last.unitCost)} per unit (
          {last.poReference && `${last.poReference}, `}
          {last.receivedOn}).
        </>
      )}
    </p>
  );
}
