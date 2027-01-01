import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, type StockItemView } from "@ims/api-client";
import { renderWithQueryClient } from "@/test-utils/render";
import { canEnterAddedUnitCost, mergedUnitCost } from "@/lib/stock-cost";
import { StockCostDialog } from "@/components/stock-cost-dialog";
import StockPage from "../stock/page";

const permissions = vi.hoisted(() => ({ current: [] as string[] }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams("addStock=true&partId=part-1"),
}));

vi.mock("@/lib/entitlements", () => {
  const value = {
    me: { baseCurrency: "USD", timezone: "UTC", usage: {}, limits: {} },
    hasFeature: () => true,
    hasPermission: (p: string) => permissions.current.includes(p),
    refetch: vi.fn(),
  };
  return {
    useEntitlements: () => value,
    FeatureGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

vi.mock("@/lib/edit-mode", () => ({
  useEditMode: () => ({ canUseEditMode: true, editMode: false, setEditMode: vi.fn() }),
}));

vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));

const lot = {
  id: "lot-1",
  partId: "part-1",
  partIpn: "A-001",
  partName: "Bolt",
  partUnit: "pcs",
  quantity: 10,
  status: "OK",
  purchasePrice: 100,
  currency: "USD",
} as StockItemView;

const mockedFetch = vi.mocked(apiFetch);

beforeEach(() => {
  mockedFetch.mockReset();
  mockedFetch.mockImplementation((url: string) => {
    if (url.includes("/quick-summary")) {
      return Promise.resolve({
        recentPurchases: [
          { poStatus: "PENDING", poReference: "PO-9", internalUnitCost: 99, currency: "USD", orderDate: "2026-12-02" },
          { poStatus: "COMPLETE", poReference: "PO-7", internalUnitCost: 12.5, currency: "USD", orderDate: "2026-12-01" },
        ],
      } as never);
    }
    if (url.includes("/stock-locations")) return Promise.resolve([] as never);
    return Promise.resolve({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 25 } as never);
  });
});

const stockRequests = () => mockedFetch.mock.calls.filter(([url]) => String(url).startsWith("/api/v1/stock-items"));
const lastPostBody = () => {
  const post = stockRequests().findLast(([, init]) => init?.method === "POST");
  return post ? JSON.parse(String(post[1]?.body)) : null;
};

describe("merged unit cost", () => {
  it("weights by quantity and stays unknown when any cost is unknown", () => {
    expect(mergedUnitCost([lot, { quantity: 30, purchasePrice: 200 }])).toBe(175);
    expect(mergedUnitCost([lot, { quantity: 10, purchasePrice: 0 }])).toBe(50);
    expect(mergedUnitCost([lot, { quantity: 10, purchasePrice: null }])).toBeNull();
  });
});

describe("cost of added units", () => {
  it("is offered only when the quantity increases and the average can be calculated", () => {
    expect(canEnterAddedUnitCost(lot, "add", "")).toBe(true);
    expect(canEnterAddedUnitCost(lot, "count", "11")).toBe(true);
    expect(canEnterAddedUnitCost(lot, "count", "10")).toBe(false);
    expect(canEnterAddedUnitCost(lot, "count", "")).toBe(false);
    expect(canEnterAddedUnitCost(lot, "remove", "1")).toBe(false);
    expect(canEnterAddedUnitCost({ ...lot, purchasePrice: null }, "add", "1")).toBe(false);
    expect(canEnterAddedUnitCost({ ...lot, quantity: 0, purchasePrice: null }, "add", "1")).toBe(true);
  });
});

describe("stock cost dialog", () => {
  const fill = (cost: string, reason: string) => {
    fireEvent.change(screen.getByLabelText("New Unit Cost"), { target: { value: cost } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: reason } });
    fireEvent.submit(screen.getByLabelText("Reason").closest("form")!);
  };

  it("rejects a write-down that is not lower and saves one that is", async () => {
    const onSaved = vi.fn();
    renderWithQueryClient(<StockCostDialog change={{ item: lot, mode: "write-down" }} onClose={vi.fn()} onSaved={onSaved} />);
    fill("100", "Damaged");
    expect(await screen.findByText(/must be lower than the current cost/)).toBeInTheDocument();
    expect(stockRequests()).toHaveLength(0);

    fill("60", "Damaged");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(stockRequests()[0][0]).toBe("/api/v1/stock-items/lot-1/write-down");
    expect(lastPostBody()).toEqual({ unitCost: 60, reason: "Damaged" });
  });

  it("shows the last purchase cost as a hint without filling in the field", async () => {
    renderWithQueryClient(
      <StockCostDialog change={{ item: { ...lot, purchasePrice: null }, mode: "correct" }} onClose={vi.fn()} onSaved={vi.fn()} />
    );
    expect(await screen.findByText(/PO-7/)).toHaveTextContent("12.50");
    expect(screen.getByLabelText("New Unit Cost")).toHaveValue(null);
  });
});

describe("create stock form", () => {
  const submit = async () => {
    fireEvent.change(document.querySelector('input[step="any"][required]')!, { target: { value: "5" } });
    fireEvent.submit(document.querySelector("form")!);
    await waitFor(() => expect(lastPostBody()).not.toBeNull());
  };

  it("sends an unknown cost when the field is left blank", async () => {
    permissions.current = ["STOCK:CREATE", "STOCK:COST"];
    renderWithQueryClient(<StockPage />);
    expect(await screen.findByLabelText("Unit Cost")).toHaveValue(null);
    await screen.findByText(/PO-7/);
    await submit();
    expect(lastPostBody().purchasePrice).toBeNull();
  });

  it("sends zero only when the user types it", async () => {
    permissions.current = ["STOCK:CREATE", "STOCK:COST"];
    renderWithQueryClient(<StockPage />);
    fireEvent.change(await screen.findByLabelText("Unit Cost"), { target: { value: "0" } });
    await submit();
    expect(lastPostBody().purchasePrice).toBe(0);
  });

  it("counts new stock as found unless the user says that the owner supplied it", async () => {
    permissions.current = ["STOCK:CREATE", "STOCK:COST"];
    renderWithQueryClient(<StockPage />);
    expect(await screen.findByLabelText("Found or counted")).toBeChecked();
    fireEvent.click(screen.getByLabelText("Supplied by the owner"));
    await submit();
    expect(lastPostBody().suppliedByOwner).toBe(true);
  });

  it("hides the cost field, hint, and filter without the permission", async () => {
    permissions.current = ["STOCK:CREATE"];
    renderWithQueryClient(<StockPage />);
    await screen.findByText("Create Stock Item", { selector: "h2" });
    expect(screen.queryByLabelText("Unit Cost")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Cost filter")).not.toBeInTheDocument();
    expect(screen.queryByText(/PO-7/)).not.toBeInTheDocument();
    await submit();
    expect(lastPostBody().purchasePrice ?? null).toBeNull();
  });
});
