import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, type MissingCostPartView } from "@ims/api-client";
import { MissingCostsNotice } from "@/components/missing-costs-notice";
import { missingCostRow } from "@/lib/missing-costs";
import { setTestUrl, testRouter } from "@/test-utils/navigation";
import { renderWithQueryClient } from "@/test-utils/render";
import MissingCostsPage from "../stock/missing-costs/page";

const permissions = vi.hoisted(() => ({ current: [] as string[] }));

vi.mock("next/navigation", async () => (await import("@/test-utils/navigation")).navigationMock);
vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({
    me: { baseCurrency: "LKR", userId: "u1" },
    hasFeature: () => true,
    hasPermission: (p: string) => permissions.current.includes(p),
  }),
  FeatureGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));

const part = (id: string, over: Partial<MissingCostPartView> = {}): MissingCostPartView => ({
  partId: id,
  partIpn: id.toUpperCase(),
  partName: `Part ${id}`,
  partUnit: "pcs",
  unitsInStock: 10,
  unitsSold: 0,
  stockItemIds: [`${id}-lot`],
  costPrice: 100,
  sellingPrice: 150,
  priceCurrency: "LKR",
  ...over,
});

const PARTS = [
  part("good", { stockItemIds: ["good-1", "good-2"], unitsSold: 2 }),
  part("box", { costPrice: 1000 }),
  part("free", { costPrice: 0 }),
  part("usd", { priceCurrency: "USD", costPrice: 5, sellingPrice: 8 }),
  part("blank", { costPrice: null }),
];

const mockedFetch = vi.mocked(apiFetch);
const body = () => JSON.parse(String(mockedFetch.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body));
const openTab = (name: RegExp) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
const cost = (ipn: string) => screen.getByLabelText(`Cost per unit of ${ipn}`);

beforeEach(() => {
  permissions.current = ["STOCK:COST", "PART:UPDATE"];
  setTestUrl("/stock/missing-costs");
  testRouter.push.mockReset();
  mockedFetch.mockReset();
  mockedFetch.mockImplementation((_url, init) =>
    Promise.resolve((init?.method === "POST" ? { saved: 3, skipped: 0, partPricesSaved: 1 } : PARTS) as never)
  );
});

describe("missingCostRow", () => {
  it("selects only parts with a normal cost price", () => {
    const rows = PARTS.map((p) => missingCostRow(p, {}, "LKR"));
    expect(rows.map((r) => [r.group, r.selected])).toEqual([
      ["ready", true],
      ["check", false],
      ["check", false],
      ["check", false],
      ["none", false],
    ]);
    // An amount in another currency is not suggested as a cost.
    expect(rows[3].cost).toBe("");
    expect(rows[3].warning).toContain("USD 5.00");
  });

  it("never selects a blank or invalid cost", () => {
    for (const value of ["", "-1", "abc", "1.1234567"]) {
      expect(missingCostRow(PARTS[0], { cost: value, selected: true }, "LKR")).toMatchObject({ value: null, selected: false });
    }
    expect(missingCostRow(PARTS[0], { cost: "abc" }, "LKR").error).toBeTruthy();
    expect(missingCostRow(PARTS[0], { cost: "0", selected: true }, "LKR")).toMatchObject({ value: 0, selected: true });
  });
});

describe("Enter Missing Costs", () => {
  it("saves the selected costs with one reason and returns to the stock list", async () => {
    renderWithQueryClient(<MissingCostsPage />);
    expect(await screen.findByText("1 part selected")).toBeInTheDocument();
    const row = within(screen.getByRole("row", { name: /GOOD/ }));
    expect(row.getAllByRole("cell").slice(2, 5).map((c) => c.textContent)).toEqual(["10 pcs", "2 pcs", "2"]);
    expect(screen.getByText(/Sold stock is listed because/)).toBeInTheDocument();
    expect(screen.getByText("LKR 1,000.00")).toBeInTheDocument();

    openTab(/No Cost Price \(1\)/);
    expect(await screen.findByText(/also saved as the Cost Price/)).toBeInTheDocument();
    fireEvent.change(cost("BLANK"), { target: { value: "12.5" } });
    expect(cost("BLANK")).toHaveValue("12.5");
    expect(screen.getByText("2 parts selected")).toBeInTheDocument();
    expect(screen.getByText("LKR 1,125.00")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save Costs" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Save the cost of 3 stock lots?")).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText("Reason"), { target: { value: "Opening stock" } });
    fireEvent.click(dialog.getByRole("button", { name: "Save Costs" }));

    await waitFor(() => expect(testRouter.push).toHaveBeenCalledWith("/stock"));
    expect(body()).toEqual({
      reason: "Opening stock",
      costs: [
        { partId: "good", unitCost: 100, stockItemIds: ["good-1", "good-2"] },
        { partId: "blank", unitCost: 12.5, stockItemIds: ["blank-lot"] },
      ],
    });
  });

  it("leaves doubtful costs for the user to confirm, and keeps the input after a failed save", async () => {
    renderWithQueryClient(<MissingCostsPage />);
    await screen.findByText("1 part selected");
    openTab(/Check First \(3\)/);
    expect(await screen.findByText(/higher than the selling price/)).toBeInTheDocument();
    expect(screen.getByLabelText("Select USD")).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Select FREE"));
    fireEvent.change(cost("BOX"), { target: { value: "-5" } });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("2 parts selected")).toBeInTheDocument();
    fireEvent.change(cost("BOX"), { target: { value: "90" } });
    expect(screen.getByText("3 parts selected")).toBeInTheDocument();

    mockedFetch.mockRejectedValueOnce(new Error("Server unavailable"));
    fireEvent.click(screen.getByRole("button", { name: "Save Costs" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Save Costs" }));
    expect(await dialog.findByText("Server unavailable")).toBeInTheDocument();
    expect(testRouter.push).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Go Back" }));
    expect(cost("BOX")).toHaveValue("90");
  });

  it("selects or clears every part that matches the search", async () => {
    renderWithQueryClient(<MissingCostsPage />);
    await screen.findByText("1 part selected");
    fireEvent.click(screen.getByLabelText(/Select all parts/));
    expect(screen.getByText("0 parts selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Costs" })).toBeDisabled();
  });

  it("does not load the list without the permission", () => {
    permissions.current = ["STOCK:VIEW"];
    renderWithQueryClient(<MissingCostsPage />);
    expect(screen.getByText(/STOCK:COST permission/)).toBeInTheDocument();
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});

it("the notice counts parts and stock lots, and is hidden when none are missing a cost", async () => {
  const first = renderWithQueryClient(<MissingCostsNotice />);
  expect(await screen.findByText("5 parts have no cost (6 stock lots, including sold stock).")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Enter Missing Costs" })).toHaveAttribute("href", "/stock/missing-costs");
  first.unmount();
  mockedFetch.mockResolvedValue([part("one")] as never);
  const single = renderWithQueryClient(<MissingCostsNotice />);
  expect(await screen.findByText("1 part has no cost (1 stock lot).")).toBeInTheDocument();
  single.unmount();
  mockedFetch.mockResolvedValue([] as never);
  const second = renderWithQueryClient(<MissingCostsNotice />);
  await waitFor(() => expect(second.queryClient.isFetching()).toBe(0));
  expect(second.container).toBeEmptyDOMElement();
});
