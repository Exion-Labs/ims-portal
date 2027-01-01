import type { PaymentTerms } from "@ims/api-client";
import { formatDate } from "@/lib/finance";

const CREDIT_DAYS: Record<string, number> = { NET_15: 15, NET_30: 30, NET_60: 60 };

export type PaymentSide = "sale" | "purchase";

/** Days allowed after delivery, or null when the order has no credit period. */
export const creditDays = (terms: string | null | undefined): number | null => CREDIT_DAYS[terms ?? ""] ?? null;

export function termsLabel(terms: string | null | undefined): string {
  const days = creditDays(terms);
  if (days) return `On credit, ${days} days`;
  return terms === "CUSTOM" ? "On credit" : "Pay now";
}

/** The due date, or the credit period while nothing has been delivered. */
export function dueLabel(order: { paymentTerms?: string | null; dueDate?: string | null }): string | null {
  if (order.dueDate) return formatDate(order.dueDate);
  const days = creditDays(order.paymentTerms);
  return days ? `${days} days after delivery` : null;
}

/**
 * The backend keeps any due date that it receives, so a date is sent only when the user chose one.
 * For all other terms, null makes the backend calculate the date.
 */
export function dueDateForTerms(terms: PaymentTerms, dueDate: string | null): string | null {
  return terms === "CUSTOM" ? dueDate || null : null;
}
