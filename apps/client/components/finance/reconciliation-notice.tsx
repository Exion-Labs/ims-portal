"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type ReconciliationView } from "@ims/api-client";
import { Alert, AlertDescription, AlertTitle, formatMoney } from "@ims/ui";

/** Shows each difference between the ledger and the orders, payments, and stock. Nothing is shown when they agree. */
export function ReconciliationNotice({ showResult = false }: { showResult?: boolean }) {
  const check = useQuery({
    queryKey: ["finance", "reconciliation"],
    queryFn: () => apiFetch<ReconciliationView>("/api/v1/finance/reconciliation"),
    staleTime: 60_000,
  });
  const differences = check.data?.differences ?? [];
  if (check.isError) {
    return <p className="text-[13px] text-destructive">The ledger check could not run: {check.error.message}</p>;
  }
  if (differences.length === 0) {
    return showResult && check.data?.started ? (
      <p className="text-[13px] text-[var(--status-success-fg)]">The ledger agrees with your stock, orders, and payments.</p>
    ) : null;
  }
  return (
    <Alert variant="destructive">
      <AlertTitle>The ledger does not match the records</AlertTitle>
      <AlertDescription>
        <p>Some figures may be wrong until this is resolved. Contact support and send these details.</p>
        <ul className="mt-1 list-disc pl-5">
          {differences.slice(0, 20).map((d, i) => (
            <li key={i}>
              {d.account}
              {d.reference ? ` (${d.reference})` : ""}: records {formatMoney(d.expected)}, ledger {formatMoney(d.ledger)}
            </li>
          ))}
        </ul>
        {differences.length > 20 && <p>And {differences.length - 20} more.</p>}
      </AlertDescription>
    </Alert>
  );
}
