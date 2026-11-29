"use client";

import React from "react";
import Link from "next/link";
import { Card, ImportWizard, PageSkeleton, StatTile, StatusBadge } from "@ims/ui";
import { useEntitlements, FeatureGate } from "@/lib/entitlements";
import { ShieldCheck, Users, KeyRound, History, Cpu, Boxes, Package, ShoppingCart } from "lucide-react";

export default function DashboardPage() {
  const { me, isLoading, hasFeature, hasPermission } = useEntitlements();

  if (isLoading) {
    return <PageSkeleton variant="cards" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-foreground sm:text-[24px]">
            Workspace Overview
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground sm:text-[14px]">
            Multi-tenant foundation active for{" "}
            <strong className="text-foreground">{me?.tenantName}</strong> (
            <span className="font-mono text-[13px]">{me?.tenantSlug}</span>)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <StatusBadge label={me?.subscriptionStatus ?? "ACTIVE"} tone="success" />
        </div>
      </div>

      {/* KPI Tiles */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile
          label="Parts in Catalog"
          value={`${me?.usage?.MAX_PARTS ?? 0} / ${me?.limits?.MAX_PARTS ?? "—"}`}
          hint="Active parts vs plan quota"
        />
        <StatTile
          label="Active Users"
          value={`${me?.usage?.MAX_USERS ?? 1} / ${me?.limits?.MAX_USERS ?? "—"}`}
          hint="Seat quota on current plan"
        />
        <StatTile
          label="Currency & TZ"
          value={`${me?.baseCurrency ?? "USD"} · ${me?.timezone ?? "UTC"}`}
          hint="Tenant accounting configuration"
          mono
        />
      </div>

      {/* Mobile Quick Business Actions */}
      {(hasFeature("PARTS") ||
        hasFeature("STOCK") ||
        hasFeature("SALES") ||
        hasFeature("PURCHASING")) && (
        <div className="space-y-2 md:hidden">
          <div className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
            Quick Business Actions
          </div>
          <div className="grid grid-cols-2 gap-3">
            {hasFeature("PARTS") && (
              <Link href="/parts" className="block">
                <Card className="h-full border-[var(--border-brand)] bg-[var(--brand-tint)]/40 p-3.5 transition-colors hover:border-primary">
                  <Cpu className="h-5 w-5 text-primary" />
                  <div className="mt-2 text-[14px] font-semibold text-foreground">
                    Check Items &amp; Price
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    Search SKUs &amp; prices
                  </p>
                </Card>
              </Link>
            )}
            {hasFeature("STOCK") && (
              <Link href="/stock" className="block">
                <Card className="h-full p-3.5 transition-colors hover:border-primary">
                  <Boxes className="h-5 w-5 text-primary" />
                  <div className="mt-2 text-[14px] font-semibold text-foreground">
                    Stock &amp; Scan
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    Count, adjust &amp; move
                  </p>
                </Card>
              </Link>
            )}
            {hasFeature("SALES") && (
              <Link href="/sales" className="block">
                <Card className="h-full p-3.5 transition-colors hover:border-primary">
                  <Package className="h-5 w-5 text-primary" />
                  <div className="mt-2 text-[14px] font-semibold text-foreground">
                    Sales Orders
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    Create &amp; ship orders
                  </p>
                </Card>
              </Link>
            )}
            {hasFeature("PURCHASING") && (
              <Link href="/purchasing" className="block">
                <Card className="h-full p-3.5 transition-colors hover:border-primary">
                  <ShoppingCart className="h-5 w-5 text-primary" />
                  <div className="mt-2 text-[14px] font-semibold text-foreground">
                    Purchase Orders
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    Receive inbound stock
                  </p>
                </Card>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Quick Navigation & Administration Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
        {hasFeature("PARTS") && (
          <Link href="/parts" className="block">
            <Card className="h-full border-[var(--border-brand)] bg-[var(--brand-tint)]/40 p-4 transition-colors hover:border-primary">
              <Cpu className="h-5 w-5 text-primary" />
              <div className="mt-3 text-[15px] font-semibold text-foreground">Parts Catalog</div>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Hierarchical categories, revisions, variants, and Indriya parameters.
              </p>
            </Card>
          </Link>
        )}
        {hasPermission("ADMIN:VIEW") && (
          <>
            <Link href="/settings/users" className="block">
              <Card className="h-full p-4 transition-colors hover:border-primary">
                <Users className="h-5 w-5 text-primary" />
                <div className="mt-3 text-[15px] font-semibold text-foreground">
                  Users &amp; Invitations
                </div>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Invite team members and manage multi-role assignments.
                </p>
              </Card>
            </Link>

            <Link href="/settings/roles" className="block">
              <Card className="h-full p-4 transition-colors hover:border-primary">
                <ShieldCheck className="h-5 w-5 text-primary" />
                <div className="mt-3 text-[15px] font-semibold text-foreground">
                  Roles &amp; RBAC Matrix
                </div>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Granular domain permissions filtered by enabled entitlements.
                </p>
              </Card>
            </Link>

            {hasFeature("API_ACCESS") && (
              <Link href="/settings/api-tokens" className="block">
                <Card className="h-full p-4 transition-colors hover:border-primary">
                  <KeyRound className="h-5 w-5 text-primary" />
                  <div className="mt-3 text-[15px] font-semibold text-foreground">
                    API Access Tokens
                  </div>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    Generate SHA-256 hashed tokens with scoped permissions.
                  </p>
                </Card>
              </Link>
            )}

            <Link href="/settings/audit-log" className="block">
              <Card className="h-full p-4 transition-colors hover:border-primary">
                <History className="h-5 w-5 text-primary" />
                <div className="mt-3 text-[15px] font-semibold text-foreground">
                  Immutable Audit Log
                </div>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Inspect before/after field diffs and export compliance CSVs.
                </p>
              </Card>
            </Link>
          </>
        )}
      </div>

      {/* Generic Catalog Import Wizard (Desktop/Tablet) */}
      <div className="hidden md:block">
        <FeatureGate feature="IMPORT_EXPORT">
          <ImportWizard
            targetType="PARTS"
            targetFields={[
              { key: "ipn", label: "Internal Part Number (IPN)", required: true },
              { key: "name", label: "Part Name", required: true },
              { key: "description", label: "Description", required: false },
              { key: "category", label: "Category Path", required: false },
              { key: "unit", label: "Unit of Measure", required: false },
              { key: "minimumStock", label: "Minimum Stock", required: false },
              { key: "purchaseable", label: "Purchaseable (true/false)", required: false },
              { key: "salable", label: "Salable (true/false)", required: false },
            ]}
          />
        </FeatureGate>
      </div>
    </div>
  );
}
