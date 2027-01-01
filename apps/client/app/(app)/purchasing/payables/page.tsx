"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type AgingReport } from "@ims/api-client";
import { Button, Card, EmptyState, ErrorState, formatMoney, PageSkeleton, StatusBadge } from "@ims/ui";
import { RecordLink } from "@/components/record-link";
import { FinanceGate, FinancePageHeader } from "@/components/finance/finance-gate";
import { useEntitlements } from "@/lib/entitlements";
import { documentHref, formatDate } from "@/lib/finance";

export default function PayablesPage() {
  return (
    <FinanceGate>
      <Payables />
    </FinanceGate>
  );
}

function Payables() {
  const { me } = useEntitlements();
  const currency = me?.baseCurrency ?? "";
  const report = useQuery({
    queryKey: ["finance", "report", "payables-aging", "page"],
    queryFn: () => apiFetch<AgingReport>("/api/v1/finance/payables-aging"),
  });
  if (report.isError) return <ErrorState message={report.error.message} onRetry={() => void report.refetch()} />;
  if (!report.data) return <PageSkeleton variant="table" />;

  const rows = report.data.rows;
  const overdue = rows.reduce((sum, r) => sum + r.days1To30 + r.days31To60 + r.days61Plus, 0);
  return (
    <div className="space-y-4">
      <FinancePageHeader
        title="Payables"
        description="What you owe to suppliers for goods that you received, and for expenses not yet paid."
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/finance/reports/payables-aging">Open Report</Link>
          </Button>
        }
      />
      <div className="grid gap-2.5 sm:grid-cols-3">
        {[
          ["Total Owed", report.data.total],
          ["Overdue", overdue],
          ["Advances and Supplier Credit", report.data.totalCredits],
        ].map(([label, amount]) => (
          <Card key={label} className="gap-1 p-3.5">
            <div className="text-[12px] text-muted-foreground">{label}</div>
            <div className="font-mono text-[15px] font-semibold">
              {currency} {formatMoney(amount)}
            </div>
          </Card>
        ))}
      </div>
      {rows.length === 0 ? (
        <EmptyState title="Nothing to pay" description="Received orders and expenses that are not paid appear here." />
      ) : (
        rows.map((r) => (
          <Card key={r.partnerId ?? "none"} className="gap-2 p-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[14px] font-semibold">
                {r.partnerId ? (
                  <RecordLink href={`/companies/${r.partnerId}`} className="text-primary hover:underline">
                    {r.partnerName ?? "Supplier"}
                  </RecordLink>
                ) : (
                  <Link href="/finance/expenses" className="text-primary hover:underline">
                    Expenses
                  </Link>
                )}
              </h2>
              <div className="text-right text-[13px]">
                <span className="font-mono font-semibold">
                  {currency} {formatMoney(r.total)}
                </span>
                {r.credits > 0 && (
                  <div className="text-[12px] text-muted-foreground">Advances and credit: {formatMoney(r.credits)}</div>
                )}
              </div>
            </div>
            {r.documents.length > 0 && (
              <ul className="divide-y divide-border text-[13px]">
                {r.documents.map((d, i) => {
                  const href = documentHref(d.kind, d.documentId);
                  const name = d.reference ?? "Unpaid expense";
                  return (
                    <li key={d.documentId ?? i} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                      <span className="flex items-center gap-2">
                        {href ? (
                          <RecordLink href={href} className="font-mono text-primary hover:underline">
                            {name}
                          </RecordLink>
                        ) : (
                          name
                        )}
                        <span className="text-[12px] text-muted-foreground">{d.dueDate ? `Due ${formatDate(d.dueDate)}` : "No due date"}</span>
                        {d.daysOverdue > 0 && (
                          <StatusBadge
                            label={`${d.daysOverdue} ${d.daysOverdue === 1 ? "day" : "days"} overdue`}
                            tone="danger"
                            showDot={false}
                          />
                        )}
                      </span>
                      <span className="font-mono">{formatMoney(d.amount)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        ))
      )}
    </div>
  );
}
