import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test-utils/render";
import { SalesInvoiceDialog } from "../sales-invoice-dialog";
import { PurchaseOrderDocumentDialog } from "../purchase-order-document-dialog";
import { ReturnCreditNoteDialog } from "../return-credit-note-dialog";
import { AppShell } from "../app-shell";
import { useRecordTitle } from "@/lib/record-title";

const mockPrint = vi.fn();
const mockPath = vi.hoisted(() => ({ value: "/" }));
const mockEditMode = vi.hoisted(() => ({ on: false, toggle: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => mockPath.value,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/print-html", () => ({
  printA4HtmlElement: (...args: unknown[]) => mockPrint(...args),
}));

vi.mock("@ims/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ims/api-client")>();
  return {
    ...actual,
    apiFetch: vi.fn((url: string) => {
      if (url.includes("/addresses")) return Promise.resolve([]);
      if (url.includes("/contacts")) return Promise.resolve([]);
      if (url.includes("/companies/")) {
        return Promise.resolve({ id: "c-1", name: "Acme Buyer", taxId: "TAX-1" });
      }
      return Promise.resolve({});
    }),
  };
});

vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({
    me: {
      fullName: "Alice Admin",
      email: "alice@acme.dev",
      tenantName: "Acme Corp",
      tenantSlug: "acme",
      planCode: "PRO",
      subscriptionStatus: "ACTIVE",
      baseCurrency: "USD",
      timezone: "UTC",
      supportSessionId: null,
      usage: {},
      limits: {},
      featureDetails: [],
    },
    isLoading: false,
    hasFeature: () => true,
    hasPermission: () => true,
  }),
  FeatureGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/lib/edit-mode", () => ({
  useEditMode: () => ({
    editMode: mockEditMode.on,
    canUseEditMode: true,
    setEditMode: vi.fn(),
    toggleEditMode: mockEditMode.toggle,
  }),
}));

describe("client dialogs and AppShell", () => {
  it("renders SalesInvoiceDialog and prints", async () => {
    render(
      <SalesInvoiceDialog
        open
        onOpenChange={vi.fn()}
        sellerName="Acme Corp"
        order={{
          id: "so-1",
          reference: "SO-1001",
          customerId: "c-1",
          customerName: "Acme Buyer",
          status: "SHIPPED",
          currency: "USD",
          subtotal: 100,
          lineDiscountTotal: 5,
          orderDiscountAmount: 0,
          totalAmount: 95,
          createdAt: "2026-05-01T10:00:00Z",
          lines: [
            {
              id: "l-1",
              partId: "p-1",
              partIpn: "R-1",
              partName: "Resistor",
              quantity: 10,
              unitPrice: 10,
              discountPercent: 5,
              lineTotal: 95,
            },
          ],
          shipments: [{ id: "sh-1", shipped: true, invoiceNumber: "INV-99", shipmentDate: "2026-05-02" }],
          payments: [],
        } as never}
      />
    );

    await waitFor(() => expect(screen.getAllByText(/INV-99/i).length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole("button", { name: /Print/i }));
    expect(mockPrint).toHaveBeenCalled();
  });

  it("renders ReturnCreditNoteDialog and prints", () => {
    render(
      <ReturnCreditNoteDialog
        open
        onOpenChange={vi.fn()}
        sellerName="Acme Corp"
        rma={{
          id: "rma-1",
          reference: "RMA-001",
          customerName: "Acme Buyer",
          salesOrderReference: "SO-1001",
          replacementSalesOrderReference: null,
          resolutionType: "CREDIT_NOTE",
          status: "COMPLETED",
          settlementStatus: "CREDITED",
          currency: "USD",
          totalCreditAmount: 50,
          lines: [
            {
              id: "rl-1",
              partIpn: "R-1",
              partName: "Resistor",
              outcome: "RESTOCK",
              quantity: 5,
              unitCreditAmount: 10,
              lineCreditAmount: 50,
            },
          ],
        } as never}
      />
    );

    expect(screen.getAllByText(/RMA-001/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /Print/i }));
    expect(mockPrint).toHaveBeenCalled();
  });

  it("renders PurchaseOrderDocumentDialog with 2-decimal money, Print, and native Share", async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const canShareMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "share", { value: shareMock, configurable: true });
    Object.defineProperty(navigator, "canShare", { value: canShareMock, configurable: true });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      blob: () => Promise.resolve(new Blob(["%PDF-1.4"], { type: "application/pdf" })),
    }) as unknown as typeof fetch;

    try {
      render(
        <PurchaseOrderDocumentDialog
          open
          onOpenChange={vi.fn()}
          buyerName="Acme Corp"
          order={{
            id: "po-1",
            reference: "PO-2026-001",
            supplierId: "sup-1",
            supplierName: "Global Parts Ltd",
            status: "PLACED",
            paymentStatus: "UNPAID",
            currency: "LKR",
            subtotal: 1250,
            lineDiscountTotal: 0,
            orderDiscountAmount: 0,
            extraLinesTotal: 0,
            totalAmount: 1250,
            paidAmount: 0,
            appliedRtvOffsetAmount: 0,
            balanceDue: 1250,
            createdAt: "2026-05-01T10:00:00Z",
            lines: [
              {
                id: "pol-1",
                supplierSku: "SUP-RES-1",
                partId: "p-1",
                partIpn: "RES-001",
                partName: "10k Resistor",
                partUnit: "pcs",
                quantity: 10,
                packQuantity: 1,
                unitPrice: 125,
                discountPercent: 0,
                lineTotal: 1250,
              },
            ],
          } as never}
        />
      );

      expect(screen.getAllByText(/PO-2026-001/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/1,250\.00/).length).toBeGreaterThan(0);

      fireEvent.click(screen.getByRole("button", { name: /Share/i }));
      await waitFor(() => expect(shareMock).toHaveBeenCalled());
      const shareArg = shareMock.mock.calls[0][0];
      expect(shareArg.files).toHaveLength(1);
      expect(shareArg.files[0].name).toBe("PO-2026-001.pdf");

      fireEvent.click(screen.getByRole("button", { name: /Print/i }));
      expect(mockPrint).toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("renders the AppShell open sidebar with every page visible", () => {
    renderWithQueryClient(
      <AppShell>
        <div>Inner Workspace Content</div>
      </AppShell>
    );
    expect(screen.getByText("Inner Workspace Content")).toBeInTheDocument();
    expect(screen.getAllByText(/Acme Corp/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { level: 1, name: "Dashboard" })).toBeInTheDocument();

    const nav = within(screen.getByRole("navigation", { name: "Workspace Navigation" }));
    const hrefs = nav.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual([
      "/",
      "/parts",
      "/stock",
      "/transfers",
      "/purchasing",
      "/purchasing/returns",
      "/purchasing/payables",
      "/sales",
      "/sales/appointments",
      "/sales/receivables",
      "/sales/returns",
      "/finance/reports",
      "/finance/cash",
      "/finance/expenses",
      "/manufacturing",
      "/companies",
    ]);
    expect(nav.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    expect(nav.getByRole("link", { name: "Sales Orders" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/settings/organization"
    );

    // Collapsed links keep their accessible names
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(nav.getByRole("link", { name: "Purchase Orders" })).toHaveAttribute(
      "href",
      "/purchasing"
    );
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));

    fireEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
    expect(document.documentElement).toHaveClass("dark");
    fireEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(document.documentElement).not.toHaveClass("dark");

    fireEvent.click(screen.getByRole("button", { name: "Page Help" }));
    expect(screen.getByText("Dashboard & Navigation")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Full User Guide/i })).toHaveAttribute("href", "/help");
  });

  it("toggles Edit Mode from the header and shows the stripe only while it is on", () => {
    const { unmount } = renderWithQueryClient(<AppShell>Content</AppShell>);
    expect(screen.queryByTestId("edit-mode-stripe")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Edit Mode" }));
    expect(mockEditMode.toggle).toHaveBeenCalledTimes(1);
    unmount();

    mockEditMode.on = true;
    try {
      renderWithQueryClient(<AppShell>Content</AppShell>);
      expect(screen.getByTestId("edit-mode-stripe")).toBeInTheDocument();
      expect(screen.getByRole("switch", { name: "Edit Mode" })).toBeChecked();
    } finally {
      mockEditMode.on = false;
    }
  });

  it("shows a trail with the record name on detail pages", () => {
    mockPath.value = "/purchasing/po-1";
    function Detail() {
      useRecordTitle("PO-0142");
      return null;
    }
    try {
      renderWithQueryClient(
        <AppShell>
          <Detail />
        </AppShell>
      );
      const trail = within(screen.getByRole("navigation", { name: "Breadcrumb" }));
      expect(trail.getByText("PO-0142")).toHaveAttribute("aria-current", "page");
      expect(trail.getAllByRole("link", { name: "Purchase Orders" })[0]).toHaveAttribute(
        "href",
        "/purchasing"
      );
    } finally {
      mockPath.value = "/";
    }
  });
});
