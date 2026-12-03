import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CopySecretBanner } from "../copy-secret-banner";
import { OrderDiscountFields, isValidOrderDiscountPercent } from "../order-discount-fields";
import { CommandPalette } from "../command-palette";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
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
});
