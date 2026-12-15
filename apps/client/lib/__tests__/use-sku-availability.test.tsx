import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePartIpnAvailability, useSupplierSkuAvailability } from "../use-sku-availability";

const { apiFetchMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
}));

vi.mock("@ims/api-client", async () => {
  const actual = await vi.importActual<typeof import("@ims/api-client")>("@ims/api-client");
  return {
    ...actual,
    apiFetch: apiFetchMock,
  };
});

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("use-sku-availability", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("skips API calls for invalid format and debounces valid lowercase SKUs", async () => {
    apiFetchMock.mockResolvedValue({
      available: false,
      validFormat: true,
      existingPartId: "p-1",
      existingIpn: "EL-001",
      existingName: "Wireless Scanner",
    });

    const wrapper = createWrapper();
    const { result, rerender } = renderHook(
      ({ ipn }: { ipn: string }) => usePartIpnAvailability({ ipn, enabled: true }),
      { initialProps: { ipn: "el-0" }, wrapper }
    );

    expect(result.current.status).toBe("invalid_format");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(apiFetchMock).not.toHaveBeenCalled();

    rerender({ ipn: "el-001" });
    expect(result.current.status).toBe("checking");
    expect(apiFetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });

    expect(apiFetchMock).toHaveBeenCalledTimes(1);
    expect(apiFetchMock.mock.calls[0][0]).toBe("/api/v1/parts/check-ipn?ipn=EL-001&revision=A");
    expect(result.current.status).toBe("taken");
    expect(result.current.isTaken).toBe(true);
    expect(result.current.conflictMessage).toBe(
      'SKU "EL-001" is already used by Wireless Scanner'
    );
  });

  it("stays idle when editing an unchanged SKU", async () => {
    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        usePartIpnAvailability({
          ipn: "el-001",
          excludeId: "p-1",
          initialIpn: "EL-001",
          enabled: true,
        }),
      { wrapper }
    );

    expect(result.current.status).toBe("idle");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it("checks supplier SKU availability case-insensitively", async () => {
    apiFetchMock.mockResolvedValue({
      available: true,
      existingSupplierPartId: null,
      existingSku: null,
      existingPartId: null,
      existingPartIpn: null,
      existingPartName: null,
    });

    const wrapper = createWrapper();
    const { result } = renderHook(
      () =>
        useSupplierSkuAvailability({
          supplierId: "sup-1",
          sku: "sup-abc-99",
          enabled: true,
        }),
      { wrapper }
    );

    expect(result.current.status).toBe("checking");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });

    expect(apiFetchMock).toHaveBeenCalledWith(
      "/api/v1/companies/sup-1/supplier-parts/check-sku?sku=SUP-ABC-99",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(result.current.status).toBe("available");
    expect(result.current.isAvailable).toBe(true);
  });
});
