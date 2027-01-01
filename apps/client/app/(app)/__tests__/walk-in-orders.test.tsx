import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@ims/api-client";
import { renderWithQueryClient } from "@/test-utils/render";
import SalesPage from "../sales/page";
import SalesOrderDetailPage from "../sales/[id]/page";
import CustomerReturnsPage from "../sales/returns/page";
import PurchasingPage from "../purchasing/page";
import PurchaseOrderDetailPage from "../purchasing/[id]/page";

let walkInEnabled = true;
let denied: string[] = [];
const entitlements = {
  me: { baseCurrency: "LKR", businessVertical: "GENERAL", timezone: "UTC", usage: {}, limits: {} },
  hasFeature: (f: string) => f !== "WALK_IN" || walkInEnabled,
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
  // Typing "guest-order" selects an order that carries its walk-in details, as the real picker does.
  AsyncCombobox: ({ title, value, onValueChange }: { title: string; value: string; onValueChange: (v: string, o?: unknown) => void }) => (
    <input
      aria-label={title}
      value={value}
      onChange={(e) =>
        onValueChange(
          e.target.value,
          e.target.value === "guest-order" ? { meta: { customerId: "shared", guestName: "Sanduni" } } : undefined
        )
      }
    />
  ),
}));

const api = vi.mocked(apiFetch);
const emptyPage = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 25 };
const line = {
  id: "l1", partId: "p1", partIpn: "SH-1", partName: "Shampoo", partUnit: "pcs", quantity: 2, currency: "LKR", lineTotal: 10,
};
const order = {
  id: "x1", reference: "SO-1", customerId: "shared", customerName: "Walk-in Customer", guestName: "Sanduni", guestPhone: "077-111",
  status: "IN_PROGRESS", currency: "LKR", shipments: [], payments: [], totalAmount: 10, subtotal: 10, balanceDue: 10, paidAmount: 0,
  lines: [{ ...line, itemType: "SERVICE", shipped: 0, allocated: 0, allocations: [], salePrice: 5 }],
  lineDiscountTotal: 0, orderDiscountAmount: 0, discountType: "NONE", discountValue: 0, paymentStatus: "UNPAID",
  createdAt: "2027-01-01T00:00:00Z", orderDate: "2027-01-01", paymentTerms: "DUE_ON_RECEIPT", dueDate: "2027-01-01",
};
const purchase = {
  ...order, reference: "PO-1", supplierId: "shared", supplierName: "Walk-in Supplier", guestName: "Market stall",
  extraLines: [], extraLinesTotal: 0, status: "PLACED",
  lines: [{ ...line, supplierPartId: "sp1", supplierSku: "SH-1", received: 0, remaining: 2, packQuantity: 1, unitPrice: 5 }],
};
let salesOrder = order;
let purchaseOrder = purchase;

function bodyOf(url: string) {
  const call = api.mock.calls.find(([u, i]) => u === url && i?.method === "POST");
  return call ? JSON.parse(String(call[1]!.body)) : undefined;
}
const change = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

beforeEach(() => {
  walkInEnabled = true;
  denied = [];
  salesOrder = order;
  purchaseOrder = purchase;
  api.mockReset();
  api.mockImplementation(((url: string, init?: RequestInit) => {
    if (url.startsWith("/api/v1/purchase-orders/x1")) return Promise.resolve(purchaseOrder);
    if (url.startsWith("/api/v1/sales-orders/x1")) return Promise.resolve(salesOrder);
    if (url === "/api/v1/stock-locations") return Promise.resolve([]);
    if (init?.method === "POST") return Promise.resolve(order);
    if (url.startsWith("/api/v1/sales-orders?")) return Promise.resolve({ ...emptyPage, content: [order], totalElements: 1 });
    return Promise.resolve(emptyPage);
  }) as typeof apiFetch);
});

describe("Create a walk-in order", () => {
  it("sends the guest instead of a customer and leaves the terms to the server", async () => {
    renderWithQueryClient(<SalesPage />);
    expect((await screen.findAllByText("Sanduni")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Walk-in Customer")).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /New Sales Order|Create Sales Order/ })[0]!);
    fireEvent.click(await screen.findByRole("button", { name: "New / Walk-in" }));
    expect(screen.queryByRole("radio", { name: "On credit" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create Order" })).toBeDisabled();
    change(screen.getByLabelText("Guest Name"), " Kasun ");
    change(screen.getByLabelText("Phone"), "077-222");
    fireEvent.click(screen.getByRole("button", { name: "Create Order" }));
    await waitFor(() =>
      expect(bodyOf("/api/v1/sales-orders")).toMatchObject({
        customerId: null, guestName: "Kasun", guestPhone: "077-222", saveAsCustomer: false, paymentTerms: null, dueDate: null,
      })
    );
  });

  it("offers credit terms again when the seller is saved as a supplier", async () => {
    renderWithQueryClient(<PurchasingPage />);
    fireEvent.click((await screen.findAllByRole("button", { name: /New Purchase Order|Create Purchase Order/ }))[0]!);
    fireEvent.click(await screen.findByRole("button", { name: "New / Walk-in" }));
    change(screen.getByLabelText("Seller Name"), "Nimal Stores");
    fireEvent.click(screen.getByLabelText(/Also save as a supplier record/));
    fireEvent.click(screen.getByRole("radio", { name: "On credit" }));
    fireEvent.click(screen.getByRole("button", { name: "Create PO" }));
    await waitFor(() =>
      expect(bodyOf("/api/v1/purchase-orders")).toMatchObject({
        supplierId: null, guestName: "Nimal Stores", saveAsSupplier: true, paymentTerms: "NET_30",
      })
    );
  });

  it("hides the option when the feature is off and the save option without the permission", async () => {
    denied = ["COMPANY:CREATE"];
    const { unmount } = renderWithQueryClient(<SalesPage />);
    fireEvent.click((await screen.findAllByRole("button", { name: /New Sales Order|Create Sales Order/ }))[0]!);
    fireEvent.click(await screen.findByRole("button", { name: "New / Walk-in" }));
    expect(screen.queryByLabelText(/Also save as a customer/)).not.toBeInTheDocument();
    unmount();

    walkInEnabled = false;
    renderWithQueryClient(<SalesPage />);
    fireEvent.click((await screen.findAllByRole("button", { name: /New Sales Order|Create Sales Order/ }))[0]!);
    expect(await screen.findByLabelText("Select Customer")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New / Walk-in" })).not.toBeInTheDocument();
  });
});

describe("Payment before delivery", () => {
  it("blocks the delivery of an unpaid sales order and allows it after the payment", async () => {
    const { unmount } = renderWithQueryClient(<SalesOrderDetailPage />);
    expect(await screen.findByRole("button", { name: "Mark Services Delivered" })).toBeDisabled();
    expect(screen.getByText(/Record the full payment before/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Terms" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));
    expect(screen.queryByRole("option", { name: "RMA Store Credit" })).not.toBeInTheDocument();
    expect(api.mock.calls.some(([u]) => String(u).includes("customer-summary"))).toBe(false);
    unmount();

    salesOrder = { ...order, balanceDue: 0, paidAmount: 10, paymentStatus: "PAID" };
    renderWithQueryClient(<SalesOrderDetailPage />);
    expect(await screen.findByRole("button", { name: "Mark Services Delivered" })).toBeEnabled();
  });

  it("receives a purchase only after the payment and adds lines by catalog item", async () => {
    const { unmount } = renderWithQueryClient(<PurchaseOrderDetailPage />);
    expect(await screen.findByText(/Record the full payment before/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Receive/ })).not.toBeInTheDocument();
    change(screen.getByLabelText("Select Item"), "p9");
    change(screen.getByPlaceholderText("Unit price (LKR)"), "1500");
    fireEvent.click(screen.getByRole("button", { name: "Add Line" }));
    await waitFor(() => expect(bodyOf("/api/v1/purchase-orders/x1/lines")).toMatchObject({ partId: "p9", unitPrice: 1500 }));
    expect(bodyOf("/api/v1/purchase-orders/x1/lines")).not.toHaveProperty("supplierPartId");
    unmount();

    purchaseOrder = { ...purchase, balanceDue: 0, paidAmount: 10, paymentStatus: "PAID" };
    renderWithQueryClient(<PurchaseOrderDetailPage />);
    expect((await screen.findAllByRole("button", { name: /^Receive/ })).length).toBeGreaterThan(0);
  });
});

it("takes the customer of a walk-in return from the original order", async () => {
  renderWithQueryClient(<CustomerReturnsPage />);
  fireEvent.click((await screen.findAllByRole("button", { name: /New Return/ }))[0]!);
  expect(screen.getByRole("button", { name: "Create RMA" })).toBeDisabled();
  change(await screen.findByLabelText("Select Sales Order"), "guest-order");
  expect(screen.queryByRole("option", { name: "Store Credit" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Create RMA" }));
  await waitFor(() =>
    expect(bodyOf("/api/v1/return-orders")).toMatchObject({ customerId: "shared", salesOrderId: "guest-order" })
  );
});
