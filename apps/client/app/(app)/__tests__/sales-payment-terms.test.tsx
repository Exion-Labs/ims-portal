import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, ApiError } from "@ims/api-client";
import { renderWithQueryClient } from "@/test-utils/render";
import SalesPage from "../sales/page";
import SalesOrderDetailPage from "../sales/[id]/page";
import PurchasingPage from "../purchasing/page";
import PurchaseOrderDetailPage from "../purchasing/[id]/page";

let denied: string[] = [];
const entitlements = {
  me: { baseCurrency: "LKR", businessVertical: "GENERAL", timezone: "UTC", usage: {}, limits: {} },
  hasFeature: () => true,
  hasPermission: (p: string) => !denied.includes(p),
  refetch: vi.fn(),
};

vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
  const search = new URLSearchParams();
  const params = { id: "x1" };
  return { usePathname: () => "/", useRouter: () => router, useSearchParams: () => search, useParams: () => params };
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
const PO_TERMS_URL = "/api/v1/purchase-orders/x1/payment-terms";

const order = {
  id: "x1", reference: "SO-1", customerId: null, customerName: "Nadeesha", status: "PENDING", currency: "LKR",
  lines: [], shipments: [], payments: [], totalAmount: 10, subtotal: 10, balanceDue: 10, paidAmount: 0,
  lineDiscountTotal: 0, orderDiscountAmount: 0, discountType: "NONE", discountValue: 0,
  paymentStatus: "UNPAID", createdAt: "2026-12-30T00:00:00Z", orderDate: "2026-12-30",
  paymentTerms: "DUE_ON_RECEIPT", dueDate: "2026-12-30",
};

const purchase = {
  ...order, id: "x1", reference: "PO-1", supplierId: "s1", supplierName: "Northern Steel", extraLines: [], extraLinesTotal: 0,
  status: "PLACED", paymentTerms: "NET_30", dueDate: "2027-01-31", lastDeliveryDate: "2027-01-01",
};

function summary(defaultPaymentTerms: string | null) {
  return {
    defaultPaymentTerms, defaultCurrency: "LKR", creditHold: false, creditLimitExceeded: false,
    overdueOrderCount: 0, openReceivableInCustomerCurrency: 0, customerName: "Nadeesha", creditLimit: 1000,
    creditPosition: { issuedReceivable: 800, creditUsed: 800, availableCredit: 200 },
  };
}

function bodyOf(url: string, method: string) {
  const call = api.mock.calls.find(([u, i]) => u === url && i?.method === method);
  return call ? JSON.parse(String(call[1]!.body)) : undefined;
}

const radio = (name: string) => screen.getByRole("radio", { name });
const choose = (name: string) => fireEvent.click(radio(name));
const change = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

beforeEach(() => {
  denied = [];
  api.mockReset();
  api.mockImplementation(((url: string, init?: RequestInit) => {
    if (url.endsWith("-summary/net30")) return Promise.resolve(summary("NET_30"));
    if (url.endsWith("-summary/none")) return Promise.resolve(summary(null));
    if (url.startsWith("/api/v1/purchase-orders/x1")) return Promise.resolve(purchase);
    if (url === "/api/v1/stock-locations") return Promise.resolve([]);
    if (init?.method === "POST" || url === "/api/v1/sales-orders/x1" || url === TERMS_URL) return Promise.resolve(order);
    if (url.includes("categories") || url.includes("currencies") || url.includes("rates")) return Promise.resolve([]);
    return Promise.resolve(emptyPage);
  }) as typeof apiFetch);
});

describe("Edit Terms", () => {
  async function openTerms(page: React.ReactElement) {
    renderWithQueryClient(page);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Terms" }));
  }

  it("does not send the old due date with a new credit period", async () => {
    await openTerms(<SalesOrderDetailPage />);
    expect(radio("Pay now")).toBeChecked();
    expect(screen.queryByLabelText("Due Date")).not.toBeInTheDocument();
    choose("On credit");
    expect(radio("30 days")).toBeChecked();
    expect(screen.getByText("30 days after delivery")).toBeInTheDocument();
    choose("15 days");
    fireEvent.click(screen.getByRole("button", { name: "Save Terms" }));
    await waitFor(() => expect(bodyOf(TERMS_URL, "PATCH")).toEqual({ paymentTerms: "NET_15", dueDate: null }));
  });

  it("requires and sends a chosen date", async () => {
    await openTerms(<SalesOrderDetailPage />);
    choose("On credit");
    choose("Choose a date");
    change(screen.getByLabelText("Due Date"), "");
    expect(screen.getByRole("button", { name: "Save Terms" })).toBeDisabled();
    change(screen.getByLabelText("Due Date"), "2027-02-10");
    fireEvent.click(screen.getByRole("button", { name: "Save Terms" }));
    await waitFor(() => expect(bodyOf(TERMS_URL, "PATCH")).toEqual({ paymentTerms: "CUSTOM", dueDate: "2027-02-10" }));
  });

  it("counts from the latest receipt on a purchase order", async () => {
    await openTerms(<PurchaseOrderDetailPage />);
    expect(radio("30 days")).toBeChecked();
    choose("60 days");
    expect(screen.getByText(/60 days after the\s+latest delivery/)).toHaveTextContent("Mar 2, 2027");
    fireEvent.click(screen.getByRole("button", { name: "Save Terms" }));
    await waitFor(() => expect(bodyOf(PO_TERMS_URL, "PATCH")).toEqual({ paymentTerms: "NET_60", dueDate: null }));
  });
});

describe("payment question on a new sales order", () => {
  async function openForm(customer: string) {
    renderWithQueryClient(<SalesPage />);
    fireEvent.click((await screen.findAllByRole("button", { name: "New Sales Order" }))[0]);
    change(await screen.findByLabelText("Select Customer"), customer);
  }

  it("shows what the customer owes and the credit that remains", async () => {
    await openForm("net30");
    expect(await screen.findByText("LKR 200.00 of credit is available before this order.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "800.00 of 1,000.00 used" })).toBeInTheDocument();
    choose("Pay now");
    expect(screen.getByText("The order remains unpaid until you record the payment on the order.")).toBeInTheDocument();
  });

  it("resets the answer and the date when the next customer has no default", async () => {
    await openForm("net30");
    await waitFor(() => expect(radio("30 days")).toBeChecked());
    choose("Choose a date");
    change(screen.getByLabelText("Due Date"), "2027-02-10");
    change(screen.getByLabelText("Select Customer"), "none");
    await waitFor(() => expect(radio("Pay now")).toBeChecked());
    choose("On credit");
    choose("Choose a date");
    expect(screen.getByLabelText("Due Date")).toHaveValue("");
  });

  it("keeps a manual choice when the customer summary loads again", async () => {
    await openForm("net30");
    await waitFor(() => expect(radio("30 days")).toBeChecked());
    choose("60 days");
    const loads = () => api.mock.calls.filter(([u]) => u.endsWith("/customer-summary/net30")).length;
    const before = loads();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click((await screen.findAllByRole("button", { name: "New Sales Order" }))[0]);
    await waitFor(() => expect(loads()).toBeGreaterThan(before));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(radio("60 days")).toBeChecked();
  });

  it("drops a date that was entered before the period changed", async () => {
    await openForm("none");
    choose("On credit");
    choose("Choose a date");
    change(screen.getByLabelText("Due Date"), "2027-02-10");
    choose("15 days");
    fireEvent.click(screen.getByRole("button", { name: "Create Order" }));
    await waitFor(() =>
      expect(bodyOf("/api/v1/sales-orders", "POST")).toMatchObject({ paymentTerms: "NET_15", dueDate: null })
    );
  });

  it("does not create an order without the chosen date", async () => {
    await openForm("none");
    choose("On credit");
    choose("Choose a date");
    fireEvent.submit(screen.getByRole("button", { name: "Create Order" }).closest("form")!);
    expect(await screen.findByText("Choose the date on which payment is due")).toBeInTheDocument();
    expect(bodyOf("/api/v1/sales-orders", "POST")).toBeUndefined();
  });
});

describe("payment question on a new purchase order", () => {
  it("starts from the supplier default and sends the answer", async () => {
    renderWithQueryClient(<PurchasingPage />);
    fireEvent.click((await screen.findAllByRole("button", { name: /New Purchase Order/ }))[0]);
    change(await screen.findByLabelText("Select Supplier"), "net30");
    await waitFor(() => expect(radio("30 days")).toBeChecked());
    expect(screen.getByText("30 days after you receive the goods")).toBeInTheDocument();
    fireEvent.submit(radio("30 days").closest("form")!);
    await waitFor(() =>
      expect(bodyOf("/api/v1/purchase-orders", "POST")).toMatchObject({ paymentTerms: "NET_30", dueDate: null })
    );
  });
});

describe("an order above the credit limit", () => {
  const ISSUE_URL = "/api/v1/sales-orders/x1/issue";
  const APPROVE_URL = "/api/v1/sales-orders/x1/credit-approval";
  const details = { currency: "LKR", creditLimit: 1000, creditUsed: 995, orderBalance: 10, exceededBy: 5, approvalAmount: 10 };

  async function issue() {
    const base = api.getMockImplementation()!;
    api.mockImplementation(((url: string, init?: RequestInit) => {
      if (url === "/api/v1/sales-orders/x1") {
        return Promise.resolve({ ...order, lines: [{ id: "l1", partName: "Bolt", quantity: 1, shipped: 0, allocated: 0, allocations: [], salePrice: 10 }] });
      }
      if (url === ISSUE_URL && !bodyOf(APPROVE_URL, "POST")) {
        return Promise.reject(new ApiError(422, "CREDIT_LIMIT_EXCEEDED", "Above the limit", undefined, undefined, details));
      }
      return base(url, init);
    }) as typeof apiFetch);
    renderWithQueryClient(<SalesOrderDetailPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Issue Order" }));
    await screen.findByText("Credit Limit Exceeded");
  }
  const issueCalls = () => api.mock.calls.filter(([u]) => u === ISSUE_URL).length;

  it("continues after an approval with a reason", async () => {
    await issue();
    const approve = screen.getByRole("button", { name: "Approve and Continue" });
    expect(approve).toBeDisabled();
    change(screen.getByLabelText("Reason for approval"), "Regular customer");
    fireEvent.click(approve);
    await waitFor(() => expect(issueCalls()).toBe(2));
    expect(bodyOf(APPROVE_URL, "POST")).toEqual({ reason: "Regular customer", amount: 10 });
    expect(screen.queryByText("Credit Limit Exceeded")).not.toBeInTheDocument();
  });

  it("offers only a payment to a user who may not approve", async () => {
    denied = ["ORDER:CREDIT_APPROVE"];
    await issue();
    expect(screen.queryByLabelText("Reason for approval")).not.toBeInTheDocument();
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getAllByRole("button", { name: "Record Payment" })[0]);
    expect(await screen.findByText("Record Order Payment")).toBeInTheDocument();
    expect(screen.getByDisplayValue("5.00")).toBeInTheDocument();
    expect(issueCalls()).toBe(1);
  });
});
