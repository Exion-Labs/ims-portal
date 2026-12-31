import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MaintenanceTab, toInstants, type MaintenanceOverview } from "../maintenance-tab";

const scheduled: MaintenanceOverview = {
  writesInProgress: 0,
  history: [],
  current: {
    id: "w-1",
    status: "SCHEDULED",
    message: "Installing an update.",
    announceFrom: "2099-01-09T16:30:00Z",
    plannedStartAt: "2099-01-10T16:30:00Z",
    plannedEndAt: "2099-01-10T17:00:00Z",
    startedAt: null,
    endedAt: null,
    testTenantId: null,
    createdByName: "Operator",
    version: 3,
  },
};

describe("MaintenanceTab", () => {
  const originalFetch = globalThis.fetch;
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify(scheduled), { status: 200 }))
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("moves an end before the start to the next day", () => {
    const { plannedStartAt, plannedEndAt, announceFrom } = toInstants({
      date: "2027-01-10",
      start: "23:45",
      end: "00:15",
      noticeHours: "24",
    });
    expect(Date.parse(plannedEndAt) - Date.parse(plannedStartAt)).toBe(30 * 60_000);
    expect(Date.parse(plannedStartAt) - Date.parse(announceFrom)).toBe(24 * 3600_000);
  });

  it("locks customers out only after confirmation", async () => {
    render(<MaintenanceTab overview={scheduled} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Start maintenance" }));
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/start"))).toBe(false);

    fireEvent.click(await screen.findByRole("button", { name: "Lock all customers out" }));
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/maintenance/w-1/start"));
      expect(JSON.parse(call?.[1].body)).toEqual({ version: 3 });
    });
  });
});
