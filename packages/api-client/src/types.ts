export type FeatureType = "BOOLEAN" | "LIMIT";

export type OrderDiscountType = "NONE" | "PERCENT" | "FIXED";

export type PaymentTerms = "DUE_ON_RECEIPT" | "NET_15" | "NET_30" | "NET_60" | "CUSTOM";

export type OrderPaymentStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID";

export interface EffectiveFeature {
  featureKey: string;
  type: FeatureType;
  enabled: boolean;
  limitValue: number | null;
  source: "CORE" | "PLAN" | "OVERRIDE" | "OVERRIDE_TRIAL";
  overrideReason: string | null;
  overrideExpiresAt: string | null;
  description: string;
}

export type BusinessVertical = "TRADE_SPAREPARTS" | "SALON" | "FLOWER_DECOR";

export interface DashboardWidgetLayout {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DashboardWidgetInstance {
  id: string;
  type: string;
  layout: DashboardWidgetLayout;
  props: Record<string, unknown>;
}

export interface CatalogWidgetMeta {
  type: string;
  category: string;
  defaultTitle: string;
  description: string;
  defaultW: number;
  defaultH: number;
  requiredFeature: string | null;
  requiredPermission: string | null;
}

export interface ResolvedDashboardResponse {
  id: string;
  scope: "USER" | "TENANT";
  presetCode: string;
  businessVertical: BusinessVertical;
  title: string;
  hasUserOverride: boolean;
  canEditTenantDefault: boolean;
  widgets: DashboardWidgetInstance[];
  availableWidgets: CatalogWidgetMeta[];
}

export type BillStyle = "STANDARD" | "CASH_CREDIT_MEMO";

export interface MeResponse {
  userId: string;
  email: string;
  fullName: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  baseCurrency: string;
  timezone: string;
  businessVertical: BusinessVertical;
  tenantAddress?: string | null;
  tenantPhone?: string | null;
  /** Terms and conditions printed on the customer bill. */
  billTerms?: string | null;
  billStyle?: BillStyle;
  permissions: string[];
  planCode: string;
  planName: string;
  subscriptionStatus: string;
  subscriptionEndsAt: string | null;
  enabledFeatures: string[];
  limits: Record<string, number>;
  usage: Record<string, number>;
  featureDetails: EffectiveFeature[];
}

export interface RoleSummary {
  id: string;
  name: string;
}

export interface UserWithRolesView {
  id: string;
  email: string;
  fullName: string;
  status: "ACTIVE" | "INVITED" | "DISABLED";
  lastLoginAt: string | null;
  createdAt: string;
  roles: RoleSummary[];
}

export interface RoleView {
  id: string;
  name: string;
  description: string;
  systemRole: boolean;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SalesOrderAllocationView {
  id: string;
  lineItemId: string;
  shipmentId: string | null;
  stockItemId: string;
  serialNumber: string | null;
  batchCode: string | null;
  quantity: number;
  shipped: boolean;
}

export interface SalesOrderLineView {
  id: string;
  salesOrderId: string;
  partId: string;
  partIpn: string | null;
  partName: string;
  partUnit: string | null;
  quantity: number;
  shipped: number;
  allocated: number;
  salePrice: number | null;
  salePriceCurrency: string | null;
  discountPercent: number;
  grossLineTotal: number;
  lineDiscountAmount: number;
  netSalePrice: number | null;
  lineTotal: number;
  effectiveUnitPrice: number | null;
  reference: string | null;
  allocations: SalesOrderAllocationView[];
  itemType: ItemType;
}

export interface SalesOrderShipmentView {
  id: string;
  salesOrderId: string;
  reference: string;
  trackingNumber: string | null;
  invoiceNumber: string | null;
  carrier: string | null;
  shipmentDate: string | null;
  deliveryDate: string | null;
  notes: string | null;
  shipped: boolean;
}

export interface SalesOrderPaymentView {
  id: string;
  salesOrderId: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  customerReceiptId: string | null;
  receiptNumber: string | null;
  sourceRmaSettlementId: string | null;
  sourceRmaReference: string | null;
  reference: string | null;
  paidAt: string;
  notes: string | null;
  voided: boolean;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface ReceiptAllocationView {
  salesOrderPaymentId: string;
  salesOrderId: string;
  salesOrderReference: string;
  amount: number;
  voided: boolean;
}

export interface CustomerPaymentReceiptView {
  id: string;
  receiptNumber: string;
  customerId: string;
  customerName: string;
  amount: number;
  unappliedAmount: number;
  currency: string;
  paymentMethod: string;
  reference: string | null;
  receivedAt: string;
  notes: string | null;
  voided: boolean;
  voidedAt: string | null;
  voidReason: string | null;
  allocations: ReceiptAllocationView[];
  /** Set when the entry is a credit note and not a payment. */
  creditNoteOrderId?: string | null;
  refunds?: ReceiptRefundView[];
}

export interface ReceiptRefundView {
  id: string;
  amount: number;
  paymentMethod: string;
  reference: string | null;
  refundedAt: string;
  moneyAccountId: string | null;
  voided: boolean;
  voidReason: string | null;
}

export interface AvailableCustomerCreditItem {
  sourceType: "STORE_CREDIT" | "CUSTOMER_ADVANCE" | string;
  sourceId: string;
  reference: string;
  currency: string;
  remainingAmount: number;
  remainingAmountInCustomerCurrency: number;
  issuedAt: string;
}

export interface CustomerFinancialSummaryView {
  customerId: string;
  customerName: string;
  defaultCurrency: string;
  tenantBaseCurrency: string;
  defaultPaymentTerms: string | null;
  creditLimit: number | null;
  creditHold: boolean;
  creditHoldReason: string | null;
  openReceivableInCustomerCurrency: number;
  overdueReceivableInCustomerCurrency: number;
  openReceivableInBase: number;
  overdueReceivableInBase: number;
  availableStoreCreditInCustomerCurrency: number;
  unappliedReceiptAdvanceInCustomerCurrency: number;
  totalAvailableCreditInCustomerCurrency: number;
  netExposureInCustomerCurrency: number;
  remainingCreditHeadroom: number | null;
  creditLimitExceeded: boolean;
  openOrderCount: number;
  overdueOrderCount: number;
  currentBucket: number;
  days1To30Bucket: number;
  days31To60Bucket: number;
  days61PlusBucket: number;
  availableCredits: AvailableCustomerCreditItem[];
  creditPosition?: CreditPosition;
}

/** The figures of the credit limit check. Unlike the open receivable, they leave out draft orders. */
export interface CreditPosition {
  issuedReceivable: number;
  creditUsed: number;
  /** Null without a credit limit; negative when the customer is above it. */
  availableCredit: number | null;
}

/** Sent with the error code CREDIT_LIMIT_EXCEEDED, in the customer currency except approvalAmount. */
export interface CreditLimitDetails {
  currency: string;
  creditLimit: number;
  creditUsed: number;
  orderBalance: number;
  exceededBy: number;
  approvalAmount: number;
}

export interface CreditApprovalView {
  amount: number;
  approvedByName: string | null;
  approvedAt: string;
  reason: string;
}

export interface CustomerReceivableAgingRow {
  customerId: string;
  customerName: string;
  customerCode: string | null;
  defaultCurrency: string;
  openReceivableInBase: number;
  currentInBase: number;
  days1To30InBase: number;
  days31To60InBase: number;
  days61PlusInBase: number;
  availableCreditInBase: number;
  netExposureInBase: number;
  creditLimitInBase: number | null;
  creditHold: boolean;
  creditLimitExceeded: boolean;
  openOrderCount: number;
  overdueOrderCount: number;
  /** The shared record of walk-in orders, which has no statement and no lump-sum receipts. */
  walkIn?: boolean;
}

export interface ReceivablesOverviewResponse {
  tenantBaseCurrency: string;
  totalOpenReceivableInBase: number;
  totalCurrentInBase: number;
  totalDays1To30InBase: number;
  totalDays31To60InBase: number;
  totalDays61PlusInBase: number;
  totalAvailableCreditInBase: number;
  customersWithBalanceCount: number;
  overdueCustomerCount: number;
  rows: CustomerReceivableAgingRow[];
}

export interface StatementInvoiceLine {
  salesOrderId: string;
  reference: string;
  orderDate: string | null;
  dueDate: string | null;
  daysOverdue: number;
  paymentTerms: string;
  paymentStatus: OrderPaymentStatus | string;
  totalAmount: number;
  paidOrCreditedAmount: number;
  balanceDue: number;
}

export interface CustomerStatementView {
  customerId: string;
  customerName: string;
  customerCode: string | null;
  currency: string;
  asOfDate: string;
  totalInvoicedOpen: number;
  totalPaidOnOpen: number;
  totalOpenReceivable: number;
  currentBucket: number;
  days1To30Bucket: number;
  days31To60Bucket: number;
  days61PlusBucket: number;
  availableStoreCredit: number;
  unappliedAdvances: number;
  totalAvailableCredit: number;
  netBalancePayable: number;
  openInvoices: StatementInvoiceLine[];
  availableCredits: AvailableCustomerCreditItem[];
}

export interface SalesOrderView {
  id: string;
  reference: string;
  customerId: string;
  customerName: string;
  customerReference: string | null;
  description: string | null;
  status: string;
  currency: string;
  tenantBaseCurrency: string;
  grossSubtotal: number;
  lineDiscountTotal: number;
  subtotal: number;
  discountType: OrderDiscountType;
  discountValue: number;
  orderDiscountAmount: number;
  totalDiscountAmount: number;
  totalAmount: number;
  totalAmountInBase: number;
  paymentStatus: OrderPaymentStatus | string;
  paymentTerms: PaymentTerms | string;
  dueDate: string | null;
  overdue: boolean;
  daysOverdue: number;
  paidAmount: number;
  appliedRmaOffsetAmount: number;
  creditsAppliedAmount: number;
  balanceDue: number;
  balanceDueInBase: number;
  orderDate: string | null;
  targetDate: string | null;
  shipmentDate: string | null;
  notes: string | null;
  lines: SalesOrderLineView[];
  shipments: SalesOrderShipmentView[];
  payments: SalesOrderPaymentView[];
  createdAt: string;
  updatedAt: string;
  /** Date of the latest shipment or service delivery. */
  lastDeliveryDate?: string | null;
  creditApproval?: CreditApprovalView | null;
  /** The user who created the order. Empty on orders from before this was recorded. */
  salespersonName?: string | null;
  /** Set only on a walk-in order, which belongs to a shared company record. */
  guestName?: string | null;
  guestPhone?: string | null;
}

export interface ReturnOrderLineView {
  id: string;
  returnOrderId: string;
  stockItemId: string | null;
  partId: string;
  partIpn: string | null;
  partName: string;
  partUnit: string | null;
  salesOrderLineItemId: string | null;
  serialNumber: string | null;
  batchCode: string | null;
  quantity: number;
  unitCreditPrice: number;
  priceOverridden: boolean;
  lineCreditTotal: number;
  receivedLocationId: string | null;
  outcome: string;
  notes: string | null;
  linkedRtv: LinkedRtvLineSummary | null;
}

export interface ReturnOrderView {
  id: string;
  reference: string;
  customerId: string;
  customerName: string;
  salesOrderId: string | null;
  salesOrderReference: string | null;
  replacementSalesOrderId: string | null;
  replacementSalesOrderReference: string | null;
  replacementOrderTotal: number;
  status: string;
  resolutionType: ReturnResolutionType | string;
  currency: string;
  tenantBaseCurrency: string;
  creditSubtotal: number;
  restockingFee: number;
  returnCreditTotal: number;
  netDelta: number;
  collectedTopUpTotal: number;
  refundedOrCreditedTotal: number;
  remainingBalance: number;
  settlementStatus: "SETTLED" | "PARTIALLY_SETTLED" | "UNSETTLED" | string;
  originalSoTotalAmount: number | null;
  originalSoPaidAmount: number | null;
  originalSoBalanceDue: number | null;
  maxInvoiceOffsetAmount: number;
  maxRefundOrCreditAmount: number;
  customerOpenReceivableInBase: number | null;
  description: string | null;
  targetDate: string | null;
  completionDate: string | null;
  notes: string | null;
  lines: ReturnOrderLineView[];
  settlements: ReturnOrderSettlementView[];
  createdAt: string;
  updatedAt: string;
  /** The person on the original walk-in order. */
  guestName?: string | null;
}

export interface TransferOrderLineView {
  id: string;
  transferOrderId: string;
  stockItemId: string;
  partId: string;
  partIpn: string | null;
  partName: string;
  serialNumber: string | null;
  batchCode: string | null;
  quantity: number;
  received: boolean;
  notes: string | null;
}

export interface TransferOrderView {
  id: string;
  reference: string;
  sourceLocationId: string;
  sourceLocationPath: string;
  destinationLocationId: string;
  destinationLocationPath: string;
  status: string;
  description: string | null;
  targetDate: string | null;
  completionDate: string | null;
  notes: string | null;
  lines: TransferOrderLineView[];
  createdAt: string;
  updatedAt: string;
}

export interface ApiTokenView {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revoked: boolean;
  createdAt: string;
}

export interface CreatedApiTokenResponse {
  id: string;
  name: string;
  tokenPrefix: string;
  rawToken: string;
  scopes: string[];
  expiresAt: string | null;
  createdAt: string;
}

export interface ReferenceSequenceView {
  id: string;
  sequenceKey: string;
  prefix: string;
  padding: number;
  nextValue: number;
}

export interface TenantSettingView {
  id: string;
  settingKey: string;
  settingValue: string;
  valueType: "STRING" | "INTEGER" | "BOOLEAN" | "JSON";
}

export interface AuditEventView {
  id: string;
  occurredAt: string;
  actorType: "USER" | "API_TOKEN" | "SYSTEM_JOB" | "PLATFORM_SUPPORT";
  actorId: string | null;
  actorName: string | null;
  supportSessionId: string | null;
  requestId: string | null;
  ip: string | null;
  entityType: string;
  entityId: string | null;
  action: string;
  changes: Record<string, { from: unknown; to: unknown } | unknown>;
  reason: string | null;
}

export interface CursorPage<T> {
  content: T[];
  nextCursor: string | null;
  hasMore: boolean;
  size: number;
}

export interface AuditPropertyDto {
  name: string;
  before: unknown;
  after: unknown;
  changed: boolean;
}

export interface AuditFieldDiffDto {
  field: string;
  before: unknown;
  after: unknown;
}

export interface AuditEntryDto {
  id: string;
  auditSeq: number;
  occurredAt: string;
  category: string;
  entityType: string;
  entityId: string | null;
  instanceId: string | null;
  action: string;
  outcome: "SUCCESS" | "REJECTED" | "FAILED" | string;
  actorType: "USER" | "API_TOKEN" | "SYSTEM_JOB" | "PLATFORM_SUPPORT" | "DEFAULT" | string;
  actorId: string | null;
  actorName: string | null;
  source: string;
  supportSessionId: string | null;
  correlationId: string | null;
  reason: string | null;
  changedFields: string[];
}

export interface AuditEntryDetailDto extends AuditEntryDto {
  properties: AuditPropertyDto[];
  changes: AuditFieldDiffDto[];
  details: Record<string, unknown>;
  requestId: string | null;
  ip: string | null;
  userAgent: string | null;
}

export interface PlatformAuditEntryDto {
  id: string;
  auditSeq: number;
  occurredAt: string;
  actorType: string;
  platformUserId: string | null;
  actorEmail: string | null;
  action: string;
  outcome: "SUCCESS" | "REJECTED" | "FAILED" | string;
  targetType: string | null;
  targetId: string | null;
  targetLabel: string | null;
  reason: string | null;
  changedFields: string[];
}

export interface PlatformAuditEntryDetailDto extends PlatformAuditEntryDto {
  properties: AuditPropertyDto[];
  changes: AuditFieldDiffDto[];
  details: Record<string, unknown>;
  requestId: string | null;
  ip: string | null;
  userAgent: string | null;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface ImportSessionView {
  sessionId: string;
  tenantId: string;
  targetType: string;
  fileName: string;
  detectedColumns: string[];
  totalRows: number;
  sampleRows: Record<string, string>[];
  createdAt: string;
}

export interface RowValidationError {
  rowNumber: number;
  field: string;
  message: string;
}

export interface DryRunReport {
  sessionId: string;
  targetType: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  errors: RowValidationError[];
  previewMappedRows: Record<string, string>[];
}

export interface CommitResult {
  sessionId: string;
  targetType: string;
  committedRows: number;
}

export interface SearchResultItem {
  category: string;
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export interface CategoryView {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  path: string;
  pathString: string;
  depth: number;
  structural: boolean;
  defaultLocationId: string | null;
  icon: string | null;
  directPartCount: number;
  createdAt: string;
  updatedAt: string;
}


export interface ParameterTemplateView {
  id: string;
  name: string;
  units: string | null;
  description: string | null;
  choices: string | null;
  checkbox: boolean;
  defaultCategoryId: string | null;
  defaultCategoryPath: string | null;
  createdAt: string;
}

export interface PartParameterView {
  id: string;
  partId: string;
  templateId: string;
  templateName: string;
  templateUnits: string | null;
  checkbox: boolean;
  valueText: string;
  valueNumeric: number | null;
  updatedAt: string;
}

export type ItemType = "GOODS" | "SERVICE";

export interface PartView {
  id: string;
  ipn: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryPathString: string | null;
  revision: string;
  revisionOfId: string | null;
  variantOfId: string | null;
  unit: string;
  minimumStock: number;
  active: boolean;
  locked: boolean;
  assembly: boolean;
  component: boolean;
  trackable: boolean;
  purchaseable: boolean;
  salable: boolean;
  virtual: boolean;
  metadata: Record<string, unknown>;
  parameters: PartParameterView[];
  createdAt: string;
  updatedAt: string;
  itemType: ItemType;
  serviceDurationMins: number | null;
  serviceBufferMins: number;
}


export interface NoteView {
  id: string;
  entityType: string;
  entityId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
}

export interface AttachmentView {
  id: string;
  entityType: string;
  entityId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  status: "PENDING" | "READY";
  comment: string | null;
  createdAt: string;
}

export interface LocationView {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  path: string;
  pathString: string;
  depth: number;
  locationType: string;
  structural: boolean;
  externalLocation: boolean;
  customBarcode: string | null;
  directItemCount: number;
  createdAt: string;
  updatedAt: string;
}


export type DataReviewType =
  | "CANCELLED_SALES_ORDER"
  | "CANCELLED_PURCHASE_ORDER"
  | "SALES_LINE_PRICE"
  | "PURCHASE_LINE_PRICE"
  | "PURCHASE_EXTRA_PRICE"
  | "CUSTOMER_RETURN_PRICE"
  | "SUPPLIER_RETURN_PRICE"
  | "LOT_ZERO_COST"
  | "LOT_MERGED_COST"
  | "SALES_PAYMENT_STATUS"
  | "PURCHASE_PAYMENT_STATUS";

/** A record saved before the calculation rules changed, which needs a decision by the user. */
export interface DataReviewItemView {
  type: DataReviewType;
  correction: "RESTORE_BALANCE" | "ENTER_PRICE" | "RECALCULATE";
  entityId: string;
  /** The order, return, or stock lot. */
  documentId: string;
  reference: string;
  description?: string | null;
  quantity?: number | null;
  currentPrice?: number | null;
  /** Weighted average cost of a merged lot; null when the cost of a merged part is unknown. */
  suggestedPrice?: number | null;
  amount?: number | null;
  currency?: string | null;
  canResolve: boolean;
}

/** The stock items of one part that have no cost. */
export interface MissingCostPartView {
  partId: string;
  partIpn: string;
  partName: string;
  partUnit: string;
  /** Units that count toward the stock value. */
  unitsInStock: number;
  /** Units already shipped to customers. */
  unitsSold: number;
  stockItemIds: string[];
  costPrice?: number | null;
  sellingPrice?: number | null;
  /** Currency of the catalog prices. */
  priceCurrency: string;
}

/** What a part cost according to its stock and purchases, in the base currency. */
export interface PartCostFiguresView {
  currency: string;
  /** Null when no unit in stock has a known cost. */
  averageCost: number | null;
  unitsWithCost: number;
  /** Units in stock that are missing from the average. */
  unitsWithoutCost: number;
  /** Null when nothing was received on a purchase order. */
  lastPurchase: {
    unitCost: number;
    receivedOn: string;
    /** Null, like the reference, when the user may not see orders. */
    purchaseOrderId: string | null;
    poReference: string | null;
  } | null;
}

export interface EnterMissingCostsResult {
  saved: number;
  /** Stock items that changed after the list was loaded, for example because they now have a cost. */
  skipped: number;
  partPricesSaved: number;
}

export interface StockValuationView {
  currency: string;
  /** Value of owned lots with a known cost. */
  totalValue: number;
  totalUnits: number;
  lotCount: number;
  /** Owned lots that are missing from the value because their cost is unknown. */
  lotsWithoutCost: number;
}

export interface StockSummaryView {
  partId: string;
  inStock: number;
  allocatedToBuilds: number;
  allocatedToSales: number;
  availableStock: number;
  onOrder: number;
  inProduction: number;
}

export interface StockItemView {
  id: string;
  partId: string;
  partIpn: string;
  partName: string;
  partUnit: string;
  partTrackable: boolean;
  locationId: string | null;
  locationName: string | null;
  locationPathString: string | null;
  parentItemId: string | null;
  installedInId: string | null;
  customerId: string | null;
  quantity: number;
  serialNumber: string | null;
  batchCode: string | null;
  status: string;
  expiryDate: string | null;
  purchasePrice: number | null;
  currency: string | null;
  packaging: string | null;
  building: boolean;
  customBarcode: string | null;
  createdAt: string;
  updatedAt: string;
}


export interface StockTrackingView {
  id: string;
  stockItemId: string;
  partId: string;
  trackingType: string;
  quantityDelta: number;
  quantityAfter: number;
  locationId: string | null;
  locationPathString: string | null;
  notes: string | null;
  userId: string | null;
  createdAt: string;
}

export interface PartTestTemplateView {
  id: string;
  partId: string;
  testName: string;
  description: string | null;
  required: boolean;
  requiresValue: boolean;
  requiresAttachment: boolean;
  createdAt: string;
}

export interface StockItemTestResultView {
  id: string;
  stockItemId: string;
  templateId: string | null;
  testName: string;
  passed: boolean;
  value: string | null;
  notes: string | null;
  attachmentId: string | null;
  testedBy: string | null;
  createdAt: string;
}

export interface ScanResolutionResult {
  matchedType: "STOCK_ITEM" | "STOCK_LOCATION" | "PART" | "SUPPLIER_PART";
  entityId: string;
  code: string;
  title: string;
  subtitle: string;
  href: string;
  detail: unknown;
}

export interface ExchangeRateView {
  id: string;
  baseCurrency: string;
  targetCurrency: string;
  rate: number;
  updatedAt: string;
}

export interface CompanyView {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  taxId: string | null;
  defaultCurrency: string;
  supplier: boolean;
  manufacturer: boolean;
  customer: boolean;
  internalCompany: boolean;
  active: boolean;
  defaultPaymentTerms: string | null;
  creditLimit: number | null;
  creditHold: boolean;
  creditHoldReason: string | null;
  createdAt: string;
  updatedAt: string;
  /** System record that holds the orders of people without a registered record. */
  walkIn?: boolean;
}


export interface ContactView {
  id: string;
  companyId: string;
  name: string;
  roleTitle: string | null;
  email: string | null;
  phone: string | null;
  primaryContact: boolean;
}

export interface AddressView {
  id: string;
  companyId: string;
  label: string;
  line1: string;
  line2: string | null;
  city: string | null;
  stateRegion: string | null;
  postalCode: string | null;
  country: string;
  primaryShipping: boolean;
  primaryBilling: boolean;
}

export interface ManufacturerPartView {
  id: string;
  partId: string;
  partIpn: string;
  partName: string;
  manufacturerId: string;
  manufacturerName: string;
  mpn: string;
  description: string | null;
  datasheetUrl: string | null;
  createdAt: string;
}

export interface SupplierPriceBreakView {
  id: string;
  supplierPartId: string;
  minQuantity: number;
  unitPrice: number;
  currency: string;
  tenantBaseCurrency: string;
  convertedPackPriceInBase: number;
  convertedInternalUnitPriceInBase: number;
}

export interface SupplierPartView {
  id: string;
  partId: string;
  partIpn: string;
  partName: string;
  partUnit: string;
  supplierId: string;
  supplierName: string;
  manufacturerPartId: string | null;
  manufacturerMpn: string | null;
  sku: string;
  description: string | null;
  packQuantity: number;
  moq: number;
  multiple: number;
  leadTimeDays: number | null;
  currency: string;
  customBarcode: string | null;
  active: boolean;
  priceBreaks: SupplierPriceBreakView[];
  createdAt: string;
}

export interface IpnAvailabilityView {
  available: boolean;
  validFormat: boolean;
  existingPartId: string | null;
  existingIpn: string | null;
  existingName: string | null;
}

export interface SupplierSkuAvailabilityView {
  available: boolean;
  existingSupplierPartId: string | null;
  existingSku: string | null;
  existingPartId: string | null;
  existingPartIpn: string | null;
  existingPartName: string | null;
}

export interface PurchaseOrderLineView {
  id: string;
  purchaseOrderId: string;
  supplierPartId: string;
  supplierSku: string;
  partId: string;
  partIpn: string;
  partName: string;
  partUnit: string;
  quantity: number;
  received: number;
  remaining: number;
  packQuantity: number;
  internalQuantityTotal: number;
  unitPrice: number;
  discountPercent: number;
  grossLineTotal: number;
  lineDiscountAmount: number;
  netUnitPrice: number;
  effectiveUnitPrice: number;
  effectiveInternalUnitCost: number;
  currency: string;
  lineTotal: number;
  lineTotalInBase: number;
  tenantBaseCurrency: string;
  destinationLocationId: string | null;
  destinationLocationPath: string | null;
  targetDate: string | null;
  reference: string | null;
  notes: string | null;
}

export interface PurchaseOrderExtraLineView {
  id: string;
  purchaseOrderId: string;
  reference: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  currency: string;
  lineTotal: number;
}

export interface PurchaseOrderPaymentView {
  id: string;
  purchaseOrderId: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  sourceRtvSettlementId: string | null;
  sourceRtvReference: string | null;
  reference: string | null;
  paidAt: string;
  notes: string | null;
  voided: boolean;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface AvailableSupplierCreditItem {
  settlementId: string;
  rtvId: string;
  rtvReference: string;
  currency: string;
  remainingAmount: number;
  remainingAmountInSupplierCurrency: number;
  settledAt: string;
}

export interface SupplierFinancialSummaryView {
  supplierId: string;
  supplierName: string;
  defaultCurrency: string;
  tenantBaseCurrency: string;
  defaultPaymentTerms: string | null;
  openPayableInSupplierCurrency: number;
  overduePayableInSupplierCurrency: number;
  openPayableInBase: number;
  overduePayableInBase: number;
  availableCreditNoteInSupplierCurrency: number;
  netPayableInSupplierCurrency: number;
  openOrderCount: number;
  overdueOrderCount: number;
  availableCreditNotes: AvailableSupplierCreditItem[];
}

export interface PurchaseOrderView {
  id: string;
  reference: string;
  description: string | null;
  supplierId: string;
  supplierName: string;
  supplierReference: string | null;
  status: "PENDING" | "PLACED" | "IN_PROGRESS" | "COMPLETE" | "ON_HOLD" | "CANCELLED";
  currency: string;
  tenantBaseCurrency: string;
  grossSubtotal: number;
  lineDiscountTotal: number;
  subtotal: number;
  discountType: OrderDiscountType;
  discountValue: number;
  orderDiscountAmount: number;
  extraLinesTotal: number;
  totalDiscountAmount: number;
  totalAmount: number;
  totalAmountInBase: number;
  paymentStatus: OrderPaymentStatus | string;
  paymentTerms: PaymentTerms | string;
  dueDate: string | null;
  overdue: boolean;
  daysOverdue: number;
  paidAmount: number;
  appliedRtvOffsetAmount: number;
  supplierCreditAppliedAmount: number;
  balanceDue: number;
  balanceDueInBase: number;
  destinationLocationId: string | null;
  destinationLocationPath: string | null;
  issueDate: string | null;
  targetDate: string | null;
  completeDate: string | null;
  notes: string | null;
  lines: PurchaseOrderLineView[];
  extraLines: PurchaseOrderExtraLineView[];
  payments: PurchaseOrderPaymentView[];
  createdAt: string;
  updatedAt: string;
  /** Date of the latest receipt. */
  lastDeliveryDate?: string | null;
  /** Set only on a walk-in order, which belongs to a shared company record. */
  guestName?: string | null;
  guestPhone?: string | null;
}


export interface ReceiveLineResult {
  purchaseOrderId: string;
  orderStatus: string;
  createdStockItems: StockItemView[];
}

export interface BomSubstituteView {
  id: string;
  bomItemId: string;
  partId: string;
  partIpn: string | null;
  partName: string;
}

export interface BomItemView {
  id: string;
  partId: string;
  subPartId: string;
  subPartIpn: string | null;
  subPartName: string;
  subPartUnit: string | null;
  subPartAssembly: boolean;
  subPartTrackable: boolean;
  quantity: number;
  reference: string | null;
  optional: boolean;
  consumable: boolean;
  allowVariants: boolean;
  inherited: boolean;
  notes: string | null;
  substitutes: BomSubstituteView[];
  createdAt: string;
}

export interface BuildAllocationView {
  id: string;
  buildOrderId: string;
  buildLineId: string;
  stockItemId: string;
  serialNumber: string | null;
  batchCode: string | null;
  installIntoId: string | null;
  quantity: number;
  consumed: boolean;
}

export interface BuildLineView {
  id: string;
  buildOrderId: string;
  bomItemId: string | null;
  subPartId: string;
  subPartIpn: string | null;
  subPartName: string;
  subPartUnit: string | null;
  subPartTrackable: boolean;
  quantity: number;
  allocated: number;
  consumed: number;
  reference: string | null;
  allocations: BuildAllocationView[];
}

export interface BuildOrderView {
  id: string;
  reference: string;
  title: string;
  partId: string;
  partIpn: string | null;
  partName: string;
  partUnit: string | null;
  partTrackable: boolean;
  quantity: number;
  completed: number;
  parentBuildId: string | null;
  status: string;
  sourceLocationId: string | null;
  destinationLocationId: string | null;
  destinationLocationPath: string | null;
  targetDate: string | null;
  completionDate: string | null;
  notes: string | null;
  lines: BuildLineView[];
  createdAt: string;
  updatedAt: string;
}



export interface LinkedRtvLineSummary {
  rtvId: string;
  rtvReference: string;
  rtvStatus: string;
  rtvLineId: string;
  quantity: number;
}

export interface ReturnOrderSettlementView {
  id: string;
  returnOrderId: string;
  settlementType: "CUSTOMER_REFUND" | "CUSTOMER_PAYMENT" | "STORE_CREDIT" | "INVOICE_BALANCE_OFFSET" | string;
  amount: number;
  currency: string;
  paymentMethod: string;
  reference: string | null;
  settledAt: string;
  remainingCreditAmount: number | null;
  notes: string | null;
  voided: boolean;
  voidedAt: string | null;
  voidReason: string | null;
}

export type ReturnResolutionType = "REFUND" | "EXCHANGE" | "MIXED" | "STORE_CREDIT";

export interface PurchaseReturnLineView {
  id: string;
  purchaseReturnOrderId: string;
  stockItemId: string;
  partId: string;
  partIpn: string | null;
  partName: string;
  partUnit: string | null;
  serialNumber: string | null;
  batchCode: string | null;
  supplierPartId: string | null;
  purchaseOrderLineItemId: string | null;
  sourceReturnOrderLineId: string | null;
  quantity: number;
  unitDebitPrice: number;
  lineDebitTotal: number;
  expectedReplacementQty: number;
  replacementReceivedQty: number;
  remainingReplacementQty: number;
  reason: string | null;
  notes: string | null;
}

export interface PurchaseReturnSettlementView {
  id: string;
  purchaseReturnOrderId: string;
  settlementType: "SUPPLIER_REFUND" | "SUPPLIER_CREDIT_NOTE" | "PO_BALANCE_OFFSET" | string;
  amount: number;
  currency: string;
  paymentMethod: string;
  reference: string | null;
  settledAt: string;
  remainingCreditAmount: number | null;
  notes: string | null;
  voided: boolean;
  voidedAt: string | null;
  voidReason: string | null;
}

export type PurchaseReturnResolutionType = "REPLACEMENT" | "REFUND" | "CREDIT_NOTE" | "MIXED";

export interface PurchaseReturnOrderView {
  id: string;
  reference: string;
  supplierId: string;
  supplierName: string;
  purchaseOrderId: string | null;
  purchaseOrderReference: string | null;
  status: string;
  resolutionType: PurchaseReturnResolutionType | string;
  currency: string;
  tenantBaseCurrency: string;
  totalReturnValue: number;
  expectedReplacementValue: number;
  expectedFinancialDebitTotal: number;
  settledFinancialTotal: number;
  remainingDebitBalance: number;
  settlementStatus: "SETTLED" | "PARTIALLY_SETTLED" | "UNSETTLED" | string;
  originalPoTotalAmount: number | null;
  originalPoPaidAmount: number | null;
  originalPoBalanceDue: number | null;
  maxPoOffsetAmount: number;
  maxSupplierCreditNoteAmount: number;
  maxSupplierCashRefundAmount: number;
  shippedDate: string | null;
  targetDate: string | null;
  completionDate: string | null;
  trackingNumber: string | null;
  carrier: string | null;
  debitNoteReference: string | null;
  description: string | null;
  notes: string | null;
  lines: PurchaseReturnLineView[];
  settlements: PurchaseReturnSettlementView[];
  createdAt: string;
  updatedAt: string;
  /** The person on the original walk-in order. */
  guestName?: string | null;
}

export interface QuickLocationBalanceView {
  locationId: string;
  locationName: string;
  locationPathString: string;
  quantity: number;
  lotCount: number;
}

export interface QuickPriceBreakView {
  id: string;
  minQuantity: number;
  unitPrice: number;
  internalUnitPrice: number;
  currency: string;
}

export interface QuickSupplierPartSummaryView {
  supplierPartId: string;
  supplierId: string;
  supplierName: string;
  sku: string;
  packQuantity: number;
  moq: number;
  multiple: number;
  leadTimeDays: number | null;
  currency: string;
  resolvedAutoPackPrice: number;
  resolvedAutoInternalUnitPrice: number;
  autoPriceSource: "PRICE_BREAK" | "NO_PRICE_BREAK_DEFAULTS_ZERO" | string;
  matchedMinQuantity: number | null;
  priceBreaks: QuickPriceBreakView[];
}

export interface QuickPurchaseHistoryItemView {
  purchaseOrderId: string;
  poReference: string;
  poStatus: string;
  orderDate: string;
  supplierId: string;
  supplierName: string;
  supplierSku: string;
  sameSupplier: boolean;
  orderedPacks: number;
  packQuantity: number;
  unitPrice: number;
  discountPercent: number;
  netPackPrice: number;
  internalUnitCost: number;
  currency: string;
}

export interface QuickStockLotSummaryView {
  stockItemId: string;
  locationPathString: string | null;
  quantity: number;
  serialNumber: string | null;
  batchCode: string | null;
  status: string;
  expiryDate: string | null;
  purchasePrice: number | null;
  currency: string | null;
  packaging: string | null;
}

export interface PartQuickSummaryView {
  partId: string;
  ipn: string;
  name: string;
  description: string | null;
  categoryPathString: string | null;
  revision: string;
  unit: string;
  minimumStock: number;
  trackable: boolean;
  purchaseable: boolean;
  salable: boolean;
  currency: string;
  catalogCostPrice: number | null;
  catalogSellingPrice: number | null;
  lowStock: boolean;
  stock: StockSummaryView | null;
  topLocations: QuickLocationBalanceView[];
  selectedLot: QuickStockLotSummaryView | null;
  selectedSupplierPart: QuickSupplierPartSummaryView | null;
  otherSupplierParts: QuickSupplierPartSummaryView[];
  recentPurchases: QuickPurchaseHistoryItemView[];
}

export type AppointmentStatus = "SCHEDULED" | "ARRIVED" | "COMPLETED" | "CANCELLED";

export interface AppointmentServiceView {
  id: string;
  partId: string;
  serviceName: string;
  durationMins: number;
  bufferMins: number;
  /** Null means the price is decided at checkout. */
  unitPrice: number | null;
}

export interface AppointmentServiceInput {
  partId: string;
  durationMins?: number;
  bufferMins?: number;
  unitPrice?: number | null;
}

export interface AppointmentView {
  id: string;
  reference: string;
  customerId: string | null;
  customerName: string | null;
  guestName: string | null;
  guestPhone: string | null;
  serviceTitle: string;
  partId: string | null;
  partName: string | null;
  salesOrderId: string | null;
  salesOrderReference: string | null;
  scheduledAt: string;
  durationMins: number;
  assignedLead: string | null;
  location: string | null;
  status: AppointmentStatus;
  arrivedAt: string | null;
  completedAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  services: AppointmentServiceView[];
  /** True when a sales order that is not cancelled is linked. */
  billed: boolean;
}

export interface AppointmentCheckoutResult {
  appointment: AppointmentView;
  order: SalesOrderView;
}

export interface CreateAppointmentRequest {
  customerId?: string | null;
  guestName?: string | null;
  guestPhone?: string | null;
  /** Required only when no services are booked. */
  serviceTitle?: string;
  services?: AppointmentServiceInput[];
  partId?: string | null;
  salesOrderId?: string | null;
  scheduledAt: string;
  durationMins?: number;
  assignedLead?: string | null;
  location?: string | null;
  notes?: string | null;
}

export interface UpdateAppointmentRequest {
  customerId?: string | null;
  clearCustomer?: boolean;
  guestName?: string | null;
  guestPhone?: string | null;
  serviceTitle?: string;
  /** Omit to keep the booked services. A list replaces them. */
  services?: AppointmentServiceInput[];
  partId?: string | null;
  clearPartId?: boolean;
  salesOrderId?: string | null;
  clearSalesOrderId?: boolean;
  scheduledAt?: string;
  durationMins?: number;
  assignedLead?: string | null;
  location?: string | null;
  notes?: string | null;
}

export interface AppointmentCalendarDotsResponse {
  dates: string[];
  monthTotal: number;
}
