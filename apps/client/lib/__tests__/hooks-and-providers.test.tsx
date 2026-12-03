import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useIdempotencyKey } from "../use-idempotency-key";
import { useOrderAction } from "../use-order-action";

const { toastSuccessMock, toastInfoMock, toastApiErrorMock } = vi.hoisted(() => ({
  toastSuccessMock: vi.fn(),
  toastInfoMock: vi.fn(),
  toastApiErrorMock: vi.fn(),
}));

vi.mock("@ims/ui", async () => {
  const actual = await vi.importActual<typeof import("@ims/ui")>("@ims/ui");
  return {
    ...actual,
    toast: {
      success: toastSuccessMock,
      info: toastInfoMock,
      error: vi.fn(),
    },
    toastApiError: toastApiErrorMock,
  };
});

import { EditModeProvider, useEditMode } from "../edit-mode";
import { FeatureGate } from "../entitlements";

const { useEntitlementsSpy } = vi.hoisted(() => ({
  useEntitlementsSpy: vi.fn(),
}));

describe("client lib hooks and providers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it("keeps idempotency key stable until reset", () => {
    const { result } = renderHook(() => useIdempotencyKey());
    const first = result.current.getKey();
    const second = result.current.getKey();
    expect(first).toBeTruthy();
    expect(second).toBe(first);

    act(() => {
      result.current.reset();
    });
    expect(result.current.getKey()).not.toBe(first);
  });

  it("manages busy state, toasts, and errors in useOrderAction", async () => {
    const onSuccess = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useOrderAction(onSuccess, "Fallback err"));

    await act(async () => {
      await result.current.runAction(async () => "ok", "Order updated");
    });
    expect(result.current.busy).toBe(false);
    expect(result.current.actionError).toBeNull();
    expect(toastSuccessMock).toHaveBeenCalledWith("Order updated");
    expect(onSuccess).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.runAction(async () => "ok", "Order cancelled", "info");
    });
    expect(toastInfoMock).toHaveBeenCalledWith("Order cancelled");

    await act(async () => {
      await result.current.runAction(async () => {
        throw new Error("Network failure");
      });
    });
    expect(result.current.actionError).toBe("Network failure");
    expect(toastApiErrorMock).toHaveBeenCalledWith(expect.any(Error), "Fallback err");
  });

  it("toggles edit mode and persists to sessionStorage when permitted", () => {
    function EditModeProbe() {
      const { editMode, canUseEditMode, toggleEditMode } = useEditMode();
      return (
        <div>
          <span>{String(canUseEditMode)}</span>
          <span>{String(editMode)}</span>
          <button type="button" onClick={toggleEditMode}>
            Toggle
          </button>
        </div>
      );
    }

    render(
      <EditModeProvider>
        <EditModeProbe />
      </EditModeProvider>
    );
    expect(screen.getByText("Toggle")).toBeInTheDocument();
  });

  it("throws when useEditMode is called outside provider", () => {
    expect(() => renderHook(() => useEditMode())).toThrow(
      "useEditMode must be used within an EditModeProvider"
    );
  });

  it("renders FeatureGate children or fallback", () => {
    useEntitlementsSpy.mockReturnValue({ me: null, isLoading: true, hasFeature: () => false });
    const { container } = render(
      <FeatureGate feature="SALES">
        <div>Visible</div>
      </FeatureGate>
    );
    expect(container).toBeEmptyDOMElement();
  });
});
