import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, type CustomerPaymentReceiptView, type SalesOrderView } from "@ims/api-client";
import { CreditNoteDialog } from "@/components/finance/credit-note-dialog";
import { RefundCreditDialog } from "@/components/finance/refund-credit-dialog";
import { VoidPaymentDialog } from "@/components/finance/void-payment-dialog";
import { renderWithQueryClient } from "@/test-utils/render";

const features = vi.hoisted(() => ({ accounting: true }));

vi.mock("@/lib/entitlements", () => ({
  useEntitlements: () => ({ hasFeature: () => features.accounting, hasPermission: () => true }),
}));
vi.mock("@ims/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/api-client")>()),
  apiFetch: vi.fn(),
}));
vi.mock("@ims/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ims/ui")>()),
  ...(await import("@/test-utils/native-select")).nativeSelect,
}));

const api = vi.mocked(apiFetch);
let booksStarted = true;
const posts = () =>
  api.mock.calls.filter(([, init]) => init?.method === "POST").map(([url, init]) => ({ url, body: JSON.parse(String(init?.body)) }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  features.accounting = true;
  booksStarted = true;
  api.mockReset();
  api.mockImplementation((url: string) =>
    Promise.resolve(
      url.endsWith("/payment-accounts")
        ? {
            booksStarted,
            accounts: [
              { id: "cash", name: "Cash Drawer", kind: "CASH", usualFor: ["CASH"] },
              { id: "bank", name: "Main Bank", kind: "BANK", usualFor: [] },
            ],
          }
        : {}
    )
  );
});

describe("void a payment", () => {
  const target = { url: "/void", title: "Payment", movesMoney: true };

  it("asks what happened to the money once the books have started", async () => {
    const onVoided = vi.fn();
    renderWithQueryClient(<VoidPaymentDialog target={target} onClose={vi.fn()} onVoided={onVoided} />);
    await screen.findByLabelText("What happened to the money?");
    type("Reason", "Check returned");
    click("Void");
    expect(await screen.findByText("Select what happened to the money.")).toBeInTheDocument();
    expect(posts()).toEqual([]);
    type("What happened to the money?", "bank");
    click("Void");
    await waitFor(() => expect(onVoided).toHaveBeenCalled());
    expect(posts()).toEqual([{ url: "/void", body: { reason: "Check returned", moneyAccountId: "bank" } }]);
  });

  it("sends no account for a mistake", async () => {
    renderWithQueryClient(<VoidPaymentDialog target={target} onClose={vi.fn()} onVoided={vi.fn()} />);
    await screen.findByLabelText("What happened to the money?");
    type("Reason", "Typed twice");
    type("What happened to the money?", "mistake");
    click("Void");
    await waitFor(() => expect(posts()[0]?.body).toEqual({ reason: "Typed twice" }));
  });

  it("needs a reason only, when the plan has no accounting", async () => {
    features.accounting = false;
    renderWithQueryClient(<VoidPaymentDialog target={target} onClose={vi.fn()} onVoided={vi.fn()} />);
    click("Void");
    expect(await screen.findByText("Enter the reason.")).toBeInTheDocument();
    type("Reason", "Mistake");
    click("Void");
    await waitFor(() => expect(posts()[0]?.body).toEqual({ reason: "Mistake" }));
    expect(api.mock.calls.some(([url]) => url.includes("/finance/"))).toBe(false);
  });
});

describe("pay back unused credit", () => {
  const receipt = { id: "r1", receiptNumber: "RCPT-1", currency: "LKR", unappliedAmount: 500 } as CustomerPaymentReceiptView;

  it("selects the usual account and lets the user change it", async () => {
    renderWithQueryClient(<RefundCreditDialog receipt={receipt} onClose={vi.fn()} onRefunded={vi.fn()} />);
    expect(await screen.findByLabelText("Cash or Bank Account")).toHaveValue("cash");
    type("Payment Method", "BANK_TRANSFER");
    expect(screen.getByLabelText("Cash or Bank Account")).toHaveValue("");
    click("Record Refund");
    expect(await screen.findByText("Select the cash or bank account.")).toBeInTheDocument();
    type("Cash or Bank Account", "bank");
    click("Record Refund");
    await waitFor(() =>
      expect(posts()).toEqual([
        {
          url: "/api/v1/sales-orders/customer-receipts/r1/refunds",
          body: { amount: 500, paymentMethod: "BANK_TRANSFER", reference: null, moneyAccountId: "bank" },
        },
      ])
    );
  });

  it("sends no account before the books start", async () => {
    booksStarted = false;
    renderWithQueryClient(<RefundCreditDialog receipt={receipt} onClose={vi.fn()} onRefunded={vi.fn()} />);
    await waitFor(() => expect(api).toHaveBeenCalled());
    click("Record Refund");
    await waitFor(() => expect(posts()[0]?.body).not.toHaveProperty("moneyAccountId"));
    expect(posts()).toHaveLength(1);
  });
});

describe("credit note", () => {
  const order = { id: "so1", reference: "SO-1", currency: "LKR", balanceDue: 300 } as SalesOrderView;

  it("asks about the paid part only when the credit is more than the amount owed", async () => {
    renderWithQueryClient(<CreditNoteDialog order={order} onClose={vi.fn()} onIssued={vi.fn()} />);
    type("Reason", "Damaged box");
    type("Amount", "300");
    expect(screen.queryByLabelText("Already paid amount")).not.toBeInTheDocument();
    type("Amount", "450.50");
    click("Issue Credit Note");
    expect(await screen.findByText("Select what happens to the amount already paid.")).toBeInTheDocument();
    type("Already paid amount", "CASH");
    expect(await screen.findByLabelText("Cash or Bank Account")).toHaveValue("cash");
    click("Issue Credit Note");
    await waitFor(() =>
      expect(posts()).toEqual([
        {
          url: "/api/v1/sales-orders/so1/credit-notes",
          body: { amount: 450.5, reason: "Damaged box", refundMethod: "CASH", moneyAccountId: "cash" },
        },
      ])
    );
  });
});
