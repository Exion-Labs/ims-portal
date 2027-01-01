"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  apiFetch,
  CreditLimitDetails,
  CustomerFinancialSummaryView,
  OrderDiscountType,
  PaymentTerms,
  SalesOrderLineView,
  SalesOrderShipmentView,
  SalesOrderPaymentView,
  SalesOrderView,
} from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  AsyncCombobox,
  Button,
  Card,
  Combobox,
  ComboboxOption,
  ConfirmDialog,
  DetailPageHeader,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ErrorState,
  FormField,
  FormModal,
  formatMoney,
  formatMoneyInput,
  Input,
  Label,
  PageSkeleton,
  ResponsiveSubTable,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatGrid,
  StatusBadge,
  Textarea,
  toast,
  toastApiError,
} from "@ims/ui";
import { RecordLink } from "@/components/record-link";
import { BackToListLink } from "@/components/back-to-list-link";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { useRecordTitle } from "@/lib/record-title";
import { useOrderAction } from "@/lib/use-order-action";
import { getTodayLocalISO } from "@/components/appointments/appointment-helpers";
import { OrderDiscountFields } from "@/components/order-discount-fields";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { CreditNoteDialog } from "@/components/finance/credit-note-dialog";
import { useMoneyAccount } from "@/components/finance/money-account-field";
import { VoidPaymentDialog, type VoidTarget } from "@/components/finance/void-payment-dialog";
import { buildPaymentHistoryColumns } from "@/components/payment-history-columns";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { CreditLimitDialog, creditLimitDetails } from "@/components/credit-limit-dialog";
import { PaymentTermsFields } from "@/components/payment-terms-fields";
import { formatDate } from "@/lib/finance";
import { dueDateForTerms, dueLabel, termsLabel } from "@/lib/payment-terms";
import { WalkInBadge } from "@/components/walk-in-party";
import { customerLabel } from "@/lib/walk-in";
import { SalesInvoiceDialog } from "@/components/sales-invoice-dialog";
import { StockAllocateDialog } from "@/components/stock-allocate-dialog";
import { StockSummaryPopover } from "@/components/stock-summary-popover";
import { getSalesOrderStatusLabel } from "@/lib/vertical-labels";
import { movesMoney } from "@/lib/finance";
import { fetchPartOptions, PartOptionMeta, resolvePartOption } from "@/lib/async-pickers";
import { CheckCircle2, CreditCard, Package, Pencil, Percent, Plus, Printer, Send, Trash2, Truck, Wallet, XCircle } from "lucide-react";

function isLineUntouched(line: { allocated: number; shipped: number }) {
  return Number(line.allocated) === 0 && Number(line.shipped) === 0;
}

export default function SalesOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const soId = params.id;
  const { me, hasPermission, hasFeature } = useEntitlements();

  const [so, setSo] = useState<SalesOrderView | null>(null);
  useRecordTitle(so?.reference);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add line
  const [showAddLine, setShowAddLine] = useState(false);
  const [linePartId, setLinePartId] = useState("");
  const [lineQty, setLineQty] = useState("1");
  const [linePrice, setLinePrice] = useState("");
  const [lineDiscountPct, setLineDiscountPct] = useState("0");

  // Edit / Delete / Deallocate line
  const [editLine, setEditLine] = useState<SalesOrderLineView | null>(null);
  const [editLineQty, setEditLineQty] = useState("1");
  const [editLinePrice, setEditLinePrice] = useState("");
  const [editLineDiscountPct, setEditLineDiscountPct] = useState("0");
  const [deleteLineTarget, setDeleteLineTarget] = useState<SalesOrderLineView | null>(null);
  const [deallocLine, setDeallocLine] = useState<SalesOrderLineView | null>(null);

  // Order-level discount modal
  const [showOrderDiscountModal, setShowOrderDiscountModal] = useState(false);
  const [orderDiscountType, setOrderDiscountType] = useState<OrderDiscountType>("PERCENT");
  const [orderDiscountValue, setOrderDiscountValue] = useState("0");

  // Shipment create / complete modals
  const [showCreateShipment, setShowCreateShipment] = useState(false);
  const [shipmentForm, setShipmentForm] = useState({ carrier: "", trackingNumber: "", notes: "" });
  const [completeShipmentTarget, setCompleteShipmentTarget] = useState<SalesOrderShipmentView | null>(null);
  const [completeForm, setCompleteForm] = useState({
    trackingNumber: "",
    invoiceNumber: "",
    shipmentDate: getTodayLocalISO(),
  });
  const [showInvoiceDialog, setShowInvoiceDialog] = useState(false);

  // Allocate stock
  const [allocLine, setAllocLine] = useState<SalesOrderLineView | null>(null);
  const [allocStockId, setAllocStockId] = useState("");
  const [allocShipmentId, setAllocShipmentId] = useState("");
  const [allocQty, setAllocQty] = useState("1");
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [undoServicesOpen, setUndoServicesOpen] = useState(false);
  const [undoServicesReason, setUndoServicesReason] = useState("");

  // Story 3: Payments, Credit Summary & Payment Terms
  const [customerSummary, setCustomerSummary] = useState<CustomerFinancialSummaryView | null>(null);
  const [showRecordPayment, setShowRecordPayment] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("BANK_TRANSFER");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const payAccount = useMoneyAccount(payMethod);
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);
  const [creditNoteOpen, setCreditNoteOpen] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [termsValue, setTermsValue] = useState<PaymentTerms>("DUE_ON_RECEIPT");
  const [termsDueDate, setTermsDueDate] = useState("");

  const fetchSalableParts = useMemo(() => fetchPartOptions({ salable: true }), []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const order = await apiFetch<SalesOrderView>(`/api/v1/sales-orders/${soId}`);
      setSo(order);
      // The summary of the shared walk-in record would mix unrelated guests.
      if (order.customerId && !order.guestName) {
        apiFetch<CustomerFinancialSummaryView>(`/api/v1/sales-orders/customer-summary/${order.customerId}`)
          .then(setCustomerSummary)
          .catch(() => setCustomerSummary(null));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sales order");
    } finally {
      setLoading(false);
    }
  }, [soId]);

  // An action stopped by the credit limit, kept so that it can continue after an approval.
  const [creditBlock, setCreditBlock] = useState<{ details: CreditLimitDetails; retry: () => Promise<void> } | null>(null);

  const { busy, setBusy, actionError, runAction } = useOrderAction(loadData, "Action failed", (err, retry) => {
    const details = creditLimitDetails(err);
    if (details) setCreditBlock({ details, retry });
    return details !== null;
  });

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openAllocate(line: SalesOrderLineView) {
    setAllocLine(line);
    setAllocStockId("");
    setAllocShipmentId(so?.shipments.find((s) => !s.shipped)?.id ?? "");
    const rem = Math.max(1, Number(line.quantity) - Number(line.shipped) - Number(line.allocated));
    setAllocQty(String(rem));
  }

  function openRecordPayment(amount: number) {
    setPayAmount(amount.toFixed(2));
    setPayMethod(so?.guestName ? "CASH" : "BANK_TRANSFER");
    setPayRef("");
    setPayNotes("");
    payAccount.reset();
    setShowRecordPayment(true);
  }

  if (loading) return <PageSkeleton variant="detail" />;
  if (error || !so) return <ErrorState message={error ?? "Sales order not found"} onRetry={loadData} />;

  const canUpdate = hasPermission("ORDER:UPDATE");
  const isWalkIn = Boolean(so.guestName);
  const paymentRequired = isWalkIn && Number(so.balanceDue ?? 0) > 0;
  const paymentRequiredTitle = paymentRequired ? "Record the full payment first" : undefined;
  const availableCredit = customerSummary?.creditPosition?.availableCredit;
  const overLimit = availableCredit != null && Number(availableCredit) < 0;
  const isOpen = so.status === "PENDING" || so.status === "IN_PROGRESS";
  const canEditOrderDiscount = canUpdate && isOpen && so.lines.every((l) => Number(l.shipped) === 0);
  const orderTotal = Number(so.totalAmount ?? 0);
  const serviceLines = so.lines.filter((l) => l.itemType === "SERVICE");
  const hasGoods = so.lines.some((l) => l.itemType !== "SERVICE");
  const servicesOutstanding = serviceLines.some((l) => Number(l.shipped) < Number(l.quantity));
  // Goods shipped or services delivered can no longer be cancelled, only closed at that quantity.
  const partlyFulfilled = so.lines.some((l) => Number(l.shipped) > 0);
  const canUndoServices =
    hasPermission("ADMIN:UPDATE") &&
    (so.status === "IN_PROGRESS" || so.status === "SHIPPED") &&
    serviceLines.some((l) => Number(l.shipped) > 0);
  const canIssueCreditNote = hasFeature("ACCOUNTING") && hasPermission("FINANCE:ADMIN");
  const showShipments = hasGoods || serviceLines.length === 0 || so.shipments.length > 0;

  return (
    <FeatureGate feature="SALES" fallback="not-in-plan">
      <div className="space-y-6">
        <DetailPageHeader
          backLink={<BackToListLink href="/sales">Back to Sales Orders</BackToListLink>}
          icon={<Package className="h-5 w-5 text-primary" />}
          code={so.reference}
          title={customerLabel(so)}
          badges={
            <div className="flex flex-wrap items-center gap-2">
              <OrderStatusBadge
                status={so.status}
                label={getSalesOrderStatusLabel(so.status, me?.businessVertical)}
              />
              <PaymentStatusBadge
                paymentStatus={so.paymentStatus}
                overdue={so.overdue}
                daysOverdue={so.daysOverdue}
              />
              <WalkInBadge order={so} />
            </div>
          }
          subtitle={
            [
              so.guestPhone && `Phone: ${so.guestPhone}`,
              so.customerReference && `Customer PO Ref: ${so.customerReference}`,
            ]
              .filter(Boolean)
              .join(" · ") || undefined
          }
          actions={
            <div className="flex flex-wrap gap-2 print:hidden">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowInvoiceDialog(true)}>
                <Printer className="h-4 w-4" /> Print Bill / Invoice
              </Button>
              {canUpdate && isOpen && (
                <>
                  {so.status === "PENDING" && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy || so.lines.length === 0}
                      title={so.lines.length === 0 ? "Add at least one line item before issuing" : undefined}
                      onClick={() =>
                        void runAction(
                          () => apiFetch(`/api/v1/sales-orders/${soId}/issue`, { method: "POST" }),
                          `Sales order ${so.reference} issued`
                        )
                      }
                    >
                      <Send className="h-4 w-4" /> Issue Order
                    </Button>
                  )}
                  {so.status === "IN_PROGRESS" && servicesOutstanding && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy || paymentRequired}
                      title={paymentRequiredTitle}
                      onClick={() =>
                        void runAction(
                          () => apiFetch(`/api/v1/sales-orders/${soId}/deliver-services`, { method: "POST" }),
                          "Services marked as delivered"
                        )
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" /> Mark Services Delivered
                    </Button>
                  )}
                  {so.status === "IN_PROGRESS" && hasGoods && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        setShipmentForm({ carrier: "", trackingNumber: "", notes: "" });
                        setShowCreateShipment(true);
                      }}
                    >
                      <Truck className="h-4 w-4" /> New Shipment
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="destructive-outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => setConfirmCancelOpen(true)}
                  >
                    <XCircle className="h-4 w-4" /> {partlyFulfilled ? "Close Remaining" : "Cancel"}
                  </Button>
                </>
              )}
              {canUndoServices && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setUndoServicesReason("");
                    setUndoServicesOpen(true);
                  }}
                >
                  Undo Service Delivery
                </Button>
              )}
            </div>
          }
        />

        {actionError && (
          <Alert variant="destructive">
            <AlertDescription>{actionError}</AlertDescription>
          </Alert>
        )}

        {paymentRequired && isOpen && (
          <Alert>
            <AlertDescription className="text-xs">
              <strong>Walk-in order:</strong> Record the full payment before you complete a shipment or mark services as
              delivered. The remaining balance is {so.currency} {formatMoney(so.balanceDue ?? 0)}.
            </AlertDescription>
          </Alert>
        )}

        {customerSummary && (customerSummary.creditHold || overLimit || customerSummary.overdueOrderCount > 0) && (
          <Alert variant={customerSummary.creditHold ? "destructive" : "default"}>
            <AlertDescription className="text-xs">
              {customerSummary.creditHold ? (
                <>
                  <strong>Customer on Credit Hold:</strong>{" "}
                  {customerSummary.creditHoldReason || "Clear hold or collect full payment before issuing or shipping."}
                </>
              ) : (
                <>
                  <strong>Credit Notice:</strong>{" "}
                  {[
                    overLimit &&
                      `The customer is ${customerSummary.defaultCurrency} ${formatMoney(-Number(availableCredit))} above the credit limit of ${formatMoney(customerSummary.creditLimit ?? 0)}`,
                    customerSummary.overdueOrderCount > 0 && `${customerSummary.overdueOrderCount} overdue invoice(s)`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </>
              )}
            </AlertDescription>
          </Alert>
        )}

        {canUpdate &&
          so.status !== "CANCELLED" &&
          Number(so.balanceDue ?? 0) > 0 &&
          customerSummary &&
          Number(customerSummary.totalAvailableCreditInCustomerCurrency ?? 0) > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0" />
                <span>
                  Customer has{" "}
                  <strong className="font-mono">
                    {customerSummary.defaultCurrency}{" "}
                    {Number(customerSummary.totalAvailableCreditInCustomerCurrency).toFixed(2)}
                  </strong>{" "}
                  in available Store Credit / Unapplied Advances.
                </span>
              </div>
              <Button
                type="button"
                size="xs"
                disabled={busy}
                onClick={() => {
                  const creditApply = Math.min(
                    Number(so.balanceDue ?? 0),
                    Number(customerSummary.totalAvailableCreditInCustomerCurrency ?? 0)
                  );
                  void runAction(
                    () =>
                      apiFetch(`/api/v1/sales-orders/${soId}/payments`, {
                        method: "POST",
                        body: JSON.stringify({
                          amount: Math.round(creditApply * 10000) / 10000,
                          paymentMethod: "AUTO_CREDIT",
                        }),
                      }),
                    "Customer credit applied"
                  );
                }}
              >
                Apply Customer Credit
              </Button>
            </div>
          )}

        <StatGrid
          columns={4}
          items={[
            { label: "Order Total", value: `${formatMoney(orderTotal)} ${so.currency}`, mono: true, hint: `${so.lines.length} line(s)` },
            {
              label: "Paid / Offset",
              value: `${formatMoney(Number(so.paidAmount ?? 0) + Number(so.appliedRmaOffsetAmount ?? 0))} ${so.currency}`,
              mono: true,
            },
            {
              label: "Balance Due",
              value: `${formatMoney(so.balanceDue ?? 0)} ${so.currency}`,
              mono: true,
            },
            {
              label: "Payment Terms",
              value: termsLabel(so.paymentTerms),
              hint: dueLabel(so) ? `Due ${dueLabel(so)}` : undefined,
            },
          ]}
        />

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Order Line Items</h2>
            {canUpdate && isOpen && (
              <Button type="button" size="sm" onClick={() => setShowAddLine(true)}>
                <Plus className="h-3.5 w-3.5" /> Add Line
              </Button>
            )}
          </div>

          <ResponsiveSubTable
            showRowNumbers
            data={so.lines}
            getRowKey={(line) => line.id}
            emptyTitle="No line items yet."
            columns={[
              {
                key: "part",
                header: "Part",
                cell: (line) => (
                  <div className="flex items-center gap-1">
                    <RecordLink href={`/parts/${line.partId}`} className="font-medium text-primary hover:underline">
                      {line.partIpn ? `${line.partIpn} · ` : ""}
                      {line.partName}
                    </RecordLink>
                    {line.itemType === "SERVICE" ? (
                      <StatusBadge label="Service" tone="warning" showDot={false} />
                    ) : (
                      <StockSummaryPopover partId={line.partId} quantity={line.quantity} context="so" />
                    )}
                  </div>
                ),
              },
              {
                key: "ordered",
                header: "Ordered",
                align: "right",
                cell: (line) => <span className="font-mono">{line.quantity}</span>,
              },
              {
                key: "allocated",
                header: "Allocated",
                align: "right",
                cell: (line) => (
                  <span className="font-mono">{line.itemType === "SERVICE" ? "—" : line.allocated}</span>
                ),
              },
              {
                key: "shipped",
                header: serviceLines.length > 0 ? "Shipped / Delivered" : "Shipped",
                align: "right",
                cell: (line) => <span className="font-mono">{line.shipped}</span>,
              },
              {
                key: "unitPrice",
                header: "Selling Price",
                align: "right",
                cell: (line) => (
                  <div className="font-mono">
                    {line.salePrice != null ? (
                      line.discountPercent > 0 ? (
                        <>
                          <div className="text-[11px] text-muted-foreground line-through">
                            {formatMoney(line.salePrice)} {line.salePriceCurrency ?? so.currency}
                          </div>
                          <div>
                            {formatMoney(line.netSalePrice ?? line.salePrice)} {so.currency}
                          </div>
                        </>
                      ) : (
                        <span>
                          {formatMoney(line.salePrice)} {line.salePriceCurrency ?? so.currency}
                        </span>
                      )
                    ) : (
                      "—"
                    )}
                  </div>
                ),
              },
              {
                key: "discount",
                header: "Disc %",
                align: "right",
                cell: (line) => (
                  <span className="font-mono text-xs text-muted-foreground">
                    {line.discountPercent > 0 ? `${Number(line.discountPercent)}%` : "—"}
                  </span>
                ),
              },
              {
                key: "total",
                header: "Line Total",
                align: "right",
                cell: (line) => (
                  <span className="font-mono font-semibold">
                    {line.salePrice != null
                      ? `${formatMoney(line.lineTotal)} ${so.currency}`
                      : "—"}
                  </span>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                cell: (line) =>
                  canUpdate && isOpen ? (
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {so.status === "IN_PROGRESS" &&
                        line.itemType !== "SERVICE" &&
                        Number(line.allocated) + Number(line.shipped) < Number(line.quantity) && (
                          <Button type="button" variant="outline" size="xs" onClick={() => openAllocate(line)}>
                            Allocate
                          </Button>
                        )}
                      {Number(line.allocated) > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => setDeallocLine(line)}
                          className="border-[var(--border-warning)] bg-[var(--status-warning-bg)]/40 text-[var(--status-warning-fg)] hover:bg-[var(--status-warning-bg)]"
                        >
                          Deallocate
                        </Button>
                      )}
                      {(isLineUntouched(line) || line.salePrice == null) && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            onClick={() => {
                              setEditLine(line);
                              setEditLineQty(String(line.quantity));
                              setEditLinePrice(formatMoneyInput(line.salePrice));
                              setEditLineDiscountPct(String(line.discountPercent ?? 0));
                            }}
                            title="Edit line"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          {isLineUntouched(line) && (
                            <Button
                              type="button"
                              variant="destructive-outline"
                              size="icon-sm"
                              onClick={() => setDeleteLineTarget(line)}
                              title="Delete line"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  ) : null,
              },
            ]}
            renderMobileCard={(line) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <RecordLink href={`/parts/${line.partId}`} className="font-medium text-primary hover:underline">
                    {line.partIpn ? `${line.partIpn} · ` : ""}
                    {line.partName}
                  </RecordLink>
                  <span className="shrink-0 font-mono text-xs font-semibold">
                    {line.salePrice != null
                      ? `${formatMoney(line.lineTotal)} ${so.currency}`
                      : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono text-xs text-muted-foreground">
                  <span>Ord: {line.quantity}</span>
                  {line.itemType !== "SERVICE" && <span>Alloc: {line.allocated}</span>}
                  <span>
                    {line.itemType === "SERVICE" ? "Delivered" : "Shipped"}: {line.shipped}
                  </span>
                </div>
                {canUpdate && isOpen && (
                  <div className="flex flex-wrap gap-2">
                    {so.status === "IN_PROGRESS" &&
                      line.itemType !== "SERVICE" &&
                      Number(line.allocated) + Number(line.shipped) < Number(line.quantity) && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onClick={() => openAllocate(line)}
                        >
                          Allocate Stock
                        </Button>
                      )}
                    {Number(line.allocated) > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="flex-1 border-[var(--border-warning)] bg-[var(--status-warning-bg)]/40 text-[var(--status-warning-fg)]"
                        onClick={() => setDeallocLine(line)}
                      >
                        Deallocate ({line.allocated})
                      </Button>
                    )}
                    {(isLineUntouched(line) || line.salePrice == null) && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditLine(line);
                            setEditLineQty(String(line.quantity));
                            setEditLinePrice(formatMoneyInput(line.salePrice));
                            setEditLineDiscountPct(String(line.discountPercent ?? 0));
                          }}
                          aria-label="Edit line"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        {isLineUntouched(line) && (
                          <Button
                            type="button"
                            variant="destructive-outline"
                            size="sm"
                            onClick={() => setDeleteLineTarget(line)}
                            aria-label="Delete line"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          />

          <div className="flex flex-col items-end gap-2 border-t border-border pt-4 text-[13px]">
            <div className="w-full max-w-xs space-y-1.5">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="font-mono">{formatMoney(so.subtotal ?? 0)} {so.currency}</span>
              </div>
              {so.lineDiscountTotal > 0 && (
                <div className="flex justify-between text-[var(--status-success-fg)]">
                  <span>Line Discounts Included</span>
                  <span className="font-mono">-{formatMoney(so.lineDiscountTotal)} {so.currency}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  Order Discount
                  {so.discountType === "PERCENT" && so.discountValue > 0 ? ` (${Number(so.discountValue)}%)` : ""}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[var(--status-success-fg)]">
                    {so.orderDiscountAmount > 0
                      ? `-${formatMoney(so.orderDiscountAmount)} ${so.currency}`
                      : "—"}
                  </span>
                  {canEditOrderDiscount && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setOrderDiscountType(so.discountType === "NONE" ? "PERCENT" : so.discountType);
                        setOrderDiscountValue(so.discountType === "NONE" ? "0" : String(so.discountValue));
                        setShowOrderDiscountModal(true);
                      }}
                    >
                      <Percent className="h-3 w-3" />
                      <span>Edit</span>
                    </Button>
                  )}
                </div>
              </div>
              <div className="flex justify-between border-t border-border pt-1.5 text-[15px] font-semibold">
                <span>Grand Total</span>
                <span className="font-mono">{formatMoney(orderTotal)} {so.currency}</span>
              </div>
            </div>
          </div>
        </Card>

        {showShipments && (
        <Card className="overflow-hidden p-0">
          <div className="border-b px-5 py-4">
            <h2 className="text-base font-semibold">Shipments</h2>
          </div>
          <div className="divide-y">
            {so.shipments.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">No shipments created yet.</div>
            ) : (
              so.shipments.map((shp) => {
                const packedItems = so.lines.flatMap((line) =>
                  line.allocations
                    .filter((a) => a.shipmentId === shp.id)
                    .map((alloc) => ({
                      allocId: alloc.id,
                      partId: line.partId,
                      partIpn: line.partIpn,
                      partName: line.partName,
                      partUnit: line.partUnit,
                      quantity: alloc.quantity,
                      serialNumber: alloc.serialNumber,
                      batchCode: alloc.batchCode,
                    }))
                );
                return (
                  <div key={shp.id} className="space-y-2.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-mono text-sm font-semibold">{shp.reference}</div>
                        <div className="text-xs text-muted-foreground">
                          {shp.carrier ? `Carrier: ${shp.carrier}` : "No carrier"}
                          {shp.trackingNumber ? ` · Tracking: ${shp.trackingNumber}` : ""}
                          {shp.invoiceNumber ? ` · Invoice: ${shp.invoiceNumber}` : ""}
                          {shp.shipmentDate ? ` · Shipped: ${shp.shipmentDate}` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge label={shp.shipped ? "SHIPPED" : "PENDING"} tone={shp.shipped ? "success" : "neutral"} />
                        {canUpdate && !shp.shipped && isOpen && (
                          <Button
                            type="button"
                            variant="success"
                            size="xs"
                            disabled={busy || packedItems.length === 0 || paymentRequired}
                            title={
                              packedItems.length === 0
                                ? "Allocate at least one item to this shipment first"
                                : paymentRequiredTitle
                            }
                            onClick={() => {
                              setCompleteForm({
                                trackingNumber: shp.trackingNumber ?? "",
                                invoiceNumber: shp.invoiceNumber ?? "",
                                shipmentDate: shp.shipmentDate ?? getTodayLocalISO(),
                              });
                              setCompleteShipmentTarget(shp);
                            }}
                            className="print:hidden"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Complete Shipment
                          </Button>
                        )}
                      </div>
                    </div>
                    {packedItems.length === 0 ? (
                      <div className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                        No items allocated to this shipment yet.
                      </div>
                    ) : (
                      <div className="divide-y rounded-md border bg-muted/20 text-xs">
                        {packedItems.map((item) => (
                          <div key={item.allocId} className="flex items-center justify-between gap-2 px-3 py-1.5">
                            <div className="min-w-0 truncate">
                              <RecordLink href={`/parts/${item.partId}`} className="font-medium text-primary hover:underline">
                                {item.partIpn ? `${item.partIpn} · ` : ""}
                                {item.partName}
                              </RecordLink>
                              {(item.serialNumber || item.batchCode) && (
                                <span className="ml-2 font-mono text-muted-foreground">
                                  {item.serialNumber ? `SN: ${item.serialNumber}` : `Lot: ${item.batchCode}`}
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 font-mono font-semibold">
                              {item.quantity} {item.partUnit ?? "pcs"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Card>
        )}

        <FormModal
          open={undoServicesOpen}
          onOpenChange={setUndoServicesOpen}
          title={`Undo Service Delivery · ${so.reference}`}
          error={null}
          busy={busy}
          submitDisabled={!undoServicesReason.trim()}
          submitLabel="Undo Delivery"
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(
              () =>
                apiFetch(`/api/v1/sales-orders/${soId}/undo-service-delivery`, {
                  method: "POST",
                  body: JSON.stringify({ reason: undoServicesReason.trim() }),
                }),
              "Service delivery undone"
            ).then(() => setUndoServicesOpen(false));
          }}
        >
          <p className="text-xs text-muted-foreground">
            All services on this order return to outstanding and the order reopens. Payments and
            shipped goods are not changed. Your reason is recorded in the audit log.
          </p>
          <FormField label="Reason" required>
            <Textarea
              rows={3}
              maxLength={500}
              value={undoServicesReason}
              onChange={(e) => setUndoServicesReason(e.target.value)}
            />
          </FormField>
        </FormModal>

        {/* Payments & Credits Card */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Payments &amp; Credits</h2>
              <p className="text-xs text-muted-foreground">
                <strong>{termsLabel(so.paymentTerms)}</strong>
                {dueLabel(so) && ` · Due ${dueLabel(so)}`}
                {so.lastDeliveryDate && ` · Latest delivery ${formatDate(so.lastDeliveryDate)}`}
                {canUpdate && so.status !== "CANCELLED" && !isWalkIn && (
                  <button
                    type="button"
                    className="ml-2 text-primary underline"
                    onClick={() => {
                      setTermsValue((so.paymentTerms as PaymentTerms) || "DUE_ON_RECEIPT");
                      setTermsDueDate(so.dueDate ?? "");
                      setShowTermsModal(true);
                    }}
                  >
                    Edit Terms
                  </button>
                )}
              </p>
              {so.creditApproval && (
                <p className="text-xs text-muted-foreground">
                  Credit above the limit approved up to {formatMoney(so.creditApproval.amount)} {so.currency}
                  {so.creditApproval.approvedByName ? ` by ${so.creditApproval.approvedByName}` : ""}:{" "}
                  {so.creditApproval.reason}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canIssueCreditNote && partlyFulfilled && so.status !== "CANCELLED" && (
                <Button type="button" size="sm" variant="outline" onClick={() => setCreditNoteOpen(true)}>
                  Issue Credit Note
                </Button>
              )}
              {canUpdate && so.status !== "CANCELLED" && Number(so.balanceDue ?? 0) > 0 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    openRecordPayment(Number(so.balanceDue ?? 0));
                  }}
                >
                  <CreditCard className="h-3.5 w-3.5" /> Record Payment
                </Button>
              )}
            </div>
          </div>

          <ResponsiveSubTable
            data={so.payments ?? []}
            getRowKey={(p) => p.id}
            emptyTitle="No payments recorded yet."
            columns={buildPaymentHistoryColumns<SalesOrderPaymentView>({
              refHeader: "Reference / Source",
              getReference: (p) => p.receiptNumber || p.sourceRmaReference || p.reference || "—",
              renderActions: (p) =>
                (p.paymentMethod === "CREDIT_NOTE" ? canIssueCreditNote : canUpdate) && !p.voided ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      setVoidTarget(
                        p.paymentMethod === "CREDIT_NOTE"
                          ? {
                              url: `/api/v1/sales-orders/credit-notes/${p.customerReceiptId}/void`,
                              title: `Credit Note ${p.receiptNumber ?? ""}`.trim(),
                              movesMoney: false,
                            }
                          : {
                              url: `/api/v1/sales-orders/${soId}/payments/${p.id}/void`,
                              title: `Payment of ${p.currency} ${Number(p.amount).toFixed(2)}`,
                              // The money of a receipt stays with the business as customer credit.
                              movesMoney: movesMoney(p.paymentMethod) && !p.customerReceiptId && !p.sourceRmaSettlementId,
                            }
                      )
                    }
                  >
                    Void
                  </Button>
                ) : null,
            })}
            renderMobileCard={(p) => (
              <div className="flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium">
                    {p.paymentMethod} {p.voided ? "(VOIDED)" : ""}
                  </div>
                  <div className="text-muted-foreground">{p.paidAt.slice(0, 10)}</div>
                </div>
                <span className="font-mono font-semibold">{Number(p.amount).toFixed(2)} {p.currency}</span>
              </div>
            )}
          />
        </Card>

        <VoidPaymentDialog target={voidTarget} onClose={() => setVoidTarget(null)} onVoided={loadData} />
        {creditNoteOpen && <CreditNoteDialog order={so} onClose={() => setCreditNoteOpen(false)} onIssued={loadData} />}

        {/* Dialog: Edit Sales Order Line */}
        <FormModal
          open={editLine !== null}
          onOpenChange={(open) => !open && setEditLine(null)}
          title={`Edit Line · ${editLine?.partIpn ?? editLine?.partName ?? ""}`}
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitLabel="Save Changes"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editLine) return;
            void runAction(async () => {
              await apiFetch(`/api/v1/sales-orders/${soId}/lines/${editLine.id}`, {
                method: "PUT",
                body: JSON.stringify({
                  quantity: Number(editLineQty),
                  salePrice: editLinePrice !== "" ? Number(editLinePrice) : null,
                  discountPercent: editLineDiscountPct !== "" ? Number(editLineDiscountPct) : 0,
                }),
              });
              setEditLine(null);
            }, "Line item updated");
          }}
        >
          {editLine && (
            <>
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
                <span className="font-medium text-foreground">
                  {editLine.partIpn ? `${editLine.partIpn} · ` : ""}{editLine.partName}
                </span>
                <StockSummaryPopover
                  partId={editLine.partId}
                  quantity={editLineQty}
                  context="so"
                  triggerVariant="pill"
                  onApplyPrice={(p) => setEditLinePrice(formatMoneyInput(p))}
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <FormField label="Quantity" required>
                  <Input
                    type="number"
                    step="any"
                    min={Math.max(0.0001, Number(editLine.allocated) + Number(editLine.shipped))}
                    required
                    value={editLineQty}
                    onChange={(e) => setEditLineQty(e.target.value)}
                  />
                </FormField>
                <FormField label={`Selling Price (${so.currency})`}>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    value={editLinePrice}
                    onChange={(e) => setEditLinePrice(e.target.value)}
                  />
                </FormField>
                <FormField label="Disc %">
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    value={editLineDiscountPct}
                    onChange={(e) => setEditLineDiscountPct(e.target.value)}
                  />
                </FormField>
              </div>
              {(Number(editLine.allocated) > 0 || Number(editLine.shipped) > 0) && (
                <p className="text-xs text-muted-foreground">
                  Minimum quantity is {Number(editLine.allocated) + Number(editLine.shipped)} (already allocated/shipped).
                </p>
              )}
            </>
          )}
        </FormModal>

        {/* Confirm Delete Line */}
        <ConfirmDialog
          open={deleteLineTarget !== null}
          onOpenChange={(open) => !open && setDeleteLineTarget(null)}
          title="Delete order line?"
          description={
            <>
              Remove{" "}
              <strong className="text-foreground">
                {deleteLineTarget?.partIpn ?? deleteLineTarget?.partName}
              </strong>{" "}
              from {so.reference}?
            </>
          }
          confirmLabel="Delete"
          onConfirm={() => {
            const target = deleteLineTarget;
            setDeleteLineTarget(null);
            if (target) {
              void runAction(
                () =>
                  apiFetch(`/api/v1/sales-orders/${soId}/lines/${target.id}`, {
                    method: "DELETE",
                  }),
                "Line item deleted"
              );
            }
          }}
        />

        {/* Dialog: Deallocate Stock */}
        <Dialog open={deallocLine !== null} onOpenChange={(open) => !open && setDeallocLine(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Deallocate Stock · {deallocLine?.partIpn ?? deallocLine?.partName}</DialogTitle>
            </DialogHeader>
            {deallocLine && (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Release reserved stock back to available inventory. Once all allocations are removed, you can edit or delete this line.
                </p>
                <div className="divide-y rounded-lg border">
                  {deallocLine.allocations
                    .filter((a) => !a.shipped)
                    .map((alloc) => (
                      <div key={alloc.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                        <div className="min-w-0">
                          <div className="font-mono font-semibold">Qty: {alloc.quantity}</div>
                          <div className="truncate text-xs text-muted-foreground">
                            {alloc.serialNumber
                              ? `SN: ${alloc.serialNumber}`
                              : alloc.batchCode
                                ? `Lot: ${alloc.batchCode}`
                                : `Stock ID: ${alloc.stockItemId.slice(0, 8)}`}
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          className="border-destructive/40 text-destructive hover:bg-destructive/10"
                          onClick={() =>
                            void runAction(async () => {
                              await apiFetch(`/api/v1/sales-orders/${soId}/allocations/${alloc.id}`, {
                                method: "DELETE",
                              });
                              setDeallocLine(null);
                            }, "Stock deallocated")
                          }
                        >
                          Deallocate
                        </Button>
                      </div>
                    ))}
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDeallocLine(null)}>
                    Close
                  </Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Dialog: Create Shipment */}
        <Dialog open={showCreateShipment} onOpenChange={setShowCreateShipment}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>New Shipment</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiFetch(`/api/v1/sales-orders/${soId}/shipments`, {
                    method: "POST",
                    body: JSON.stringify({
                      carrier: shipmentForm.carrier.trim() || null,
                      trackingNumber: shipmentForm.trackingNumber.trim() || null,
                      notes: shipmentForm.notes.trim() || null,
                    }),
                  });
                  setShowCreateShipment(false);
                }, "Shipment created");
              }}
              className="space-y-4"
            >
              <div className="space-y-1">
                <Label>Carrier (Optional)</Label>
                <Input
                  value={shipmentForm.carrier}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, carrier: e.target.value })}
                  placeholder="e.g. DHL, PickMe, Own Van"
                />
              </div>
              <div className="space-y-1">
                <Label>Tracking Number (Optional)</Label>
                <Input
                  value={shipmentForm.trackingNumber}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, trackingNumber: e.target.value })}
                  placeholder="TRK-12345"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label>Notes (Optional)</Label>
                <Input
                  value={shipmentForm.notes}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, notes: e.target.value })}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setShowCreateShipment(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  Create Shipment
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Dialog: Complete Shipment */}
        <Dialog
          open={completeShipmentTarget !== null}
          onOpenChange={(open) => !open && setCompleteShipmentTarget(null)}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Complete Shipment · {completeShipmentTarget?.reference}</DialogTitle>
            </DialogHeader>
            {completeShipmentTarget && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiFetch(
                      `/api/v1/sales-orders/${soId}/shipments/${completeShipmentTarget.id}/complete`,
                      {
                        method: "POST",
                        body: JSON.stringify({
                          trackingNumber: completeForm.trackingNumber.trim() || null,
                          invoiceNumber: completeForm.invoiceNumber.trim() || null,
                          shipmentDate: completeForm.shipmentDate || null,
                        }),
                      }
                    );
                    setCompleteShipmentTarget(null);
                  }, `Shipment ${completeShipmentTarget.reference} completed`);
                }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <Label>Tracking Number</Label>
                  <Input
                    value={completeForm.trackingNumber}
                    onChange={(e) => setCompleteForm({ ...completeForm, trackingNumber: e.target.value })}
                    placeholder="TRK-12345"
                    className="font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Invoice Number</Label>
                    <Input
                      value={completeForm.invoiceNumber}
                      onChange={(e) => setCompleteForm({ ...completeForm, invoiceNumber: e.target.value })}
                      placeholder="INV-0001"
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Shipment Date</Label>
                    <Input
                      type="date"
                      max={getTodayLocalISO()}
                      value={completeForm.shipmentDate}
                      onChange={(e) => setCompleteForm({ ...completeForm, shipmentDate: e.target.value })}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCompleteShipmentTarget(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={busy}>
                    Complete &amp; Ship
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>

        <Dialog open={showAddLine} onOpenChange={setShowAddLine}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Add Sales Order Line</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiFetch(`/api/v1/sales-orders/${soId}/lines`, {
                    method: "POST",
                    body: JSON.stringify({
                      partId: linePartId,
                      quantity: Number(lineQty),
                      salePrice: linePrice ? Number(linePrice) : null,
                      discountPercent: lineDiscountPct ? Number(lineDiscountPct) : 0,
                    }),
                  });
                  setLineDiscountPct("0");
                  setShowAddLine(false);
                }, "Line item added");
              }}
              className="space-y-4"
            >
              <div className="space-y-1">
                <Label>Salable Part *</Label>
                <div className="flex items-center gap-1.5">
                  <div className="min-w-0 flex-1">
                    <AsyncCombobox
                      title="Select Salable Part"
                      value={linePartId}
                      fetchOptions={fetchSalableParts}
                      resolveSelected={resolvePartOption}
                      onValueChange={(val, opt) => {
                        setLinePartId(val);
                        const meta = (opt as ComboboxOption<PartOptionMeta> | undefined)?.meta;
                        if (meta?.sellingPrice != null) {
                          setLinePrice(String(meta.sellingPrice));
                        } else if (val) {
                          apiFetch<{ metadata?: Record<string, unknown> }>(`/api/v1/parts/${val}`)
                            .then((p) => {
                              const rawPrice = p?.metadata?.sellingPrice;
                              if (
                                (typeof rawPrice === "number" && Number.isFinite(rawPrice)) ||
                                (typeof rawPrice === "string" && rawPrice.trim() !== "" && Number.isFinite(Number(rawPrice)))
                              ) {
                                setLinePrice(String(rawPrice));
                              }
                            })
                            .catch(() => {});
                        }
                      }}
                      placeholder="Select part…"
                      searchPlaceholder="Search salable parts…"
                    />
                  </div>
                  {linePartId && (
                    <StockSummaryPopover
                      partId={linePartId}
                      quantity={lineQty}
                      context="so"
                      onApplyPrice={(p) => setLinePrice(formatMoneyInput(p))}
                    />
                  )}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label>Quantity *</Label>
                  <Input
                    type="number"
                    step="any"
                    min="0.0001"
                    required
                    value={lineQty}
                    onChange={(e) => setLineQty(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Selling Price</Label>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    value={linePrice}
                    onChange={(e) => setLinePrice(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Disc %</Label>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    value={lineDiscountPct}
                    onChange={(e) => setLineDiscountPct(e.target.value)}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setShowAddLine(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy || !linePartId}>
                  {busy ? "Adding…" : "Add Line"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        <StockAllocateDialog
          open={Boolean(allocLine)}
          onOpenChange={(open) => !open && setAllocLine(null)}
          title={`Allocate Stock: ${allocLine?.partName ?? ""}`}
          partId={allocLine?.partId}
          stockItemId={allocStockId}
          onStockItemChange={setAllocStockId}
          quantity={allocQty}
          onQuantityChange={setAllocQty}
          maxQuantity={
            allocLine
              ? Math.max(0.0001, Number(allocLine.quantity) - Number(allocLine.shipped) - Number(allocLine.allocated))
              : undefined
          }
          helperText={
            allocLine
              ? `Remaining to allocate: ${Math.max(0, Number(allocLine.quantity) - Number(allocLine.shipped) - Number(allocLine.allocated))}`
              : undefined
          }
          error={actionError}
          busy={busy}
          extraFields={
            <FormField label="Shipment">
              <Select
                value={allocShipmentId || "__auto__"}
                onValueChange={(val) =>
                  setAllocShipmentId(val === "__auto__" ? "" : val)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Auto-create new shipment" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__auto__">Auto-create new shipment</SelectItem>
                  {so.shipments
                    .filter((s) => !s.shipped)
                    .map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.reference}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </FormField>
          }
          onSubmit={(e) => {
            e.preventDefault();
            if (!allocLine || !allocStockId) return;
            void runAction(async () => {
              let targetShipmentId = allocShipmentId;
              if (!targetShipmentId) {
                const createdShipment = await apiFetch<{ id: string }>(
                  `/api/v1/sales-orders/${soId}/shipments`,
                  {
                    method: "POST",
                    body: JSON.stringify({}),
                  }
                );
                targetShipmentId = createdShipment.id;
                setAllocShipmentId(targetShipmentId);
              }
              await apiFetch(`/api/v1/sales-orders/${soId}/allocate`, {
                method: "POST",
                body: JSON.stringify({
                  lineItemId: allocLine.id,
                  shipmentId: targetShipmentId,
                  stockItemId: allocStockId,
                  quantity: Number(allocQty),
                }),
              });
              setAllocLine(null);
            }, "Stock allocated");
          }}
        />

        <ConfirmDialog
          open={confirmCancelOpen}
          onOpenChange={setConfirmCancelOpen}
          title={partlyFulfilled ? `Close remaining quantity on ${so.reference}?` : `Cancel sales order ${so.reference}?`}
          description={
            partlyFulfilled
              ? "The order will end at the quantity already shipped or delivered. The customer still owes the balance for it. Use a customer return if goods come back."
              : "This will cancel the sales order and release allocated stock."
          }
          cancelLabel="Keep Order"
          confirmLabel={partlyFulfilled ? "Close Remaining" : "Cancel Order"}
          onConfirm={() => {
            setConfirmCancelOpen(false);
            void runAction(
              () => apiFetch(`/api/v1/sales-orders/${soId}/${partlyFulfilled ? "close-remaining" : "cancel"}`, { method: "POST" }),
              partlyFulfilled ? `Remaining quantity closed on ${so.reference}` : `Sales order ${so.reference} cancelled`,
              "info"
            );
          }}
        />
        <SalesInvoiceDialog
          open={showInvoiceDialog}
          onOpenChange={setShowInvoiceDialog}
          order={so}
          sellerName={me?.tenantName ?? "IMS Store"}
          businessVertical={me?.businessVertical}
          shop={me}
        />

        {/* Dialog: Order-Level Discount */}
        <FormModal
          open={showOrderDiscountModal}
          onOpenChange={setShowOrderDiscountModal}
          title={`Order Discount · ${so.reference}`}
          maxWidthClass="sm:max-w-sm"
          busy={busy}
          submitLabel={busy ? "Saving…" : "Apply Discount"}
          onSubmit={(e) => {
            e.preventDefault();
            const val = orderDiscountType === "NONE" ? 0 : Number(orderDiscountValue || 0);
            void runAction(async () => {
              await apiFetch(`/api/v1/sales-orders/${soId}/discount`, {
                method: "PATCH",
                body: JSON.stringify({
                  discountType: orderDiscountType,
                  discountValue: val,
                }),
              });
              setShowOrderDiscountModal(false);
            }, "Order discount updated");
          }}
        >
          <OrderDiscountFields
            discountType={orderDiscountType}
            discountValue={orderDiscountValue}
            currency={so.currency}
            typeLabel="Discount Type"
            percentValueLabel="Percent (%)"
            fixedValueLabel={`Amount (${so.currency})`}
            resetValueOnNone="0"
            onChange={({ discountType, discountValue }) => {
              setOrderDiscountType(discountType);
              setOrderDiscountValue(discountValue);
            }}
          />
        </FormModal>

        <FormModal
          open={showRecordPayment}
          onOpenChange={setShowRecordPayment}
          title="Record Order Payment"
          busy={busy}
          submitLabel="Record Payment"
          submitDisabled={payAccount.missing}
          onSubmit={(e) => {
            e.preventDefault();
            setShowRecordPayment(false);
            void runAction(
              () =>
                apiFetch(`/api/v1/sales-orders/${soId}/payments`, {
                  method: "POST",
                  body: JSON.stringify({
                    amount: Number(payAmount),
                    paymentMethod: payMethod,
                    reference: payRef.trim() || null,
                    notes: payNotes.trim() || null,
                    ...payAccount.body,
                  }),
                }),
              "Payment recorded"
            );
          }}
        >
          <FormField label="Amount" required>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              max={Number(so.balanceDue ?? 0)}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              required
            />
          </FormField>
          <FormField label="Payment Method" required>
            <Select value={payMethod} onValueChange={setPayMethod}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BANK_TRANSFER">Bank Transfer / Wire</SelectItem>
                <SelectItem value="CASH">Cash</SelectItem>
                <SelectItem value="CARD">Card</SelectItem>
                <SelectItem value="CHECK">Check</SelectItem>
                {!isWalkIn && (
                  <>
                    <SelectItem value="AUTO_CREDIT">Auto Customer Credit (FIFO)</SelectItem>
                    <SelectItem value="STORE_CREDIT">RMA Store Credit</SelectItem>
                    <SelectItem value="CUSTOMER_ADVANCE">Customer Advance (RCPT)</SelectItem>
                  </>
                )}
                <SelectItem value="OTHER">Other</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          {payAccount.field}
          <FormField label="Reference">
            <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Check / Wire ref" />
          </FormField>
          <FormField label="Notes">
            <Input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
          </FormField>
        </FormModal>

        <FormModal
          open={showTermsModal}
          onOpenChange={setShowTermsModal}
          title="Update Payment Terms"
          busy={busy}
          submitLabel="Save Terms"
          submitDisabled={termsValue === "CUSTOM" && !termsDueDate}
          onSubmit={(e) => {
            e.preventDefault();
            setShowTermsModal(false);
            void runAction(
              () =>
                apiFetch(`/api/v1/sales-orders/${soId}/payment-terms`, {
                  method: "PATCH",
                  body: JSON.stringify({
                    paymentTerms: termsValue,
                    dueDate: dueDateForTerms(termsValue, termsDueDate),
                  }),
                }),
              "Payment terms updated"
            );
          }}
        >
          <PaymentTermsFields
            side="sale"
            terms={termsValue}
            dueDate={termsDueDate}
            lastDeliveryDate={so.lastDeliveryDate}
            customer={customerSummary}
            onTermsChange={setTermsValue}
            onDueDateChange={setTermsDueDate}
          />
        </FormModal>

        <CreditLimitDialog
          details={creditBlock?.details ?? null}
          customerName={customerLabel(so)}
          canApprove={hasPermission("ORDER:CREDIT_APPROVE")}
          busy={busy}
          onClose={() => setCreditBlock(null)}
          onPayment={() => {
            const shortfall = Number(creditBlock?.details.exceededBy ?? 0);
            setCreditBlock(null);
            setCompleteShipmentTarget(null);
            setShowAddLine(false);
            setEditLine(null);
            setShowOrderDiscountModal(false);
            openRecordPayment(Math.min(shortfall, Number(so.balanceDue ?? 0)));
          }}
          onApprove={(reason) => {
            if (!creditBlock) return;
            const { details, retry } = creditBlock;
            setCreditBlock(null);
            setBusy(true);
            apiFetch(`/api/v1/sales-orders/${soId}/credit-approval`, {
              method: "POST",
              body: JSON.stringify({ reason, amount: details.approvalAmount }),
            })
              .then(retry)
              .catch((err) => {
                setBusy(false);
                toastApiError(err, "Failed to approve the credit");
              });
          }}
        />
      </div>
    </FeatureGate>
  );
}
