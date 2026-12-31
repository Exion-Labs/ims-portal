"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type FinanceSetupView } from "@ims/api-client";
import { Button, EmptyState, ErrorState, PageSkeleton } from "@ims/ui";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";

export const FINANCE_SETUP_KEY = ["finance", "setup"];

export function useFinanceSetup() {
  const { hasFeature, hasPermission } = useEntitlements();
  return useQuery({
    queryKey: FINANCE_SETUP_KEY,
    queryFn: () => apiFetch<FinanceSetupView>("/api/v1/finance/setup"),
    enabled: hasFeature("ACCOUNTING") && hasPermission("FINANCE:VIEW"),
  });
}

/** Shows a finance page only when the plan, the permission, and the state of the books allow it. */
export function FinanceGate({ requireStarted = true, children }: { requireStarted?: boolean; children: React.ReactNode }) {
  return (
    <FeatureGate feature="ACCOUNTING" fallback="not-in-plan">
      <Gate requireStarted={requireStarted}>{children}</Gate>
    </FeatureGate>
  );
}

function Gate({ requireStarted, children }: { requireStarted: boolean; children: React.ReactNode }) {
  const { hasPermission } = useEntitlements();
  const setup = useFinanceSetup();
  if (!hasPermission("FINANCE:VIEW")) {
    return <ErrorState title="No access" message="You need the FINANCE:VIEW permission to open this page." />;
  }
  if (setup.isError) {
    return <ErrorState message={setup.error.message} onRetry={() => void setup.refetch()} />;
  }
  if (!setup.data) {
    return <PageSkeleton variant="table" />;
  }
  if (requireStarted && !setup.data.started) {
    return (
      <EmptyState
        title="The books have not started"
        description="Enter the opening balances in the finance settings. This page shows figures from the day the books start."
        action={
          <Button asChild>
            <Link href="/settings/finance">Open Finance Settings</Link>
          </Button>
        }
      />
    );
  }
  return <>{children}</>;
}

export function FinancePageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-lg font-semibold text-foreground">{title}</h1>
        {description && <p className="text-[13px] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
