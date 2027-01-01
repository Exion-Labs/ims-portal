import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CopySecretBanner } from "../copy-secret-banner";
import { OrderDiscountFields, isValidOrderDiscountPercent } from "../order-discount-fields";
import { CommandPalette } from "../command-palette";
import { SupplierPartsSection } from "../supplier-parts-section";
import { renderWithQueryClient } from "@/test-utils/render";
import { apiFetch, SupplierPartView } from "@ims/api-client";

vi.mock("@ims/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ims/api-client")>();
  return {
    ...actual,
    apiFetch: vi.fn(),
  };
});

const mockApiFetch = vi.mocked(apiFetch);

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({
    hasFeature: () => true,
    hasPermission: () => true,
  }),
}));

describe("client widgets (CopySecretBanner, OrderDiscountFields, CommandPalette)", () => {
  it("CopySecretBanner copies secret to clipboard", async () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    render(<CopySecretBanner title="API Token" secret="ims_pat_secret123" />);
    expect(screen.getByText("ims_pat_secret123")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Copy/i }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith("ims_pat_secret123"));
  });

  it("OrderDiscountFields renders discount inputs and validates percent", () => {
    expect(isValidOrderDiscountPercent({ discountType: "PERCENT", discountValue: 50 })).toBe(true);
    expect(isValidOrderDiscountPercent({ discountType: "PERCENT", discountValue: 120 })).toBe(false);

    const onChange = vi.fn();
    render(
      <OrderDiscountFields
        discountType="PERCENT"
        discountValue="10"
        currency="USD"
        onChange={onChange}
      />
    );
    expect(screen.getByDisplayValue("10")).toBeInTheDocument();
  });

  it("CommandPalette opens and renders quick links", () => {
    render(<CommandPalette open onOpenChange={vi.fn()} />);
    expect(screen.getByPlaceholderText(/Search/i)).toBeInTheDocument();
  });

  it("SupplierPartsSection associates edit labels with inputs, preserves tier currency in price-break form, and steps back page on last-item deletion", async () => {
    mockApiFetch.mockResolvedValue(undefined);
    const onPageChange = vi.fn();
    const onChanged = vi.fn();
    const sp: SupplierPartView = {
      id: "sp-1",
      partId: "part-1",
      partIpn: "RES-10K",
      partName: "Resistor 10k",
      partUnit: "pcs",
      supplierId: "sup-1",
      supplierName: "Mouser",
      manufacturerPartId: null,
      manufacturerMpn: null,
      sku: "MOU-RES-10K",
      description: null,
      packQuantity: 100,
      moq: 2,
      multiple: 1,
      leadTimeDays: null,
      currency: "USD",
      customBarcode: null,
      active: true,
      createdAt: "2026-12-15T00:00:00Z",
      priceBreaks: [
        {
          id: "pb-1",
          supplierPartId: "sp-1",
          minQuantity: 5,
          unitPrice: 12.5,
          currency: "USD",
          tenantBaseCurrency: "USD",
          convertedPackPriceInBase: 12.5,
          convertedInternalUnitPriceInBase: 0.125,
        },
      ],
    };

    renderWithQueryClient(
      <SupplierPartsSection
        mode="by-part"
        partId="part-1"
        partIpn="RES-10K"
        partUnit="pcs"
        defaultCurrency="LKR"
        supplierParts={[sp]}
        pageIndex={1}
        pageSize={20}
        totalCount={21}
        onPageChange={onPageChange}
        canCreate
        canUpdate
        onChanged={onChanged}
      />
    );

    // 1. Edit modal fields have matching htmlFor / id associations
    fireEvent.click(screen.getAllByRole("button", { name: "Edit MOU-RES-10K" })[0]);
    const skuInput = await screen.findByLabelText(/Vendor SKU/i);
    const packSizeInput = screen.getByLabelText(/Pack Size \(pcs\/pack\)/i);
    const moqInput = screen.getByLabelText(/MOQ \(packs\)/i);
    expect(skuInput).toHaveValue("MOU-RES-10K");
    expect(packSizeInput).toHaveValue(100);
    expect(moqInput).toHaveValue(2);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // 2. Clicking existing price break preserves pb.currency ("USD") in label and submit payload
    fireEvent.click(screen.getAllByTitle("Click to edit price break")[0]);
    expect(await screen.findByText("Price / pack (USD)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save Price Break" }));
    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith(
        "/api/v1/supplier-parts/sp-1/price-breaks",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ minQuantity: 5, unitPrice: 12.5, currency: "USD" }),
        })
      );
    });

    // 3. Deleting the sole item on nonzero page steps back to pageIndex - 1
    fireEvent.click(screen.getAllByRole("button", { name: "Remove MOU-RES-10K" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith("/api/v1/supplier-parts/sp-1", {
        method: "DELETE",
      });
      expect(onPageChange).toHaveBeenCalledWith(0);
    });
  });
});
