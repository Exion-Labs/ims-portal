import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test-utils/render";
import DashboardPage from "../page";
import AuditLogPage from "../settings/audit-log/page";
import { AuditEntryDetailDrawer } from "@/components/audit-entry-detail-drawer";

vi.mock("next/navigation", async () => (await import("@/test-utils/navigation")).navigationMock);

vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({
    me: {
      tenantName: "Acme Corp",
      tenantSlug: "acme",
      subscriptionStatus: "ACTIVE",
      baseCurrency: "USD",
      timezone: "UTC",
      usage: { MAX_PARTS: 12, MAX_USERS: 3 },
      limits: { MAX_PARTS: 5000, MAX_USERS: 10 },
    },
    isLoading: false,
    hasFeature: () => true,
    hasPermission: () => true,
  }),
  FeatureGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@ims/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ims/api-client")>();
  return {
    ...actual,
    apiFetch: vi.fn((url: string) => {
      if (url.includes("/dashboards/current")) {
        const widgetTypes = [
          "kpi.inventory_valuation",
          "kpi.open_sales_orders",
          "kpi.open_purchase_orders",
          "kpi.low_stock_alerts",
          "chart.order_volume_30d",
          "panel.recent_orders",
          "panel.low_stock_list",
        ];
        return Promise.resolve({
          id: "dash-1",
          scope: "TENANT",
          presetCode: "TRADE_SPAREPARTS",
          businessVertical: "TRADE_SPAREPARTS",
          title: "Operations Dashboard",
          hasUserOverride: false,
          canEditTenantDefault: false,
          availableWidgets: [],
          widgets: widgetTypes.map((type, y) => ({
            id: type,
            type,
            layout: { x: 0, y, w: 6, h: 1 },
            props: type === "panel.low_stock_list" ? { title: "Items to Reorder" } : {},
          })),
        });
      }
      if (url.includes("/sales-orders")) {
        return Promise.resolve({
          content: [
            {
              id: "so-1",
              reference: "SO-0009",
              customerName: "Apex Automation Inc.",
              status: "SHIPPED",
              totalAmount: 18420,
              totalAmountInBase: 18420,
              currency: "USD",
              orderDate: new Date().toISOString(),
              createdAt: new Date().toISOString(),
            },
            {
              id: "so-2",
              reference: "SO-0007",
              customerName: "Vanguard Robotics",
              status: "PENDING",
              totalAmount: 9840,
              totalAmountInBase: 9840,
              currency: "USD",
              orderDate: new Date().toISOString(),
              createdAt: new Date().toISOString(),
            },
          ],
        });
      }
      if (url.includes("/purchase-orders")) {
        return Promise.resolve({
          content: [
            {
              id: "po-1",
              reference: "PO-0008",
              supplierName: "Mouser Electronics",
              status: "PLACED",
              totalAmount: 6150,
              totalAmountInBase: 6150,
              currency: "USD",
              orderDate: new Date().toISOString(),
              createdAt: new Date().toISOString(),
            },
          ],
        });
      }
      if (url.includes("/parts")) {
        return Promise.resolve({
          content: [
            {
              id: "part-1",
              ipn: "MCU-01",
              name: "STM32G474RET6 MCU",
              minimumStock: 50,
            },
          ],
        });
      }
      if (url.includes("/stock/valuation")) {
        return Promise.resolve({
          currency: "USD",
          totalValue: 1234.56,
          totalUnits: 12,
          lotCount: 3,
          lotsWithoutCost: 1,
        });
      }
      if (url.includes("/stock/summaries")) {
        return Promise.resolve({ "part-1": { partId: "part-1", inStock: 12 } });
      }
      if (url.includes("/audit-events/aud-1")) {
        return Promise.resolve({
          id: "aud-1",
          auditSeq: 1,
          occurredAt: "2026-05-01T10:00:00Z",
          category: "CATALOG",
          entityType: "Part",
          instanceId: "IPN-100",
          action: "CREATE",
          outcome: "SUCCESS",
          actorType: "USER",
          actorName: "Alice",
          source: "UI",
          correlationId: "corr-1",
          reason: "Initial creation",
          changedFields: ["name"],
          properties: [
            { name: "name", before: null, after: "Resistor", changed: true },
            { name: "unit", before: "EA", after: "EA", changed: false },
          ],
          changes: [{ field: "name", before: null, after: "Resistor" }],
          details: { source: "form" },
          requestId: "req-1",
          ip: "127.0.0.1",
          userAgent: "Vitest",
        });
      }
      return Promise.resolve({
        content: [
          {
            id: "aud-1",
            auditSeq: 1,
            occurredAt: "2026-05-01T10:00:00Z",
            category: "CATALOG",
            entityType: "Part",
            instanceId: "IPN-100",
            action: "CREATE",
            outcome: "SUCCESS",
            actorType: "USER",
            actorName: "Alice",
            source: "UI",
            correlationId: "corr-1",
            changedFields: ["name"],
          },
        ],
        nextCursor: null,
        hasMore: false,
        size: 25,
      });
    }),
  };
});

describe("client app pages and audit detail drawer", () => {
  it("renders DashboardPage KPIs, order volume chart, and alerts", async () => {
    renderWithQueryClient(<DashboardPage />);
    expect(
      await screen.findByRole("heading", { name: "Operations Dashboard" })
    ).toBeInTheDocument();
    expect(screen.getByText("Total Inventory Value")).toBeInTheDocument();
    expect(screen.getByText("Open Sales Orders")).toBeInTheDocument();
    expect(screen.getByText("Open Purchase Orders")).toBeInTheDocument();
    expect(screen.getByText("Low Stock Alerts")).toBeInTheDocument();
    expect(screen.getByText("30-Day Order Volume")).toBeInTheDocument();
    expect(screen.getByText("Recent Orders")).toBeInTheDocument();
    expect(screen.getByText("Items to Reorder")).toBeInTheDocument();

    await waitFor(() => expect(screen.getByText("SO-0009")).toBeInTheDocument());
    expect(screen.getByText("Apex Automation Inc.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("STM32G474RET6 MCU")).toBeInTheDocument());
    expect(screen.getByText("Critical")).toBeInTheDocument();
    expect(await screen.findByText("$1,234.56")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Stock lots with a cost" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Incomplete: 1 without a cost" })).toHaveAttribute(
      "href",
      "/stock?cost=missing"
    );
  });

  it("renders AuditLogPage filters, fetched rows, and updates filters", async () => {
    renderWithQueryClient(<AuditLogPage />);
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "INVENTORY" } });
    fireEvent.change(screen.getByLabelText("Entity Type"), { target: { value: "Part" } });
    fireEvent.change(screen.getByLabelText("Action"), { target: { value: "CREATE" } });
    fireEvent.change(screen.getByLabelText("Outcome"), { target: { value: "SUCCESS" } });
    fireEvent.change(screen.getByLabelText("From Date"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("To Date"), { target: { value: "2026-12-31" } });
    fireEvent.change(screen.getByLabelText("Correlation ID"), { target: { value: "corr-1" } });
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "IPN-100" } });
    await waitFor(() => expect(screen.getAllByText("IPN-100").length).toBeGreaterThan(0));

    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    await waitFor(() => expect(screen.getByText(/Seq #1/i)).toBeInTheDocument());

    const clearBtn = screen.queryByRole("button", { name: /Clear/i });
    if (clearBtn) fireEvent.click(clearBtn);
  });

  it("renders AuditEntryDetailDrawer with properties, changed-only toggle, and correlation filter", async () => {
    const onClose = vi.fn();
    const onFilterByCorrelation = vi.fn();
    renderWithQueryClient(
      <AuditEntryDetailDrawer
        auditId="aud-1"
        onClose={onClose}
        onFilterByCorrelation={onFilterByCorrelation}
      />
    );
    await waitFor(() => expect(screen.getByText(/Seq #1/i)).toBeInTheDocument());
    expect(screen.getAllByText("Resistor").length).toBeGreaterThan(0);
    expect(screen.getAllByText("EA").length).toBeGreaterThan(0);

    const changedOnly = screen.queryByRole("checkbox");
    if (changedOnly) {
      fireEvent.click(changedOnly);
      await waitFor(() => expect(screen.queryAllByText("EA")).toHaveLength(0));
    }

    fireEvent.click(screen.getByRole("button", { name: /Filter by correlation/i }));
    expect(onFilterByCorrelation).toHaveBeenCalledWith("corr-1");
  });
});
