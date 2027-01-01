import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, type FinanceSetupView } from "@ims/api-client";
import { renderWithQueryClient } from "@/test-utils/render";
import CashAndBankPage from "../finance/cash/page";
import ExpensesPage from "../finance/expenses/page";
import FinanceReportPage from "../finance/reports/[report]/page";
import CompanyDetailPage from "../companies/[id]/page";
import PayablesPage from "../purchasing/payables/page";
import FinanceSettingsPage from "../settings/finance/page";

const state = vi.hoisted(() => ({ permissions: [] as string[], report: "balance-sheet" }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useParams: () => ({ report: state.report, id: "c1" }),
  useSearchParams: () => new URLSearchParams("from=2027-04-01&to=2027-04-30"),
}));
vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({
    me: { baseCurrency: "LKR", timezone: "UTC", tenantName: "Shop" },
    hasFeature: () => true,
    hasPermission: (p: string) => state.permissions.includes(p),
  }),
  FeatureGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));
vi.mock("@ims/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/ui")>()),
  ...(await import("@/test-utils/native-select")).nativeSelect,
}));

const page = (content: unknown[]) => ({ content, totalElements: content.length, totalPages: 1, number: 0, size: 25 });
const api = vi.mocked(apiFetch);
let setup: FinanceSetupView;
let responses: Record<string, unknown>;

beforeEach(() => {
  state.permissions = ["FINANCE:VIEW", "FINANCE:POST", "FINANCE:ADMIN"];
  setup = {
    begun: true, started: true, booksStartDate: "2027-04-01", closedThroughDate: null, financialYearStartMonth: 4,
    vatRegistered: false, openingLoans: 0, openingEquipment: 0, moneyAccounts: [],
  };
  responses = {
    "/payment-accounts": {
      booksStarted: true,
      accounts: [
        { id: "cash", name: "Cash Drawer", kind: "CASH", usualFor: ["CASH"] },
        { id: "bank", name: "Main Bank", kind: "BANK", usualFor: [] },
        { id: "checks", name: "Checks not yet cleared", kind: "CLEARING", usualFor: ["CHECK"] },
      ],
    },
    "/money-accounts": [{ id: "cash", name: "Cash Drawer", kind: "CASH", active: true, balance: 1500, ledgerAccountId: "led-1" }],
    "/money-movements": page([]),
    "/expense-categories": [{ id: "rent", name: "Rent", asset: false, active: true }, { id: "old", name: "Old", asset: false, active: false }],
    "/expenses": page([]),
    "/seasons": [],
    "/reconciliation": { started: true, checkedAt: "", differences: [] },
  };
  api.mockReset();
  api.mockImplementation((url: string, init?: RequestInit) => {
    const path = url.replace("/api/v1/finance", "").split("?")[0];
    if (path === "/setup") {
      if (init?.method === "PUT") {
        const body = JSON.parse(String(init.body));
        setup = {
          ...setup, vatRegistered: body.vatRegistered, openingLoans: body.openingLoans, openingEquipment: body.openingEquipment,
          moneyAccounts: setup.moneyAccounts.map((a) => ({ ...a, openingBalance: body.moneyAccountBalances[a.id] ?? null })),
        };
      }
      return Promise.resolve(setup) as never;
    }
    return Promise.resolve(responses[path]) as never;
  });
});

const writes = () =>
  api.mock.calls
    .filter(([, init]) => init?.method && init.method !== "GET")
    .map(([url, init]) => ({ url, method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("finance setup", () => {
  const preview = {
    startDate: "2027-04-01",
    figures: [
      { account: "Cash Drawer", amount: 0, items: [] },
      { account: "Main Bank", amount: 0, items: [] },
      { account: "Accounts payable", amount: -700, items: [{ kind: "PURCHASE_ORDER", documentId: "po1", reference: "PO-1", partnerId: "s", partnerName: "Supplier", amount: -700 }] },
      { account: "Equipment", amount: 0, items: [] },
      { account: "Loans", amount: 0, items: [] },
    ],
    openingEquity: -700,
    blockers: [{ code: "BALANCE_NOT_ENTERED", message: "Enter the balance of these accounts.", references: ["Main Bank"] }],
    confirmation: "abc",
  };

  beforeEach(() => {
    setup = {
      ...setup, started: false, booksStartDate: null, vatRegistered: null, openingLoans: null, openingEquipment: null,
      moneyAccounts: [
        { id: "cash", name: "Cash Drawer", kind: "CASH", openingBalance: null },
        { id: "bank", name: "Main Bank", kind: "BANK", openingBalance: null },
      ],
    };
    responses["/setup/preview"] = preview;
  });

  it("keeps blank answers blank, accepts zero, and does not show a missing amount as zero", async () => {
    renderWithQueryClient(<FinanceSettingsPage />);
    expect(await screen.findByLabelText("Cash Drawer")).toHaveValue("");
    type("Cash Drawer", "0");
    type("Value of Equipment", "1,000");
    click("Save and Review");
    expect(await screen.findByRole("alert")).toHaveTextContent("Value of Equipment");
    expect(writes()).toEqual([]);

    type("Value of Equipment", "");
    click("Save and Review");
    expect(await screen.findByText("Finish these before you start the books")).toBeInTheDocument();
    expect(writes()[0].body).toEqual({ vatRegistered: null, openingLoans: null, openingEquipment: null, moneyAccountBalances: { cash: 0 } });
    expect(screen.getAllByText("Not entered")).toHaveLength(3);
    expect(screen.queryByText(/Owner's share/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start the Books" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "PO-1, Supplier" })).toHaveAttribute("href", expect.stringMatching(/^\/purchasing\/po1\?returnTo=/));
  });

  it("adds the first account on the setup page and keeps the other answers", async () => {
    setup = { ...setup, moneyAccounts: [] };
    const answer = api.getMockImplementation()!;
    api.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/money-accounts") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        setup = { ...setup, moneyAccounts: [{ id: "new", name: body.name, kind: body.kind, openingBalance: null }] };
      }
      return answer(url, init) as never;
    });
    renderWithQueryClient(<FinanceSettingsPage />);
    fireEvent.change(await screen.findByLabelText("Loans Still Owed"), { target: { value: "25" } });
    click("Add Account");
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "Cash Drawer" } });
    fireEvent.change(dialog.getByLabelText("Type"), { target: { value: "CASH" } });
    fireEvent.click(dialog.getByRole("button", { name: "Save" }));

    expect(await screen.findByLabelText("Cash Drawer")).toHaveValue("");
    expect(screen.getByLabelText("Loans Still Owed")).toHaveValue("25");
    expect(writes()).toEqual([{ url: "/api/v1/finance/money-accounts", method: "POST", body: { name: "Cash Drawer", kind: "CASH" } }]);
  });

  it("starts with exactly the figures that were reviewed", async () => {
    responses["/setup/preview"] = { ...preview, blockers: [] };
    renderWithQueryClient(<FinanceSettingsPage />);
    await screen.findByLabelText("Cash Drawer");
    type("Is the business registered for VAT?", "no");
    type("Cash Drawer", "100.50");
    type("Main Bank", "-20");
    type("Loans Still Owed", "0");
    type("Value of Equipment", "0");
    click("Save and Review");
    expect(await screen.findByText(/Owner's share/)).toBeInTheDocument();
    expect(writes()[0].body.moneyAccountBalances).toEqual({ cash: 100.5, bank: -20 });
    click("Start the Books");
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Start the Books" }));
    await waitFor(() => expect(writes()[1]).toEqual({ url: "/api/v1/finance/setup/activate", method: "POST", body: { confirmation: "abc" } }));
  });

  it("submits the reviewed figures even when the preview changes behind the dialog", async () => {
    responses["/setup/preview"] = { ...preview, blockers: [] };
    const { queryClient } = renderWithQueryClient(<FinanceSettingsPage />);
    await screen.findByLabelText("Cash Drawer");
    type("Loans Still Owed", "0");
    type("Value of Equipment", "0");
    click("Save and Review");
    await screen.findByText(/Owner's share/);
    click("Start the Books");
    const dialog = within(await screen.findByRole("dialog"));

    responses["/setup/preview"] = { ...preview, blockers: [], openingEquity: -900, confirmation: "newer" };
    await act(() => queryClient.invalidateQueries({ queryKey: ["finance-setup-preview"] }));
    expect(await screen.findByText(/900\.00/)).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Start the Books" }));
    await waitFor(() => expect(writes()[1]?.body).toEqual({ confirmation: "abc" }));
  });

  it("is read only without the administrator permission", async () => {
    state.permissions = ["FINANCE:VIEW"];
    renderWithQueryClient(<FinanceSettingsPage />);
    expect(await screen.findByLabelText("Cash Drawer")).toBeDisabled();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

it("asks for a reason only when a closed period is opened again", async () => {
  setup.closedThroughDate = "2027-04-30";
  renderWithQueryClient(<FinanceSettingsPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Change Closed Date" }));
  expect(screen.queryByLabelText("Reason")).not.toBeInTheDocument();
  type("Closed Through", "");
  click("Save");
  expect(await screen.findByText("Enter the reason for opening a closed period.")).toBeInTheDocument();
  type("Reason", "Late invoice");
  click("Save");
  await waitFor(() => expect(writes()[0]?.body).toEqual({ closedThrough: null, reason: "Late invoice" }));
});

it("does not show figures before the books start", async () => {
  setup.started = false;
  renderWithQueryClient(<CashAndBankPage />);
  expect(await screen.findByText("The books have not started")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Open Finance Settings" })).toHaveAttribute("href", "/settings/finance");
});

it("clears a check from the check account to a bank account only", async () => {
  renderWithQueryClient(<CashAndBankPage />);
  await screen.findByText("Cash Drawer");
  click("Record Entry");
  type("Type", "CHECK_CLEARED");
  const options = (label: string) => within(screen.getByLabelText(label)).getAllByRole("option").map((o) => o.textContent).filter(Boolean);
  await waitFor(() => expect(options("From Account")).toEqual(["Checks not yet cleared"]));
  expect(options("To Account")).toEqual(["Main Bank"]);
  type("From Account", "checks");
  type("To Account", "bank");
  type("Amount", "250");
  type("Date", "2026-04-05");
  click("Save");
  await waitFor(() =>
    expect(writes()[0]?.body).toEqual({
      type: "CHECK_CLEARED", date: "2026-04-05", amount: 250, moneyAccountId: "checks", toAccountId: "bank", description: null,
    })
  );
});

describe("expenses", () => {
  it("needs an account for a paid expense and none for one to pay later", async () => {
    renderWithQueryClient(<ExpensesPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Record Expense" }));
    const dialog = within(screen.getByRole("dialog"));
    await waitFor(() => expect(dialog.getByRole("option", { name: "Rent" })).toBeInTheDocument());
    expect(dialog.queryByRole("option", { name: "Old" })).not.toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText("Category"), { target: { value: "rent" } });
    fireEvent.change(dialog.getByLabelText("Amount"), { target: { value: "900" } });
    fireEvent.change(dialog.getByLabelText("Date"), { target: { value: "2026-04-03" } });
    click("Save");
    expect(await screen.findByText("Select the account that paid it.")).toBeInTheDocument();
    fireEvent.click(dialog.getByLabelText("Pay later"));
    click("Save");
    await waitFor(() =>
      expect(writes()[0]?.body).toEqual({
        categoryId: "rent", expenseDate: "2026-04-03", amount: 900, payee: null, description: null, moneyAccountId: null,
      })
    );
  });

  it("offers no payment before the books start", async () => {
    setup.started = false;
    renderWithQueryClient(<ExpensesPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Record Expense" }));
    expect(screen.queryByLabelText("Pay later")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Paid From")).not.toBeInTheDocument();
  });
});

it("shows the balance sheet with links to the entries", async () => {
  responses["/reports/balance-sheet"] = {
    asOf: "2027-04-30", booksStartDate: "2027-04-01",
    assets: [{ accountId: "a1", code: "1300", name: "Inventory", amount: 900 }], totalAssets: 900,
    liabilities: [], totalLiabilities: 0, equity: [], earlierProfit: 0, currentYearProfit: 900, totalEquity: 900, balanced: true,
  };
  renderWithQueryClient(<FinanceReportPage />);
  expect(await screen.findByRole("link", { name: "Inventory" })).toHaveAttribute(
    "href",
    "/finance/reports/account?account=a1&from=2027-04-01&to=2027-04-30"
  );
  expect(screen.getByRole("button", { name: "Download for Excel" })).toBeEnabled();
});

it("lists what is owed to each supplier with the order behind it", async () => {
  const report = {
    asOf: "2027-04-30", total: 700, totalCredits: 0,
    rows: [{
      partnerId: "s1", partnerName: "Supplier", current: 0, days1To30: 700, days31To60: 0, days61Plus: 0, total: 700, credits: 0,
      documents: [{ kind: "PURCHASE_ORDER", documentId: "po1", reference: "PO-1", dueDate: "2027-04-20", daysOverdue: 10, amount: 700 }],
    }],
  };
  responses["/payables-aging"] = report;
  renderWithQueryClient(<PayablesPage />);
  expect(await screen.findByRole("link", { name: "PO-1" })).toHaveAttribute("href", expect.stringMatching(/^\/purchasing\/po1\?returnTo=/));
  expect(screen.getByText("10 days overdue")).toBeInTheDocument();
});

it("lists the receipts of a customer, and voids a credit note as a credit note", async () => {
  state.permissions = ["ORDER:VIEW", "ORDER:UPDATE", "FINANCE:ADMIN"];
  const receipt = { currency: "LKR", receivedAt: "2027-04-02T00:00:00Z", reference: null, voided: false, allocations: [] };
  Object.assign(responses, {
    "/api/v1/companies/c1": { id: "c1", name: "Buyer", customer: true, defaultCurrency: "LKR", contacts: [], addresses: [] },
    "/api/v1/companies/c1/contacts": [],
    "/api/v1/companies/c1/addresses": [],
    "/api/v1/sales-orders/customer-summary/c1": {
      defaultCurrency: "LKR", openReceivableInCustomerCurrency: 0, overdueReceivableInCustomerCurrency: 0,
      totalAvailableCreditInCustomerCurrency: 40, availableCredits: [],
    },
    "/api/v1/sales-orders/customer-receipts": page([
      { ...receipt, id: "r1", receiptNumber: "RCPT-1", paymentMethod: "CASH", amount: 100, unappliedAmount: 40,
        refunds: [{ id: "f1", amount: 10, paymentMethod: "CASH", refundedAt: "2027-04-03T00:00:00Z", voided: false }] },
      { ...receipt, id: "n1", receiptNumber: "CN-1", paymentMethod: "CREDIT_NOTE", creditNoteOrderId: "so1", amount: 5, unappliedAmount: 0 },
    ]),
  });
  renderWithQueryClient(<CompanyDetailPage />);
  expect(await screen.findByText("RCPT-1")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Pay Back" })).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Void refund of RCPT-1" })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole("button", { name: "Void" })[1]);
  expect(await screen.findByText("Void Credit Note CN-1")).toBeInTheDocument();
  expect(screen.queryByLabelText("What happened to the money?")).not.toBeInTheDocument();
  type("Reason", "Wrong order");
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Void" }));
  await waitFor(() =>
    expect(writes()).toEqual([{ url: "/api/v1/sales-orders/credit-notes/n1/void", method: "POST", body: { reason: "Wrong order" } }])
  );
});
