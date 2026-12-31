import type {
  AccountAmount,
  AccountMovementsReport,
  AgingReport,
  AgingRow,
  BalanceSheetReport,
  CashFlowCategory,
  CashFlowReport,
  FinancePeriod,
  PaymentsReport,
  ProfitAndLossReport,
  SalesRegisterReport,
  SalesReport,
  SalesTotal,
  SeasonView,
  StockMovementView,
  StockPartValueView,
  TrialBalanceReport,
} from "@ims/api-client";
import { documentHref, eventLabel, formatDate, periodLabel } from "@/lib/finance";
import type { ReportColumn, ReportRow, ReportTable } from "@/lib/report-table";

/** What the user selects for a report. */
export interface ReportInput {
  period: FinancePeriod;
  /** Columns of the profit and loss. */
  periods: FinancePeriod[];
  /** Blank means today, as the server sees it. */
  asOf: string;
  accountId: string;
  seasons: SeasonView[];
}

export interface ReportDefinition {
  title: string;
  description: string;
  group: "Statements" | "Sales" | "Money" | "Stock";
  controls: "compare" | "period" | "date" | "none";
  permission?: string;
  /** Not in the list of reports, because it is opened from another report. */
  hidden?: boolean;
  /** Reports about the stock do not need the ledger. */
  withoutLedger?: boolean;
  /** Set when the server returns pages, which are then read one after the other. */
  paged?: boolean;
  url: (input: ReportInput) => string;
  table: (data: never, input: ReportInput) => ReportTable;
}

const money = (label: string): ReportColumn => ({ label, type: "money" });
const text = (label: string): ReportColumn => ({ label });
const range = (p: FinancePeriod) => `from=${p.from}&to=${p.to}`;
const account = (id: string, p: FinancePeriod) => `/finance/reports/account?account=${id}&${range(p)}`;

/** Defined once here, so that the data of each table function is typed and checked. */
function define<T>(d: Omit<ReportDefinition, "table"> & { table: (data: T, input: ReportInput) => ReportTable }): ReportDefinition {
  return d as unknown as ReportDefinition;
}

function profitAndLoss(r: ProfitAndLossReport, { seasons }: ReportInput): ReportTable {
  const blank = r.periods.map(() => null);
  const negative = (amounts: number[]) => amounts.map((a) => (a === 0 ? 0 : -a));
  const last = r.periods[0];
  const lines = (items: typeof r.expenses): ReportRow[] =>
    items.map((l) => ({ cells: [l.name, ...l.amounts], href: account(l.accountId, last) }));
  const warnings: ReportTable["warnings"] = [];
  if (r.ordersWithoutCost.length > 0) {
    const shown = r.ordersWithoutCost.slice(0, 10).join(", ");
    const more = r.ordersWithoutCost.length > 10 ? `, and ${r.ordersWithoutCost.length - 10} more` : "";
    warnings.push({
      text: `Profit is too high, because the cost of goods sold on these orders is not known: ${shown}${more}. Enter the cost of the stock.`,
      href: "/stock?cost=missing",
    });
  }
  if (r.periods.some((p) => p.from < r.booksStartDate)) {
    warnings.push({ text: `The books started on ${formatDate(r.booksStartDate)}. Earlier days are not included.` });
  }
  return {
    columns: [text(""), ...r.periods.map((p) => money(periodLabel(p, seasons)))],
    rows: [
      { cells: ["Sales", ...r.sales] },
      { cells: ["Less: returns and price reductions", ...negative(r.salesReturns)] },
      { kind: "subtotal", cells: ["Net sales", ...r.netSales] },
      { cells: ["Less: cost of goods sold", ...negative(r.costOfGoodsSold)] },
      { kind: "subtotal", cells: ["Gross profit", ...r.grossProfit] },
      ...(r.otherIncome.length ? [{ kind: "section" as const, cells: ["Other income", ...blank] }, ...lines(r.otherIncome)] : []),
      { kind: "section", cells: ["Costs and expenses", ...blank] },
      ...lines(r.otherCosts),
      ...lines(r.expenses),
      { kind: "subtotal", cells: ["Total costs and expenses", ...r.totalExpenses] },
      { kind: "total", cells: ["Net profit", ...r.netProfit] },
    ],
    warnings,
    notes: ["Profit is shown before depreciation, which is not calculated."],
  };
}

function balanceSheet(r: BalanceSheetReport): ReportTable {
  const period = { from: r.booksStartDate, to: r.asOf };
  const lines = (items: AccountAmount[]): ReportRow[] =>
    items.map((a) => ({ cells: [a.name, a.amount], href: account(a.accountId, period) }));
  return {
    columns: [text(""), money(`On ${formatDate(r.asOf)}`)],
    rows: [
      { kind: "section", cells: ["What the business has", null] },
      ...lines(r.assets),
      { kind: "total", cells: ["Total assets", r.totalAssets] },
      { kind: "section", cells: ["What the business owes", null] },
      ...lines(r.liabilities),
      { kind: "subtotal", cells: ["Total liabilities", r.totalLiabilities] },
      { kind: "section", cells: ["Owner's share", null] },
      ...lines(r.equity),
      { cells: ["Profit of earlier financial years", r.earlierProfit] },
      { cells: ["Profit of this financial year", r.currentYearProfit] },
      { kind: "subtotal", cells: ["Total equity", r.totalEquity] },
      { kind: "total", cells: ["Total liabilities and equity", r.totalLiabilities + r.totalEquity] },
    ],
    warnings: r.balanced ? [] : [{ text: "The two totals are not equal. Contact support before you use this report." }],
    notes: r.balanced ? ["Total assets equal total liabilities and equity."] : [],
  };
}

const CASH_FLOW_GROUPS: Record<CashFlowCategory, string> = {
  OPERATING: "Daily business",
  INVESTING: "Equipment",
  FINANCING: "Owner and loans",
};

function cashFlow(r: CashFlowReport): ReportTable {
  const rows: ReportRow[] = [{ kind: "subtotal", cells: ["Cash and bank at the start", r.openingCash] }];
  if (r.openingBalances !== 0) {
    rows.push({ cells: ["Counted when the books started", r.openingBalances] });
  }
  for (const category of Object.keys(CASH_FLOW_GROUPS) as CashFlowCategory[]) {
    const lines = r.lines.filter((l) => l.category === category);
    if (lines.length === 0) continue;
    rows.push({ kind: "section", cells: [CASH_FLOW_GROUPS[category], null] });
    rows.push(...lines.map((l) => ({ cells: [eventLabel(l.event), l.amount] })));
    rows.push({ kind: "subtotal", cells: [`Total, ${CASH_FLOW_GROUPS[category].toLowerCase()}`, r.totals[category] ?? 0] });
  }
  rows.push({ kind: "total", cells: ["Cash and bank at the end", r.closingCash] });
  rows.push({ kind: "section", cells: ["Balance of each account at the end", null] });
  rows.push(...r.accounts.map((a) => ({ cells: [a.name, a.closing], href: account(a.ledgerAccountId, r.period) })));
  return {
    columns: [text(""), money(periodLabel(r.period))],
    rows,
    warnings: r.balanced ? [] : [{ text: "The movements do not explain the closing balance. Contact support before you use this report." }],
    notes: ["Checks not yet cleared are included. Transfers between your accounts are not shown."],
  };
}

function trialBalance(r: TrialBalanceReport): ReportTable {
  return {
    columns: [text("Account"), text("Code"), money("Debit"), money("Credit")],
    rows: [
      ...r.lines.map((l) => ({
        cells: [l.name, l.code, l.debit || null, l.credit || null],
        href: account(l.accountId, { from: `${r.asOf.slice(0, 8)}01`, to: r.asOf }),
      })),
      { kind: "total", cells: ["Total", null, r.totalDebit, r.totalCredit] },
    ],
  };
}

function salesTable(first: ReportColumn[], cells: (t: SalesTotal) => (string | null)[], href: (id: string) => string) {
  return (r: SalesReport): ReportTable => {
    const amounts = (t: SalesTotal) => [t.sales, t.salesReturns, t.netSales, t.cost, t.grossProfit, t.marginPercent];
    return {
      columns: [...first, money("Sales"), money("Returns"), money("Net Sales"), money("Cost"), money("Gross Profit"), { label: "Margin", type: "percent" }],
      rows: [
        ...r.rows.map((t) => ({ cells: [...cells(t), ...amounts(t)], href: t.id ? href(t.id) : undefined })),
        { kind: "total", cells: ["Total", ...first.slice(1).map(() => null), ...amounts(r.total)] },
      ],
    };
  };
}

function salesRegister(r: SalesRegisterReport): ReportTable {
  return {
    columns: [text("Description"), text("Date"), text("Customer"), text("Type"), money("Net Sales"), money("Cost"), money("Gross Profit")],
    rows: [
      ...r.rows.map((l) => ({
        cells: [l.description, formatDate(l.date), l.customerName, eventLabel(l.event), l.netSales, l.cost, l.grossProfit],
        href: documentHref(l.sourceType, l.sourceId),
      })),
      { kind: "total", cells: ["Total", null, null, null, r.netSales, r.cost, r.grossProfit] },
    ],
  };
}

function payments(r: PaymentsReport): ReportTable {
  return {
    columns: [text("Description"), text("Date"), text("Name"), text("Account"), money("Amount")],
    rows: [
      ...r.rows.map((p) => ({
        cells: [p.description, formatDate(p.date), p.partnerName, p.moneyAccount, p.amount],
        href: documentHref(p.sourceType, p.sourceId),
      })),
      { kind: "total", cells: ["Total", null, null, null, r.total] },
    ],
    notes: ["A voided payment is shown as a negative amount on the day it was voided. Transfers between your accounts are not shown."],
  };
}

const agingName = (row: AgingRow) => row.partnerName ?? (row.partnerId ? "Unknown" : "Unpaid expenses");

function aging(creditLabel: string) {
  return (r: AgingReport): ReportTable => ({
    columns: [text("Name"), text("Due"), money("Not Overdue"), money("1–30 Days"), money("31–60 Days"), money("Over 60 Days"), money("Total"), money(creditLabel)],
    rows: [
      ...r.rows.flatMap((row): ReportRow[] => [
        {
          kind: "subtotal",
          cells: [agingName(row), null, row.current, row.days1To30, row.days31To60, row.days61Plus, row.total, row.credits],
          href: row.partnerId ? `/companies/${row.partnerId}` : undefined,
        },
        ...row.documents.map((d) => ({
          cells: [
            d.reference ?? "Expenses",
            d.dueDate ? formatDate(d.dueDate) : null,
            d.daysOverdue <= 0 ? d.amount : null,
            d.daysOverdue > 0 && d.daysOverdue <= 30 ? d.amount : null,
            d.daysOverdue > 30 && d.daysOverdue <= 60 ? d.amount : null,
            d.daysOverdue > 60 ? d.amount : null,
            d.amount,
            null,
          ],
          href: documentHref(d.kind, d.documentId),
        })),
      ]),
      { kind: "total", cells: ["Total", null, null, null, null, null, r.total, r.totalCredits] },
    ],
    notes: [`Balances on ${formatDate(r.asOf)}. Each order counts for the goods already delivered or received.`],
  });
}

function stockValue(r: StockPartValueView[]): ReportTable {
  const missing = r.reduce((sum, p) => sum + p.lotsWithoutCost, 0);
  return {
    columns: [text("Item"), text("Code"), { label: "Units", type: "quantity" }, text("Unit"), money("Value"), { label: "Lots Without Cost", type: "quantity" }],
    rows: [
      ...r.map((p) => ({
        cells: [p.name ?? "Unknown item", p.ipn, p.units, p.unit, p.value, p.lotsWithoutCost || null],
        href: `/parts/${p.partId}`,
      })),
      { kind: "total", cells: ["Total", null, null, null, r.reduce((sum, p) => sum + (p.value ?? 0), 0), missing || null] },
    ],
    warnings: missing > 0 ? [{ text: "Some stock has no cost, so the total value is too low. Enter the missing costs.", href: "/stock?cost=missing" }] : [],
  };
}

function stockMovements(r: StockMovementView[]): ReportTable {
  return {
    columns: [text("Item"), text("Code"), text("Date"), text("Movement"), { label: "Change", type: "quantity" }, { label: "Lot Quantity After", type: "quantity" }, text("Location"), text("Notes")],
    rows: r.map(({ ipn, partName, movement: m }) => ({
      cells: [
        partName,
        ipn,
        new Date(m.createdAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }),
        eventLabel(m.trackingType),
        m.quantityDelta,
        m.quantityAfter,
        m.locationPathString,
        m.notes,
      ],
      href: `/parts/${m.partId}`,
    })),
  };
}

function accountMovements(r: AccountMovementsReport): ReportTable {
  return {
    columns: [text("Description"), text("Date"), text("Name"), money("In (Debit)"), money("Out (Credit)"), money("Balance")],
    rows: [
      { kind: "subtotal", cells: ["Balance at the start", formatDate(r.period.from), null, null, null, r.opening] },
      ...r.movements.map((m) => ({
        cells: [m.description, formatDate(m.date), m.partnerName, m.debit || null, m.credit || null, m.balance],
        href: documentHref(m.sourceType, m.sourceId),
      })),
      { kind: "total", cells: ["Balance at the end", formatDate(r.period.to), null, null, null, r.closing] },
    ],
  };
}

const API = "/api/v1/finance";

export const FINANCE_REPORTS: Record<string, ReportDefinition> = {
  "profit-and-loss": define({
    title: "Profit and Loss",
    description: "Sales, costs, expenses, and profit, side by side for months, years, or seasons",
    group: "Statements",
    controls: "compare",
    url: (i) => `${API}/reports/profit-and-loss?periods=${i.periods.map((p) => `${p.from}/${p.to}`).join(",")}`,
    table: profitAndLoss,
  }),
  "balance-sheet": define({
    title: "Balance Sheet",
    description: "What the business has and owes on a date",
    group: "Statements",
    controls: "date",
    url: (i) => `${API}/reports/balance-sheet${i.asOf ? `?asOf=${i.asOf}` : ""}`,
    table: balanceSheet,
  }),
  "cash-flow": define({
    title: "Cash Flow",
    description: "Where money came from and where it went",
    group: "Statements",
    controls: "period",
    url: (i) => `${API}/reports/cash-flow?${range(i.period)}`,
    table: cashFlow,
  }),
  "trial-balance": define({
    title: "Trial Balance",
    description: "The total of every account, for an accountant",
    group: "Statements",
    controls: "date",
    url: (i) => `${API}/reports/trial-balance${i.asOf ? `?asOf=${i.asOf}` : ""}`,
    table: trialBalance,
  }),
  "sales-by-item": define({
    title: "Gross Profit by Item",
    description: "Which items and services earn the most",
    group: "Sales",
    controls: "period",
    url: (i) => `${API}/reports/sales-by-item?${range(i.period)}`,
    table: salesTable([text("Item"), text("Code")], (t) => [t.id ? (t.name ?? "Unknown item") : "Price reductions on orders", t.code], (id) => `/parts/${id}`),
  }),
  "sales-by-customer": define({
    title: "Sales by Customer",
    description: "Sales and gross profit of each customer",
    group: "Sales",
    controls: "period",
    url: (i) => `${API}/reports/sales-by-customer?${range(i.period)}`,
    table: salesTable([text("Customer")], (t) => [t.name ?? "No customer"], (id) => `/companies/${id}`),
  }),
  "sales-register": define({
    title: "Sales Register",
    description: "Every shipment, delivered service, return, and price reduction by date",
    group: "Sales",
    controls: "period",
    url: (i) => `${API}/reports/sales-register?${range(i.period)}`,
    table: salesRegister,
  }),
  "payments-received": define({
    title: "Payments Received",
    description: "All money that came in",
    group: "Money",
    controls: "period",
    url: (i) => `${API}/reports/payments?direction=RECEIVED&${range(i.period)}`,
    table: payments,
  }),
  "payments-made": define({
    title: "Payments Made",
    description: "All money that went out",
    group: "Money",
    controls: "period",
    url: (i) => `${API}/reports/payments?direction=MADE&${range(i.period)}`,
    table: payments,
  }),
  "receivables-aging": define({
    title: "Receivables Aging",
    description: "What customers owe today, by days overdue",
    group: "Money",
    controls: "none",
    url: () => `${API}/receivables-aging`,
    table: aging("Customer Credit"),
  }),
  "payables-aging": define({
    title: "Payables Aging",
    description: "What the business owes suppliers today, by days overdue",
    group: "Money",
    controls: "none",
    url: () => `${API}/payables-aging`,
    table: aging("Supplier Credit"),
  }),
  "stock-value": define({
    title: "Stock Value",
    description: "Units and value of the stock on hand, by item",
    group: "Stock",
    controls: "none",
    withoutLedger: true,
    url: () => "/api/v1/stock/valuation/items",
    table: stockValue,
  }),
  "stock-movements": define({
    title: "Stock Movements",
    description: "Everything that changed the stock, newest first",
    group: "Stock",
    controls: "period",
    permission: "STOCK:VIEW",
    withoutLedger: true,
    paged: true,
    url: (i) => `/api/v1/stock/movements?${range(i.period)}`,
    table: stockMovements,
  }),
  account: define({
    title: "Account Movements",
    description: "Every entry of one account",
    group: "Money",
    controls: "period",
    hidden: true,
    url: (i) => `${API}/accounts/${i.accountId}/movements?${range(i.period)}`,
    table: accountMovements,
  }),
};

/** Reports that open another page instead of a table. */
export const REPORT_LINKS = [
  { href: "/stock?cost=missing", title: "Items Without a Cost", description: "Stock whose cost must be entered", group: "Stock" as const, permission: "STOCK:VIEW" },
];
