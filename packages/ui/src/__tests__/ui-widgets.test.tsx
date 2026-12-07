import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@ims/api-client";
import { ConfirmDialog } from "../confirm-dialog";
import { FilterChipGroup } from "../filter-chips";
import { DetailPageHeader } from "../page-header";
import { Toaster, toast, toastApiError } from "../toast";
import { CurrencySelect } from "../currency-select";
import { ListToolbar, MobileFab } from "../list-toolbar";
import { Input } from "../components/ui/input";
import { TruncatedText } from "../truncated-text";

describe("@ims/ui widgets", () => {
  it("ConfirmDialog invokes onConfirm and closes", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    render(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Delete part"
        description="Cannot be undone"
        confirmLabel="Delete"
        onConfirm={onConfirm}
      />
    );
    expect(screen.getByText("Delete part")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("FilterChipGroup toggles selected options", () => {
    const onToggle = vi.fn();
    render(
      <FilterChipGroup
        mono
        options={[
          { id: "ALL", label: "All" },
          { id: "OPEN", label: "Open" },
        ]}
        isSelected={(id) => id === "OPEN"}
        onToggle={onToggle}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(onToggle).toHaveBeenCalledWith("ALL");
  });

  it("DetailPageHeader renders code, title, subtitle, badges and actions", () => {
    render(
      <DetailPageHeader
        code="PO-0001"
        title="Purchase Order"
        subtitle="Vendor Acme"
        badges={<span>OPEN</span>}
        actions={<button type="button">Issue</button>}
      />
    );
    expect(screen.getByText("PO-0001")).toBeInTheDocument();
    expect(screen.getByText("Purchase Order")).toBeInTheDocument();
    expect(screen.getByText("Vendor Acme")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Issue" })).toBeInTheDocument();
  });

  it("toastApiError routes LIMIT_REACHED to warning and other errors to error", () => {
    const warnSpy = vi.spyOn(toast, "warning").mockImplementation(() => "");
    const errSpy = vi.spyOn(toast, "error").mockImplementation(() => "");

    render(<Toaster />);
    toastApiError(new ApiError(403, "LIMIT_REACHED", "Max parts reached"), "Blocked");
    expect(warnSpy).toHaveBeenCalledWith("Blocked", { description: "Max parts reached" });

    toastApiError(new Error("Boom"), "Failed");
    expect(errSpy).toHaveBeenCalledWith("Failed", { description: "Boom" });

    warnSpy.mockRestore();
    errSpy.mockRestore();
  });

  it("CurrencySelect displays its controlled value and falls back to LKR when empty", () => {
    const { rerender } = render(<CurrencySelect value="USD" onValueChange={vi.fn()} />);
    const combo = screen.getByRole("combobox");
    expect(combo).toBeInTheDocument();
    expect(combo).not.toBeDisabled();
    expect(combo).toHaveTextContent(/USD/);

    rerender(<CurrencySelect value="" onValueChange={vi.fn()} disabled />);
    expect(combo).toBeDisabled();
    expect(combo).toHaveTextContent(/LKR/);
  });

  it("ListToolbar triggers debounced search and MobileFab clicks", async () => {
    const onSearchChange = vi.fn();
    const onPrimary = vi.fn();
    render(
      <>
        <ListToolbar
          searchQuery=""
          onSearchChange={onSearchChange}
          debounceMs={0}
          searchPlaceholder="Find parts"
          primaryAction={{ label: "New Part", onClick: onPrimary }}
        />
        <MobileFab label="Quick Add" onClick={onPrimary} />
      </>
    );
    fireEvent.change(screen.getByPlaceholderText("Find parts"), { target: { value: "resistor" } });
    await waitFor(() => expect(onSearchChange).toHaveBeenCalledWith("resistor"));

    fireEvent.click(screen.getByRole("button", { name: "New Part" }));
    fireEvent.click(screen.getByRole("button", { name: "Quick Add" }));
    expect(onPrimary).toHaveBeenCalledTimes(2);
  });

  it("Input auto-selects numeric values on focus and preserves selection on pointer mouseup", () => {
    render(<Input type="number" defaultValue="0" aria-label="Qty" />);
    const input = screen.getByLabelText("Qty") as HTMLInputElement;
    const selectSpy = vi.spyOn(input, "select");
    fireEvent.mouseDown(input);
    input.focus();
    const upAllowed = fireEvent.mouseUp(input);
    expect(selectSpy).toHaveBeenCalledTimes(1);
    expect(upAllowed).toBe(false);

    // Subsequent click while already focused does not prevent mouseup deselection
    fireEvent.mouseDown(input);
    const secondUpAllowed = fireEvent.mouseUp(input);
    expect(secondUpAllowed).toBe(true);
  });

  it("TruncatedText renders fallback when empty and opens popover with full text when interactive", () => {
    const { rerender } = render(<TruncatedText text="" fallback="—" />);
    expect(screen.getByText("—")).toBeInTheDocument();

    const longVal = "Electronics / Passives / High-Voltage Ceramic Capacitors / 0603 X7R";
    rerender(<TruncatedText text={longVal} label="Category" alwaysInteractive />);
    const trigger = screen.getByRole("button", { name: "View full Category" });
    fireEvent.click(trigger);
    expect(screen.getByText("Category")).toBeInTheDocument();
    expect(screen.getAllByText(longVal).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("button", { name: "Copy full value" })).toBeInTheDocument();
  });
});
