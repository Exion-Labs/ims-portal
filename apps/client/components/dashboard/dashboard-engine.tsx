"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ResolvedDashboardResponse } from "@ims/api-client";
import { Button, Card, LoadingScreen } from "@ims/ui";
import { useEntitlements } from "@/lib/entitlements";
import { getVerticalLabels } from "@/lib/vertical-labels";
import { Boxes, CalendarClock, Cpu, Package, ShoppingCart, SlidersHorizontal } from "lucide-react";
import { DashboardDataProvider } from "./dashboard-data-context";
import { getColSpanClass, renderDashboardWidget } from "./widget-registry";
import { CustomizeDashboardSheet } from "./customize-dashboard-sheet";

export function DashboardEngine() {
  const { me, isLoading: entLoading, hasFeature, hasPermission } = useEntitlements();
  const queryClient = useQueryClient();
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const dashboardQ = useQuery({
    queryKey: ["dashboard", "blueprint"],
    queryFn: () => apiFetch<ResolvedDashboardResponse>("/api/v1/dashboards/current"),
    enabled: !entLoading,
  });

  if (entLoading || dashboardQ.isLoading) {
    return <LoadingScreen fullScreen description="Loading dashboard…" />;
  }

  const dashboard = dashboardQ.data;
  const labels = getVerticalLabels(dashboard?.businessVertical ?? me?.businessVertical);
  const appointmentsEnabled = hasFeature("APPOINTMENTS") && hasPermission("ORDER:VIEW");

  if (!dashboard) {
    return (
      <Card className="p-8 text-center text-[13px] text-muted-foreground">
        Unable to load dashboard configuration.
      </Card>
    );
  }

  return (
    <DashboardDataProvider widgets={dashboard.widgets}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-semibold tracking-tight text-foreground">
              {dashboard.title}
            </h2>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              {labels.dashboardSubtitle}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCustomizeOpen(true)}
            className="gap-1.5"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Customize
          </Button>
        </div>

        {/* Dynamic 12-Column Auto-Reflow Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
          {dashboard.widgets.map((widget) => {
            const node = renderDashboardWidget(widget);
            if (!node) return null;
            return (
              <div key={widget.id} className={getColSpanClass(widget.layout.w)}>
                {node}
              </div>
            );
          })}
        </div>

        {/* Mobile Quick Business Actions */}
        {(hasFeature("PARTS") ||
          hasFeature("STOCK") ||
          hasFeature("SALES") ||
          hasFeature("PURCHASING") ||
          appointmentsEnabled) && (
          <div className="space-y-2 md:hidden">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
              Quick Business Actions
            </div>
            <div className="grid grid-cols-2 gap-3">
              {appointmentsEnabled && (
                <Link href="/sales/appointments" className="block">
                  <Card className="h-full border-[var(--border-brand)] bg-[var(--brand-tint)]/40 p-3.5 transition-colors hover:border-primary">
                    <CalendarClock className="h-5 w-5 text-primary" />
                    <div className="mt-2 text-[14px] font-semibold text-foreground">
                      {labels.appointmentsLabel}
                    </div>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">
                      Manage today&apos;s bookings
                    </p>
                  </Card>
                </Link>
              )}
              {hasFeature("PARTS") && (
                <Link href="/parts" className="block">
                  <Card className="h-full p-3.5 transition-colors hover:border-primary">
                    <Cpu className="h-5 w-5 text-primary" />
                    <div className="mt-2 text-[14px] font-semibold text-foreground">
                      {labels.catalogTitle}
                    </div>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">
                      Search items &amp; prices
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
                      {labels.salesOrdersLabel}
                    </div>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">
                      Create &amp; complete orders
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

        <CustomizeDashboardSheet
          open={customizeOpen}
          onOpenChange={setCustomizeOpen}
          dashboard={dashboard}
          onUpdated={(next) => {
            queryClient.setQueryData(["dashboard", "blueprint"], next);
          }}
        />
      </div>
    </DashboardDataProvider>
  );
}
