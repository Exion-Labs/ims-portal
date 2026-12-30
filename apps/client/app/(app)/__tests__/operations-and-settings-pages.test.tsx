import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test-utils/render";
import TransfersPage from "../transfers/page";
import UsersSettingsPage from "../settings/users/page";
import HelpPage from "../help/page";

vi.mock("next/navigation", () => ({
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

vi.mock("@ims/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ims/api-client")>();
  return {
    ...actual,
    apiFetch: vi.fn((url: string) => {
      if (url.includes("/roles")) return Promise.resolve([]);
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

describe("operations and settings pages", () => {
  it("renders TransfersPage", async () => {
    renderWithQueryClient(<TransfersPage />);
    await waitFor(() => expect(screen.getAllByText(/Transfer/i).length).toBeGreaterThan(0));
  });

  it("renders UsersSettingsPage", async () => {
    renderWithQueryClient(<UsersSettingsPage />);
    await waitFor(() => expect(screen.getAllByText(/Invite/i).length).toBeGreaterThan(0));
  });

  it("renders HelpPage and filters topics", () => {
    renderWithQueryClient(<HelpPage />);
    expect(screen.getByText(/Step-by-step instructions/)).toBeInTheDocument();
    expect(screen.getByText("Parts Catalog & Categories")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Search topics or steps…"), {
      target: { value: "invoice" },
    });
    expect(screen.getAllByText("Sales Orders & Shipments").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("Parts Catalog & Categories")).not.toBeInTheDocument();
  });
});
