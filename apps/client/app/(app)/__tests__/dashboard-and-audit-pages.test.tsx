import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test-utils/render";
import DashboardPage from "../page";
import AuditLogPage from "../settings/audit-log/page";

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
    apiFetch: vi.fn().mockResolvedValue({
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
    }),
  };
});

describe("client app pages", () => {
  it("renders DashboardPage KPIs and tenant metadata", () => {
    render(<DashboardPage />);
    expect(screen.getByText("Workspace Overview")).toBeInTheDocument();
    expect(screen.getByText("Acme Corp")).toBeInTheDocument();
    expect(screen.getByText("12 / 5000")).toBeInTheDocument();
    expect(screen.getByText("3 / 10")).toBeInTheDocument();
  });

  it("renders AuditLogPage filters and fetched audit rows", async () => {
    renderWithQueryClient(<AuditLogPage />);
    expect(screen.getByLabelText("Category")).toBeInTheDocument();
    expect(screen.getByLabelText("Action")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("IPN-100")).toBeInTheDocument());
  });
});
