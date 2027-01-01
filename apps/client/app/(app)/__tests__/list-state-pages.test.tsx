import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@ims/api-client";
import { clearListStates } from "@/lib/list-return-state";
import { setTestUrl, testParams } from "@/test-utils/navigation";
import { renderWithQueryClient } from "@/test-utils/render";
import PartsPage from "../parts/page";
import PartDetailPage from "../parts/[id]/page";
import StockPage from "../stock/page";

const entitlements = {
  me: { userId: "u1", baseCurrency: "LKR", businessVertical: "GENERAL", timezone: "UTC", usage: {}, limits: {} },
  hasFeature: () => true,
  hasPermission: () => true,
  refetch: vi.fn(),
};

vi.mock("next/navigation", async () => (await import("@/test-utils/navigation")).navigationMock);
vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => entitlements,
  FeatureGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/lib/edit-mode", () => ({ useEditMode: () => ({ editMode: true, setEditMode: vi.fn() }) }));
vi.mock("@/lib/record-title", () => ({ useRecordTitle: () => undefined }));
vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));

const api = vi.mocked(apiFetch);
const part = (id: string, itemType = "GOODS") => ({
  id, ipn: `IPN-${id}`, name: `Item ${id}`, unit: "pcs", active: true, itemType, parameters: [], metadata: {},
  minimumStock: 0, assembly: false, purchaseable: true, salable: true, trackable: false,
});
const requests = (prefix: string) => api.mock.calls.map(([url]) => url).filter((url) => url.startsWith(prefix));

let item: ReturnType<typeof part>;
let total: number;

beforeEach(() => {
  clearListStates();
  item = part("x1");
  total = 60;
  testParams.id = "x1";
  api.mockReset();
  api.mockImplementation(((url: string) => {
    if (url === "/api/v1/parts/x1") return Promise.resolve(item);
    if (url.startsWith("/api/v1/parts?")) {
      return Promise.resolve({ content: [part("a"), part("b")], totalElements: total, totalPages: 3, number: 0, size: 25 });
    }
    if (/categories|locations|templates|notes|attachments/.test(url)) return Promise.resolve([]);
    if (url.includes("quick-summary")) return Promise.resolve({ recentPurchases: [] });
    if (url.includes("summar")) return Promise.resolve({});
    return Promise.resolve({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 25 });
  }) as typeof apiFetch);
});

describe("Items list", () => {
  it("requests what the address describes, and continues the row numbers on page 2", async () => {
    setTestUrl("/parts?q=bolt&filter=goods&sort=name:asc&page=2");
    renderWithQueryClient(<PartsPage />);
    expect(await screen.findByRole("checkbox", { name: "Select row 26" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Select row 27" })).toBeInTheDocument();
    const query = new URLSearchParams(requests("/api/v1/parts?")[0].split("?")[1]);
    expect(Object.fromEntries(query)).toMatchObject({ q: "bolt", itemType: "GOODS", sort: "name,asc", page: "1" });
  });

  it("returns to page 1 when a filter changes", async () => {
    setTestUrl("/parts?page=2");
    renderWithQueryClient(<PartsPage />);
    await screen.findByRole("checkbox", { name: "Select row 26" });
    fireEvent.click(screen.getByRole("button", { name: "Services" }));
    expect(window.location.search).toBe("?filter=services");
    await waitFor(() => expect(requests("/api/v1/parts?").at(-1)).toContain("page=0"));
  });

  it("opens the last page when records were removed", async () => {
    total = 30;
    setTestUrl("/parts?page=9");
    renderWithQueryClient(<PartsPage />);
    await waitFor(() => expect(window.location.search).toBe("?page=2"));
    await waitFor(() => expect(requests("/api/v1/parts?").at(-1)).toContain("page=1"));
  });
});

describe("item detail tab", () => {
  it("opens the tab in the address", async () => {
    setTestUrl("/parts/x1?tab=specs");
    renderWithQueryClient(<PartDetailPage />);
    expect(await screen.findByRole("tab", { name: /Specs/, selected: true })).toBeInTheDocument();
  });

  it("opens Overview when the item does not have the tab", async () => {
    item = part("x1", "SERVICE");
    setTestUrl("/parts/x1?tab=locations");
    renderWithQueryClient(<PartDetailPage />);
    expect(await screen.findByRole("tab", { name: "Overview", selected: true })).toBeInTheDocument();
  });
});

it("opens Add Stock once and removes the one-time parameters", async () => {
  setTestUrl("/stock?addStock=true&partId=x1&status=OK");
  const first = renderWithQueryClient(<StockPage />);
  expect(await screen.findByRole("dialog")).toBeInTheDocument();
  expect(window.location.search).toBe("?status=OK");
  first.unmount();
  renderWithQueryClient(<StockPage />);
  await waitFor(() => expect(requests("/api/v1/stock-items?").length).toBeGreaterThan(1));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
