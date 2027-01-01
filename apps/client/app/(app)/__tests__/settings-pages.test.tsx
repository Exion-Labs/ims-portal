import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test-utils/render";
import RolesSettingsPage from "../settings/roles/page";
import ApiTokensSettingsPage from "../settings/api-tokens/page";
import OrganizationSettingsPage from "../settings/organization/page";
import SequencesSettingsPage from "../settings/sequences/page";
import PlanAndFeaturesPage from "../settings/plan/page";

const mockRefetchEntitlements = vi.fn();
let mockMe: any = {
  tenantName: "Acme Corp",
  tenantSlug: "acme-corp",
  baseCurrency: "USD",
  timezone: "UTC",
  planName: "Growth",
  subscriptionStatus: "ACTIVE",
  subscriptionEndsAt: "2027-01-15T00:00:00Z",
  usage: { MAX_USERS: 4, MAX_PARTS: 120 },
  limits: {},
  featureDetails: [],
};
let mockEnabledFeatures = new Set<string>(["API_ACCESS", "MANUFACTURING"]);

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({
    me: mockMe,
    hasFeature: (feature: string) => mockEnabledFeatures.has(feature),
    hasPermission: () => true,
    refetch: mockRefetchEntitlements,
  }),
  FeatureGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockApiFetch = vi.fn();

vi.mock("@ims/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ims/api-client")>();
  return {
    ...actual,
    apiFetch: (...args: any[]) => mockApiFetch(...args),
  };
});

describe("settings pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnabledFeatures = new Set(["API_ACCESS", "MANUFACTURING"]);
    mockMe = {
      tenantName: "Acme Corp",
      tenantSlug: "acme-corp",
      baseCurrency: "USD",
      timezone: "UTC",
      planName: "Growth",
      subscriptionStatus: "ACTIVE",
      subscriptionEndsAt: "2027-01-15T00:00:00Z",
      usage: { MAX_USERS: 4, MAX_PARTS: 120 },
      limits: {},
      featureDetails: [],
    };
  });

  describe("RolesSettingsPage", () => {
    const sampleRoles = [
      {
        id: "role-sys",
        name: "Admin",
        description: "Full system access",
        permissions: ["PART:VIEW", "STOCK:VIEW"],
        systemRole: true,
      },
      {
        id: "role-custom",
        name: "Warehouse Clerk",
        description: "Manages stock",
        permissions: ["PART:VIEW", "STOCK:VIEW"],
        systemRole: false,
      },
    ];
    const samplePerms = ["PART:VIEW", "PART:EDIT", "STOCK:VIEW", "BUILD:VIEW", "BUILD:CREATE"];

    it("excludes BUILD: permissions when MANUFACTURING is disabled and creates a role", async () => {
      mockEnabledFeatures = new Set(["API_ACCESS"]);
      mockApiFetch.mockImplementation((url: string, opts?: RequestInit) => {
        if (url === "/api/v1/settings/roles" && (!opts || !opts.method)) {
          return Promise.resolve(sampleRoles);
        }
        if (url === "/api/v1/settings/permissions") {
          return Promise.resolve(samplePerms);
        }
        if (url === "/api/v1/settings/roles" && opts?.method === "POST") {
          return Promise.resolve({ id: "role-new", name: "Quality Inspector" });
        }
        return Promise.resolve([]);
      });

      renderWithQueryClient(<RolesSettingsPage />);

      await waitFor(() => {
        expect(screen.getByText("Warehouse Clerk")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "PART:EDIT" })).toBeInTheDocument();
      });

      expect(screen.queryByRole("button", { name: "BUILD:VIEW" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "BUILD:CREATE" })).not.toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/Role Name/i), {
        target: { value: "Quality Inspector" },
      });
      fireEvent.change(screen.getByLabelText(/Description/i), {
        target: { value: "Inspects incoming parts" },
      });
      fireEvent.click(screen.getByRole("button", { name: "PART:EDIT" }));
      fireEvent.click(screen.getByRole("button", { name: "Save Role" }));

      await waitFor(() => {
        expect(mockApiFetch).toHaveBeenCalledWith(
          "/api/v1/settings/roles",
          expect.objectContaining({
            method: "POST",
            body: JSON.stringify({
              name: "Quality Inspector",
              description: "Inspects incoming parts",
              permissions: ["PART:VIEW", "STOCK:VIEW", "PART:EDIT"],
            }),
          })
        );
      });
    });

    it("deletes a custom role after confirmation", async () => {
      mockApiFetch.mockImplementation((url: string, opts?: RequestInit) => {
        if (url === "/api/v1/settings/roles" && (!opts || !opts.method)) {
          return Promise.resolve(sampleRoles);
        }
        if (url === "/api/v1/settings/permissions") {
          return Promise.resolve(samplePerms);
        }
        if (url === "/api/v1/settings/roles/role-custom" && opts?.method === "DELETE") {
          return Promise.resolve(undefined);
        }
        return Promise.resolve([]);
      });

      renderWithQueryClient(<RolesSettingsPage />);

      await waitFor(() => {
        expect(screen.getByLabelText("Delete role Warehouse Clerk")).toBeInTheDocument();
      });
      expect(screen.queryByLabelText("Delete role Admin")).not.toBeInTheDocument();

      fireEvent.click(screen.getByLabelText("Delete role Warehouse Clerk"));

      const dialog = await screen.findByRole("alertdialog");
      expect(within(dialog).getByText("Delete role Warehouse Clerk?")).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole("button", { name: "Delete Role" }));

      await waitFor(() => {
        expect(mockApiFetch).toHaveBeenCalledWith("/api/v1/settings/roles/role-custom", {
          method: "DELETE",
        });
      });
    });
  });

  describe("ApiTokensSettingsPage", () => {
    const sampleTokensPage = {
      content: [
        {
          id: "tok-1",
          name: "ERP Sync Worker",
          tokenPrefix: "ims_live_abc",
          revoked: false,
          createdAt: "2026-01-10T10:00:00Z",
        },
        {
          id: "tok-2",
          name: "Old Integration",
          tokenPrefix: "ims_live_old",
          revoked: true,
          createdAt: "2025-12-01T08:00:00Z",
        },
      ],
      totalElements: 2,
      totalPages: 1,
      number: 0,
      size: 25,
    };

    it("renders tokens, creates a token, and displays the secret banner", async () => {
      mockApiFetch.mockImplementation((url: string, opts?: RequestInit) => {
        if (url.startsWith("/api/v1/settings/api-tokens?")) {
          return Promise.resolve(sampleTokensPage);
        }
        if (url === "/api/v1/settings/api-tokens" && opts?.method === "POST") {
          return Promise.resolve({ rawToken: "ims_live_secret_987654" });
        }
        return Promise.resolve({});
      });

      renderWithQueryClient(<ApiTokensSettingsPage />);

      await waitFor(() => {
        expect(screen.getAllByText("ERP Sync Worker").length).toBeGreaterThan(0);
        expect(screen.getAllByText("Old Integration").length).toBeGreaterThan(0);
      });

      fireEvent.change(screen.getByLabelText(/Token Description/i), {
        target: { value: "CI Pipeline" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Generate Token" }));

      await waitFor(() => {
        expect(mockApiFetch).toHaveBeenCalledWith(
          "/api/v1/settings/api-tokens",
          expect.objectContaining({
            method: "POST",
            body: JSON.stringify({
              name: "CI Pipeline",
              scopes: [],
            }),
          })
        );
      });

      expect(
        await screen.findByText("Copy your new API token now — it will never be shown again:")
      ).toBeInTheDocument();
      expect(screen.getByText("ims_live_secret_987654")).toBeInTheDocument();
    });

    it("revokes an active token after confirmation", async () => {
      mockApiFetch.mockImplementation((url: string, opts?: RequestInit) => {
        if (url.startsWith("/api/v1/settings/api-tokens?")) {
          return Promise.resolve(sampleTokensPage);
        }
        if (url === "/api/v1/settings/api-tokens/tok-1" && opts?.method === "DELETE") {
          return Promise.resolve(undefined);
        }
        return Promise.resolve({});
      });

      renderWithQueryClient(<ApiTokensSettingsPage />);

      const revokeButtons = await screen.findAllByRole("button", { name: "Revoke API token" });
      fireEvent.click(revokeButtons[0]);

      const dialog = await screen.findByRole("alertdialog");
      expect(within(dialog).getByText("Revoke API token ERP Sync Worker?")).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole("button", { name: "Revoke Token" }));

      await waitFor(() => {
        expect(mockApiFetch).toHaveBeenCalledWith("/api/v1/settings/api-tokens/tok-1", {
          method: "DELETE",
        });
      });
    });
  });

  describe("OrganizationSettingsPage", () => {
    it("renders organization settings and preferences, edits name, and saves via PATCH", async () => {
      mockApiFetch.mockImplementation((url: string, opts?: RequestInit) => {
        if (url === "/api/v1/settings/kv") {
          return Promise.resolve([
            {
              id: "kv-1",
              settingKey: "inventory.allow_negative_stock",
              valueType: "BOOLEAN",
              settingValue: "false",
            },
          ]);
        }
        if (url === "/api/v1/settings/organization" && opts?.method === "PATCH") {
          return Promise.resolve({});
        }
        return Promise.resolve([]);
      });

      renderWithQueryClient(<OrganizationSettingsPage />);

      await waitFor(() => {
        expect(screen.getByDisplayValue("Acme Corp")).toBeInTheDocument();
        expect(screen.getByDisplayValue("acme-corp")).toBeInTheDocument();
        expect(screen.getByText("inventory.allow_negative_stock")).toBeInTheDocument();
      });

      const saveBtn = screen.getByRole("button", { name: "Save Changes" });
      expect(saveBtn).toBeDisabled();

      fireEvent.change(screen.getByLabelText(/Organization Name/i), {
        target: { value: "Acme Global" },
      });
      fireEvent.change(screen.getByLabelText("Address"), { target: { value: "1 Main Road\nKandy " } });
      fireEvent.change(screen.getByLabelText("Phone Number"), { target: { value: "077 1234567" } });
      fireEvent.change(screen.getByLabelText("Terms & Conditions"), { target: { value: "No returns." } });

      expect(screen.getByLabelText(/Base Currency/i)).toBeDisabled();
      expect(screen.getByLabelText(/Business Type/i)).toBeDisabled();
      expect(screen.getByLabelText(/Business Type/i)).toHaveValue("Spare Parts & Trade");
      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
      expect(saveBtn).toBeEnabled();
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(mockApiFetch).toHaveBeenCalledWith(
          "/api/v1/settings/organization",
          expect.objectContaining({
            method: "PATCH",
            body: JSON.stringify({
              name: "Acme Global",
              timezone: "UTC",
              address: "1 Main Road\nKandy",
              phone: "077 1234567",
              billTerms: "No returns.",
              billStyle: "STANDARD",
            }),
          })
        );
      });

      expect(await screen.findByText("Organization profile saved.")).toBeInTheDocument();
      expect(mockRefetchEntitlements).toHaveBeenCalled();
    });
  });

  describe("SequencesSettingsPage", () => {
    it("renders sequences, filters BUILD_ORDER when MANUFACTURING is disabled, edits and saves", async () => {
      mockEnabledFeatures = new Set(["API_ACCESS"]);
      mockApiFetch.mockImplementation((url: string, opts?: RequestInit) => {
        if (url === "/api/v1/settings/sequences" && (!opts || !opts.method)) {
          return Promise.resolve([
            { id: "seq-1", sequenceKey: "PURCHASE_ORDER", prefix: "PO-", padding: 5, nextValue: 10 },
            { id: "seq-2", sequenceKey: "BUILD_ORDER", prefix: "BO-", padding: 5, nextValue: 1 },
          ]);
        }
        if (url === "/api/v1/settings/sequences/PURCHASE_ORDER" && opts?.method === "PUT") {
          return Promise.resolve({});
        }
        return Promise.resolve([]);
      });

      renderWithQueryClient(<SequencesSettingsPage />);

      await waitFor(() => {
        expect(screen.getByText("PURCHASE_ORDER")).toBeInTheDocument();
      });
      expect(screen.queryByText("BUILD_ORDER")).not.toBeInTheDocument();
      expect(screen.getByText("PO-00010")).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText("PURCHASE_ORDER prefix"), {
        target: { value: "PORD-" },
      });
      fireEvent.change(screen.getByLabelText("PURCHASE_ORDER padding"), {
        target: { value: "4" },
      });
      fireEvent.change(screen.getByLabelText("PURCHASE_ORDER next value"), {
        target: { value: "42" },
      });

      expect(screen.getByText("PORD-0042")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      await waitFor(() => {
        expect(mockApiFetch).toHaveBeenCalledWith(
          "/api/v1/settings/sequences/PURCHASE_ORDER",
          expect.objectContaining({
            method: "PUT",
            body: JSON.stringify({
              prefix: "PORD-",
              padding: 4,
              nextValue: 42,
            }),
          })
        );
      });
    });
  });

  describe("PlanAndFeaturesPage", () => {
    it("renders business type, quota usage bars, and module entitlements without plan details", () => {
      mockEnabledFeatures = new Set(["PARTS", "API_ACCESS"]);
      mockMe = {
        ...mockMe,
        planName: "Growth",
        subscriptionStatus: "ACTIVE",
        usage: { MAX_USERS: 4, MAX_PARTS: 85 },
        featureDetails: [
          {
            featureKey: "MAX_USERS",
            type: "LIMIT",
            limitValue: 10,
            description: "Team Seats",
            source: "PLAN",
            enabled: true,
          },
          {
            featureKey: "MAX_PARTS",
            type: "LIMIT",
            limitValue: 100,
            description: "Catalog Items",
            source: "OVERRIDE",
            enabled: true,
          },
          {
            featureKey: "PARTS",
            type: "BOOLEAN",
            description: "Manage parts and BOMs",
            source: "PLAN",
            enabled: true,
          },
          {
            featureKey: "WEBHOOKS",
            type: "BOOLEAN",
            description: "Outbound event webhooks",
            source: "PLAN",
            enabled: false,
          },
          {
            featureKey: "MANUFACTURING",
            type: "BOOLEAN",
            description: "Production orders",
            source: "PLAN",
            enabled: false,
          },
        ],
      };

      renderWithQueryClient(<PlanAndFeaturesPage />);

      expect(screen.getByText("Workspace Modules & Capabilities")).toBeInTheDocument();
      expect(screen.getByText("Spare Parts & Trade")).toBeInTheDocument();
      expect(screen.queryByText(/Growth/)).not.toBeInTheDocument();

      expect(screen.getByText("Team Seats")).toBeInTheDocument();
      expect(screen.getByText("4 / 10")).toBeInTheDocument();
      expect(screen.getByText("Catalog Items")).toBeInTheDocument();
      expect(screen.getByText("85 / 100")).toBeInTheDocument();

      expect(screen.getByText("Parts")).toBeInTheDocument();
      expect(screen.getByText("Enabled")).toBeInTheDocument();
      expect(screen.getByText("Webhooks")).toBeInTheDocument();
      expect(screen.getByText("Not in plan")).toBeInTheDocument();
      expect(screen.queryByText("Manufacturing")).not.toBeInTheDocument();
    });
  });
});
