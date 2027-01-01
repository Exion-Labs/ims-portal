export const AUDIT_CATEGORY_LABELS: Record<string, string> = {
  IDENTITY_ACCESS: "Identity & Access",
  CATALOG_BOM: "Catalog & BOM",
  PARTNERS_FX: "Partners & FX",
  WAREHOUSE_CONFIG: "Warehouse Config",
  STOCK_VALUE: "Stock Value",
  PURCHASING: "Purchasing",
  FULFILLMENT: "Fulfillment & Sales",
  MANUFACTURING: "Manufacturing",
  COLLABORATION_IO: "Collaboration & I/O",
  FINANCE: "Finance",
};

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  USER: "User",
  USER_ACCESS: "User Access",
  ROLE: "Role",
  API_TOKEN: "API Token",
  ORGANIZATION: "Organization",
  TENANT_SETTING: "Tenant Setting",
  REFERENCE_SEQUENCE: "Reference Sequence",
  SUPPORT_SESSION: "Support Session",
  PART: "Part",
  PART_CATEGORY: "Part Category",
  BOM_ITEM: "BOM Item",
  PARAMETER_TEMPLATE: "Parameter Template",
  PART_PARAMETER: "Part Parameter",
  COMPANY: "Company",
  ADDRESS: "Address",
  CONTACT: "Contact",
  SUPPLIER_PART: "Supplier Part",
  SUPPLIER_PRICE_BREAK: "Price Break",
  MANUFACTURER_PART: "Manufacturer Part",
  CURRENCY: "Currency",
  EXCHANGE_RATE: "Exchange Rate",
  STOCK_LOCATION: "Stock Location",
  STOCK_ITEM: "Stock Item",
  PART_TEST_TEMPLATE: "Test Template",
  PURCHASE_ORDER: "Purchase Order",
  PURCHASE_RETURN_ORDER: "Purchase Return",
  TRANSFER_ORDER: "Transfer Order",
  SALES_ORDER: "Sales Order",
  APPOINTMENT: "Appointment",
  RETURN_ORDER: "Return Order",
  BUILD_ORDER: "Build Order",
  ATTACHMENT: "Attachment",
  NOTE: "Note",
  IMPORT_JOB: "Bulk Import",
  WEBHOOK_DELIVERY: "Webhook Delivery",
  CUSTOMER_PAYMENT_RECEIPT: "Customer Receipt",
  ACCOUNTING_SETTING: "Finance Settings",
  MONEY_ACCOUNT: "Cash or Bank Account",
  MONEY_MOVEMENT: "Cash or Bank Entry",
  EXPENSE: "Expense",
  EXPENSE_CATEGORY: "Expense Category",
  SEASON: "Season",
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  CREATE: "Create",
  EDIT: "Edit",
  DELETE: "Delete",
  LOGIN: "Login",
  LOGOUT: "Logout",
  INVITE_USER: "Invite User",
  ACCEPT_INVITE: "Accept Invite",
  REQUEST_PASSWORD_RESET: "Request Password Reset",
  RESET_PASSWORD: "Reset Password",
  ASSIGN_ROLES: "Assign Roles",
  UPDATE_USER_STATUS: "Update User Status",
  REVOKE_TOKEN: "Revoke Token",
  START_SUPPORT_SESSION: "Start Support Session",
  UPLOAD: "Upload",
  IMPORT_COMMIT: "Import Commit",
  REPLAY: "Replay",
  PLACE: "Place",
  ISSUE: "Issue",
  APPROVE_CREDIT: "Approve Credit Above Limit",
  RECEIVE: "Receive",
  COMPLETE: "Complete",
  CANCEL: "Cancel",
  CLOSE_REMAINING: "Close Remaining",
  RESTORE_BALANCE: "Restore Balance",
  ENTER_MISSING_PRICE: "Enter Missing Price",
  RECALCULATE_PAYMENT_STATUS: "Recalculate Payment Status",
  CONFIRM_AS_IS: "Confirm Without Change",
  ADD_UNITS_COST: "Add Units at a Different Cost",
  MERGE_COST: "Merge Cost",
  CORRECT_COST: "Correct Cost",
  WRITE_DOWN: "Write Down",
  HOLD: "Hold",
  RESUME: "Resume",
  ALLOCATE: "Allocate",
  PICK: "Pick",
  PACK: "Pack",
  SHIP: "Ship",
  DELIVER: "Deliver",
  DELIVER_SERVICES: "Deliver Services",
  UNDO_SERVICE_DELIVERY: "Undo Service Delivery",
  CHECKOUT: "Checkout",
  RECORD_PAYMENT: "Record Payment",
  REFUND_PAYMENT: "Refund Payment",
  VOID_PAYMENT: "Void Payment",
  ALLOCATE_RECEIPT_PAYMENT: "Apply Receipt to Order",
  RECORD_SETTLEMENT: "Record Settlement",
  VOID_SETTLEMENT: "Void Settlement",
  START_BOOKS: "Start Books",
  CLOSE_PERIOD: "Change Closed Date",
  START: "Start",
  CONSUME: "Consume",
  OUTPUT: "Output",
};

export const AUDIT_OUTCOME_LABELS: Record<string, string> = {
  SUCCESS: "Success",
  REJECTED: "Rejected",
  FAILED: "Failed",
};

export const AUDIT_ACTOR_TYPE_LABELS: Record<string, string> = {
  USER: "User",
  API_TOKEN: "API Token",
  SYSTEM_JOB: "System Job",
  PLATFORM_SUPPORT: "Platform Support",
  DEFAULT: "System Default",
};

export const AUDIT_SOURCE_LABELS: Record<string, string> = {
  API: "Web / API",
  BULK_IMPORT: "Bulk Import",
  SYSTEM_JOB: "Background Job",
  SYSTEM: "System",
};

export function formatAuditLabel(map: Record<string, string>, key: string | null | undefined): string {
  if (!key) return "—";
  if (map[key]) return map[key];
  return key
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatPropertyName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
