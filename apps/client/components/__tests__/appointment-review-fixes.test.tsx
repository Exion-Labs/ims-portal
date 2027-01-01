import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, type AppointmentView, type DashboardWidgetInstance } from "@ims/api-client";
import AppointmentsPage from "@/app/(app)/sales/appointments/page";
import { AppointmentFormModal } from "@/components/appointments/appointment-form-modal";
import { getLocalDayBoundsISO, getTodayLocalISO } from "@/components/appointments/appointment-helpers";
import { DashboardDataProvider, useDashboardData } from "@/components/dashboard/dashboard-data-context";

const me = { baseCurrency: "LKR", businessVertical: "TRADE", fullName: "Maya" };
let permissions: string[] = [];

vi.mock("next/navigation", () => ({ usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/entitlements", () => ({
  FeatureGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useEntitlements: () => ({
    me, isLoading: false, hasFeature: () => true, hasPermission: (p: string) => permissions.includes(p),
  }),
}));
vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));

const api = vi.mocked(apiFetch);
const visit = {
  id: "a1", reference: "APT-0001", customerId: "c1", customerName: "Nadeesha", serviceTitle: "Haircut",
  scheduledAt: "2027-01-05T04:30:00Z", durationMins: 60, status: "SCHEDULED", billed: false,
  services: [{ id: "s1", partId: "hc", serviceName: "Haircut", durationMins: 60, bufferMins: 0, unitPrice: 100 }],
} as unknown as AppointmentView;

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  permissions = ["ORDER:VIEW", "ORDER:CREATE", "ORDER:UPDATE", "ADMIN:UPDATE", "COMPANY:CREATE"];
  api.mockReset();
});

describe("appointment mobile card actions", () => {
  const originalMatchMedia = window.matchMedia;
  const originalWidth = window.innerWidth;

  beforeEach(() => {
    window.innerWidth = 390;
    window.matchMedia = ((query: string) => ({
      matches: true, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(),
      addListener: vi.fn(), removeListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    window.innerWidth = originalWidth;
    window.matchMedia = originalMatchMedia;
  });

  async function show(apt: AppointmentView) {
    api.mockResolvedValue({ content: [apt], totalElements: 1, totalPages: 1 });
    renderWithQuery(<AppointmentsPage />);
    await screen.findByText("APT-0001");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  }

  it("marks a visit attended and offers the other open-visit actions", async () => {
    await show(visit);
    expect(screen.getAllByRole("button", { name: "Checkout" })).toHaveLength(1);
    expect(screen.getByTitle("Cancel appointment")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("button", { name: "More actions" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Complete without bill" }));
    expect(await screen.findByText("Complete APT-0001?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Complete & Lock" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith(
      "/api/v1/appointments/a1/status",
      { method: "PATCH", body: JSON.stringify({ status: "COMPLETED" }) }
    ));
  });

  it("updates the status from the Attended button", async () => {
    await show(visit);
    fireEvent.click(screen.getByTitle("Mark Client Attended"));
    await waitFor(() => expect(api).toHaveBeenCalledWith(
      "/api/v1/appointments/a1/status",
      { method: "PATCH", body: JSON.stringify({ status: "ARRIVED" }) }
    ));
  });

  it("offers only Reopen on a cancelled visit", async () => {
    await show({ ...visit, status: "CANCELLED" });
    expect(screen.getByTitle(/Reopen locked appointment/)).toBeInTheDocument();
    expect(screen.queryByTitle("Cancel appointment")).not.toBeInTheDocument();
  });

  it("hides status actions without permission", async () => {
    permissions = ["ORDER:VIEW"];
    await show(visit);
    expect(screen.queryByTitle("Mark Client Attended")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Cancel appointment")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "More actions" })).not.toBeInTheDocument();
  });
});

describe("guest customer retry", () => {
  const customerPosts = () => api.mock.calls.filter(([u]) => u === "/api/v1/companies");
  const appointmentPosts = () =>
    api.mock.calls.filter(([u, i]) => u === "/api/v1/appointments" && i?.method === "POST");

  it("reuses the saved customer unless the guest details change", async () => {
    api.mockImplementation(((url: string) => {
      if (url === "/api/v1/companies") return Promise.resolve({ id: `c${customerPosts().length}` });
      return Promise.reject(new Error("Slot taken"));
    }) as typeof apiFetch);
    render(<AppointmentFormModal open onOpenChange={vi.fn()} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "New / Walk-in" }));
    fireEvent.change(screen.getByPlaceholderText("e.g. Kasun Perera"), { target: { value: "Ishara" } });
    fireEvent.change(screen.getByPlaceholderText(/Equipment inspection/), { target: { value: "Fitting" } });
    fireEvent.click(screen.getByRole("checkbox"));

    for (const attempt of [1, 2]) {
      fireEvent.click(await screen.findByRole("button", { name: "Create Appointment" }));
      await waitFor(() => expect(appointmentPosts()).toHaveLength(attempt));
      await waitFor(() => expect(screen.getByRole("button", { name: "Create Appointment" })).toBeEnabled());
    }
    expect(customerPosts()).toHaveLength(1);
    expect(JSON.parse(String(appointmentPosts()[1]![1]!.body)).customerId).toBe("c1");

    fireEvent.change(screen.getByPlaceholderText("e.g. Kasun Perera"), { target: { value: "Ruwan" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Appointment" }));
    await waitFor(() => expect(appointmentPosts()).toHaveLength(3));
    expect(customerPosts()).toHaveLength(2);
    expect(JSON.parse(String(appointmentPosts()[2]![1]!.body)).customerId).toBe("c2");
  });
});

describe("today's appointments KPI", () => {
  it("reads every page of the local day and counts both of its edges", async () => {
    const { from, to } = getLocalDayBoundsISO(getTodayLocalISO());
    const at = (iso: string, offset: number) => new Date(Date.parse(iso) + offset).toISOString();
    const pages = [
      [{ ...visit, id: "first", scheduledAt: from }],
      [{ ...visit, id: "last", scheduledAt: at(to, -60_000) }, { ...visit, id: "next", scheduledAt: to }],
    ];
    api.mockImplementation(((url: string) => {
      const page = Number(new URL(url, "http://x").searchParams.get("page"));
      return Promise.resolve({ content: pages[page], totalPages: 2 });
    }) as typeof apiFetch);
    const Probe = () => <p>{useDashboardData().todaysAppointments.map((a) => a.id).join(",")}</p>;
    renderWithQuery(
      <DashboardDataProvider widgets={[{ type: "kpi.todays_appointments" } as DashboardWidgetInstance]}>
        <Probe />
      </DashboardDataProvider>
    );
    expect(await screen.findByText("first,last")).toBeInTheDocument();
    expect(api).toHaveBeenCalledTimes(2);
    const params = new URL(String(api.mock.calls[1]![0]), "http://x").searchParams;
    expect(Object.fromEntries(params)).toEqual({ from, to, page: "1", size: "200", sort: "scheduledAt,asc" });
  });
});
