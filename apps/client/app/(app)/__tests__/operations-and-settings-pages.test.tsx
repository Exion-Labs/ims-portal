import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test-utils/render";
import { apiFetch } from "@ims/api-client";
import TransfersPage from "../transfers/page";
import UsersSettingsPage from "../settings/users/page";
import HelpPage from "../help/page";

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

  it("resends an invitation only for invited users", async () => {
    const user = (id: string, status: string) => ({
      id, status, email: `${id}@acme.test`, fullName: id, roles: [], lastLoginAt: null, createdAt: "",
    });
    vi.mocked(apiFetch).mockImplementation(((url: string) =>
      Promise.resolve(
        url.includes("/roles")
          ? []
          : { content: [user("pending", "INVITED"), user("member", "ACTIVE")], totalElements: 2 }
      )) as typeof apiFetch);

    renderWithQueryClient(<UsersSettingsPage />);
    const [button] = await screen.findAllByRole("button", { name: "Resend invitation to pending@acme.test" });
    expect(screen.queryByRole("button", { name: /member@acme.test/ })).not.toBeInTheDocument();
    fireEvent.click(button);
    await waitFor(() =>
      expect(apiFetch).toHaveBeenCalledWith("/api/v1/settings/users/pending/resend-invite", { method: "POST" })
    );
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
