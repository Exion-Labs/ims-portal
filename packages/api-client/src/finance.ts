export type MoneyAccountKind = "CASH" | "BANK" | "CLEARING";

export interface MoneyAccountView {
  id: string;
  name: string;
  kind: MoneyAccountKind;
  active: boolean;
  balance: number;
  ledgerAccountId: string;
}

export interface PaymentAccountView {
  id: string;
  name: string;
  kind: MoneyAccountKind;
  /** Payment methods that select this account first. */
  usualFor: string[];
}

export interface PaymentAccountsView {
  /** Once true, every payment that moves money must name an account. */
  booksStarted: boolean;
  accounts: PaymentAccountView[];
}

export type MoneyMovementType =
  | "TRANSFER"
  | "CHECK_CLEARED"
  | "OWNER_IN"
  | "OWNER_OUT"
  | "LOAN_RECEIVED"
  | "LOAN_REPAID"
  | "OTHER_INCOME";

export interface MoneyMovementView {
  id: string;
  type: MoneyMovementType;
  date: string;
  amount: number;
  interestAmount: number;
  moneyAccountId: string;
  toAccountId: string | null;
  description: string | null;
  voided: boolean;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface ExpenseCategoryView {
  id: string;
  name: string;
  /** Equipment is kept on the balance sheet and is not a cost in the profit and loss. */
  asset: boolean;
  active: boolean;
}

export interface ExpenseView {
  id: string;
  categoryId: string;
  categoryName: string;
  expenseDate: string;
  amount: number;
  payee: string | null;
  description: string | null;
  /** Owed before the books started. */
  opening: boolean;
  moneyAccountId: string | null;
  paidOn: string | null;
  voided: boolean;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface SeasonView {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
}

export interface MoneyAccountOpening {
  id: string;
  name: string;
  kind: MoneyAccountKind;
  /** Null until the user enters it. Zero is an answer. */
  openingBalance: number | null;
}

export interface FinanceSetupView {
  begun: boolean;
  started: boolean;
  booksStartDate: string | null;
  closedThroughDate: string | null;
  financialYearStartMonth: number;
  vatRegistered: boolean | null;
  openingLoans: number | null;
  openingEquipment: number | null;
  moneyAccounts: MoneyAccountOpening[];
}

export type FinanceDocumentKind =
  | "SALES_ORDER"
  | "CUSTOMER_RECEIPT"
  | "CUSTOMER_RETURN"
  | "PURCHASE_ORDER"
  | "SUPPLIER_RETURN"
  | "STOCK";

export interface OpeningItem {
  kind: FinanceDocumentKind;
  documentId: string | null;
  reference: string | null;
  partnerId: string | null;
  partnerName: string | null;
  /** Positive for something the business has or is owed, negative for something it owes. */
  amount: number;
}

export interface OpeningFigure {
  account: string;
  amount: number;
  items: OpeningItem[];
}

export interface OpeningPreview {
  startDate: string;
  figures: OpeningFigure[];
  openingEquity: number;
  blockers: { code: string; message: string; references: string[] }[];
  confirmation: string;
}

export interface ReconciliationView {
  started: boolean;
  checkedAt: string;
  differences: {
    account: string;
    orderId: string | null;
    partnerId: string | null;
    reference: string | null;
    expected: number;
    ledger: number;
  }[];
}

export interface FinancePeriod {
  from: string;
  to: string;
}

export interface ProfitLine {
  accountId: string;
  name: string;
  /** One amount for each period. */
  amounts: number[];
}

export interface ProfitAndLossReport {
  booksStartDate: string;
  periods: FinancePeriod[];
  sales: number[];
  salesReturns: number[];
  netSales: number[];
  costOfGoodsSold: number[];
  grossProfit: number[];
  otherCosts: ProfitLine[];
  expenses: ProfitLine[];
  totalExpenses: number[];
  otherIncome: ProfitLine[];
  netProfit: number[];
  ordersWithoutCost: string[];
}

export interface AccountAmount {
  accountId: string;
  code: string;
  name: string;
  amount: number;
}

export interface BalanceSheetReport {
  asOf: string;
  booksStartDate: string;
  assets: AccountAmount[];
  totalAssets: number;
  liabilities: AccountAmount[];
  totalLiabilities: number;
  equity: AccountAmount[];
  earlierProfit: number;
  currentYearProfit: number;
  totalEquity: number;
  balanced: boolean;
}

export type CashFlowCategory = "OPERATING" | "INVESTING" | "FINANCING";

export interface CashFlowReport {
  period: FinancePeriod;
  openingCash: number;
  openingBalances: number;
  lines: { category: CashFlowCategory; event: string; amount: number }[];
  totals: Partial<Record<CashFlowCategory, number>>;
  closingCash: number;
  accounts: { id: string; name: string; ledgerAccountId: string; opening: number; closing: number }[];
  balanced: boolean;
}

export interface TrialBalanceReport {
  asOf: string;
  lines: { accountId: string; code: string; name: string; type: string; debit: number; credit: number }[];
  totalDebit: number;
  totalCredit: number;
}

interface LedgerEntryView {
  journalId: string;
  date: string;
  event: string;
  sourceType: string;
  sourceId: string;
  description: string;
}

export interface AccountMovementsReport {
  accountId: string;
  code: string;
  name: string;
  period: FinancePeriod;
  opening: number;
  movements: (LedgerEntryView & {
    partnerId: string | null;
    partnerName: string | null;
    debit: number;
    credit: number;
    balance: number;
  })[];
  closing: number;
}

export interface SalesTotal {
  id: string | null;
  code: string | null;
  name: string | null;
  sales: number;
  salesReturns: number;
  netSales: number;
  cost: number;
  grossProfit: number;
  marginPercent: number | null;
}

export interface SalesReport {
  period: FinancePeriod;
  rows: SalesTotal[];
  total: SalesTotal;
}

export interface SalesRegisterReport {
  period: FinancePeriod;
  rows: (LedgerEntryView & {
    customerId: string | null;
    customerName: string | null;
    netSales: number;
    cost: number;
    grossProfit: number;
  })[];
  netSales: number;
  cost: number;
  grossProfit: number;
}

export interface PaymentsReport {
  period: FinancePeriod;
  direction: "RECEIVED" | "MADE";
  rows: (LedgerEntryView & {
    partnerId: string | null;
    partnerName: string | null;
    moneyAccount: string;
    amount: number;
  })[];
  total: number;
}

export interface AgingDocument {
  kind: FinanceDocumentKind;
  documentId: string | null;
  reference: string | null;
  dueDate: string | null;
  daysOverdue: number;
  amount: number;
}

export interface AgingRow {
  partnerId: string | null;
  partnerName: string | null;
  current: number;
  days1To30: number;
  days31To60: number;
  days61Plus: number;
  total: number;
  /** Advances and return credit that can be set against the amount owed. */
  credits: number;
  documents: AgingDocument[];
}

export interface AgingReport {
  asOf: string;
  rows: AgingRow[];
  total: number;
  totalCredits: number;
}

export interface StockPartValueView {
  partId: string;
  ipn: string | null;
  name: string | null;
  unit: string | null;
  units: number;
  /** Null when no lot of the item has a known cost. */
  value: number | null;
  lotsWithoutCost: number;
}

export interface StockMovementView {
  ipn: string | null;
  partName: string | null;
  movement: {
    id: string;
    partId: string;
    trackingType: string;
    quantityDelta: number;
    quantityAfter: number;
    locationPathString: string | null;
    notes: string | null;
    createdAt: string;
  };
}
