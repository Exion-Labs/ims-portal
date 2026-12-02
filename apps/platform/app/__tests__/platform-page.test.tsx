import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlatformPage from "../page";

describe("PlatformPage", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("renders platform login screen when unauthenticated and handles login", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Unauthorized" }), { status: 401 })
    ) as unknown as typeof fetch;

    render(<PlatformPage />);
    await waitFor(() =>
      expect(screen.getByText(/Sign in with your operator account/i)).toBeInTheDocument()
    );
    expect(screen.getByRole("button", { name: /Sign In/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Sign In/i })).toBeInTheDocument());
  });

  it("renders authenticated control plane across tenants, plans, outbox, and audit tabs", async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn((url: string | URL | Request) => {
      const u = typeof url === "string" ? url : url.toString();
      if (u.includes("/tenants")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              content: [
                {
                  id: "t-1",
                  name: "Acme Robotics",
                  slug: "acme",
                  status: "ACTIVE",
                  baseCurrency: "USD",
                  planCode: "PRO",
                  planName: "Professional",
                  userCount: 5,
                  createdAt: "2026-05-01T10:00:00Z",
                },
              ],
              totalElements: 1,
              totalPages: 1,
              number: 0,
              size: 25,
            }),
            { status: 200 }
          )
        );
      }
      if (u.includes("/plans")) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                id: "p-1",
                code: "PRO",
                name: "Professional",
                description: "Full suite",
                features: [{ featureKey: "WEBHOOKS", enabled: true, limitValue: null }],
              },
            ]),
            { status: 200 }
          )
        );
      }
      if (u.includes("/outbox")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              content: [
                {
                  id: "ob-1",
                  tenantId: "t-1",
                  eventType: "STOCK_LOW",
                  status: "PUBLISHED",
                  attempts: 1,
                  lastError: null,
                },
              ],
              totalElements: 1,
              totalPages: 1,
              number: 0,
              size: 25,
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            content: [
              {
                id: "pa-1",
                auditSeq: 1,
                occurredAt: "2026-05-01T10:00:00Z",
                actorType: "PLATFORM_ADMIN",
                platformUserId: "u-1",
                actorEmail: "platform@ims.dev",
                action: "LOGIN",
                outcome: "SUCCESS",
                targetType: "Tenant",
                targetId: "t-1",
                targetLabel: "acme",
                reason: null,
                changedFields: [],
              },
            ],
            nextCursor: null,
            hasMore: false,
            size: 25,
          }),
          { status: 200 }
        )
      );
    }) as unknown as typeof fetch;

    render(<PlatformPage />);
    await waitFor(() => expect(screen.getByText("IMS Platform Control Plane")).toBeInTheDocument());
    expect(screen.getByText("Acme Robotics")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "plans" }));
    await waitFor(() => expect(screen.getByText("Full suite")).toBeInTheDocument());

    await user.click(screen.getByRole("tab", { name: "outbox" }));
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "outbox" })).toHaveAttribute("data-state", "active")
    );

    await user.click(screen.getByRole("tab", { name: "audit" }));
    await waitFor(() =>
      expect(screen.getByPlaceholderText(/Search actor email/i)).toBeInTheDocument()
    );
  });
});
