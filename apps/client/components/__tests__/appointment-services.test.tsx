import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, type AppointmentView } from "@ims/api-client";
import { AppointmentFormModal } from "@/components/appointments/appointment-form-modal";
import { formatServicesTotal } from "@/components/appointments/booked-services";

const me = { baseCurrency: "LKR", businessVertical: "SALON", fullName: "Maya" };

vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({ me, hasFeature: () => false, hasPermission: () => true }),
}));
vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));
// Each picker loads its first page on click and offers the results as buttons.
vi.mock("@ims/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ims/ui")>();
  function AsyncCombobox({ title, fetchOptions, onValueChange }: import("@ims/ui").AsyncComboboxProps) {
    const [options, setOptions] = React.useState<import("@ims/ui").ComboboxOption[]>([]);
    return (
      <div>
        <button type="button" onClick={() => void fetchOptions("", 0).then((r) => setOptions(r.options))}>
          {title}
        </button>
        {options.map((o) => (
          <button type="button" key={o.value} onClick={() => onValueChange(o.value, o)}>
            {`pick ${o.label}`}
          </button>
        ))}
      </div>
    );
  }
  return { ...actual, AsyncCombobox };
});

const api = vi.mocked(apiFetch);
const service = (id: string, name: string, mins: number, buffer: number, metadata: object) => ({
  id, ipn: id, name, unit: "service", itemType: "SERVICE",
  serviceDurationMins: mins, serviceBufferMins: buffer, metadata,
});
const catalog = [
  service("hc", "Haircut", 45, 10, { sellingPrice: 3500 }),
  service("fc", "Facial", 60, 0, { sellingPrice: 6000 }),
  service("us", "Imported Peel", 30, 0, { sellingPrice: 50, currency: "USD" }),
];

const booked = {
  id: "a1", reference: "APT-0001", customerId: "c1", customerName: "Nadeesha", guestName: null, guestPhone: null,
  serviceTitle: "Haircut", partId: null, scheduledAt: "2027-01-05T04:30:00Z", durationMins: 70,
  assignedLead: null, location: null, status: "SCHEDULED", notes: null,
  services: [{ id: "s1", partId: "hc", serviceName: "Haircut", durationMins: 45, bufferMins: 10, unitPrice: 3000 }],
} as unknown as AppointmentView;

function open(appointment: AppointmentView | null = null) {
  render(<AppointmentFormModal open onOpenChange={vi.fn()} appointment={appointment} onSaved={vi.fn()} />);
}

function sentBody(method: string) {
  const call = api.mock.calls.find(([u, i]) => String(u).startsWith("/api/v1/appointments") && i?.method === method);
  return call ? JSON.parse(String(call[1]!.body)) : null;
}

async function addService(label: string) {
  fireEvent.click(screen.getByRole("button", { name: "Add Service" }));
  fireEvent.click(await screen.findByRole("button", { name: label }));
}

describe("appointment services", () => {
  beforeEach(() => {
    me.businessVertical = "SALON";
    api.mockReset();
    api.mockImplementation(((url: string, init?: RequestInit) => {
      if (init?.method === "POST" || init?.method === "PATCH") return Promise.resolve(booked);
      const content = url.includes("/companies") ? [{ id: "c1", name: "Nadeesha", code: null }] : catalog;
      return Promise.resolve({ content, number: 0, totalPages: 1 });
    }) as typeof apiFetch);
  });

  it("books two services with a combined duration, price and end time", async () => {
    open();
    expect(screen.queryByText("Service / Purpose")).not.toBeInTheDocument();
    expect(screen.queryByText(/Related Item/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Select Customer" }));
    fireEvent.click(await screen.findByRole("button", { name: "pick Nadeesha" }));
    expect(screen.getByRole("button", { name: "Create Appointment" })).toBeDisabled();

    await addService("pick hc — Haircut");
    await addService("pick fc — Facial");
    expect(screen.getByDisplayValue("115")).toBeInTheDocument();
    expect(screen.getByText("LKR 9,500.00")).toBeInTheDocument();
    expect(screen.getByText("Ends at 10:55 AM")).toBeInTheDocument();

    const partsUrl = String(api.mock.calls.find(([u]) => String(u).includes("/parts?"))![0]);
    expect(partsUrl).toContain("itemType=SERVICE");
    expect(partsUrl).toContain("salable=true");
    expect(partsUrl).toContain("active=true");

    fireEvent.click(screen.getByRole("button", { name: "Create Appointment" }));
    await waitFor(() => expect(sentBody("POST")).not.toBeNull());
    const body = sentBody("POST");
    expect(body.durationMins).toBe(115);
    expect(body.services).toEqual([
      { partId: "hc", durationMins: 45, bufferMins: 10, unitPrice: 3500 },
      { partId: "fc", durationMins: 60, bufferMins: 0, unitPrice: 6000 },
    ]);
    expect(body).not.toHaveProperty("serviceTitle");
  });

  it("leaves unchanged services out of an edit", async () => {
    open(booked);
    fireEvent.click(await screen.findByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(sentBody("PATCH")).not.toBeNull());
    expect(sentBody("PATCH")).not.toHaveProperty("services");
    expect(sentBody("PATCH").durationMins).toBe(70);
  });

  it("keeps the booked price and manual time when a service is added", async () => {
    open(booked);
    await addService("pick fc — Facial");
    expect(screen.getByDisplayValue("130")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use the services total (115 min)" }));
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(sentBody("PATCH")).not.toBeNull());
    expect(sentBody("PATCH").durationMins).toBe(115);
    expect(sentBody("PATCH").services[0].unitPrice).toBe(3000);
  });

  it("does not treat a foreign currency price as the base currency", async () => {
    open(booked);
    await addService("pick us — Imported Peel");
    expect(screen.getByText("Price at checkout")).toBeInTheDocument();
    expect(screen.getByText("LKR 3,000.00 + 1 priced at checkout")).toBeInTheDocument();
  });

  it("keeps the free-text title and related item for other businesses", () => {
    me.businessVertical = "TRADE_SPAREPARTS";
    open();
    expect(screen.getByText("Service / Purpose")).toBeInTheDocument();
    expect(screen.getByText("Related Item (Optional)")).toBeInTheDocument();
  });

  it("lets a salon save an older booking that has no services", async () => {
    open({ ...booked, serviceTitle: "Bridal trial", services: [] });
    expect(screen.getByDisplayValue("Bridal trial")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(sentBody("PATCH")).not.toBeNull());
    expect(sentBody("PATCH").serviceTitle).toBe("Bridal trial");
  });

  it("shows no total when every price is decided at checkout", () => {
    expect(formatServicesTotal([{ ...booked.services[0], unitPrice: null }], "LKR")).toBe("Price at checkout");
  });
});
