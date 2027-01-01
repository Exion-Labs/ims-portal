import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, type DataReviewItemView } from "@ims/api-client";
import { renderWithQueryClient } from "@/test-utils/render";
import DataReviewPage from "../settings/data-review/page";

vi.mock("next/navigation", async () => (await import("@/test-utils/navigation")).navigationMock);

vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({ hasFeature: () => true, hasPermission: () => true }),
}));

vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));

const merged: DataReviewItemView = {
  type: "LOT_MERGED_COST",
  correction: "ENTER_PRICE",
  entityId: "lot-1",
  documentId: "lot-1",
  reference: "A-001",
  description: "Bolt",
  quantity: 20,
  currentPrice: 10,
  suggestedPrice: 17.5,
  amount: 200,
  currency: "USD",
  canResolve: true,
};
const cancelled: DataReviewItemView = {
  type: "CANCELLED_SALES_ORDER",
  correction: "RESTORE_BALANCE",
  entityId: "so-1",
  documentId: "so-1",
  reference: "SO-0001",
  description: "Buyer",
  amount: 400,
  currency: "USD",
  canResolve: false,
};

const mockedFetch = vi.mocked(apiFetch);
const decisions = () =>
  mockedFetch.mock.calls
    .filter(([url]) => url === "/api/v1/data-review/resolve")
    .map(([, init]) => JSON.parse(String(init?.body)));

beforeEach(() => {
  mockedFetch.mockReset();
  mockedFetch.mockImplementation((url: string) =>
    Promise.resolve(url.endsWith("/stock/valuation") ? { lotsWithoutCost: 2 } : url.endsWith("/data-review") ? [merged, cancelled] : undefined)
  );
});

describe("data review", () => {
  it("shows the calculated average but leaves the price to the user", async () => {
    renderWithQueryClient(<DataReviewPage />);
    expect(await screen.findByText(/2 stock lots have no cost/)).toHaveAttribute("href", "/stock?cost=missing");
    expect(screen.getByRole("link", { name: "SO-0001" })).toHaveAttribute("href", expect.stringMatching(/^\/sales\/so-1(\?returnTo=|$)/));
    const buttons = screen.getAllByRole("button", { name: "Review" });
    expect(buttons).toHaveLength(1);

    fireEvent.click(buttons[0]);
    expect(screen.getByText(/17\.50/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Enter the unit cost"));
    expect(screen.getByLabelText("Price per Unit")).toHaveValue(null);

    fireEvent.change(screen.getByLabelText("Price per Unit"), { target: { value: "17.5" } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Supplier invoice" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Decision" }));
    await waitFor(() =>
      expect(decisions()).toEqual([
        { type: "LOT_MERGED_COST", entityId: "lot-1", resolution: "CORRECT", reason: "Supplier invoice", price: 17.5 },
      ])
    );
  });

  it("requires a decision and sends no price when the record is kept", async () => {
    renderWithQueryClient(<DataReviewPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Review" }));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Checked" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Decision" }));
    expect(await screen.findByText("Select a decision.")).toBeInTheDocument();
    expect(decisions()).toHaveLength(0);

    fireEvent.click(screen.getByLabelText("The current cost is right"));
    fireEvent.click(screen.getByRole("button", { name: "Save Decision" }));
    await waitFor(() =>
      expect(decisions()).toEqual([
        { type: "LOT_MERGED_COST", entityId: "lot-1", resolution: "KEEP", reason: "Checked" },
      ])
    );
  });
});
