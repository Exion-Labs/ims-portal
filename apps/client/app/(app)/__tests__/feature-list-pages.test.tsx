import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { renderWithQueryClient } from "@/test-utils/render";
import { describe, expect, it, vi } from "vitest";
import CompaniesPage from "../companies/page";
import ManufacturingPage from "../manufacturing/page";
import PartsPage from "../parts/page";
import PurchasingPage from "../purchasing/page";
import SalesPage from "../sales/page";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({
    me: { baseCurrency: "USD", timezone: "UTC", usage: {}, limits: {} },
    hasFeature: () => true,
    hasPermission: () => true,
    refetch: vi.fn(),
  }),
  FeatureGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/lib/edit-mode", () => ({
  useEditMode: () => ({ canUseEditMode: true, editMode: false, setEditMode: vi.fn() }),
}));

vi.mock("@ims/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ims/api-client")>();
  return {
    ...actual,
    apiFetch: vi.fn((url: string) => {
      if (url.includes("categories") || url.includes("currencies") || url.includes("rates")) {
        return Promise.resolve([]);
      }
      if (url.includes("/stock/summary")) return Promise.resolve({});
      return Promise.resolve({
        content: [],
        totalElements: 0,
        totalPages: 0,
        number: 0,
        size: 25,
      });
    }),
  };
});

describe("core commercial and operations list pages", () => {
  it("renders CompaniesPage", async () => {
    render(<CompaniesPage />);
    await waitFor(() => expect(screen.getAllByPlaceholderText(/Search/i).length).toBeGreaterThan(0));
  });

  it("renders ManufacturingPage", async () => {
    render(<ManufacturingPage />);
    await waitFor(() => expect(screen.getAllByPlaceholderText(/Search/i).length).toBeGreaterThan(0));
  });

  it("renders PartsPage", async () => {
    renderWithQueryClient(<PartsPage />);
    await waitFor(() => expect(screen.getAllByText(/All Categories/i).length).toBeGreaterThan(0));
  });

  it("renders PurchasingPage", async () => {
    render(<PurchasingPage />);
    await waitFor(() => expect(screen.getAllByText(/Purchase Orders/i).length).toBeGreaterThan(0));
  });

  it("renders SalesPage", async () => {
    render(<SalesPage />);
    await waitFor(() => expect(screen.getAllByText(/Sales Orders/i).length).toBeGreaterThan(0));
  });
});
