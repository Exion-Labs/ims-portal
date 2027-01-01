"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type MissingCostPartView } from "@ims/api-client";
import { Alert, Button } from "@ims/ui";
import { MISSING_COSTS_KEY, MISSING_COSTS_URL, countOf } from "@/lib/missing-costs";

/** Tells users who can edit costs how many parts have stock without one. It is hidden when every stock lot has a cost. */
export function MissingCostsNotice() {
  const { data } = useQuery({
    queryKey: MISSING_COSTS_KEY,
    queryFn: () => apiFetch<MissingCostPartView[]>(MISSING_COSTS_URL),
    refetchOnMount: "always",
  });
  const parts = Array.isArray(data) ? data : [];
  if (parts.length === 0) return null;
  const lots = parts.reduce((sum, part) => sum + part.stockItemIds.length, 0);
  // The stock list below the notice does not show sold stock, so the count would otherwise look wrong.
  const includesSold = parts.some((part) => part.unitsSold > 0);

  return (
    <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="font-semibold">
          {`${countOf(parts.length, "part")} ${parts.length === 1 ? "has" : "have"} no cost (${countOf(lots, "stock lot")}${includesSold ? ", including sold stock" : ""}).`}
        </div>
        <div>Stock value and profit are incomplete until every stock lot has a cost.</div>
      </div>
      <Button asChild size="sm">
        <Link href="/stock/missing-costs">Enter Missing Costs</Link>
      </Button>
    </Alert>
  );
}
