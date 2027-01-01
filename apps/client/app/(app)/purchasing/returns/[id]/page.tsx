"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  apiFetch,
  LocationView,
  PurchaseReturnLineView,
  PurchaseReturnOrderView,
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
} from "@ims/ui";
import { RecordLink } from "@/components/record-link";
import { BackToListLink } from "@/components/back-to-list-link";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { useMoneyAccount } from "@/components/finance/money-account-field";
import { VoidPaymentDialog, type VoidTarget } from "@/components/finance/void-payment-dialog";
import { useRecordTitle } from "@/lib/record-title";
import { WalkInBadge } from "@/components/walk-in-party";
import { supplierLabel } from "@/lib/walk-in";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { RtvDebitNoteDialog } from "@/components/rtv-debit-note-dialog";
import { StockSummaryPopover } from "@/components/stock-summary-popover";
import { fetchStockItemOptions, resolveStockItemOption } from "@/lib/async-pickers";
import {
  CheckCircle2,
  CreditCard,
  PackageCheck,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Truck,
} from "lucide-react";

export default function PurchaseReturnDetailPage() {
  const params = useParams<{ id: string }>();
  const rtvId = params.id;
  const { me, hasPermission } = useEntitlements();

  const [rtv, setRtv] = useState<PurchaseReturnOrderView | null>(null);
  useRecordTitle(rtv?.reference);
  const [locations, setLocations] = useState<LocationView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPrint, setShowPrint] = useState(false);

  // Add Line
  const [showAddLine, setShowAddLine] = useState(false);
  const [lineStockId, setLineStockId] = useState("");
  const [lineStockPartId, setLineStockPartId] = useState("");
  const [lineQty, setLineQty] = useState("1");
  const [lineDebitPrice, setLineDebitPrice] = useState("");
  const [lineExpectedRepl, setLineExpectedRepl] = useState("");
  const [lineReason, setLineReason] = useState("");

  // Edit Line
  const [editLine, setEditLine] = useState<PurchaseReturnLineView | null>(null);
  const [editQty, setEditQty] = useState("");
  const [editDebitPrice, setEditDebitPrice] = useState("");
  const [editExpectedRepl, setEditExpectedRepl] = useState("");
  const [editReason, setEditReason] = useState("");

  // Ship Modal
  const [showShipModal, setShowShipModal] = useState(false);
  const [shipCarrier, setShipCarrier] = useState("");
  const [shipTracking, setShipTracking] = useState("");
  const [shipDebitRef, setShipDebitRef] = useState("");

  // Receive Replacement Modal
  const [replTarget, setReplTarget] = useState<PurchaseReturnLineView | null>(null);
  const [replQty, setReplQty] = useState("");
  const [replLocId, setReplLocId] = useState("");
  const [replBatch, setReplBatch] = useState("");
  const [replSerials, setReplSerials] = useState("");
  const [replNotes, setReplNotes] = useState("");

  // Settlement Modal
  const [showSettlementModal, setShowSettlementModal] = useState(false);
  const [settleType, setSettleType] = useState<
    "SUPPLIER_REFUND" | "SUPPLIER_CREDIT_NOTE" | "PO_BALANCE_OFFSET"
  >("SUPPLIER_REFUND");
  const [settleAmount, setSettleAmount] = useState("");
  const [settleMethod, setSettleMethod] = useState("BANK_TRANSFER");
  const [settleRef, setSettleRef] = useState("");
  const [settleNotes, setSettleNotes] = useState("");
  const settleAccount = useMoneyAccount(settleMethod, settleType === "SUPPLIER_REFUND");
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);

  const fetchWarehouseStock = useMemo(() => fetchStockItemOptions({ inWarehouseOnly: true }), []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [order, locs] = await Promise.all([
        apiFetch<PurchaseReturnOrderView>(`/api/v1/purchase-return-orders/${rtvId}`),
        apiFetch<LocationView[]>("/api/v1/stock-locations").catch(() => []),
      ]);
      setRtv(order);
      setLocations(locs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load supplier return order");
    } finally {
      setLoading(false);
    }
  }, [rtvId]);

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
  if (error || !rtv) return <ErrorState message={error ?? "Supplier return order not found"} onRetry={loadData} />;

  const canUpdate = hasPermission("ORDER:UPDATE");
  const isPending = rtv.status === "PENDING";
  const isShippedOrInProgress = rtv.status === "SHIPPED" || rtv.status === "IN_PROGRESS";
  const remainingDebit = Number(rtv.remainingDebitBalance ?? 0);

  return (
    <FeatureGate feature="PURCHASING" fallback="not-in-plan">
      <div className="space-y-6">
        <DetailPageHeader
          backLink={<BackToListLink href="/purchasing/returns">Back to Supplier Returns (RTV)</BackToListLink>}
          icon={<RotateCcw className="h-5 w-5 text-primary" />}
          code={rtv.reference}
          title={supplierLabel(rtv)}
          badges={
            <div className="flex items-center gap-2">
              <OrderStatusBadge status={rtv.status} />
              <OrderStatusBadge status={rtv.settlementStatus} showDot={false} />
              <WalkInBadge order={rtv} />
            </div>
          }
          subtitle={
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span>Resolution: <strong>{rtv.resolutionType}</strong></span>
              {rtv.purchaseOrderId && (
                <RecordLink href={`/purchasing/${rtv.purchaseOrderId}`} className="text-primary hover:underline">
                  PO: {rtv.purchaseOrderReference ?? "View"} →
                </RecordLink>
              )}
              {rtv.trackingNumber && <span className="font-mono">Tracking: {rtv.trackingNumber}</span>}
            </div>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setShowPrint(true)}>
                <Printer className="h-3.5 w-3.5" /> Print Debit Note
              </Button>
              {canUpdate && isPending && rtv.lines.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setShipCarrier("");
                    setShipTracking("");
                    setShipDebitRef("");
                    setShowShipModal(true);
                  }}
                >
                  <Truck className="h-3.5 w-3.5" /> Ship to Supplier
                </Button>
              )}
              {canUpdate && isPending && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    runAction(
                      () => apiFetch(`/api/v1/purchase-return-orders/${rtvId}/cancel`, { method: "POST" }),
                      "Supplier return cancelled"
                    )
                  }
                >
                  Cancel RTV
                </Button>
              )}
            </div>
          }
        />

        <StatGrid
          columns={4}
          items={[
            { label: "Lines", value: rtv.lines.length },
            {
              label: "Total Return Value",
              value: `${Number(rtv.totalReturnValue).toLocaleString()} ${rtv.currency}`,
            },
            {
              label: "Expected Financial Debit",
              value: `${Number(rtv.expectedFinancialDebitTotal).toLocaleString()} ${rtv.currency}`,
            },
            {
              label: "Remaining Debit Balance",
              value: `${remainingDebit.toLocaleString()} ${rtv.currency}`,
              hint: rtv.settlementStatus,
            },
          ]}
        />

        {/* Line Items */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Returned Stock Items</h2>
            {canUpdate && isPending && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setLineStockId("");
                  setLineQty("1");
                  setLineDebitPrice("");
                  setLineExpectedRepl("");
                  setLineReason("");
                  setShowAddLine(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Add Stock Line
              </Button>
            )}
          </div>

          <ResponsiveSubTable
            showRowNumbers
            data={rtv.lines}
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
                      {line.serialNumber ? `SN: ${line.serialNumber}` : line.batchCode ? `Lot: ${line.batchCode}` : "Standard lot"}
                      {line.reason ? ` · ${line.reason}` : ""}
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
                key: "unitDebit",
                header: "Unit Debit",
                align: "right",
                cell: (line) => (
                  <span className="font-mono text-xs">
                    {Number(line.unitDebitPrice).toFixed(2)} {rtv.currency}
                  </span>
                ),
              },
              {
                key: "lineTotal",
                header: "Line Value",
                align: "right",
                cell: (line) => (
                  <span className="font-mono font-semibold text-xs">
                    {Number(line.lineDebitTotal).toFixed(2)} {rtv.currency}
                  </span>
                ),
              },
              {
                key: "repl",
                header: "Replacement",
                align: "right",
                cell: (line) => (
                  <span className="font-mono text-xs">
                    {line.replacementReceivedQty} / {line.expectedReplacementQty}
                  </span>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                cell: (line) => (
                  <div className="flex items-center justify-end gap-1.5">
                    {canUpdate && isPending && (
                      <>
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() => {
                            setEditLine(line);
                            setEditQty(String(line.quantity));
                            setEditDebitPrice(String(line.unitDebitPrice));
                            setEditExpectedRepl(String(line.expectedReplacementQty));
                            setEditReason(line.reason ?? "");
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
                              () => apiFetch(`/api/v1/purchase-return-orders/${rtvId}/lines/${line.id}`, { method: "DELETE" }),
                              "Line removed"
                            )
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </>
                    )}
                    {canUpdate && isShippedOrInProgress && Number(line.remainingReplacementQty) > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setReplTarget(line);
                          setReplQty(String(line.remainingReplacementQty));
                          setReplLocId(locations.find((l) => !l.structural)?.id ?? "");
                          setReplBatch("");
                          setReplSerials("");
                          setReplNotes("");
                        }}
                      >
                        <PackageCheck className="h-3.5 w-3.5" /> Receive Replacement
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
                      Qty: {line.quantity} · Repl: {line.replacementReceivedQty}/{line.expectedReplacementQty}
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold">
                    {Number(line.lineDebitTotal).toFixed(2)} {rtv.currency}
                  </span>
                </div>
                {canUpdate && isShippedOrInProgress && Number(line.remainingReplacementQty) > 0 && (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setReplTarget(line);
                      setReplQty(String(line.remainingReplacementQty));
                      setReplLocId(locations.find((l) => !l.structural)?.id ?? "");
                      setReplBatch("");
                      setReplSerials("");
                      setReplNotes("");
                    }}
                  >
                    <PackageCheck className="h-3.5 w-3.5" /> Receive Replacement
                  </Button>
                )}
              </div>
            )}
          />
        </Card>

        {/* Supplier Financial Settlement */}
        <Card className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold">Supplier Debit &amp; Refund Settlement</h2>
              <p className="text-xs text-muted-foreground">
                Expected Financial Debit ({Number(rtv.expectedFinancialDebitTotal).toFixed(2)}) = Total Return Value (
                {Number(rtv.totalReturnValue).toFixed(2)}) − Expected Replacement Offset (
                {Number(rtv.expectedReplacementValue).toFixed(2)})
              </p>
            </div>
            {canUpdate && isShippedOrInProgress && remainingDebit > 0 && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setSettleType(rtv.resolutionType === "CREDIT_NOTE" && !rtv.guestName ? "SUPPLIER_CREDIT_NOTE" : "SUPPLIER_REFUND");
                  setSettleAmount(remainingDebit.toFixed(2));
                  setSettleMethod(rtv.resolutionType === "CREDIT_NOTE" && !rtv.guestName ? "CREDIT_NOTE" : "BANK_TRANSFER");
                  setSettleRef("");
                  setSettleNotes("");
                  settleAccount.reset();
                  setShowSettlementModal(true);
                }}
              >
                <CreditCard className="h-3.5 w-3.5" /> Record Supplier Settlement
              </Button>
            )}
          </div>

          {rtv.purchaseOrderId &&
            rtv.originalPoBalanceDue != null &&
            Number(rtv.originalPoBalanceDue) > 0 &&
            remainingDebit > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50/80 p-3 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                <div>
                  <strong>Unpaid Linked PO ({rtv.purchaseOrderReference}):</strong>{" "}
                  Balance due is{" "}
                  <span className="font-mono font-semibold">
                    {Number(rtv.originalPoBalanceDue).toFixed(2)} {rtv.currency}
                  </span>
                  . Max eligible cash refund:{" "}
                  <span className="font-mono font-semibold">
                    {Number(rtv.maxSupplierCashRefundAmount ?? 0).toFixed(2)} {rtv.currency}
                  </span>
                  .
                </div>
                {canUpdate && isShippedOrInProgress && Number(rtv.maxPoOffsetAmount ?? 0) > 0 && (
                  <Button
                    type="button"
                    size="xs"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () =>
                          apiFetch(`/api/v1/purchase-return-orders/${rtvId}/settlements`, {
                            method: "POST",
                            body: JSON.stringify({
                              settlementType: "PO_BALANCE_OFFSET",
                              amount: Number(rtv.maxPoOffsetAmount),
                              paymentMethod: "PO_OFFSET",
                            }),
                          }),
                        "Unpaid PO balance offset"
                      )
                    }
                  >
                    Offset Unpaid PO Balance ({Number(rtv.maxPoOffsetAmount).toFixed(2)} {rtv.currency})
                  </Button>
                )}
              </div>
            )}

          {rtv.settlements.length > 0 ? (
            <ResponsiveSubTable
              data={rtv.settlements}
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
                { key: "method", header: "Method", cell: (s) => <span className="text-xs text-muted-foreground">{s.paymentMethod}</span> },
                { key: "ref", header: "Reference", cell: (s) => <span className="font-mono text-xs">{s.reference ?? "—"}</span> },
                { key: "date", header: "Settled At", cell: (s) => <span className="text-xs text-muted-foreground">{s.settledAt.slice(0, 10)}</span> },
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
                    canUpdate && !s.voided && rtv.status !== "CANCELLED" ? (
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          setVoidTarget({
                            url: `/api/v1/purchase-return-orders/${rtvId}/settlements/${s.id}/void`,
                            title: `Settlement of ${s.currency} ${Number(s.amount).toFixed(2)}`,
                            movesMoney: s.settlementType === "SUPPLIER_REFUND",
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
                  <span>{s.settlementType} ({s.paymentMethod})</span>
                  <span className="font-mono font-semibold">{Number(s.amount).toFixed(2)} {s.currency}</span>
                </div>
              )}
            />
          ) : (
            <div className="text-xs text-muted-foreground">
              {remainingDebit > 0
                ? `Remaining debit balance: ${remainingDebit.toFixed(2)} ${rtv.currency}`
                : "No financial debit balance due."}
            </div>
          )}
        </Card>

        {/* Add Stock Line Modal */}
        <FormModal
          open={showAddLine}
          onOpenChange={setShowAddLine}
          title="Add Warehouse Stock to RTV"
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitDisabled={!lineStockId}
          submitLabel="Add Line"
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiFetch(`/api/v1/purchase-return-orders/${rtvId}/lines`, {
                method: "POST",
                body: JSON.stringify({
                  stockItemId: lineStockId,
                  quantity: Number(lineQty),
                  unitDebitPrice: lineDebitPrice.trim() !== "" ? Number(lineDebitPrice) : null,
                  expectedReplacementQty: lineExpectedRepl.trim() !== "" ? Number(lineExpectedRepl) : null,
                  reason: lineReason.trim() || null,
                }),
              });
              setShowAddLine(false);
            }, "Return line added");
          }}
        >
          <FormField label="Warehouse Stock Item" required>
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1">
                <AsyncCombobox
                  title="Select Stock Item"
                  value={lineStockId}
                  fetchOptions={fetchWarehouseStock}
                  resolveSelected={resolveStockItemOption}
                  onValueChange={(val, opt) => {
                    setLineStockId(val);
                    const meta = (opt as ComboboxOption<{ partId?: string }> | undefined)?.meta;
                    setLineStockPartId(meta?.partId ?? "");
                  }}
                  placeholder="Select warehouse lot…"
                  searchPlaceholder="Search part, serial, or batch…"
                />
              </div>
              {lineStockId && lineStockPartId && (
                <StockSummaryPopover
                  partId={lineStockPartId}
                  stockItemId={lineStockId}
                  supplierId={rtv.supplierId}
                  context="rtv"
                  priceMode="unit"
                  onApplyPrice={(p, details) => {
                    const appliedCurrency = details?.currency;
                    if (appliedCurrency && appliedCurrency !== rtv.currency) {
                      toast.error(
                        `Lot cost is in ${appliedCurrency}, which differs from this return's currency (${rtv.currency}). Enter the ${rtv.currency} debit price manually.`
                      );
                      return;
                    }
                    setLineDebitPrice(formatMoneyInput(details?.unitPrice ?? p));
                  }}
                />
              )}
            </div>
          </FormField>
          <div className="grid grid-cols-3 gap-2">
            <FormField label="Qty" required>
              <Input type="number" step="any" min="0.0001" required value={lineQty} onChange={(e) => setLineQty(e.target.value)} />
            </FormField>
            <FormField label={`Unit Debit (${rtv.currency})`} hint="Leave blank to use the purchase price. Required if there is none.">
              <Input
                type="number"
                step="any"
                min="0"
                value={lineDebitPrice}
                onChange={(e) => setLineDebitPrice(e.target.value)}
                placeholder="Auto"
                className="font-mono"
              />
            </FormField>
            <FormField label="Repl. Qty">
              <Input
                type="number"
                step="any"
                min="0"
                value={lineExpectedRepl}
                onChange={(e) => setLineExpectedRepl(e.target.value)}
                placeholder="Auto"
                className="font-mono"
              />
            </FormField>
          </div>
          <FormField label="Reason">
            <Input value={lineReason} onChange={(e) => setLineReason(e.target.value)} placeholder="Defective, damaged in transit, excess..." />
          </FormField>
        </FormModal>

        {/* Edit Line Modal */}
        <FormModal
          open={editLine !== null}
          onOpenChange={(open) => !open && setEditLine(null)}
          title="Edit RTV Line"
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitLabel="Save Changes"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editLine) return;
            void runAction(async () => {
              await apiFetch(`/api/v1/purchase-return-orders/${rtvId}/lines/${editLine.id}`, {
                method: "PUT",
                body: JSON.stringify({
                  quantity: Number(editQty),
                  unitDebitPrice: editDebitPrice.trim() !== "" ? Number(editDebitPrice) : null,
                  expectedReplacementQty: editExpectedRepl.trim() !== "" ? Number(editExpectedRepl) : null,
                  reason: editReason.trim() || null,
                }),
              });
              setEditLine(null);
            }, "Line updated");
          }}
        >
          <div className="grid grid-cols-3 gap-2">
            <FormField label="Qty" required>
              <Input type="number" step="any" min="0.0001" required value={editQty} onChange={(e) => setEditQty(e.target.value)} />
            </FormField>
            <FormField label="Unit Debit" required>
              <Input type="number" step="any" min="0" required value={editDebitPrice} onChange={(e) => setEditDebitPrice(e.target.value)} className="font-mono" />
            </FormField>
            <FormField label="Repl. Qty" required>
              <Input type="number" step="any" min="0" required value={editExpectedRepl} onChange={(e) => setEditExpectedRepl(e.target.value)} className="font-mono" />
            </FormField>
          </div>
          <FormField label="Reason">
            <Input value={editReason} onChange={(e) => setEditReason(e.target.value)} />
          </FormField>
        </FormModal>

        {/* Ship to Supplier Modal */}
        <FormModal
          open={showShipModal}
          onOpenChange={setShowShipModal}
          title="Ship Return to Supplier"
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitLabel="Confirm Outbound Shipment"
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiFetch(`/api/v1/purchase-return-orders/${rtvId}/ship`, {
                method: "POST",
                body: JSON.stringify({
                  carrier: shipCarrier.trim() || null,
                  trackingNumber: shipTracking.trim() || null,
                  debitNoteReference: shipDebitRef.trim() || null,
                }),
              });
              setShowShipModal(false);
            }, "Return shipped to supplier");
          }}
        >
          <FormField label="Carrier">
            <Input value={shipCarrier} onChange={(e) => setShipCarrier(e.target.value)} placeholder="DHL, FedEx, Courier..." />
          </FormField>
          <FormField label="Tracking Number">
            <Input value={shipTracking} onChange={(e) => setShipTracking(e.target.value)} />
          </FormField>
          <FormField label="Debit Note Reference">
            <Input value={shipDebitRef} onChange={(e) => setShipDebitRef(e.target.value)} />
          </FormField>
        </FormModal>

        {/* Receive Replacement Stock Modal */}
        <FormModal
          open={replTarget !== null}
          onOpenChange={(open) => !open && setReplTarget(null)}
          title={`Receive Replacement · ${replTarget?.partName ?? ""}`}
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitDisabled={!replLocId}
          submitLabel="Receive into Stock"
          onSubmit={(e) => {
            e.preventDefault();
            if (!replTarget) return;
            const serialList = replSerials
              .split(/[\n,]+/)
              .map((s) => s.trim())
              .filter(Boolean);
            void runAction(async () => {
              await apiFetch(`/api/v1/purchase-return-orders/${rtvId}/receive-replacements`, {
                method: "POST",
                body: JSON.stringify({
                  lines: [
                    {
                      lineItemId: replTarget.id,
                      quantity: Number(replQty),
                      locationId: replLocId,
                      batchCode: replBatch.trim() || null,
                      serialNumbers: serialList.length > 0 ? serialList : null,
                      notes: replNotes.trim() || null,
                    },
                  ],
                }),
              });
              setReplTarget(null);
            }, "Replacement stock received");
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Quantity" required>
              <Input type="number" step="any" min="0.0001" required value={replQty} onChange={(e) => setReplQty(e.target.value)} />
            </FormField>
            <FormField label="Batch Code">
              <Input value={replBatch} onChange={(e) => setReplBatch(e.target.value)} />
            </FormField>
          </div>
          <FormField label="Destination Location" required>
            <Combobox
              value={replLocId}
              onValueChange={setReplLocId}
              placeholder="Select bin…"
              searchPlaceholder="Search locations…"
              options={locations.map((l) => ({
                value: l.id,
                label: `${l.pathString} ${l.structural ? "[Structural]" : ""}`,
                disabled: l.structural,
              }))}
            />
          </FormField>
          <FormField label="Serial Numbers (Optional, comma/newline separated)">
            <Input value={replSerials} onChange={(e) => setReplSerials(e.target.value)} />
          </FormField>
          <FormField label="Notes">
            <Input value={replNotes} onChange={(e) => setReplNotes(e.target.value)} />
          </FormField>
        </FormModal>

        <VoidPaymentDialog target={voidTarget} onClose={() => setVoidTarget(null)} onVoided={loadData} />

        {/* Record Supplier Settlement Modal */}
        <FormModal
          open={showSettlementModal}
          onOpenChange={setShowSettlementModal}
          title="Record Supplier Settlement"
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitLabel="Record Settlement"
          submitDisabled={settleAccount.missing}
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiFetch(`/api/v1/purchase-return-orders/${rtvId}/settlements`, {
                method: "POST",
                body: JSON.stringify({
                  settlementType: settleType,
                  amount: Number(settleAmount),
                  paymentMethod: settleMethod,
                  reference: settleRef.trim() || null,
                  notes: settleNotes.trim() || null,
                  ...settleAccount.body,
                }),
              });
              setShowSettlementModal(false);
            }, "Supplier settlement recorded");
          }}
        >
          <FormField label="Settlement Type" required>
            <Select
              value={settleType}
              onValueChange={(v) => {
                const next = v as "SUPPLIER_REFUND" | "SUPPLIER_CREDIT_NOTE" | "PO_BALANCE_OFFSET";
                setSettleType(next);
                if (next === "SUPPLIER_REFUND") setSettleMethod("BANK_TRANSFER");
                if (next === "SUPPLIER_CREDIT_NOTE") setSettleMethod("CREDIT_NOTE");
                if (next === "PO_BALANCE_OFFSET") {
                  setSettleMethod("PO_OFFSET");
                  if (rtv.maxPoOffsetAmount > 0) {
                    setSettleAmount(Number(rtv.maxPoOffsetAmount).toFixed(2));
                  }
                }
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {rtv.purchaseOrderId && Number(rtv.maxPoOffsetAmount ?? 0) > 0 && (
                  <SelectItem value="PO_BALANCE_OFFSET">
                    Offset Unpaid PO ({rtv.purchaseOrderReference})
                  </SelectItem>
                )}
                <SelectItem value="SUPPLIER_REFUND">Supplier Refund (Cash / Bank)</SelectItem>
                {!rtv.guestName && <SelectItem value="SUPPLIER_CREDIT_NOTE">Supplier Credit Note</SelectItem>}
              </SelectContent>
            </Select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label={`Amount (${rtv.currency})`} required>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={settleAmount}
                onChange={(e) => setSettleAmount(e.target.value)}
                className="font-mono"
              />
            </FormField>
            <FormField label="Method" required>
              <Select value={settleMethod} onValueChange={setSettleMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                  <SelectItem value="CASH">Cash</SelectItem>
                  <SelectItem value="CHECK">Check</SelectItem>
                  <SelectItem value="CREDIT_NOTE">Credit Note</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
          {settleAccount.field}
          <FormField label="Reference / Credit Note #">
            <Input value={settleRef} onChange={(e) => setSettleRef(e.target.value)} />
          </FormField>
          <FormField label="Notes">
            <Input value={settleNotes} onChange={(e) => setSettleNotes(e.target.value)} />
          </FormField>
        </FormModal>

        <RtvDebitNoteDialog
          open={showPrint}
          onOpenChange={setShowPrint}
          rtv={rtv}
          buyerName={me?.tenantName ?? "IMS"}
        />
      </div>
    </FeatureGate>
  );
}
