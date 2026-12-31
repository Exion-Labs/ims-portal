import type { FinanceDocumentKind, FinancePeriod, MoneyMovementType, SeasonView } from "@ims/api-client";

export const MONEY_METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CARD", label: "Card" },
  { value: "CHECK", label: "Check" },
  { value: "OTHER", label: "Other" },
];

/** Other methods, such as store credit, use an existing balance and move no money. */
export const movesMoney = (method: string) => MONEY_METHODS.some((m) => m.value === method);

export const MOVEMENT_TYPES: Record<MoneyMovementType, { label: string; hint: string }> = {
  TRANSFER: { label: "Transfer Between Accounts", hint: "Move money from one of your accounts to another." },
  CHECK_CLEARED: { label: "Check Cleared", hint: "A customer check was paid into your bank account." },
  OWNER_IN: { label: "Owner Money In", hint: "The owner put personal money into the business. This is not a sale." },
  OWNER_OUT: { label: "Owner Money Out", hint: "The owner took money for personal use. This is not an expense." },
  LOAN_RECEIVED: { label: "Loan Received", hint: "Money borrowed by the business." },
  LOAN_REPAID: { label: "Loan Repaid", hint: "Enter the interest separately, because only the interest is a cost." },
  OTHER_INCOME: { label: "Other Income", hint: "Income that is not a sale, such as bank interest received." },
};

const EVENT_LABELS: Record<string, string> = {
  CUSTOMER_PAYMENT: "Received from customers",
  CUSTOMER_PAYMENT_VOIDED: "Customer payments voided or returned",
  CUSTOMER_ADVANCE_REFUNDED: "Paid back to customers",
  CUSTOMER_ADVANCE_REFUND_VOIDED: "Customer refunds voided",
  CUSTOMER_RETURN_SETTLED: "Settled on customer returns",
  CUSTOMER_RETURN_SETTLEMENT_VOIDED: "Customer return settlements voided",
  SUPPLIER_PAYMENT: "Paid to suppliers",
  SUPPLIER_PAYMENT_VOIDED: "Supplier payments voided or returned",
  SUPPLIER_RETURN_SETTLED: "Refunded by suppliers",
  SUPPLIER_RETURN_SETTLEMENT_VOIDED: "Supplier refunds voided",
  EXPENSE: "Expenses and equipment paid",
  EXPENSE_PAID: "Earlier expenses paid",
  EXPENSE_VOIDED: "Expenses voided",
  OWNER_IN: "Owner money in",
  OWNER_OUT: "Owner money out",
  LOAN_RECEIVED: "Loans received",
  LOAN_REPAID: "Loans repaid, with interest",
  OTHER_INCOME: "Other income",
  OPENING_BALANCES: "Opening balances",
  PRICE_REDUCTION: "Credit note",
  PRICE_REDUCTION_VOIDED: "Credit note voided",
};

export function eventLabel(event: string): string {
  const text = EVENT_LABELS[event] ?? event.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const DOCUMENT_PATHS: Partial<Record<string, (id: string) => string>> = {
  SALES_ORDER: (id) => `/sales/${id}`,
  PURCHASE_ORDER: (id) => `/purchasing/${id}`,
  CUSTOMER_RETURN: (id) => `/sales/returns/${id}`,
  RETURN_ORDER: (id) => `/sales/returns/${id}`,
  SUPPLIER_RETURN: (id) => `/purchasing/returns/${id}`,
  PURCHASE_RETURN_ORDER: (id) => `/purchasing/returns/${id}`,
};

export function documentHref(kind: FinanceDocumentKind | string, id: string | null): string | undefined {
  return id ? DOCUMENT_PATHS[kind]?.(id) : undefined;
}

// Dates are handled as yyyy-mm-dd text in UTC, so that a day never shifts with the time zone of the browser.
const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);
const format = (date: Date) => date.toISOString().slice(0, 10);
const utc = (year: number, month: number, day: number) => format(new Date(Date.UTC(year, month, day)));

export function addDays(iso: string, days: number): string {
  const date = parse(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return format(date);
}

/** Moves by whole months. The day is limited to the last day of the resulting month. */
export function addMonths(iso: string, months: number): string {
  const date = parse(iso);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0));
  return utc(last.getUTCFullYear(), last.getUTCMonth(), Math.min(date.getUTCDate(), last.getUTCDate()));
}

export function todayIn(timeZone: string | undefined): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return format(new Date());
  }
}

const monthStart = (iso: string) => `${iso.slice(0, 8)}01`;
export const monthEnd = (iso: string) => addDays(addMonths(monthStart(iso), 1), -1);
const isFullMonths = (p: FinancePeriod) => p.from === monthStart(p.from) && p.to === monthEnd(p.to);
const monthCount = (p: FinancePeriod) =>
  (Number(p.to.slice(0, 4)) - Number(p.from.slice(0, 4))) * 12 + Number(p.to.slice(5, 7)) - Number(p.from.slice(5, 7)) + 1;

export function financialYear(iso: string, startMonth: number): FinancePeriod {
  const year = Number(iso.slice(0, 4)) - (Number(iso.slice(5, 7)) < startMonth ? 1 : 0);
  const from = utc(year, startMonth - 1, 1);
  return { from, to: addDays(addMonths(from, 12), -1) };
}

export interface PeriodPreset extends FinancePeriod {
  id: string;
  label: string;
}

export function periodPresets(today: string, startMonth: number): PeriodPreset[] {
  const thisMonth = { from: monthStart(today), to: monthEnd(today) };
  const lastMonth = addMonths(thisMonth.from, -1);
  const year = financialYear(today, startMonth);
  const lastYear = financialYear(addDays(year.from, -1), startMonth);
  return [
    { id: "this-month", label: "This Month", ...thisMonth },
    { id: "last-month", label: "Last Month", from: lastMonth, to: monthEnd(lastMonth) },
    { id: "this-year", label: "This Financial Year", ...year },
    { id: "last-year", label: "Last Financial Year", ...lastYear },
  ];
}

export type Comparison = "none" | "previous" | "last-year" | "months";

/** The columns of the profit and loss, first the selected period. Months are listed from the earliest. */
export function comparisonPeriods(period: FinancePeriod, comparison: Comparison): FinancePeriod[] {
  switch (comparison) {
    case "previous": {
      const to = addDays(period.from, -1);
      if (isFullMonths(period)) {
        return [period, { from: addMonths(period.from, -monthCount(period)), to }];
      }
      const days = Math.round((parse(period.to).getTime() - parse(period.from).getTime()) / 86_400_000);
      return [period, { from: addDays(to, -days), to }];
    }
    case "last-year":
      return [
        period,
        { from: addMonths(period.from, -12), to: isFullMonths(period) ? monthEnd(addMonths(period.to, -12)) : addMonths(period.to, -12) },
      ];
    case "months": {
      const months: FinancePeriod[] = [];
      for (let start = period.from; start <= period.to && months.length < 12; start = addDays(monthEnd(start), 1)) {
        const end = monthEnd(start);
        months.push({ from: start, to: end < period.to ? end : period.to });
      }
      return months;
    }
    default:
      return [period];
  }
}

const day = (iso: string, withYear: boolean) =>
  parse(iso).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) });

export const formatDate = (iso: string) => day(iso, true);

export function periodLabel(period: FinancePeriod, seasons: SeasonView[] = []): string {
  const season = seasons.find((s) => s.startDate === period.from && s.endDate === period.to);
  if (season) return season.name;
  if (isFullMonths(period) && monthCount(period) === 1) {
    return parse(period.from).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
  }
  if (period.from === period.to) return formatDate(period.from);
  return `${day(period.from, period.from.slice(0, 4) !== period.to.slice(0, 4))} – ${formatDate(period.to)}`;
}
