import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CashCreditMemo } from "../cash-credit-memo";
import { amountInWords } from "@/lib/amount-in-words";

const line = (id: string, over = {}) => ({
  id, partIpn: id, partName: `Part ${id}`, partUnit: "Pcs.", quantity: 50, salePrice: 797, lineTotal: 39850, discountPercent: 0, ...over,
});

const memo = (over = {}) => (
  <CashCreditMemo
    sellerName="Sample Motors"
    shop={{ tenantAddress: "1 Main Road", tenantPhone: "077 1234567", billTerms: "1. No returns." }}
    address={null}
    invoiceNumber="INV-1"
    invoiceDate="2026-10-31"
    order={{
      currency: "LKR", customerName: "Buyer", salespersonName: "Asiri", lines: [line("2224"), line("2012", { quantity: 2.5 })],
      subtotal: 464389, discountType: "PERCENT", discountValue: 22.5, orderDiscountAmount: 104487.53, totalAmount: 359901.47,
      paidAmount: 0, appliedRmaOffsetAmount: 0, balanceDue: 359901.47, ...over,
    } as never}
  />
);

describe("CashCreditMemo", () => {
  it("prints the shop, salesman, discount, total quantity and amount in words", () => {
    render(memo());
    for (const text of [
      "1 Main Road", "Tel. : 077 1234567", ": 31-10-2026", ": Asiri", "@ 22.5 %", "104,487.53", "52.50 Pcs.", "1. No returns.",
      "LKR Three Hundred Fifty Nine Thousand Nine Hundred One and Cents Forty Seven Only",
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(screen.queryByText("Balance Due")).not.toBeInTheDocument();
  });

  it("shows the balance after a payment and leaves out a total of mixed units and an unknown salesman", () => {
    render(memo({ paidAmount: 100, balanceDue: 359801.47, salespersonName: null, lines: [line("1"), line("2", { partUnit: "m" })] }));
    expect(screen.getByText("359,801.47")).toBeInTheDocument();
    expect(screen.queryByText("Salesman")).not.toBeInTheDocument();
    expect(screen.queryByText(/^100\.00 /)).not.toBeInTheDocument();
  });
});

describe("amountInWords", () => {
  it.each([
    [0, "Zero Only"],
    [0.05, "Zero and Cents Five Only"],
    [1000000, "One Million Only"],
    [1000013.999, "One Million Fourteen Only"],
    [20110, "Twenty Thousand One Hundred Ten Only"],
  ])("writes %d", (amount, words) => expect(amountInWords(amount)).toBe(words));
});
