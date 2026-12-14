import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OrderStatusBadge, OrderStatusStepper, getStatusTone } from "../order-status-badge";
import { OrderAmountCell } from "../order-amount-cell";
import { EditModeHint } from "../edit-mode-hint";

const setEditModeMock = vi.fn();
vi.mock("@/lib/edit-mode", () => ({
  useEditMode: () => ({
    canUseEditMode: true,
    editMode: false,
    setEditMode: setEditModeMock,
  }),
}));

describe("client order badges, amount cell, and edit-mode hint", () => {
  it("maps order status tones and renders badge and stepper", () => {
    expect(getStatusTone("COMPLETE")).toBe("success");
    expect(getStatusTone("CANCELLED")).toBe("danger");
    expect(getStatusTone("IN_TRANSIT")).toBe("warning");
    expect(getStatusTone("UNKNOWN")).toBe("neutral");

    render(
      <>
        <OrderStatusBadge status="PLACED" />
        <OrderStatusStepper steps={["PENDING", "PLACED", "SHIPPED", "COMPLETE"]} currentStatus="PLACED" />
      </>
    );
    expect(screen.getAllByText("PLACED").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("SHIPPED")).toBeInTheDocument();
  });

  it("OrderAmountCell displays total, due, discount, and base currency conversion", () => {
    render(
      <OrderAmountCell
        totalAmount={1000}
        currency="EUR"
        balanceDue={250}
        status="OPEN"
        totalDiscountAmount={50}
        tenantBaseCurrency="USD"
        totalAmountInBase={1080}
      />
    );
    expect(screen.getByText(/1,000\.00 EUR/)).toBeInTheDocument();
    expect(screen.getByText(/Due: 250\.00 EUR/)).toBeInTheDocument();
    expect(screen.getByText(/Disc: -50\.00 EUR/)).toBeInTheDocument();
    expect(screen.getByText(/1,080\.00 USD/)).toBeInTheDocument();
  });

  it("EditModeHint enables edit mode when clicked", () => {
    render(<EditModeHint actionDescription="delete items" />);
    fireEvent.click(screen.getByRole("button", { name: "Enable Edit Mode" }));
    expect(setEditModeMock).toHaveBeenCalledWith(true);
  });
});
