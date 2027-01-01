import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@ims/api-client";
import { renderWithQueryClient } from "@/test-utils/render";
import PartsPage from "../parts/page";
import PartDetailPage from "../parts/[id]/page";
import SalesOrderDetailPage from "../sales/[id]/page";

const me = { baseCurrency: "LKR", businessVertical: "SALON", timezone: "UTC", usage: {}, limits: {} };
const entitlements = {
  me,
  hasFeature: (f: string) => f !== "MANUFACTURING",
  hasPermission: () => true,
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

const haircut = {
  id: "x1", ipn: "HC-001", name: "Haircut", description: null, categoryId: null, categoryName: null,
  categoryPathString: null, revision: "A", revisionOfId: null, variantOfId: null, unit: "service",
  minimumStock: 0, active: true, locked: false, assembly: false, component: false, trackable: false,
  purchaseable: false, salable: true, virtual: true, metadata: { sellingPrice: 3500 }, parameters: [],
  createdAt: "2026-12-30T00:00:00Z", updatedAt: "2026-12-30T00:00:00Z",
  itemType: "SERVICE", serviceDurationMins: 45, serviceBufferMins: 10,
};

function line(id: string, itemType: string, shipped: number) {
  return {
    id, salesOrderId: "x1", partId: id, partIpn: id, partName: `Item ${id}`, partUnit: "pcs", quantity: 1,
    shipped, allocated: 0, salePrice: 10, salePriceCurrency: "LKR", discountPercent: 0, grossLineTotal: 10,
    lineDiscountAmount: 0, netSalePrice: 10, lineTotal: 10, effectiveUnitPrice: 10, reference: null,
    allocations: [], itemType,
  };
}

function order(status: string, lines: ReturnType<typeof line>[]) {
  return {
    id: "x1", reference: "SO-1", customerId: null, customerName: "Nadeesha", status, currency: "LKR",
    lines, shipments: [], payments: [], totalAmount: 10, subtotal: 10, balanceDue: 10, paidAmount: 0,
    lineDiscountTotal: 0, orderDiscountAmount: 0, discountType: "NONE", discountValue: 0,
    paymentStatus: "UNPAID", createdAt: "2026-12-30T00:00:00Z",
  };
}

const api = vi.mocked(apiFetch);
const emptyPage = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 25 };

function respond(routes: Record<string, unknown>) {
  api.mockImplementation(((url: string, init?: RequestInit) => {
    if (init?.method === "POST" && url === "/api/v1/parts") return Promise.resolve(haircut);
    if (url in routes) return Promise.resolve(routes[url]);
    if (url.includes("part-categories")) return Promise.resolve([]);
    if (url.includes("summar")) return Promise.resolve({});
    return Promise.resolve(emptyPage);
  }) as typeof apiFetch);
}

describe("service item pages", () => {
  beforeEach(() => {
    api.mockReset();
  });

  it("defaults a salon to Service and posts service fields only", async () => {
    respond({});
    renderWithQueryClient(<PartsPage />);
    fireEvent.click((await screen.findAllByRole("button", { name: /(add|new) item/i }))[0]);

    expect(await screen.findByRole("button", { name: "Service", pressed: true })).toBeInTheDocument();
    expect(screen.queryByText("We buy this")).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("EL-001"), { target: { value: "HC-001" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. Haircut"), { target: { value: "Haircut" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Item" }));

    await waitFor(() =>
      expect(api.mock.calls.some(([u, i]) => u === "/api/v1/parts" && i?.method === "POST")).toBe(true)
    );
    const post = api.mock.calls.find(([u, i]) => u === "/api/v1/parts" && i?.method === "POST")!;
    const body = JSON.parse(String(post[1]!.body));
    expect(body).toMatchObject({ itemType: "SERVICE", serviceDurationMins: 30, serviceBufferMins: 0, unit: "service" });
    expect(body).not.toHaveProperty("purchaseable");
    expect(body).not.toHaveProperty("minimumStock");
  });

  it("hides stock and supplier tabs on a service", async () => {
    respond({ "/api/v1/parts/x1": haircut });
    renderWithQueryClient(<PartDetailPage />);
    expect((await screen.findAllByText("45 min")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Stock & Locations/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Suppliers \(/)).not.toBeInTheDocument();
    expect(screen.queryByText("Add Stock")).not.toBeInTheDocument();
  });

  it("delivers services on a service-only order without shipment controls", async () => {
    respond({ "/api/v1/sales-orders/x1": order("IN_PROGRESS", [line("a", "SERVICE", 0)]) });
    renderWithQueryClient(<SalesOrderDetailPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Mark Services Delivered/ }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/v1/sales-orders/x1/deliver-services", { method: "POST" })
    );
    expect(screen.queryByRole("button", { name: /New Shipment/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Allocate/ })).not.toBeInTheDocument();
  });

  it("shows a fulfilled salon bill as completed and requires a reason to undo", async () => {
    respond({ "/api/v1/sales-orders/x1": order("SHIPPED", [line("a", "SERVICE", 1)]) });
    renderWithQueryClient(<SalesOrderDetailPage />);
    expect(await screen.findByText("COMPLETED")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo Service Delivery" }));
    expect(await screen.findByRole("button", { name: "Undo Delivery" })).toBeDisabled();
  });

  it("closes the remaining quantity instead of cancelling a partly fulfilled order", async () => {
    respond({ "/api/v1/sales-orders/x1": order("IN_PROGRESS", [line("a", "GOODS", 1), line("b", "GOODS", 0)]) });
    renderWithQueryClient(<SalesOrderDetailPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Close Remaining" }));
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Close Remaining" }).at(-1)!);
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/v1/sales-orders/x1/close-remaining", expect.objectContaining({ method: "POST" }))
    );
  });

  it("still cancels an order when nothing has moved", async () => {
    respond({ "/api/v1/sales-orders/x1": order("IN_PROGRESS", [line("a", "GOODS", 0)]) });
    renderWithQueryClient(<SalesOrderDetailPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel Order" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/v1/sales-orders/x1/cancel", expect.objectContaining({ method: "POST" }))
    );
  });
});
