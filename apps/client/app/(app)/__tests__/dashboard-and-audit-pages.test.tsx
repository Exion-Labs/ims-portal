import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test-utils/render";
import DashboardPage from "../page";
import AuditLogPage from "../settings/audit-log/page";
import { AuditEntryDetailDrawer } from "@/components/audit-entry-detail-drawer";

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
  it("renders DashboardPage KPIs and tenant metadata", () => {
    render(<DashboardPage />);
    expect(screen.getByText("Workspace Overview")).toBeInTheDocument();
    expect(screen.getByText("Acme Corp")).toBeInTheDocument();
    expect(screen.getByText("12 / 5000")).toBeInTheDocument();
    expect(screen.getByText("3 / 10")).toBeInTheDocument();
  });

  it("renders AuditLogPage filters, fetched rows, and updates filters", async () => {
    renderWithQueryClient(<AuditLogPage />);
    const categorySelect = screen.getByLabelText("Category");
    fireEvent.change(categorySelect, { target: { value: "INVENTORY" } });
    fireEvent.change(screen.getByLabelText("Outcome"), { target: { value: "SUCCESS" } });
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "IPN-100" } });
    await waitFor(() => expect(screen.getAllByText("IPN-100").length).toBeGreaterThan(0));
  });

  it("renders AuditEntryDetailDrawer with properties, diff, and correlation filter", async () => {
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
    fireEvent.click(screen.getByRole("button", { name: /Filter by correlation/i }));
    expect(onFilterByCorrelation).toHaveBeenCalledWith("corr-1");
  });
});
