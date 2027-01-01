import "@testing-library/jest-dom/vitest";
import React from "react";
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, type PartCostFiguresView } from "@ims/api-client";
import { PartCostHint, PartPricing } from "@/components/part-pricing";
import { partMargin } from "@/lib/part-cost-figures";
import { renderWithQueryClient } from "@/test-utils/render";

const permissions = vi.hoisted(() => ({ current: [] as string[] }));

vi.mock("next/navigation", async () => (await import("@/test-utils/navigation")).navigationMock);
vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({
    hasFeature: () => true,
    hasPermission: (p: string) => permissions.current.includes(p),
  }),
}));
vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));

const figures: PartCostFiguresView = {
  currency: "LKR",
  averageCost: 160,
  unitsWithCost: 5,
  unitsWithoutCost: 0,
  lastPurchase: { unitCost: 200, receivedOn: "2026-12-20", purchaseOrderId: "po-42", poReference: "PO-0042" },
};
const mockedFetch = vi.mocked(apiFetch);
const respond = (over: Partial<PartCostFiguresView> = {}) =>
  mockedFetch.mockResolvedValue({ ...figures, ...over } as never);
const show = (over: Partial<React.ComponentProps<typeof PartPricing>> = {}) =>
  renderWithQueryClient(
    <PartPricing
      partId="p1"
      unit="pcs"
      isService={false}
      currency="LKR"
      costPrice={100}
      sellingPrice={250}
      taxRate={18}
      {...over}
    />
  );
const box = (label: string) => screen.getByText(label).parentElement;

beforeEach(() => {
  permissions.current = ["STOCK:COST", "ORDER:VIEW"];
  mockedFetch.mockReset();
  respond();
});

describe("partMargin", () => {
  const prices = { sellingPrice: 250, costPrice: 100, priceCurrency: "LKR" };

  it("uses the average cost, and the Cost Price when there is no comparable average", () => {
    expect(partMargin({ ...prices, figures })).toEqual({ percent: 36, basis: "average cost" });
    expect(partMargin({ ...prices, figures: { ...figures, averageCost: 0 } })).toEqual({ percent: 100, basis: "average cost" });
    for (const other of [undefined, { ...figures, averageCost: null }, { ...figures, currency: "USD" }]) {
      expect(partMargin({ ...prices, figures: other })).toEqual({ percent: 60, basis: "Cost Price" });
    }
  });

  it("is unknown without a selling price or any cost", () => {
    expect(partMargin({ ...prices, sellingPrice: null, figures })).toBeNull();
    expect(partMargin({ ...prices, sellingPrice: 0, figures })).toBeNull();
    expect(partMargin({ ...prices, costPrice: null })).toBeNull();
  });
});

describe("PartPricing", () => {
  it("shows the typed and calculated costs and states the basis of the margin", async () => {
    show();
    expect(await screen.findByText("LKR 160.00")).toBeInTheDocument();
    expect(box("Cost Price")).toHaveTextContent("LKR 100.00");
    expect(box("Average Cost in Stock")).toHaveTextContent("From 5 pcs.");
    expect(box("Last Purchase Cost")).toHaveTextContent("LKR 200.00PO-0042, 2026-12-20");
    expect(screen.getByRole("link", { name: "PO-0042" })).toHaveAttribute("href", expect.stringContaining("/purchasing/po-42"));
    expect(box("Gross Margin")).toHaveTextContent("36.0%Based on average cost");
  });

  it("says when some or all of the stock has no cost", async () => {
    respond({ unitsWithoutCost: 3 });
    const some = show();
    expect(await screen.findByText("From 5 pcs. 3 pcs have no cost.")).toBeInTheDocument();
    some.unmount();

    respond({ averageCost: null, unitsWithCost: 0, unitsWithoutCost: 3, lastPurchase: null });
    show();
    expect(await screen.findByText("Not known")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Enter the missing cost" })).toHaveAttribute("href", "/stock/missing-costs");
    expect(screen.getByText("No purchases yet")).toBeInTheDocument();
    expect(box("Gross Margin")).toHaveTextContent("60.0%Based on Cost Price");
  });

  it("does not show a zero cost when there is no stock, and hides the order without permission", async () => {
    respond({
      averageCost: null,
      unitsWithCost: 0,
      lastPurchase: { ...figures.lastPurchase!, purchaseOrderId: null, poReference: null },
    });
    show();
    expect(await screen.findByText("No stock")).toBeInTheDocument();
    expect(box("Last Purchase Cost")).toHaveTextContent(/^Last Purchase CostLKR 200.002026-12-20$/);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows no margin when the figures cannot be loaded", async () => {
    mockedFetch.mockRejectedValue(new Error("Server unavailable"));
    show();
    expect(await screen.findAllByText("Unavailable")).toHaveLength(2);
    expect(box("Gross Margin")).toHaveTextContent("—");
    expect(box("Selling Price")).toHaveTextContent("LKR 250.00");
  });

  it("marks a loss", async () => {
    show({ sellingPrice: 150 });
    expect(await screen.findByText("-6.7%")).toHaveClass("text-[var(--status-danger-fg)]");
  });

  it("requests nothing for a service or for a user who may not see costs", () => {
    const service = show({ isService: true });
    service.unmount();
    permissions.current = ["PART:VIEW", "ORDER:VIEW"];
    show();
    expect(mockedFetch).not.toHaveBeenCalled();
    expect(screen.queryByText("Average Cost in Stock")).not.toBeInTheDocument();
    expect(box("Gross Margin")).toHaveTextContent("60.0%Based on Cost Price");
  });
});

it("the edit form hint lists only the figures that exist", async () => {
  const first = renderWithQueryClient(<PartCostHint partId="p1" isService={false} />);
  expect(
    await screen.findByText("Average cost in stock: LKR 160.00. Last purchase cost: LKR 200.00.")
  ).toBeInTheDocument();
  first.unmount();
  respond({ averageCost: null, lastPurchase: null });
  const second = renderWithQueryClient(<PartCostHint partId="p1" isService={false} />);
  await waitFor(() => expect(second.queryClient.isFetching()).toBe(0));
  expect(second.container).toBeEmptyDOMElement();
});
