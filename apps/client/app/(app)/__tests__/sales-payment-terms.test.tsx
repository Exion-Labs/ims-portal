import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@ims/api-client";
import { renderWithQueryClient } from "@/test-utils/render";
import SalesPage from "../sales/page";
import SalesOrderDetailPage from "../sales/[id]/page";

const entitlements = {
  me: { baseCurrency: "LKR", businessVertical: "GENERAL", timezone: "UTC", usage: {}, limits: {} },
  hasFeature: () => true,
  hasPermission: () => true,
  refetch: vi.fn(),
};

vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  const search = new URLSearchParams();
  const params = { id: "x1" };
  return { useRouter: () => router, useSearchParams: () => search, useParams: () => params };
});
vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => entitlements,
  FeatureGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/lib/edit-mode", () => ({ useEditMode: () => ({ editMode: true, setEditMode: vi.fn() }) }));
vi.mock("@/lib/record-title", () => ({ useRecordTitle: () => undefined }));
vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));
vi.mock("@ims/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/ui")>()),
  ...(await import("@/test-utils/native-select")).nativeSelect,
  AsyncCombobox: ({ title, value, onValueChange }: { title: string; value: string; onValueChange: (v: string) => void }) => (
    <input aria-label={title} value={value} onChange={(e) => onValueChange(e.target.value)} />
  ),
}));

const api = vi.mocked(apiFetch);
const emptyPage = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 25 };
const TERMS_URL = "/api/v1/sales-orders/x1/payment-terms";

const order = {
  id: "x1", reference: "SO-1", customerId: null, customerName: "Nadeesha", status: "PENDING", currency: "LKR",
  lines: [], shipments: [], payments: [], totalAmount: 10, subtotal: 10, balanceDue: 10, paidAmount: 0,
  lineDiscountTotal: 0, orderDiscountAmount: 0, discountType: "NONE", discountValue: 0,
  paymentStatus: "UNPAID", createdAt: "2026-12-30T00:00:00Z", orderDate: "2026-12-30",
  paymentTerms: "DUE_ON_RECEIPT", dueDate: "2026-12-30",
};

function summary(defaultPaymentTerms: string | null) {
  return {
    defaultPaymentTerms, defaultCurrency: "LKR", creditHold: false, creditLimitExceeded: false,
    overdueOrderCount: 0, openReceivableInCustomerCurrency: 0, creditLimit: null,
  };
}

function bodyOf(url: string, method: string) {
  const call = api.mock.calls.find(([u, i]) => u === url && i?.method === method);
  return call ? JSON.parse(String(call[1]!.body)) : undefined;
}

const terms = () => screen.getByLabelText("Payment Terms");
const change = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

beforeEach(() => {
  api.mockReset();
  api.mockImplementation(((url: string, init?: RequestInit) => {
    if (url.endsWith("/customer-summary/net30")) return Promise.resolve(summary("NET_30"));
    if (url.endsWith("/customer-summary/none")) return Promise.resolve(summary(null));
    if (init?.method === "POST" || url === "/api/v1/sales-orders/x1" || url === TERMS_URL) return Promise.resolve(order);
    if (url.includes("categories") || url.includes("currencies") || url.includes("rates")) return Promise.resolve([]);
    return Promise.resolve(emptyPage);
  }) as typeof apiFetch);
});

describe("Edit Terms on a sales order", () => {
  async function openTerms() {
    renderWithQueryClient(<SalesOrderDetailPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Terms" }));
  }

  it("does not send the old due date with new terms", async () => {
    await openTerms();
    expect(screen.queryByLabelText("Due Date")).not.toBeInTheDocument();
    change(terms(), "NET_30");
    fireEvent.click(screen.getByRole("button", { name: "Save Terms" }));
    await waitFor(() => expect(bodyOf(TERMS_URL, "PATCH")).toEqual({ paymentTerms: "NET_30", dueDate: null }));
  });

  it("requires and sends the date for custom terms", async () => {
    await openTerms();
    change(terms(), "CUSTOM");
    change(screen.getByLabelText("Due Date"), "");
    expect(screen.getByRole("button", { name: "Save Terms" })).toBeDisabled();
    change(screen.getByLabelText("Due Date"), "2027-02-10");
    fireEvent.click(screen.getByRole("button", { name: "Save Terms" }));
    await waitFor(() => expect(bodyOf(TERMS_URL, "PATCH")).toEqual({ paymentTerms: "CUSTOM", dueDate: "2027-02-10" }));
  });
});

describe("payment terms on a new sales order", () => {
  async function openForm(customer: string) {
    renderWithQueryClient(<SalesPage />);
    fireEvent.click((await screen.findAllByRole("button", { name: "New Sales Order" }))[0]);
    change(await screen.findByLabelText("Select Customer"), customer);
  }

  it("resets the terms and the date when the next customer has no default", async () => {
    await openForm("net30");
    await waitFor(() => expect(terms()).toHaveValue("NET_30"));
    change(terms(), "CUSTOM");
    change(screen.getByLabelText("Due Date"), "2027-02-10");
    change(screen.getByLabelText("Select Customer"), "none");
    await waitFor(() => expect(terms()).toHaveValue("DUE_ON_RECEIPT"));
    change(terms(), "CUSTOM");
    expect(screen.getByLabelText("Due Date")).toHaveValue("");
  });

  it("keeps a manual choice when the customer summary loads again", async () => {
    await openForm("net30");
    await waitFor(() => expect(terms()).toHaveValue("NET_30"));
    change(terms(), "NET_60");
    const loads = () => api.mock.calls.filter(([u]) => u.endsWith("/customer-summary/net30")).length;
    const before = loads();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click((await screen.findAllByRole("button", { name: "New Sales Order" }))[0]);
    await waitFor(() => expect(loads()).toBeGreaterThan(before));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(terms()).toHaveValue("NET_60");
  });

  it("drops a date that was entered before the terms changed", async () => {
    await openForm("none");
    change(terms(), "CUSTOM");
    change(screen.getByLabelText("Due Date"), "2027-02-10");
    change(terms(), "NET_15");
    fireEvent.click(screen.getByRole("button", { name: "Create Order" }));
    await waitFor(() =>
      expect(bodyOf("/api/v1/sales-orders", "POST")).toMatchObject({ paymentTerms: "NET_15", dueDate: null })
    );
  });

  it("does not create a custom order without a date", async () => {
    await openForm("none");
    change(terms(), "CUSTOM");
    fireEvent.submit(screen.getByRole("button", { name: "Create Order" }).closest("form")!);
    expect(await screen.findByText("Due date is required for custom terms")).toBeInTheDocument();
    expect(bodyOf("/api/v1/sales-orders", "POST")).toBeUndefined();
  });
});
