"use client";

import React from "react";
import Link from "next/link";
import { Card } from "@ims/ui";
import { FinanceGate, FinancePageHeader } from "@/components/finance/finance-gate";
import { ReconciliationNotice } from "@/components/finance/reconciliation-notice";
import { useEntitlements } from "@/lib/entitlements";
import { FINANCE_REPORTS, REPORT_LINKS } from "@/lib/finance-reports";

const GROUPS = ["Statements", "Sales", "Money", "Stock"] as const;

export default function FinanceReportsPage() {
  const { hasPermission } = useEntitlements();
  const entries = [
    ...Object.entries(FINANCE_REPORTS)
      .filter(([, r]) => !r.hidden)
      .map(([id, r]) => ({ ...r, href: `/finance/reports/${id}` })),
    ...REPORT_LINKS,
  ].filter((e) => !e.permission || hasPermission(e.permission));

  return (
    <FinanceGate>
      <div className="space-y-5">
        <FinancePageHeader title="Reports" description="Select a report. Every report can be printed, saved as a PDF, or opened in Excel." />
        <ReconciliationNotice />
        {GROUPS.map((group) => (
          <section key={group} aria-label={group} className="space-y-2">
            <h2 className="text-[13px] font-semibold text-muted-foreground">{group}</h2>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {entries
                .filter((e) => e.group === group)
                .map((e) => (
                  <Link key={e.href} href={e.href} className="block rounded-[12px] focus-visible:outline-2 focus-visible:outline-primary">
                    <Card className="h-full gap-0 p-3.5 transition-colors hover:border-[var(--brand-primary)]">
                      <div className="text-[14px] font-semibold text-foreground">{e.title}</div>
                      <div className="mt-0.5 text-[12px] text-muted-foreground">{e.description}</div>
                    </Card>
                  </Link>
                ))}
            </div>
          </section>
        ))}
      </div>
    </FinanceGate>
  );
}
