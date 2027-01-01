"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type MissingCostPartView } from "@ims/api-client";
import { Alert, Button } from "@ims/ui";
import { MISSING_COSTS_KEY, MISSING_COSTS_URL } from "@/lib/missing-costs";

/** Tells users who can edit costs how many stock items have none. It is hidden when every item has a cost. */
export function MissingCostsNotice() {
  const { data } = useQuery({
    queryKey: MISSING_COSTS_KEY,
    queryFn: () => apiFetch<MissingCostPartView[]>(MISSING_COSTS_URL),
    refetchOnMount: "always",
  });
  const count = Array.isArray(data) ? data.reduce((sum, part) => sum + part.stockItemIds.length, 0) : 0;
  if (count === 0) return null;

  return (
    <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="font-semibold">
          {count} stock {count === 1 ? "item has" : "items have"} no cost.
        </div>
        <div>Stock value and profit are incomplete until every item has a cost.</div>
      </div>
      <Button asChild size="sm">
        <Link href="/stock/missing-costs">Enter Missing Costs</Link>
      </Button>
    </Alert>
  );
}
