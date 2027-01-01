import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, ApiError, type AppointmentView } from "@ims/api-client";
import { AppointmentCheckoutDialog } from "@/components/appointments/checkout-dialog";
import { renderWithQueryClient } from "@/test-utils/render";
import { computeCheckoutTotals, useCheckoutAccess } from "@/components/appointments/checkout-helpers";

const me = { baseCurrency: "LKR", businessVertical: "SALON", tenantName: "Luxe" };
let permissions: string[] = [];

vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({ me, hasFeature: () => true, hasPermission: (p: string) => permissions.includes(p) }),
}));
vi.mock("@/components/sales-invoice-dialog", () => ({
  SalesInvoiceDialog: ({ order }: { order: { reference: string } }) => <div>Invoice {order.reference}</div>,
}));
vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));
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
            {`pick ${o.value}`}
          </button>
        ))}
      </div>
    );
  }
  // Native select: the Radix version needs pointer APIs that jsdom lacks.
  const Select = ({ value, onValueChange, children }: {
    value: string; onValueChange: (v: string) => void; children: React.ReactNode;
  }) => (
    <select value={value} onChange={(e) => onValueChange(e.target.value)}>{children}</select>
  );
  return {
    ...actual,
    AsyncCombobox,
    Select,
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => (
      <option value={value}>{children}</option>
    ),
  };
});

const api = vi.mocked(apiFetch);
const client = {
  id: "a1", reference: "APT-0001", customerId: "c1", customerName: "Nadeesha", guestName: null, status: "CONFIRMED",
  billed: false, salesOrderId: null,
  services: [{ id: "s1", partId: "hc", serviceName: "Haircut", durationMins: 45, bufferMins: 10, unitPrice: 3500 }],
} as unknown as AppointmentView;
const guest = { ...client, customerId: null, customerName: null, guestName: "Ishara" } as AppointmentView;
const part = (over: object) => ({
  id: "sh", ipn: "SH-001", name: "Shampoo", unit: "pcs", itemType: "GOODS", trackable: false,
  metadata: { sellingPrice: 2200 }, ...over,
});
let goods = part({});
let stockUp = true;

function open(appointment: AppointmentView) {
  const onCheckedOut = vi.fn();
  function Host() {
    const [apt, setApt] = React.useState<AppointmentView | null>(appointment);
    return <AppointmentCheckoutDialog appointment={apt} onOpenChange={(o) => !o && setApt(null)} onCheckedOut={onCheckedOut} />;
  }
  renderWithQueryClient(<Host />);
  return onCheckedOut;
}
const submit = () => screen.getByRole("button", { name: "Complete Checkout" });
const sent = () => {
  const call = api.mock.calls.find(([u]) => String(u).endsWith("/checkout"));
  return call ? { url: call[0], body: JSON.parse(String(call[1]!.body)) } : null;
};
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("appointment checkout", () => {
  beforeEach(() => {
    permissions = ["ORDER:CREATE", "ORDER:UPDATE", "COMPANY:CREATE"];
    me.businessVertical = "SALON";
    goods = part({});
    stockUp = true;
    api.mockReset();
    api.mockImplementation(((url: string, init?: RequestInit) => {
      if (init?.method === "POST" && url.endsWith("/checkout")) {
        return Promise.resolve({ appointment: { ...client, billed: true }, order: { id: "o1", reference: "SO-0001" } });
      }
      if (url.includes("/stock/")) {
        return stockUp ? Promise.resolve({ sh: { partId: "sh", availableStock: 3 } }) : Promise.reject(new Error("down"));
      }
      return Promise.resolve({ content: [goods], number: 0, totalPages: 1 });
    }) as typeof apiFetch);
  });

  it("asks for an approval when the balance exceeds the credit limit", async () => {
    permissions.push("ORDER:CREDIT_APPROVE");
    const base = api.getMockImplementation()!;
    api.mockImplementation(((url: string, init?: RequestInit) => {
      if (url.endsWith("/checkout") && !JSON.parse(String(init!.body)).creditApprovalReason) {
        return Promise.reject(
          new ApiError(422, "CREDIT_LIMIT_EXCEEDED", "Above the limit", undefined, undefined, {
            currency: "LKR", creditLimit: 1000, creditUsed: 800, orderBalance: 500, exceededBy: 300, approvalAmount: 500,
          })
        );
      }
      return base(url, init);
    }) as typeof apiFetch);
    const onCheckedOut = open(client);
    type("Payment amount 1", "3000");
    fireEvent.click(submit());
    expect(await screen.findByText(/LKR 300.00 above the credit limit/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve and Continue" })).toBeDisabled();
    type("Reason for approval", "Regular client");
    fireEvent.click(screen.getByRole("button", { name: "Approve and Continue" }));
    await waitFor(() => expect(onCheckedOut).toHaveBeenCalled());
    const calls = api.mock.calls.filter(([u]) => String(u).endsWith("/checkout"));
    expect(JSON.parse(String(calls[1][1]!.body))).toMatchObject({ creditApprovalReason: "Regular client" });
    expect(calls[1][1]!.idempotencyKey).not.toBe(calls[0][1]!.idempotencyKey);
  });

  it("sends the account of each payment once the books have started", async () => {
    const base = api.getMockImplementation()!;
    permissions.push("ORDER:VIEW");
    api.mockImplementation(((url: string, init?: RequestInit) =>
      url.endsWith("/payment-accounts")
        ? Promise.resolve({ booksStarted: true, accounts: [{ id: "drawer", name: "Cash Drawer", kind: "CASH", usualFor: ["CASH"] }] })
        : base(url, init)) as typeof apiFetch);
    open(client);
    expect(await screen.findByRole("option", { name: "Cash Drawer" })).toBeInTheDocument();
    fireEvent.change(screen.getByDisplayValue("Cash"), { target: { value: "CARD" } });
    expect(await screen.findByText("Select the cash or bank account of each payment.")).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    fireEvent.change(screen.getByDisplayValue("Card"), { target: { value: "CASH" } });
    fireEvent.click(submit());
    await waitFor(() => expect(sent()?.body.payments).toEqual([{ method: "CASH", amount: 3500, moneyAccountId: "drawer" }]));
  });

  it("bills a service and a product, paid in full, and opens the invoice", async () => {
    const onCheckedOut = open(client);
    fireEvent.click(screen.getByRole("button", { name: "Add Product" }));
    fireEvent.click(await screen.findByRole("button", { name: "pick sh" }));
    expect(screen.getByText("Product · 3 available")).toBeInTheDocument();
    expect(screen.getByLabelText("Payment amount 1")).toHaveValue(5700);
    fireEvent.click(submit());
    expect(await screen.findByText("Invoice SO-0001")).toBeInTheDocument();
    expect(onCheckedOut).toHaveBeenCalledWith(expect.objectContaining({ billed: true }));
    expect(sent()).toEqual({
      url: "/api/v1/appointments/a1/checkout",
      body: {
        customerId: null, saveAsClient: false,
        services: [{ partId: "hc", quantity: 1, unitPrice: 3500 }],
        goods: [{ partId: "sh", quantity: 1, unitPrice: 2200 }],
        discountType: "NONE", discountValue: 0,
        payments: [{ method: "CASH", amount: 5700 }],
      },
    });
  });

  it("blocks a quantity above the available stock and serial-tracked products", async () => {
    open(client);
    fireEvent.click(screen.getByRole("button", { name: "Add Product" }));
    fireEvent.click(await screen.findByRole("button", { name: "pick sh" }));
    type("Quantity of Shampoo", "4");
    expect(screen.getByText("Only 3 of Shampoo available.")).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Remove Shampoo" }));
    goods = part({ trackable: true });
    fireEvent.click(screen.getByRole("button", { name: "Add Product" }));
    await waitFor(() => {
      fireEvent.click(screen.getByRole("button", { name: "pick sh" }));
      expect(screen.getByText(/tracked by serial number/)).toBeInTheDocument();
    });
  });

  it("leaves the stock check to the server when availability cannot be loaded", async () => {
    stockUp = false;
    open(client);
    fireEvent.click(screen.getByRole("button", { name: "Add Product" }));
    fireEvent.click(await screen.findByRole("button", { name: "pick sh" }));
    expect(screen.getByText("Product")).toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });

  it("lets a registered client leave a balance", async () => {
    open(client);
    type("Payment amount 1", "1000");
    expect(screen.getByText("Left on client account")).toBeInTheDocument();
    expect(screen.getByText("LKR 2,500.00")).toBeInTheDocument();
    fireEvent.click(submit());
    await waitFor(() => expect(sent()?.body.payments).toEqual([{ method: "CASH", amount: 1000 }]));
  });

  it("splits the remaining amount to a second payment", async () => {
    open(client);
    type("Payment amount 1", "1500");
    fireEvent.click(screen.getByRole("button", { name: "Split payment" }));
    expect(screen.getByLabelText("Payment amount 2")).toHaveValue(2000);
    fireEvent.click(submit());
    await waitFor(() => expect(sent()?.body.payments).toEqual([
      { method: "CASH", amount: 1500 }, { method: "CARD", amount: 2000 },
    ]));
  });

  it("requires full payment from a walk-in unless saved as a client", async () => {
    open(guest);
    type("Payment amount 1", "1000");
    expect(screen.getByText("A walk-in guest must pay in full.")).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    fireEvent.change(screen.getByDisplayValue("Walk-in guest (pays in full)"), { target: { value: "save" } });
    fireEvent.click(submit());
    await waitFor(() => expect(sent()?.body.saveAsClient).toBe(true));
  });

  it("requires a price for a service booked without one", () => {
    open({ ...client, services: [{ ...client.services[0]!, unitPrice: null }] });
    expect(submit()).toBeDisabled();
    type("Price of Haircut", "4000");
    expect(submit()).toBeEnabled();
    expect(screen.getByLabelText("Payment amount 1")).toHaveValue(4000);
  });

  it("keeps the dialog open and shows the server error", async () => {
    api.mockRejectedValue(new Error("Only 1 pcs available"));
    open(client);
    fireEvent.click(submit());
    expect((await screen.findAllByText("Only 1 pcs available")).length).toBeGreaterThan(0);
    expect(submit()).toBeEnabled();
    expect(screen.queryByText(/^Invoice/)).not.toBeInTheDocument();
  });

  it("reuses the idempotency key for a retry and replaces it when the details change", async () => {
    const base = api.getMockImplementation()!;
    let failing = true;
    api.mockImplementation(((url: string, init?: RequestInit) =>
      failing && url.endsWith("/checkout") ? Promise.reject(new Error("Network down")) : base(url, init)) as typeof apiFetch);
    const keys = () =>
      api.mock.calls.filter(([u]) => String(u).endsWith("/checkout")).map(([, init]) => init!.idempotencyKey);
    const attempt = async (count: number) => {
      await waitFor(() => expect(submit()).toBeEnabled());
      fireEvent.click(submit());
      await waitFor(() => expect(keys()).toHaveLength(count));
      await screen.findAllByText("Network down");
    };
    open(client);
    await attempt(1);
    await attempt(2);
    type("Payment amount 1", "1000");
    await attempt(3);
    failing = false;
    await waitFor(() => expect(submit()).toBeEnabled());
    fireEvent.click(submit());
    expect(await screen.findByText("Invoice SO-0001")).toBeInTheDocument();

    const [first, retry, changed, last] = keys();
    expect(first).toBeTruthy();
    expect(retry).toBe(first);
    expect(changed).not.toBe(first);
    expect(last).toBe(changed);
  });

  it("rounds totals the way the server does", () => {
    const rows = [{ quantity: "3", unitPrice: "33.335" }];
    expect(computeCheckoutTotals(rows, "NONE", 0).total).toBe(100.01);
    expect(computeCheckoutTotals(rows, "PERCENT", 10)).toEqual({ subtotal: 100.005, discount: 10.0005, total: 90 });
    expect(computeCheckoutTotals(rows, "FIXED", 500).total).toBe(0);
  });

  it("offers checkout only for unbilled visits and permitted staff", () => {
    let can!: (a: AppointmentView) => boolean;
    const Probe = () => { can = useCheckoutAccess(); return null; };
    const { rerender } = render(<Probe />);
    expect(can(client)).toBe(true);
    expect(can({ ...client, status: "COMPLETED" })).toBe(true);
    expect(can({ ...client, billed: true })).toBe(false);
    expect(can({ ...client, status: "CANCELLED" })).toBe(false);
    me.businessVertical = "TRADE_SPAREPARTS";
    rerender(<Probe />);
    expect(can({ ...client, services: [] })).toBe(false);
    permissions = ["ORDER:CREATE"];
    rerender(<Probe />);
    expect(can(client)).toBe(false);
  });
});
