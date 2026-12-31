import type { DataReviewItemView, DataReviewType } from "@ims/api-client";

export const DATA_REVIEW_TYPES: Record<
  DataReviewType,
  { label: string; explanation: string; correctLabel: string; keepLabel?: string; href: (id: string) => string }
> = {
  CANCELLED_SALES_ORDER: {
    label: "Cancelled after shipping",
    explanation:
      "This order was cancelled after goods had shipped, so the amount that the customer owes was removed. Restoring it keeps only the shipped quantity and makes its value due again.",
    correctLabel: "Restore the balance",
    keepLabel: "Leave the order cancelled",
    href: (id) => `/sales/${id}`,
  },
  CANCELLED_PURCHASE_ORDER: {
    label: "Cancelled after receiving",
    explanation:
      "This order was cancelled after goods had been received, so the amount owed to the supplier was removed. Restoring it keeps only the received quantity and makes its value and the extra costs due again.",
    correctLabel: "Restore the balance",
    keepLabel: "Leave the order cancelled",
    href: (id) => `/purchasing/${id}`,
  },
  SALES_LINE_PRICE: {
    label: "Sales line without a price",
    explanation: "This line was saved without a price, so its value was counted as zero.",
    correctLabel: "Enter the price",
    keepLabel: "The item was free",
    href: (id) => `/sales/${id}`,
  },
  PURCHASE_LINE_PRICE: {
    label: "Purchase line at zero",
    explanation:
      "This line was saved at zero. The price may have been missing. Entering a price changes the supplier balance, but not the cost of stock already received; correct that on the stock lot.",
    correctLabel: "Enter the price",
    keepLabel: "The item was free",
    href: (id) => `/purchasing/${id}`,
  },
  PURCHASE_EXTRA_PRICE: {
    label: "Extra cost at zero",
    explanation: "This extra cost was saved at zero. The price may have been missing.",
    correctLabel: "Enter the price",
    keepLabel: "There was no charge",
    href: (id) => `/purchasing/${id}`,
  },
  CUSTOMER_RETURN_PRICE: {
    label: "Customer return at zero",
    explanation: "This return line gives the customer no credit. The price may have been missing.",
    correctLabel: "Enter the credit price",
    keepLabel: "No credit was due",
    href: (id) => `/sales/returns/${id}`,
  },
  SUPPLIER_RETURN_PRICE: {
    label: "Supplier return at zero",
    explanation: "This return line claims nothing from the supplier. The price may have been missing.",
    correctLabel: "Enter the debit price",
    keepLabel: "No debit was due",
    href: (id) => `/purchasing/returns/${id}`,
  },
  LOT_ZERO_COST: {
    label: "Stock at zero cost",
    explanation: "This stock is valued at zero. The cost may have been missing when it was received.",
    correctLabel: "Enter the unit cost",
    keepLabel: "The stock was free",
    href: () => "/stock",
  },
  LOT_MERGED_COST: {
    label: "Merged stock lot",
    explanation:
      "Earlier versions kept the cost of the first lot when lots were merged. Units may have been sold since then, so check the cost before you change it.",
    correctLabel: "Enter the unit cost",
    keepLabel: "The current cost is right",
    href: () => "/stock",
  },
  SALES_PAYMENT_STATUS: {
    label: "Sales payment status",
    explanation: "The saved payment status does not agree with the order total and its payments.",
    correctLabel: "Recalculate the status",
    href: (id) => `/sales/${id}`,
  },
  PURCHASE_PAYMENT_STATUS: {
    label: "Purchase payment status",
    explanation: "The saved payment status does not agree with the order total and its payments.",
    correctLabel: "Recalculate the status",
    href: (id) => `/purchasing/${id}`,
  },
};

/** What the recorded merges give as the average cost, or why it cannot be calculated. */
export function mergedCostNote(item: DataReviewItemView, format: (value: number) => string): string | null {
  if (item.type !== "LOT_MERGED_COST") return null;
  return item.suggestedPrice == null
    ? "The average cannot be calculated because the cost of a merged lot is unknown."
    : `Average cost calculated from the recorded merges: ${item.currency ?? ""} ${format(item.suggestedPrice)}`;
}
