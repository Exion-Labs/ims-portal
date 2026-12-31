import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@ims/api-client";
import { setTestUrl } from "@/test-utils/navigation";
import { renderWithQueryClient } from "@/test-utils/render";
import SalesReturnsPage from "../sales/returns/page";
import PurchasingReturnsPage from "../purchasing/returns/page";
import ReceivablesPage from "../sales/receivables/page";
import { ReceiveCustomerPaymentDialog } from "@/components/receive-customer-payment-dialog";

const mockPush = vi.fn();
const mockMeRef: {
  current: {
    baseCurrency: string;
    timezone: string;
    tenantName: string;
    usage: Record<string, number>;
    limits: Record<string, number>;
  } | null;
} = {
  current: { baseCurrency: "USD", timezone: "UTC", tenantName: "Test Tenant", usage: {}, limits: {} },
};

vi.mock("next/navigation", async () => ({
  ...(await import("@/test-utils/navigation")).navigationMock,
  useRouter: () => ({ push: mockPush, replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({
    me: mockMeRef.current,
    hasFeature: () => true,
    hasPermission: () => true,
    refetch: vi.fn(),
  }),
  FeatureGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@ims/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ims/ui")>();
  return {
    ...actual,
    AsyncCombobox: ({
      title,
      placeholder,
      value,
      onValueChange,
    }: {
      title?: string;
      placeholder?: string;
      value?: string;
      onValueChange: (val: string) => void;
    }) => (
      <input
        aria-label={title || placeholder || "Combobox"}
        placeholder={placeholder}
        value={value ?? ""}
        onChange={(e) => onValueChange(e.target.value)}
      />
    ),
  };
});

vi.mock("@ims/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ims/api-client")>();
  return {
    ...actual,
    apiFetch: vi.fn(),
  };
});

const mockApiFetch = vi.mocked(apiFetch);

describe("returns and receivables pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestUrl("/");
    mockMeRef.current = {
      baseCurrency: "USD",
      timezone: "UTC",
      tenantName: "Test Tenant",
      usage: {},
      limits: {},
    };
  });

  it("renders SalesReturnsPage with RMA list, filters by search, and creates a new RMA", async () => {
    mockApiFetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes("/currencies") || url.includes("/rates")) {
        return Promise.resolve([]);
      }
      if (url.startsWith("/api/v1/return-orders") && init?.method === "POST") {
        return Promise.resolve({
          id: "rma-new",
          reference: "RMA-002",
          customerId: "cust-1",
          customerName: "Acme Corp",
          resolutionType: "REFUND",
          status: "PENDING",
          currency: "USD",
          totalRefundAmount: 0,
          settlementStatus: "UNSETTLED",
          targetDate: null,
        });
      }
      if (url.startsWith("/api/v1/return-orders")) {
        return Promise.resolve({
          content: [
            {
              id: "rma-1",
              reference: "RMA-001",
              customerId: "cust-1",
              customerName: "Acme Corp",
              resolutionType: "REFUND",
              status: "PENDING",
              currency: "USD",
              totalRefundAmount: 1500,
              settlementStatus: "UNSETTLED",
              targetDate: "2026-12-20",
            },
          ],
          totalElements: 1,
          totalPages: 1,
          number: 0,
          size: 25,
        });
      }
      return Promise.resolve({
        content: [],
        totalElements: 0,
        totalPages: 0,
        number: 0,
        size: 25,
      });
    });

    renderWithQueryClient(<SalesReturnsPage />);

    await waitFor(() => {
      expect(screen.getAllByText("RMA-001").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Acme Corp").length).toBeGreaterThan(0);
    });

    const searchInput = screen.getByPlaceholderText("Search RMA reference or customer…");
    fireEvent.change(searchInput, { target: { value: "RMA-001" } });

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/v1\/return-orders\?.*RMA-001/)
      );
    });

    fireEvent.click(screen.getAllByRole("button", { name: /New Return \(RMA\)/i })[0]);

    await waitFor(() => {
      expect(screen.getByText("Create Return Order (RMA)")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Select Customer"), {
      target: { value: "cust-1" },
    });

    const createBtn = screen.getByRole("button", { name: "Create RMA" });
    expect(createBtn).not.toBeDisabled();
    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith(
        "/api/v1/return-orders",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"customerId":"cust-1"'),
        })
      );
      expect(mockPush).toHaveBeenCalledWith("/sales/returns/rma-new");
    });
  });

  it("renders PurchasingReturnsPage with RTV list and creates a new RTV", async () => {
    mockApiFetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes("/currencies") || url.includes("/rates")) {
        return Promise.resolve([]);
      }
      if (url.startsWith("/api/v1/purchase-return-orders") && init?.method === "POST") {
        return Promise.resolve({
          id: "rtv-new",
          reference: "RTV-002",
          supplierId: "sup-1",
          supplierName: "Global Parts",
          resolutionType: "REPLACEMENT",
          status: "PENDING",
          currency: "USD",
          totalReturnValue: 0,
          settlementStatus: "UNSETTLED",
          targetDate: null,
        });
      }
      if (url.startsWith("/api/v1/purchase-return-orders")) {
        return Promise.resolve({
          content: [
            {
              id: "rtv-1",
              reference: "RTV-001",
              supplierId: "sup-1",
              supplierName: "Global Parts",
              resolutionType: "REPLACEMENT",
              status: "PENDING",
              currency: "USD",
              totalReturnValue: 2500,
              settlementStatus: "UNSETTLED",
              targetDate: "2026-12-22",
            },
          ],
          totalElements: 1,
          totalPages: 1,
          number: 0,
          size: 25,
        });
      }
      return Promise.resolve({
        content: [],
        totalElements: 0,
        totalPages: 0,
        number: 0,
        size: 25,
      });
    });

    renderWithQueryClient(<PurchasingReturnsPage />);

    await waitFor(() => {
      expect(screen.getAllByText("RTV-001").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Global Parts").length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getAllByRole("button", { name: /New Supplier Return \(RTV\)/i })[0]);

    await waitFor(() => {
      expect(screen.getAllByText("New Supplier Return (RTV)").length).toBeGreaterThan(0);
    });

    fireEvent.change(screen.getByLabelText("Select Supplier"), {
      target: { value: "sup-1" },
    });

    const createBtn = screen.getByRole("button", { name: "Create RTV" });
    expect(createBtn).not.toBeDisabled();
    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith(
        "/api/v1/purchase-return-orders",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"currency":"USD"'),
        })
      );
      expect(mockPush).toHaveBeenCalledWith("/purchasing/returns/rtv-new");
    });
  });

  it("PurchasingReturnsPage resolves tenant currency after async entitlements load from empty-state create action", async () => {
    mockMeRef.current = null;
    mockApiFetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/v1/purchase-return-orders") && init?.method === "POST") {
        return Promise.resolve({
          id: "rtv-empty-new",
          reference: "RTV-003",
          supplierId: "sup-2",
          supplierName: "Async USD Supplier",
          resolutionType: "REPLACEMENT",
          status: "PENDING",
          currency: "USD",
          totalReturnValue: 0,
          settlementStatus: "UNSETTLED",
          targetDate: null,
        });
      }
      return Promise.resolve({
        content: [],
        totalElements: 0,
        totalPages: 0,
        number: 0,
        size: 25,
      });
    });

    const view = renderWithQueryClient(<PurchasingReturnsPage />);
    await waitFor(() => {
      expect(screen.getByText("No supplier returns (RTV) yet")).toBeInTheDocument();
    });

    mockMeRef.current = {
      baseCurrency: "USD",
      timezone: "UTC",
      tenantName: "Test Tenant",
      usage: {},
      limits: {},
    };
    view.rerender(<PurchasingReturnsPage />);

    const createButtons = screen.getAllByRole("button", { name: /New Supplier Return \(RTV\)/i });
    fireEvent.click(createButtons[createButtons.length - 1]);

    fireEvent.change(screen.getByLabelText("Select Supplier"), {
      target: { value: "sup-2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create RTV" }));

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith(
        "/api/v1/purchase-return-orders",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"currency":"USD"'),
        })
      );
    });
  });

  it("renders ReceivablesPage with AR summary, toggles filters, and opens ReceiveCustomerPaymentDialog", async () => {
    mockApiFetch.mockImplementation((url: string) => {
      if (url.startsWith("/api/v1/sales-orders/receivables-aging")) {
        return Promise.resolve({
          tenantBaseCurrency: "USD",
          totalOpenReceivableInBase: 12500,
          totalCurrentInBase: 7500,
          totalDays1To30InBase: 3000,
          totalDays31To60InBase: 1500,
          totalDays61PlusInBase: 500,
          rows: [
            {
              customerId: "cust-1",
              customerName: "Acme Corp",
              defaultCurrency: "USD",
              creditHold: true,
              creditLimitExceeded: true,
              openReceivableInBase: 12500,
              currentInBase: 7500,
              days1To30InBase: 3000,
              days31To60InBase: 1500,
              days61PlusInBase: 500,
              availableCreditInBase: 0,
            },
          ],
        });
      }
      return Promise.resolve({
        content: [],
        totalElements: 0,
        totalPages: 0,
        number: 0,
        size: 25,
      });
    });

    renderWithQueryClient(<ReceivablesPage />);

    await waitFor(() => {
      expect(screen.getByText("Total Open AR")).toBeInTheDocument();
      expect(screen.getByText("Acme Corp")).toBeInTheDocument();
      expect(screen.getByText("CREDIT HOLD")).toBeInTheDocument();
      expect(screen.getByText("OVER LIMIT")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText("Overdue Only"));

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith(
        expect.stringContaining("overdueOnly=true")
      );
    });

    fireEvent.click(screen.getByLabelText("Credit Hold / Over Limit"));

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith(
        expect.stringContaining("creditAlertOnly=true")
      );
    });

    fireEvent.click(screen.getAllByRole("button", { name: /Receive Customer Payment/i })[0]);

    await waitFor(() => {
      expect(
        screen.getByText("Receive Customer Payment (Lump-Sum Receipt)")
      ).toBeInTheDocument();
    });
  });

  it("renders ReceiveCustomerPaymentDialog with defaultCustomerId, loads currency and open orders, and submits payment", async () => {
    const onSuccess = vi.fn();
    const onOpenChange = vi.fn();

    mockApiFetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/v1/companies/cust-1") {
        return Promise.resolve({
          id: "cust-1",
          name: "Acme Corp",
          defaultCurrency: "EUR",
        });
      }
      if (url.startsWith("/api/v1/sales-orders?customerId=cust-1")) {
        return Promise.resolve({
          content: [
            {
              id: "so-1",
              reference: "SO-1001",
              status: "CONFIRMED",
              currency: "EUR",
              balanceDue: 600,
              dueDate: "2026-12-01",
              orderDate: "2026-11-15",
              createdAt: "2026-11-15T10:00:00Z",
              overdue: true,
              daysOverdue: 6,
            },
          ],
          totalElements: 1,
          totalPages: 1,
          number: 0,
          size: 100,
        });
      }
      if (url === "/api/v1/sales-orders/customer-receipts" && init?.method === "POST") {
        return Promise.resolve({
          id: "rcpt-1",
          receiptNumber: "RCPT-001",
          customerId: "cust-1",
          amount: 400,
          currency: "EUR",
          unappliedAmount: 0,
        });
      }
      return Promise.resolve({});
    });

    renderWithQueryClient(
      <ReceiveCustomerPaymentDialog
        open={true}
        onOpenChange={onOpenChange}
        defaultCustomerId="cust-1"
        defaultCustomerName="Acme Corp"
        onSuccess={onSuccess}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Invoice Allocation Preview \(1 open in EUR\)/)).toBeInTheDocument();
      expect(screen.getByText("SO-1001")).toBeInTheDocument();
    });

    const amountInput = screen.getByPlaceholderText("0.00");
    fireEvent.change(amountInput, { target: { value: "400" } });

    fireEvent.click(screen.getByRole("button", { name: "Record Receipt" }));

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith(
        "/api/v1/sales-orders/customer-receipts",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"customerId":"cust-1"'),
        })
      );
      expect(mockApiFetch).toHaveBeenCalledWith(
        "/api/v1/sales-orders/customer-receipts",
        expect.objectContaining({
          body: expect.stringContaining('"amount":400'),
        })
      );
      expect(mockApiFetch).toHaveBeenCalledWith(
        "/api/v1/sales-orders/customer-receipts",
        expect.objectContaining({
          body: expect.stringContaining('"currency":"EUR"'),
        })
      );
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(onSuccess).toHaveBeenCalledWith(
        expect.objectContaining({ id: "rcpt-1", receiptNumber: "RCPT-001" })
      );
    });
  });
});
