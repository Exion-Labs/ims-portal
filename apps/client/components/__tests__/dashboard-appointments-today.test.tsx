import "@testing-library/jest-dom/vitest";
import React from "react";
import { screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { apiFetch, type DashboardWidgetInstance } from "@ims/api-client";
import { getLocalDayBoundsISO, getTodayLocalISO } from "@/components/appointments/appointment-helpers";
import { DashboardDataProvider, useDashboardData } from "@/components/dashboard/dashboard-data-context";
import { renderWithQueryClient } from "@/test-utils/render";

vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({ me: { baseCurrency: "LKR" }, isLoading: false, hasFeature: () => true, hasPermission: () => true }),
}));
vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));

const api = vi.mocked(apiFetch);
const bounds = getLocalDayBoundsISO(getTodayLocalISO());

function Count() {
  return <p>{useDashboardData().todaysAppointments.length} today</p>;
}

beforeEach(() => {
  // The first and last minute of the local day. Outside UTC, one of them has another UTC date.
  const last = new Date(Date.parse(bounds.to) - 60_000).toISOString();
  const pages = [[{ id: "a", scheduledAt: bounds.from }], [{ id: "b", scheduledAt: last }]];
  api.mockReset();
  api.mockImplementation(((url: string) => {
    const page = Number(new URL(url, "http://x").searchParams.get("page"));
    return Promise.resolve({ content: pages[page], number: page, totalPages: 2 });
  }) as typeof apiFetch);
});

it("counts every page of the local day", async () => {
  const widgets = [{ type: "kpi.todays_appointments" }] as unknown as DashboardWidgetInstance[];
  renderWithQueryClient(<DashboardDataProvider widgets={widgets}><Count /></DashboardDataProvider>);
  expect(await screen.findByText("2 today")).toBeInTheDocument();
  expect(api).toHaveBeenCalledTimes(2);
  for (const [url] of api.mock.calls) {
    const params = new URL(url, "http://x").searchParams;
    expect(params.get("from")).toBe(bounds.from);
    expect(params.get("to")).toBe(bounds.to);
  }
});
