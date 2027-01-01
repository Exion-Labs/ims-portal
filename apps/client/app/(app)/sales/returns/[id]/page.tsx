"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  apiFetch,
  LocationView,
  PurchaseReturnOrderView,
  ReturnOrderLineView,
  ReturnOrderView,
} from "@ims/api-client";
import {
  AsyncCombobox,
  Button,
  Card,
  Combobox,
  ComboboxOption,
  DetailPageHeader,
  ErrorState,
  FormField,
  FormModal,
  formatMoneyInput,
  Input,
  optionalNonNegativeDecimalSchema,
  PageSkeleton,
  ResponsiveSubTable,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatGrid,
  toast,
  toastApiError,
  validateWithZod,
} from "@ims/ui";
import { RecordLink, useRecordHref } from "@/components/record-link";
import { BackToListLink } from "@/components/back-to-list-link";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { useMoneyAccount } from "@/components/finance/money-account-field";
import { VoidPaymentDialog, type VoidTarget } from "@/components/finance/void-payment-dialog";
import { LastPurchaseCostHint } from "@/components/last-purchase-cost-hint";
import { useRecordTitle } from "@/lib/record-title";
import { WalkInBadge } from "@/components/walk-in-party";
import { customerLabel } from "@/lib/walk-in";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { ReturnCreditNoteDialog } from "@/components/return-credit-note-dialog";
import { StockSummaryPopover } from "@/components/stock-summary-popover";
import {
  fetchCompanyOptions,
  fetchPartOptions,
  fetchSalesOrderOptions,
  fetchStockItemOptions,
  resolveCompanyOption,
  resolvePartOption,
  resolveStockItemOption,
} from "@/lib/async-pickers";
import {
  ArrowRightLeft,
  CheckCircle2,
  CreditCard,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Truck,
} from "lucide-react";

const isMoneySettlement = (type: string) => type === "CUSTOMER_REFUND" || type === "CUSTOMER_PAYMENT";

export default function ReturnOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const recordHref = useRecordHref();
  const rmaId = params.id;
  const { me, hasPermission, hasFeature } = useEntitlements();

  const [rma, setRma] = useState<ReturnOrderView | null>(null);
  useRecordTitle(rma?.reference);
  const [locations, setLocations] = useState<LocationView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPrint, setShowPrint] = useState(false);

  // Add Return Line (Shipped Lot OR Walk-in Counter Part)
  const [showAddLine, setShowAddLine] = useState(false);
  const [lineMode, setLineMode] = useState<"shipped" | "counter">("shipped");
  const [lineStockId, setLineStockId] = useState("");
  const [lineStockPartId, setLineStockPartId] = useState("");
  const [linePartId, setLinePartId] = useState("");
  const [lineSerial, setLineSerial] = useState("");
  const [lineQty, setLineQty] = useState("1");
  const [lineUnitCredit, setLineUnitCredit] = useState("");
  const [lineNotes, setLineNotes] = useState("");

  // Edit Line
  const [editLine, setEditLine] = useState<ReturnOrderLineView | null>(null);
  const [editQty, setEditQty] = useState("");
  const [editUnitCredit, setEditUnitCredit] = useState("");
  const [editNotes, setEditNotes] = useState("");

  // Receive & Disposition
  const [receiveTarget, setReceiveTarget] = useState<ReturnOrderLineView | null>(null);
  const [receiveLocId, setReceiveLocId] = useState("");
  const [receiveOutcome, setReceiveOutcome] = useState("QUARANTINED");
  const [receiveNotes, setReceiveNotes] = useState("");
  const [receiveUnitCost, setReceiveUnitCost] = useState("");
  const [receiveError, setReceiveError] = useState<string | null>(null);

  // Replacement Sales Order Modal
  const [showReplacementModal, setShowReplacementModal] = useState(false);
  const [replacementMode, setReplacementMode] = useState<"create" | "link">("create");
  const [existingReplacementSoId, setExistingReplacementSoId] = useState("");
  const [replacementNotes, setReplacementNotes] = useState("");

  // Settlement Modal
  const [showSettlementModal, setShowSettlementModal] = useState(false);
  const [settlementType, setSettlementType] = useState<
    "CUSTOMER_REFUND" | "STORE_CREDIT" | "CUSTOMER_PAYMENT" | "INVOICE_BALANCE_OFFSET"
  >("CUSTOMER_REFUND");
  const [settlementAmount, setSettlementAmount] = useState("");
  const [settlementMethod, setSettlementMethod] = useState("CASH");
  const [settlementRef, setSettlementRef] = useState("");
  const [settlementNotes, setSettlementNotes] = useState("");
  const settlementAccount = useMoneyAccount(settlementMethod, isMoneySettlement(settlementType));
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);

  // 1-Click Create RTV Modal
  const [rtvSourceLine, setRtvSourceLine] = useState<ReturnOrderLineView | null>(null);
  const [rtvSupplierId, setRtvSupplierId] = useState("");
  const [rtvResolution, setRtvResolution] = useState<"REPLACEMENT" | "REFUND" | "CREDIT_NOTE" | "MIXED">("REPLACEMENT");
  const [rtvDebitPrice, setRtvDebitPrice] = useState("0");
  const [rtvReason, setRtvReason] = useState("");

  const fetchShippedStock = useMemo(() => fetchStockItemOptions({ shippedOnly: true }), []);
  const fetchSalableParts = useMemo(() => fetchPartOptions({ salable: true, itemType: "GOODS" }), []);
  const fetchSuppliers = useMemo(() => fetchCompanyOptions({ supplier: true }), []);
  const fetchCustomerSos = useMemo(
    () => fetchSalesOrderOptions(rma?.customerId),
    [rma?.customerId]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [order, locs] = await Promise.all([
        apiFetch<ReturnOrderView>(`/api/v1/return-orders/${rmaId}`),
        apiFetch<LocationView[]>("/api/v1/stock-locations").catch(() => []),
      ]);
      setRma(order);
      setLocations(locs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load return order");
    } finally {
      setLoading(false);
    }
  }, [rmaId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function runAction(fn: () => Promise<unknown>, successTitle: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(successTitle);
      await loadData();
    } catch (err) {
      toastApiError(err, "Action failed");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <PageSkeleton variant="detail" />;
  if (error || !rma) return <ErrorState message={error ?? "Return order not found"} onRetry={loadData} />;

  const canUpdate = hasPermission("ORDER:UPDATE");
  // Goods sold on an order keep the cost of the original shipment.
  const canEnterReturnCost =
    receiveTarget !== null &&
    !receiveTarget.stockItemId &&
    !receiveTarget.salesOrderLineItemId &&
    hasPermission("STOCK:COST");
  const canCreatePurchasing = hasPermission("ORDER:CREATE") && hasFeature("PURCHASING");
  const remaining = Number(rma.remainingBalance ?? 0);
  const isRefundDue = remaining < 0;
  const isTopUpDue = remaining > 0;

  function openSettlementModal() {
    if (isRefundDue) {
      setSettlementType("CUSTOMER_REFUND");
      setSettlementAmount(Math.abs(remaining).toFixed(2));
      setSettlementMethod("CASH");
    } else if (isTopUpDue) {
      setSettlementType("CUSTOMER_PAYMENT");
      setSettlementAmount(remaining.toFixed(2));
      setSettlementMethod("CASH");
    }
    setSettlementRef("");
    setSettlementNotes("");
    settlementAccount.reset();
    setShowSettlementModal(true);
  }

  return (
    <FeatureGate feature="RETURNS" fallback="not-in-plan">
      <div className="space-y-6">
        <DetailPageHeader
          backLink={<BackToListLink href="/sales/returns">Back to Returns (RMA)</BackToListLink>}
          icon={<RotateCcw className="h-5 w-5 text-primary" />}
          code={rma.reference}
          title={customerLabel(rma)}
          badges={
            <div className="flex items-center gap-2">
              <OrderStatusBadge status={rma.status} />
              <OrderStatusBadge status={rma.settlementStatus} showDot={false} />
              <WalkInBadge order={rma} />
            </div>
          }
          subtitle={
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span>Resolution: <strong>{rma.resolutionType}</strong></span>
              {rma.salesOrderId && (
                <RecordLink href={`/sales/${rma.salesOrderId}`} className="text-primary hover:underline">
                  Orig SO: {rma.salesOrderReference ?? "View"} →
                </RecordLink>
              )}
              {rma.replacementSalesOrderId && (
                <RecordLink href={`/sales/${rma.replacementSalesOrderId}`} className="text-primary hover:underline">
                  Replacement SO: {rma.replacementSalesOrderReference ?? "View"} →
                </RecordLink>
              )}
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setShowPrint(true)}>
                <Printer className="h-3.5 w-3.5" /> Print Credit Note
              </Button>
              {canUpdate && rma.status !== "CANCELLED" && !rma.replacementSalesOrderId && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setReplacementMode("create");
                    setExistingReplacementSoId("");
                    setReplacementNotes("");
                    setShowReplacementModal(true);
                  }}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" /> Replacement Order
                </Button>
              )}
            </div>
          }
        />

        <StatGrid
          columns={4}
          items={[
            { label: "Lines", value: rma.lines.length },
            {
              label: "Return Credit Total",
              value: `${Number(rma.returnCreditTotal).toLocaleString()} ${rma.currency}`,
            },
            {
              label: "Replacement SO Total",
              value: `${Number(rma.replacementOrderTotal).toLocaleString()} ${rma.currency}`,
            },
            {
              label: isRefundDue ? "Refund Due" : isTopUpDue ? "Top-Up Due" : "Remaining Balance",
              value: `${Math.abs(remaining).toLocaleString()} ${rma.currency}`,
              hint: rma.settlementStatus,
            },
          ]}
        />

        {/* Live Net Balance & Settlement Banner */}
        <Card className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold">Commercial Settlement &amp; Exchange Balance</h2>
              <p className="text-xs text-muted-foreground">
                Net Balance = Replacement Order ({Number(rma.replacementOrderTotal).toFixed(2)}) − Return Credit (
                {Number(rma.returnCreditTotal).toFixed(2)})
              </p>
            </div>
            {canUpdate && rma.status !== "CANCELLED" && remaining !== 0 && (
              <Button type="button" size="sm" onClick={openSettlementModal}>
                <CreditCard className="h-3.5 w-3.5" />
                {isRefundDue ? "Record Refund / Store Credit" : "Record Customer Top-Up"}
              </Button>
            )}
          </div>

          <div
            className={`rounded-lg border p-3 text-sm flex flex-wrap items-center justify-between gap-2 ${
              remaining === 0
                ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
                : isRefundDue
                  ? "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
                  : "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200"
            }`}
          >
            <span className="font-medium">
              {remaining === 0
                ? "Settled / Even Exchange — No remaining balance."
                : isRefundDue
                  ? `Refund / Credit Due to Customer: ${Math.abs(remaining).toFixed(2)} ${rma.currency}`
                  : `Top-Up Payment Due from Customer: ${remaining.toFixed(2)} ${rma.currency}`}
            </span>
            <span className="font-mono text-xs">
              Refunded/Credited: {Number(rma.refundedOrCreditedTotal).toFixed(2)} · Top-Up Collected:{" "}
              {Number(rma.collectedTopUpTotal).toFixed(2)} {rma.currency}
            </span>
          </div>

          {isRefundDue &&
            rma.salesOrderId &&
            rma.originalSoBalanceDue != null &&
            Number(rma.originalSoBalanceDue) > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50/80 p-3 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                <div>
                  <strong>Unpaid Original Invoice ({rma.salesOrderReference}):</strong>{" "}
                  Balance due is{" "}
                  <span className="font-mono font-semibold">
                    {Number(rma.originalSoBalanceDue).toFixed(2)} {rma.currency}
                  </span>
                  . Max eligible cash/store credit payout:{" "}
                  <span className="font-mono font-semibold">
                    {Number(rma.maxRefundOrCreditAmount ?? 0).toFixed(2)} {rma.currency}
                  </span>
                  .
                </div>
                {canUpdate && Number(rma.maxInvoiceOffsetAmount ?? 0) > 0 && (
                  <Button
                    type="button"
                    size="xs"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () =>
                          apiFetch(`/api/v1/return-orders/${rmaId}/settlements`, {
                            method: "POST",
                            body: JSON.stringify({
                              settlementType: "INVOICE_BALANCE_OFFSET",
                              amount: Number(rma.maxInvoiceOffsetAmount),
                              paymentMethod: "INVOICE_OFFSET",
                            }),
                          }),
                        "Unpaid invoice balance offset"
                      )
                    }
                  >
                    Offset Unpaid Invoice ({Number(rma.maxInvoiceOffsetAmount).toFixed(2)} {rma.currency})
                  </Button>
                )}
              </div>
            )}

          {isRefundDue &&
            !rma.salesOrderId &&
            rma.customerOpenReceivableInBase != null &&
            Number(rma.customerOpenReceivableInBase) > 0 && (
              <div className="rounded-lg border border-blue-200 bg-blue-50/80 p-3 text-xs text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                <strong>Customer Credit Account Notice:</strong> This customer has{" "}
                <span className="font-mono font-semibold">
                  {rma.tenantBaseCurrency} {Number(rma.customerOpenReceivableInBase).toFixed(2)}
                </span>{" "}
                in open receivables. Consider issuing <strong>Store Credit</strong> instead of a cash refund so it can be applied to open invoices.
              </div>
            )}

          {rma.settlements.length > 0 && (
            <ResponsiveSubTable
              data={rma.settlements}
              getRowKey={(s) => s.id}
              emptyTitle="No settlements recorded."
              columns={[
                {
                  key: "type",
                  header: "Type",
                  cell: (s) => (
                    <span className={`font-medium text-xs ${s.voided ? "line-through text-muted-foreground" : ""}`}>
                      {s.settlementType} {s.voided ? "(VOIDED)" : ""}
                    </span>
                  ),
                },
                {
                  key: "method",
                  header: "Method",
                  cell: (s) => <span className="text-xs text-muted-foreground">{s.paymentMethod}</span>,
                },
                {
                  key: "ref",
                  header: "Reference",
                  cell: (s) => <span className="font-mono text-xs">{s.reference ?? "—"}</span>,
                },
                {
                  key: "date",
                  header: "Settled At",
                  cell: (s) => <span className="text-xs text-muted-foreground">{s.settledAt.slice(0, 10)}</span>,
                },
                {
                  key: "amount",
                  header: "Amount",
                  align: "right",
                  cell: (s) => (
                    <span className={`font-mono font-semibold text-xs ${s.voided ? "line-through text-muted-foreground" : ""}`}>
                      {Number(s.amount).toFixed(2)} {s.currency}
                    </span>
                  ),
                },
                {
                  key: "actions",
                  header: "",
                  align: "right",
                  cell: (s) =>
                    // The credit of an exchange follows the return and the replacement order.
                    canUpdate && !s.voided && rma.status !== "CANCELLED" && s.settlementType !== "REPLACEMENT_ORDER_CREDIT" ? (
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          setVoidTarget({
                            url: `/api/v1/return-orders/${rmaId}/settlements/${s.id}/void`,
                            title: `Settlement of ${s.currency} ${Number(s.amount).toFixed(2)}`,
                            movesMoney: isMoneySettlement(s.settlementType),
                          })
                        }
                      >
                        Void
                      </Button>
                    ) : null,
                },
              ]}
              renderMobileCard={(s) => (
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium">{s.settlementType}</div>
                    <div className="text-muted-foreground">{s.paymentMethod} · {s.settledAt.slice(0, 10)}</div>
                  </div>
                  <span className="font-mono font-semibold">{Number(s.amount).toFixed(2)} {s.currency}</span>
                </div>
              )}
            />
          )}
        </Card>

        {/* Return Line Items */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Return Line Items</h2>
            {canUpdate && rma.status !== "COMPLETE" && rma.status !== "CANCELLED" && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setLineMode("shipped");
                  setLineStockId("");
                  setLinePartId("");
                  setLineSerial("");
                  setLineQty("1");
                  setLineUnitCredit("");
                  setLineNotes("");
                  setShowAddLine(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Add Return Line
              </Button>
            )}
          </div>

          <ResponsiveSubTable
            showRowNumbers
            data={rma.lines}
            getRowKey={(line) => line.id}
            emptyTitle="No return lines yet."
            columns={[
              {
                key: "part",
                header: "Part / Lot",
                cell: (line) => (
                  <div>
                    <RecordLink href={`/parts/${line.partId}`} className="font-medium text-primary hover:underline">
                      {line.partIpn ? `${line.partIpn} · ` : ""}
                      {line.partName}
                    </RecordLink>
                    <div className="font-mono text-xs text-muted-foreground">
                      {line.serialNumber
                        ? `SN: ${line.serialNumber}`
                        : line.batchCode
                          ? `Lot: ${line.batchCode}`
                          : line.stockItemId
                            ? "Tracked Lot"
                            : "Walk-In / Counter Return"}
                    </div>
                  </div>
                ),
              },
              {
                key: "qty",
                header: "Qty",
                align: "right",
                cell: (line) => <span className="font-mono">{line.quantity}</span>,
              },
              {
                key: "unitCredit",
                header: "Unit Credit",
                align: "right",
                cell: (line) => (
                  <span className="font-mono text-xs">
                    {Number(line.unitCreditPrice).toFixed(2)} {rma.currency}
                  </span>
                ),
              },
              {
                key: "lineTotal",
                header: "Line Credit",
                align: "right",
                cell: (line) => (
                  <span className="font-mono font-semibold text-xs">
                    {Number(line.lineCreditTotal).toFixed(2)} {rma.currency}
                  </span>
                ),
              },
              {
                key: "outcome",
                header: "Outcome",
                cell: (line) => (
                  <div className="space-y-1">
                    <OrderStatusBadge status={line.outcome} />
                    {line.linkedRtv && (
                      <div>
                        <RecordLink
                          href={`/purchasing/returns/${line.linkedRtv.rtvId}`}
                          className="font-mono text-[11px] text-primary hover:underline"
                        >
                          RTV: {line.linkedRtv.rtvReference} ({line.linkedRtv.rtvStatus})
                        </RecordLink>
                      </div>
                    )}
                  </div>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                cell: (line) => (
                  <div className="flex items-center justify-end gap-1.5">
                    {canUpdate && line.outcome === "PENDING" && (
                      <>
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() => {
                            setEditLine(line);
                            setEditQty(String(line.quantity));
                            setEditUnitCredit(String(line.unitCreditPrice));
                            setEditNotes(line.notes ?? "");
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() =>
                            runAction(
                              () => apiFetch(`/api/v1/return-orders/${rmaId}/lines/${line.id}`, { method: "DELETE" }),
                              "Return line removed"
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setReceiveTarget(line);
                            setReceiveLocId(locations.find((l) => !l.structural)?.id ?? "");
                            setReceiveOutcome("QUARANTINED");
                            setReceiveNotes("");
                            setReceiveUnitCost("");
                            setReceiveError(null);
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Receive
                        </Button>
                      </>
                    )}
                    {canCreatePurchasing &&
                      !line.linkedRtv &&
                      line.stockItemId &&
                      (line.outcome === "DAMAGED" || line.outcome === "QUARANTINED") && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRtvSourceLine(line);
                            setRtvSupplierId("");
                            setRtvResolution("REPLACEMENT");
                            setRtvDebitPrice(String(line.unitCreditPrice ?? 0));
                            setRtvReason(line.notes ?? `Defective return from ${rma.reference}`);
                          }}
                        >
                          <Truck className="h-3.5 w-3.5" /> Return to Supplier
                        </Button>
                      )}
                  </div>
                ),
              },
            ]}
            renderMobileCard={(line) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <RecordLink href={`/parts/${line.partId}`} className="font-medium text-primary hover:underline">
                      {line.partIpn ? `${line.partIpn} · ` : ""}
                      {line.partName}
                    </RecordLink>
                    <div className="font-mono text-xs text-muted-foreground">
                      {line.serialNumber ? `SN: ${line.serialNumber}` : line.batchCode ? `Lot: ${line.batchCode}` : "Counter Return"}
                    </div>
                  </div>
                  <OrderStatusBadge status={line.outcome} />
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-mono">
                    Qty: {line.quantity} × {Number(line.unitCreditPrice).toFixed(2)} ={" "}
                    <strong className="text-foreground">{Number(line.lineCreditTotal).toFixed(2)} {rma.currency}</strong>
                  </span>
                  {canUpdate && line.outcome === "PENDING" && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setReceiveTarget(line);
                        setReceiveLocId(locations.find((l) => !l.structural)?.id ?? "");
                        setReceiveOutcome("QUARANTINED");
                        setReceiveNotes("");
                        setReceiveUnitCost("");
                        setReceiveError(null);
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Receive
                    </Button>
                  )}
                </div>
              </div>
            )}
          />
        </Card>

        {/* Add Return Line Modal */}
        <FormModal
          open={showAddLine}
          onOpenChange={setShowAddLine}
          title="Add Return Line"
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitDisabled={lineMode === "shipped" ? !lineStockId : !linePartId}
          submitLabel="Add Line"
          onSubmit={(e) => {
            e.preventDefault();
            const qty = Number(lineQty);
            if (!Number.isFinite(qty) || qty <= 0) {
              toast.error("Quantity must be greater than 0");
              return;
            }
            void runAction(async () => {
              await apiFetch(`/api/v1/return-orders/${rmaId}/lines`, {
                method: "POST",
                body: JSON.stringify({
                  stockItemId: lineMode === "shipped" ? lineStockId : null,
                  partId: lineMode === "counter" ? linePartId : null,
                  serialNumber: lineMode === "counter" && lineSerial.trim() ? lineSerial.trim() : null,
                  quantity: qty,
                  unitCreditPrice: lineUnitCredit.trim() !== "" ? Number(lineUnitCredit) : null,
                  notes: lineNotes.trim() || null,
                }),
              });
              setShowAddLine(false);
            }, "Return line added");
          }}
        >
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
            <Button
              type="button"
              size="sm"
              variant={lineMode === "shipped" ? "default" : "ghost"}
              onClick={() => setLineMode("shipped")}
            >
              Shipped Lot
            </Button>
            <Button
              type="button"
              size="sm"
              variant={lineMode === "counter" ? "default" : "ghost"}
              onClick={() => setLineMode("counter")}
            >
              Walk-In / Counter
            </Button>
          </div>

          {lineMode === "shipped" ? (
            <FormField label="Shipped Stock Item" required>
              <div className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1">
                  <AsyncCombobox
                    title="Select Stock Item"
                    value={lineStockId}
                    fetchOptions={fetchShippedStock}
                    resolveSelected={resolveStockItemOption}
                    onValueChange={(val, opt) => {
                      setLineStockId(val);
                      const meta = (opt as ComboboxOption<{ partId?: string }> | undefined)?.meta;
                      setLineStockPartId(meta?.partId ?? "");
                    }}
                    placeholder="Select stock item…"
                    searchPlaceholder="Search part or serial…"
                  />
                </div>
                {lineStockId && lineStockPartId && (
                  <StockSummaryPopover
                    partId={lineStockPartId}
                    stockItemId={lineStockId}
                    context="rma"
                    onApplyPrice={(p) => setLineUnitCredit(formatMoneyInput(p))}
                  />
                )}
              </div>
            </FormField>
          ) : (
            <>
              <FormField label="Part" required>
                <div className="flex items-center gap-1.5">
                  <div className="min-w-0 flex-1">
                    <AsyncCombobox
                      title="Select Part"
                      value={linePartId}
                      fetchOptions={fetchSalableParts}
                      resolveSelected={resolvePartOption}
                      onValueChange={setLinePartId}
                      placeholder="Select part…"
                      searchPlaceholder="Search IPN or name…"
                    />
                  </div>
                  {linePartId && (
                    <StockSummaryPopover
                      partId={linePartId}
                      context="rma"
                      onApplyPrice={(p) => setLineUnitCredit(formatMoneyInput(p))}
                    />
                  )}
                </div>
              </FormField>
              <FormField label="Serial Number (Optional)">
                <Input value={lineSerial} onChange={(e) => setLineSerial(e.target.value)} placeholder="Optional serial #" />
              </FormField>
            </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Quantity" required>
              <Input type="number" step="any" min="0.0001" required value={lineQty} onChange={(e) => setLineQty(e.target.value)} />
            </FormField>
            <FormField label={`Unit Credit (${rma.currency})`} hint="Leave blank to use the sales order price. Required if there is none; enter 0 for no credit.">
              <Input
                type="number"
                step="any"
                min="0"
                value={lineUnitCredit}
                onChange={(e) => setLineUnitCredit(e.target.value)}
                placeholder="Auto from SO"
                className="font-mono"
              />
            </FormField>
          </div>

          <FormField label="Reason / Notes">
            <Input value={lineNotes} onChange={(e) => setLineNotes(e.target.value)} placeholder="Defective, wrong fitment, etc." />
          </FormField>
        </FormModal>

        {/* Edit Line Modal */}
        <FormModal
          open={editLine !== null}
          onOpenChange={(open) => !open && setEditLine(null)}
          title="Edit Return Line"
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitLabel="Save Changes"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editLine) return;
            void runAction(async () => {
              await apiFetch(`/api/v1/return-orders/${rmaId}/lines/${editLine.id}`, {
                method: "PUT",
                body: JSON.stringify({
                  quantity: Number(editQty),
                  unitCreditPrice: editUnitCredit.trim() !== "" ? Number(editUnitCredit) : null,
                  notes: editNotes.trim() || null,
                }),
              });
              setEditLine(null);
            }, "Return line updated");
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Quantity" required>
              <Input type="number" step="any" min="0.0001" required value={editQty} onChange={(e) => setEditQty(e.target.value)} />
            </FormField>
            <FormField label={`Unit Credit (${rma.currency})`} required>
              <Input type="number" step="any" min="0" required value={editUnitCredit} onChange={(e) => setEditUnitCredit(e.target.value)} className="font-mono" />
            </FormField>
          </div>
          <FormField label="Notes">
            <Input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
          </FormField>
        </FormModal>

        {/* Receive & Disposition */}
        <FormModal
          open={receiveTarget !== null}
          onOpenChange={(open) => !open && setReceiveTarget(null)}
          title={`Receive Return · ${receiveTarget?.partName ?? ""}`}
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitDisabled={!receiveLocId}
          submitLabel="Confirm Disposition"
          error={receiveError}
          onSubmit={(e) => {
            e.preventDefault();
            if (!receiveTarget) return;
            const cost = validateWithZod(optionalNonNegativeDecimalSchema("Unit cost"), receiveUnitCost);
            if (!cost.ok) {
              setReceiveError(cost.firstError);
              return;
            }
            setReceiveError(null);
            void runAction(async () => {
              await apiFetch(`/api/v1/return-orders/${rmaId}/lines/${receiveTarget.id}/receive`, {
                method: "POST",
                body: JSON.stringify({
                  quarantineLocationId: receiveLocId || null,
                  outcome: receiveOutcome,
                  notes: receiveNotes.trim() || null,
                  ...(canEnterReturnCost ? { unitCost: cost.data } : {}),
                }),
              });
              setReceiveTarget(null);
            }, "Return received & dispositioned");
          }}
        >
          <FormField label="Disposition Outcome" required>
            <Select value={receiveOutcome} onValueChange={setReceiveOutcome}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="RESTOCK">RESTOCK (Available Stock)</SelectItem>
                <SelectItem value="QUARANTINED">QUARANTINED (Hold for Inspection)</SelectItem>
                <SelectItem value="DAMAGED">DAMAGED</SelectItem>
                <SelectItem value="REJECTED">REJECTED (0 Credit)</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Receiving Location" required>
            <Combobox
              value={receiveLocId}
              onValueChange={setReceiveLocId}
              placeholder="Select bin…"
              searchPlaceholder="Search locations…"
              options={locations.map((l) => ({
                value: l.id,
                label: `${l.pathString} ${l.structural ? "[Structural]" : ""}`,
                disabled: l.structural,
              }))}
            />
          </FormField>
          {canEnterReturnCost && (
            <div className="space-y-1">
              <FormField label="Unit Cost">
                <Input
                  type="number"
                  step="any"
                  min="0"
                  aria-label="Unit Cost"
                  value={receiveUnitCost}
                  onChange={(e) => setReceiveUnitCost(e.target.value)}
                  placeholder="Unknown"
                  className="font-mono"
                />
              </FormField>
              <LastPurchaseCostHint partId={receiveTarget.partId} />
            </div>
          )}
          <FormField label="Inspection Notes">
            <Input value={receiveNotes} onChange={(e) => setReceiveNotes(e.target.value)} />
          </FormField>
        </FormModal>

        {/* Create / Link Replacement Sales Order */}
        <FormModal
          open={showReplacementModal}
          onOpenChange={setShowReplacementModal}
          title="Replacement Sales Order"
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitDisabled={replacementMode === "link" && !existingReplacementSoId}
          submitLabel={replacementMode === "create" ? "Create Replacement SO" : "Link Replacement SO"}
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              const updated = await apiFetch<ReturnOrderView>(`/api/v1/return-orders/${rmaId}/replacement-order`, {
                method: "POST",
                body: JSON.stringify({
                  existingSalesOrderId: replacementMode === "link" ? existingReplacementSoId : null,
                  notes: replacementNotes.trim() || null,
                }),
              });
              setShowReplacementModal(false);
              if (replacementMode === "create" && updated.replacementSalesOrderId) {
                router.push(recordHref(`/sales/${updated.replacementSalesOrderId}`));
              }
            }, "Replacement order linked");
          }}
        >
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
            <Button
              type="button"
              size="sm"
              variant={replacementMode === "create" ? "default" : "ghost"}
              onClick={() => setReplacementMode("create")}
            >
              Create New SO
            </Button>
            <Button
              type="button"
              size="sm"
              variant={replacementMode === "link" ? "default" : "ghost"}
              onClick={() => setReplacementMode("link")}
            >
              Link Existing SO
            </Button>
          </div>
          {replacementMode === "link" ? (
            <FormField label="Customer Sales Order" required>
              <AsyncCombobox
                title="Select Sales Order"
                value={existingReplacementSoId}
                fetchOptions={fetchCustomerSos}
                onValueChange={setExistingReplacementSoId}
                placeholder="Select sales order…"
                searchPlaceholder="Search SO reference…"
              />
            </FormField>
          ) : (
            <FormField label="Notes">
              <Input
                value={replacementNotes}
                onChange={(e) => setReplacementNotes(e.target.value)}
                placeholder="Replacement exchange items for customer"
              />
            </FormField>
          )}
        </FormModal>

        <VoidPaymentDialog target={voidTarget} onClose={() => setVoidTarget(null)} onVoided={loadData} />

        {/* Record Settlement Modal */}
        <FormModal
          open={showSettlementModal}
          onOpenChange={setShowSettlementModal}
          title={isRefundDue ? "Record Refund / Store Credit" : "Record Customer Top-Up"}
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitLabel="Record Settlement"
          submitDisabled={settlementAccount.missing}
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiFetch(`/api/v1/return-orders/${rmaId}/settlements`, {
                method: "POST",
                body: JSON.stringify({
                  settlementType,
                  amount: Number(settlementAmount),
                  paymentMethod: settlementMethod,
                  reference: settlementRef.trim() || null,
                  notes: settlementNotes.trim() || null,
                  ...settlementAccount.body,
                }),
              });
              setShowSettlementModal(false);
            }, "Settlement recorded");
          }}
        >
          {isRefundDue && (
            <FormField label="Settlement Type" required>
              <Select
                value={settlementType}
                onValueChange={(v) => {
                  const next = v as "CUSTOMER_REFUND" | "STORE_CREDIT" | "INVOICE_BALANCE_OFFSET";
                  setSettlementType(next);
                  if (next === "CUSTOMER_REFUND") setSettlementMethod("CASH");
                  if (next === "STORE_CREDIT") setSettlementMethod("STORE_CREDIT");
                  if (next === "INVOICE_BALANCE_OFFSET") {
                    setSettlementMethod("INVOICE_OFFSET");
                    if (rma.maxInvoiceOffsetAmount > 0) {
                      setSettlementAmount(Number(rma.maxInvoiceOffsetAmount).toFixed(2));
                    }
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {rma.salesOrderId && Number(rma.maxInvoiceOffsetAmount ?? 0) > 0 && (
                    <SelectItem value="INVOICE_BALANCE_OFFSET">
                      Offset Unpaid Invoice ({rma.salesOrderReference})
                    </SelectItem>
                  )}
                  <SelectItem value="CUSTOMER_REFUND">Cash / Bank Refund to Customer</SelectItem>
                  {!rma.guestName && <SelectItem value="STORE_CREDIT">Issue Store Credit</SelectItem>}
                </SelectContent>
              </Select>
            </FormField>
          )}
          <div className="grid grid-cols-2 gap-3">
            <FormField label={`Amount (${rma.currency})`} required>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={settlementAmount}
                onChange={(e) => setSettlementAmount(e.target.value)}
                className="font-mono"
              />
            </FormField>
            <FormField label="Payment Method" required>
              <Select value={settlementMethod} onValueChange={setSettlementMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CASH">Cash</SelectItem>
                  <SelectItem value="CARD">Card</SelectItem>
                  <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                  <SelectItem value="CHECK">Check</SelectItem>
                  {!rma.guestName && <SelectItem value="STORE_CREDIT">Store Credit</SelectItem>}
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
          {settlementAccount.field}
          <FormField label="Reference / Receipt #">
            <Input value={settlementRef} onChange={(e) => setSettlementRef(e.target.value)} />
          </FormField>
          <FormField label="Notes">
            <Input value={settlementNotes} onChange={(e) => setSettlementNotes(e.target.value)} />
          </FormField>
        </FormModal>

        {/* 1-Click Create Supplier RTV Modal */}
        <FormModal
          open={rtvSourceLine !== null}
          onOpenChange={(open) => !open && setRtvSourceLine(null)}
          title={`Return to Supplier · ${rtvSourceLine?.partName ?? ""}`}
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitDisabled={!rtvSupplierId}
          submitLabel="Create Supplier Return (RTV)"
          onSubmit={(e) => {
            e.preventDefault();
            if (!rtvSourceLine || !rtvSourceLine.stockItemId) return;
            void runAction(async () => {
              const created = await apiFetch<PurchaseReturnOrderView>("/api/v1/purchase-return-orders", {
                method: "POST",
                body: JSON.stringify({
                  supplierId: rtvSupplierId,
                  resolutionType: rtvResolution,
                  currency: rma.currency,
                  description: `Warranty/defective return from ${rma.reference}`,
                  lines: [
                    {
                      stockItemId: rtvSourceLine.stockItemId,
                      quantity: rtvSourceLine.quantity,
                      unitDebitPrice: Number(rtvDebitPrice) || 0,
                      sourceReturnOrderLineId: rtvSourceLine.id,
                      reason: rtvReason.trim() || null,
                    },
                  ],
                }),
              });
              setRtvSourceLine(null);
              router.push(recordHref(`/purchasing/returns/${created.id}`));
            }, "Supplier return (RTV) created");
          }}
        >
          <FormField label="Supplier" required>
            <AsyncCombobox
              title="Select Supplier"
              value={rtvSupplierId}
              fetchOptions={fetchSuppliers}
              resolveSelected={resolveCompanyOption}
              onValueChange={setRtvSupplierId}
              placeholder="Select supplier…"
              searchPlaceholder="Search suppliers…"
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Resolution">
              <Select value={rtvResolution} onValueChange={(v) => setRtvResolution(v as "REPLACEMENT" | "REFUND" | "CREDIT_NOTE" | "MIXED")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="REPLACEMENT">Supplier Replacement</SelectItem>
                  <SelectItem value="REFUND">Supplier Refund</SelectItem>
                  <SelectItem value="CREDIT_NOTE">Credit Note</SelectItem>
                  <SelectItem value="MIXED">Mixed</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label={`Unit Debit (${rma.currency})`}>
              <Input
                type="number"
                step="any"
                min="0"
                value={rtvDebitPrice}
                onChange={(e) => setRtvDebitPrice(e.target.value)}
                className="font-mono"
              />
            </FormField>
          </div>
          <FormField label="Return Reason">
            <Input value={rtvReason} onChange={(e) => setRtvReason(e.target.value)} />
          </FormField>
        </FormModal>

        <ReturnCreditNoteDialog
          open={showPrint}
          onOpenChange={setShowPrint}
          rma={rma}
          sellerName={me?.tenantName ?? "IMS"}
        />
      </div>
    </FeatureGate>
  );
}
