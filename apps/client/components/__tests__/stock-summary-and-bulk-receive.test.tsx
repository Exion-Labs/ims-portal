import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StockSummaryPopover } from "../stock-summary-popover";
import { PurchaseOrderBulkReceiveDialog } from "../purchase-order-bulk-receive-dialog";

vi.mock("next/navigation", async () => (await import("@/test-utils/navigation")).navigationMock);

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("StockSummaryPopover & PurchaseOrderBulkReceiveDialog", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("lazy-fetches quick-summary only on click and applies price via callback", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          partId: "p1",
          ipn: "EL-001",
          name: "Barcode Scanner",
          description: null,
          categoryPathString: "Electronics",
          revision: "A",
          unit: "pcs",
          minimumStock: 5,
          trackable: false,
          purchaseable: true,
          salable: true,
          currency: "LKR",
          catalogCostPrice: 400,
          catalogSellingPrice: 600,
          lowStock: false,
          stock: {
            partId: "p1",
            inStock: 25,
            allocatedToBuilds: 0,
            allocatedToSales: 5,
            availableStock: 20,
            onOrder: 10,
            inProduction: 0,
          },
          topLocations: [
            { locationId: "loc-1", locationName: "Bin A", locationPathString: "WH/Bin A", quantity: 25, lotCount: 1 },
          ],
          selectedLot: null,
          selectedSupplierPart: {
            supplierPartId: "sp-1",
            supplierId: "sup-1",
            supplierName: "Acme",
            sku: "SUP-001",
            packQuantity: 10,
            moq: 1,
            multiple: 1,
            leadTimeDays: 3,
            currency: "LKR",
            resolvedAutoPackPrice: 450,
            resolvedAutoInternalUnitPrice: 45,
            autoPriceSource: "PRICE_BREAK",
            matchedMinQuantity: 1,
            priceBreaks: [
              { id: "pb-1", minQuantity: 1, unitPrice: 450, internalUnitPrice: 45, currency: "LKR" },
            ],
          },
          otherSupplierParts: [],
          recentPurchases: [],
        }),
        { status: 200 }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const onApplyPrice = vi.fn();
    renderWithQuery(
      <StockSummaryPopover
        partId="p1"
        supplierPartId="sp-1"
        supplierId="sup-1"
        quantity={2}
        context="po"
        onApplyPrice={onApplyPrice}
      />
    );

    // Zero requests before clicking
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "View stock, pack & price summary" }));

    await waitFor(() => {
      expect(screen.getByText("Barcode Scanner")).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/LKR 450\.00\/pack/)).toBeInTheDocument();
    expect(screen.getByText("WH/Bin A")).toBeInTheDocument();

    const useButtons = screen.getAllByRole("button", { name: "Use" });
    fireEvent.click(useButtons[0]);
    expect(onApplyPrice).toHaveBeenCalledWith(450, {
      packPrice: 450,
      unitPrice: 45,
      currency: "LKR",
    });
  });

  it("applies per-unit prices in unit mode / rtv context", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          partId: "p1",
          ipn: "EL-001",
          name: "Barcode Scanner",
          description: null,
          categoryPathString: "Electronics",
          revision: "A",
          unit: "pcs",
          minimumStock: 5,
          trackable: false,
          purchaseable: true,
          salable: true,
          currency: "USD",
          catalogCostPrice: 400,
          catalogSellingPrice: 600,
          lowStock: false,
          stock: null,
          topLocations: [],
          selectedLot: null,
          selectedSupplierPart: {
            supplierPartId: "sp-1",
            supplierId: "sup-1",
            supplierName: "Acme",
            sku: "SUP-001",
            packQuantity: 10,
            moq: 1,
            multiple: 1,
            leadTimeDays: 3,
            currency: "USD",
            resolvedAutoPackPrice: 450,
            resolvedAutoInternalUnitPrice: 45,
            autoPriceSource: "PRICE_BREAK",
            matchedMinQuantity: 1,
            priceBreaks: [
              { id: "pb-1", minQuantity: 1, unitPrice: 450, internalUnitPrice: 45, currency: "USD" },
            ],
          },
          otherSupplierParts: [],
          recentPurchases: [],
        }),
        { status: 200 }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const onApplyPrice = vi.fn();
    renderWithQuery(
      <StockSummaryPopover
        partId="p1"
        supplierPartId="sp-1"
        supplierId="sup-1"
        quantity={2}
        context="rtv"
        priceMode="unit"
        onApplyPrice={onApplyPrice}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "View stock, pack & price summary" }));
    await waitFor(() => {
      expect(screen.getByText("Barcode Scanner")).toBeInTheDocument();
    });

    const useButtons = screen.getAllByRole("button", { name: "Use" });
    fireEvent.click(useButtons[0]);
    expect(onApplyPrice).toHaveBeenCalledWith(45, {
      packPrice: 450,
      unitPrice: 45,
      currency: "USD",
    });

    fireEvent.click(screen.getByRole("button", { name: "View stock, pack & price summary" }));
    const useButtonsAgain = await screen.findAllByRole("button", { name: "Use" });
    fireEvent.click(useButtonsAgain[1]);
    expect(onApplyPrice).toHaveBeenCalledWith(45, {
      packPrice: 450,
      unitPrice: 45,
      currency: "USD",
    });
  });

  it("submits bulk receive lines with apply-to-all bin and batch", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ purchaseOrderId: "po-1", orderStatus: "COMPLETE", createdStockItems: [] }), {
        status: 200,
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const onReceived = vi.fn();
    const po = { id: "po-1", reference: "PO-0001", destinationLocationId: "loc-1" } as never;
    const lines = [
      {
        id: "l1",
        supplierSku: "SUP-1",
        partIpn: "EL-001",
        partName: "Scanner",
        partUnit: "pcs",
        packQuantity: 10,
        remaining: 3,
        destinationLocationId: "loc-1",
      },
      {
        id: "l2",
        supplierSku: "SUP-2",
        partIpn: "EL-002",
        partName: "Cable",
        partUnit: "pcs",
        packQuantity: 5,
        remaining: 2,
        destinationLocationId: "loc-1",
      },
    ] as never;
    const locations = [{ id: "loc-1", pathString: "WH/Bin A", structural: false }] as never;

    render(
      <PurchaseOrderBulkReceiveDialog
        open
        onOpenChange={() => {}}
        po={po}
        lines={lines}
        locations={locations}
        today="2027-01-15"
        onReceived={onReceived}
      />
    );

    const batchInput = screen.getByPlaceholderText("Batch / Lot code…");
    fireEvent.change(batchInput, { target: { value: "LOT-99" } });
    const applyButtons = screen.getAllByRole("button", { name: "Apply" });
    fireEvent.click(applyButtons[1]);

    const receivedOn = screen.getByLabelText("Received On");
    expect(receivedOn).toHaveValue("2027-01-15");
    fireEvent.change(receivedOn, { target: { value: "2027-01-12" } });

    fireEvent.click(screen.getByRole("button", { name: "Confirm Receipt (2 lines)" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [, reqInit] = fetchMock.mock.calls[0];
    const body = JSON.parse((reqInit as RequestInit).body as string);
    expect(body.receivedDate).toBe("2027-01-12");
    expect(body.lines).toEqual([
      { lineItemId: "l1", quantityPacks: 3, locationId: "loc-1", batchCode: "LOT-99", notes: null },
      { lineItemId: "l2", quantityPacks: 2, locationId: "loc-1", batchCode: "LOT-99", notes: null },
    ]);
    expect(onReceived).toHaveBeenCalled();
  });
});
