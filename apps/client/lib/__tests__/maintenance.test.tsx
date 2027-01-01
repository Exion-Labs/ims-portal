import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MAINTENANCE_EVENT } from "@ims/api-client";
import { MaintenanceBanner } from "@/components/maintenance-banner";
import { MaintenanceProvider, type SystemStatus } from "@/lib/maintenance";

const push = vi.fn();
let pathname = "/sales";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push }),
}));

const HOUR = 3600_000;

function status(phase: SystemStatus["phase"], startsIn = 5 * HOUR): SystemStatus {
  const now = Date.now();
  return {
    phase,
    message: phase === "NONE" ? null : "Installing an update.",
    plannedStartAt: phase === "NONE" ? null : new Date(now + startsIn).toISOString(),
    plannedEndAt: phase === "NONE" ? null : new Date(now + startsIn + HOUR).toISOString(),
    serverTime: new Date(now).toISOString(),
  };
}

describe("maintenance", () => {
  const originalFetch = globalThis.fetch;
  let current: SystemStatus;
  let meStatus = 503;

  beforeEach(() => {
    pathname = "/sales";
    meStatus = 503;
    window.localStorage.clear();
    window.sessionStorage.clear();
    globalThis.fetch = vi.fn((url: RequestInfo | URL) =>
      Promise.resolve(
        String(url) === "/api/v1/me"
          ? new Response("{}", { status: meStatus })
          : new Response(JSON.stringify(current), { status: 200 })
      )
    ) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const client = new QueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );

  const app = () =>
    render(
      <MaintenanceProvider>
        <MaintenanceBanner />
        <input aria-label="Notes" />
      </MaintenanceProvider>,
      { wrapper }
    );

  it("only shows a dismissible banner for an announced window", async () => {
    current = status("ANNOUNCED");
    app();
    await screen.findByText("Scheduled maintenance:");
    expect(screen.queryByText(/unavailable during maintenance$/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Scheduled maintenance:")).not.toBeInTheDocument();
  });

  it("asks users to save in the last 15 minutes", async () => {
    current = status("ANNOUNCED", 10 * 60_000);
    app();
    await screen.findByText(/Maintenance is planned to begin at/);
    expect(screen.queryByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();
  });

  it("covers the portal when maintenance starts, keeps input, and announces completion", async () => {
    current = status("NONE");
    app();
    // The page must have loaded before the lock, otherwise it reloads instead.
    await waitFor(() => expect(window.localStorage.getItem("ims.maintenance.status")).toContain("NONE"));
    fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "half typed" } });

    current = status("ACTIVE", 0);
    window.dispatchEvent(new Event(MAINTENANCE_EVENT));
    await screen.findByText("The system is unavailable during maintenance");
    expect(screen.getByLabelText("Notes")).toHaveValue("half typed");

    current = status("NONE");
    // The text is in the page before the dialog opens, and its buttons are not accessible until then.
    fireEvent.click(await screen.findByRole("button", { name: "Check now" }));
    await screen.findByText("Maintenance is complete.");
    expect(screen.queryByText("The system is unavailable during maintenance")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Notes")).toHaveValue("half typed");
  });

  it("gives the test tenant access", async () => {
    meStatus = 200;
    current = status("ACTIVE", 0);
    app();
    await screen.findByText(/You have test access/);
    await waitFor(() =>
      expect(screen.queryByText("The system is unavailable during maintenance")).not.toBeInTheDocument()
    );
  });

  it("opens the sign-in page for authorized testing", async () => {
    current = status("ACTIVE", 0);
    pathname = "/login";
    const view = app();
    fireEvent.click(await screen.findByRole("button", { name: "Authorized testing" }));
    expect(push).toHaveBeenCalledWith("/login");
    view.rerender(
      <MaintenanceProvider>
        <MaintenanceBanner />
      </MaintenanceProvider>
    );
    expect(screen.queryByText("The system is unavailable during maintenance")).not.toBeInTheDocument();
  });

  it("reloads a page that was opened during maintenance", async () => {
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...original, reload } });
    current = status("ACTIVE", 0);
    app();
    await screen.findByText("The system is unavailable during maintenance");

    current = status("NONE");
    // The text is in the page before the dialog opens, and its buttons are not accessible until then.
    fireEvent.click(await screen.findByRole("button", { name: "Check now" }));
    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
    Object.defineProperty(window, "location", { configurable: true, value: original });
  });

  it("stays locked while the backend restarts", async () => {
    window.localStorage.setItem("ims.maintenance.status", JSON.stringify(status("ACTIVE", 0)));
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(new Response("{}", { status: 502 }))
    ) as unknown as typeof fetch;
    app();
    await screen.findByText("The system is unavailable during maintenance");
  });
});
