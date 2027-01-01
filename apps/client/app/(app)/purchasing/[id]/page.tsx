"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  apiFetch,
  LocationView,
  OrderDiscountType,
  PaymentTerms,
  PurchaseOrderPaymentView,
  PurchaseOrderLineView,
  PurchaseOrderView,
  PurchaseReturnOrderView,
  SupplierFinancialSummaryView,
} from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  AsyncCombobox,
  BulkActionBar,
  Button,
  Card,
  ColumnDef,
  Combobox,
  ComboboxOption,
  ConfirmDialog,
  DataTable,
  DetailPageHeader,
  ErrorState,
  FormField,
  FormModal,
  formatMoney,
  formatMoneyInput,
  Input,
  optionalNonNegativeDecimalSchema,
  optionalTrimmed,
  PageSkeleton,
  positiveQtySchema,
  ResponsiveSubTable,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatGrid,
  StatusBadge,
  toast,
  toastApiError,
  validateWithZod,
  z,
} from "@ims/ui";
import { RecordLink, useRecordHref } from "@/components/record-link";
import { BackToListLink } from "@/components/back-to-list-link";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { useRecordTitle } from "@/lib/record-title";
import { OrderDiscountFields } from "@/components/order-discount-fields";
import { OrderStatusBadge, OrderStatusStepper } from "@/components/order-status-badge";
import { useMoneyAccount } from "@/components/finance/money-account-field";
import { VoidPaymentDialog, type VoidTarget } from "@/components/finance/void-payment-dialog";
import { movesMoney } from "@/lib/finance";
import { buildPaymentHistoryColumns } from "@/components/payment-history-columns";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { WalkInBadge } from "@/components/walk-in-party";
import { supplierLabel } from "@/lib/walk-in";
import { PurchaseOrderBulkReceiveDialog } from "@/components/purchase-order-bulk-receive-dialog";
import { PaymentTermsFields } from "@/components/payment-terms-fields";
import { formatDate, todayIn } from "@/lib/finance";
import { dueDateForTerms, dueLabel, termsLabel } from "@/lib/payment-terms";
import { PurchaseOrderDocumentDialog } from "@/components/purchase-order-document-dialog";
import { StockSummaryPopover } from "@/components/stock-summary-popover";
import {
  fetchPartOptions,
  fetchSupplierPartOptions,
  resolveBestBreakPrice,
  SupplierPartOptionMeta,
} from "@/lib/async-pickers";
import {
  CreditCard,
  FileText,
  PackageCheck,
  Pencil,
  Percent,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Wallet,
  XCircle,
} from "lucide-react";

const STATUS_STEPS = ["PENDING", "PLACED", "IN_PROGRESS", "COMPLETE"] as const;

function formatDecimalPriceInput(price: number): string {
  if (!Number.isFinite(price)) return "";
  return price.toFixed(6).replace(/\.?0+$/, "");
}

export default function PurchaseOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const recordHref = useRecordHref();
  const poId = params.id;
  const { me, hasPermission } = useEntitlements();

  const [po, setPo] = useState<PurchaseOrderView | null>(null);
  useRecordTitle(po?.reference);
  const [locations, setLocations] = useState<LocationView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add line state
  const [selectedSpId, setSelectedSpId] = useState("");
  const [selectedSpMeta, setSelectedSpMeta] = useState<SupplierPartOptionMeta | null>(null);
  const [lineQty, setLineQty] = useState("1");
  const [linePrice, setLinePrice] = useState("");
  const [lineDiscountPct, setLineDiscountPct] = useState("");
  const [addingLine, setAddingLine] = useState(false);

  // Bulk receive state
  const [selectedLines, setSelectedLines] = useState<PurchaseOrderLineView[]>([]);
  const [selectionResetKey, setSelectionResetKey] = useState(0);
  const [bulkReceiveLines, setBulkReceiveLines] = useState<PurchaseOrderLineView[] | null>(null);

  // Edit line state
  const [editLine, setEditLine] = useState<PurchaseOrderLineView | null>(null);
  const [editLineQty, setEditLineQty] = useState("1");
  const [editLinePrice, setEditLinePrice] = useState("");
  const [editLineDiscountPct, setEditLineDiscountPct] = useState("0");
  const [savingEditLine, setSavingEditLine] = useState(false);

  // Order-level discount modal state
  const [showOrderDiscountModal, setShowOrderDiscountModal] = useState(false);
  const [orderDiscountType, setOrderDiscountType] = useState<OrderDiscountType>("PERCENT");
  const [orderDiscountValue, setOrderDiscountValue] = useState("0");
  const [savingOrderDiscount, setSavingOrderDiscount] = useState(false);

  // Receive modal state
  const [receiveLine, setReceiveLine] = useState<PurchaseOrderLineView | null>(null);
  const [recvQtyPacks, setRecvQtyPacks] = useState("");
  const [recvLocationId, setRecvLocationId] = useState("");
  const [recvBatchCode, setRecvBatchCode] = useState("");
  const [recvNotes, setRecvNotes] = useState("");
  const today = todayIn(me?.timezone);
  const [recvDate, setRecvDate] = useState(today);
  const [recvError, setRecvError] = useState<string | null>(null);
  const [receiving, setReceiving] = useState(false);

  // Printable Document preview
  const [showDocDialog, setShowDocDialog] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [removeLineTarget, setRemoveLineTarget] = useState<PurchaseOrderLineView | null>(null);

  // Story 3: Supplier Payments & Credit Notes
  const [supplierSummary, setSupplierSummary] = useState<SupplierFinancialSummaryView | null>(null);
  const [showPayModal, setShowPayModal] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("BANK_TRANSFER");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payBusy, setPayBusy] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [termsValue, setTermsValue] = useState<PaymentTerms>("DUE_ON_RECEIPT");
  const [termsDueDate, setTermsDueDate] = useState("");
  const [savingTerms, setSavingTerms] = useState(false);
  const payAccount = useMoneyAccount(payMethod);
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);

  const isWalkIn = Boolean(po?.guestName);
  // A walk-in seller has no list of supplier parts, so the user picks a catalog item.
  const fetchSupplierParts = useMemo(() => {
    if (isWalkIn) return fetchPartOptions({ purchaseable: true, active: true, itemType: "GOODS" });
    return po?.supplierId ? fetchSupplierPartOptions(po.supplierId) : null;
  }, [po?.supplierId, isWalkIn]);

  const loadSeqRef = useRef(0);

  const loadAll = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError(null);
    setSupplierSummary(null);
    try {
      const [order, locs] = await Promise.all([
        apiFetch<PurchaseOrderView>(`/api/v1/purchase-orders/${poId}`),
        apiFetch<LocationView[]>("/api/v1/stock-locations"),
      ]);
      if (seq !== loadSeqRef.current) return;
      setPo(order);
      setLocations(locs);
      // The summary of the shared walk-in record would mix unrelated sellers.
      if (order.supplierId && !order.guestName) {
        apiFetch<SupplierFinancialSummaryView>(`/api/v1/purchase-orders/supplier-summary/${order.supplierId}`)
          .then((summary) => {
            if (seq === loadSeqRef.current) {
              setSupplierSummary(summary);
            }
          })
          .catch(() => {
            if (seq === loadSeqRef.current) {
              setSupplierSummary(null);
            }
          });
      }
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load purchase order");
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [poId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function renderVoidPaymentButton(p: PurchaseOrderPaymentView) {
    if (!po || !hasPermission("ORDER:UPDATE") || p.voided) return null;
    return (
      <Button
        type="button"
        size="xs"
        variant="ghost"
        disabled={payBusy}
        onClick={() =>
          setVoidTarget({
            url: `/api/v1/purchase-orders/${po.id}/payments/${p.id}/void`,
            title: `Payment of ${p.currency} ${Number(p.amount).toFixed(2)}`,
            movesMoney: movesMoney(p.paymentMethod),
          })
        }
      >
        Void
      </Button>
    );
  }

  async function handleAddLine(e: React.FormEvent) {
    e.preventDefault();
    if (!po || !selectedSpId) {
      setActionError(isWalkIn ? "Select an item first." : "Select a supplier SKU first.");
      return;
    }
    const schema = z.object({
      quantity: positiveQtySchema("Quantity (Packs)"),
      unitPrice: optionalNonNegativeDecimalSchema("Unit Price", { maxDecimals: 6 }),
      discountPercent: optionalNonNegativeDecimalSchema("Discount %", { max: 100, maxDecimals: 4 }),
    });
    const parsed = validateWithZod(schema, {
      quantity: lineQty,
      unitPrice: linePrice,
      discountPercent: lineDiscountPct,
    });
    if (!parsed.ok) {
      setActionError(parsed.firstError);
      return;
    }

    setActionError(null);
    setAddingLine(true);
    try {
      const updated = await apiFetch<PurchaseOrderView>(
        `/api/v1/purchase-orders/${po.id}/lines`,
        {
          method: "POST",
          body: JSON.stringify({
            ...(isWalkIn ? { partId: selectedSpId } : { supplierPartId: selectedSpId }),
            quantity: parsed.data.quantity,
            unitPrice: parsed.data.unitPrice,
            discountPercent: parsed.data.discountPercent ?? 0,
          }),
        }
      );
      setPo(updated);
      setLineQty("1");
      setLinePrice("");
      setLineDiscountPct("");
      toast.success("Line item added");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to add line item");
      toastApiError(err, "Failed to add line item");
    } finally {
      setAddingLine(false);
    }
  }

  async function handleEditLineSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!po || !editLine) return;
    const schema = z.object({
      quantity: positiveQtySchema("Quantity (Packs)"),
      unitPrice: optionalNonNegativeDecimalSchema("Unit Price", { maxDecimals: 6 }),
      discountPercent: optionalNonNegativeDecimalSchema("Discount %", { max: 100, maxDecimals: 4 }),
    });
    const parsed = validateWithZod(schema, {
      quantity: editLineQty,
      unitPrice: editLinePrice,
      discountPercent: editLineDiscountPct,
    });
    if (!parsed.ok) {
      setActionError(parsed.firstError);
      return;
    }
    setActionError(null);
    setSavingEditLine(true);
    try {
      const updated = await apiFetch<PurchaseOrderView>(
        `/api/v1/purchase-orders/${po.id}/lines/${editLine.id}`,
        {
          method: "PUT",
          body: JSON.stringify({
            quantity: parsed.data.quantity,
            unitPrice: parsed.data.unitPrice,
            discountPercent: parsed.data.discountPercent ?? 0,
          }),
        }
      );
      setPo(updated);
      setEditLine(null);
      toast.success("Line item updated");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update line item");
      toastApiError(err, "Failed to update line item");
    } finally {
      setSavingEditLine(false);
    }
  }

  async function handleOrderDiscountSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!po) return;
    const numVal = orderDiscountType === "NONE" ? 0 : Number(orderDiscountValue || 0);
    if (!Number.isFinite(numVal) || numVal < 0) {
      setActionError("Discount value must be >= 0");
      return;
    }
    if (orderDiscountType === "PERCENT" && numVal > 100) {
      setActionError("Percentage discount must be <= 100%");
      return;
    }
    setActionError(null);
    setSavingOrderDiscount(true);
    try {
      const updated = await apiFetch<PurchaseOrderView>(
        `/api/v1/purchase-orders/${po.id}/discount`,
        {
          method: "PATCH",
          body: JSON.stringify({
            discountType: orderDiscountType,
            discountValue: numVal,
          }),
        }
      );
      setPo(updated);
      setShowOrderDiscountModal(false);
      toast.success("Order discount updated");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update order discount");
      toastApiError(err, "Failed to update order discount");
    } finally {
      setSavingOrderDiscount(false);
    }
  }

  async function handleRemoveLine(lineId: string) {
    if (!po) return;
    setActionError(null);
    try {
      const updated = await apiFetch<PurchaseOrderView>(
        `/api/v1/purchase-orders/${po.id}/lines/${lineId}`,
        { method: "DELETE" }
      );
      setPo(updated);
      toast.success("Line item removed");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to remove line");
      toastApiError(err, "Failed to remove line");
    }
  }

  async function handleTransition(action: "place" | "hold" | "cancel" | "close-remaining") {
    if (!po) return;
    setActionError(null);
    try {
      const updated = await apiFetch<PurchaseOrderView>(
        `/api/v1/purchase-orders/${po.id}/${action}`,
        { method: "POST" }
      );
      setPo(updated);
      setSelectionResetKey((k) => k + 1);
      if (action === "place") toast.success("Purchase order placed", { description: updated.reference });
      else if (action === "cancel") toast.info("Purchase order cancelled", { description: updated.reference });
      else if (action === "close-remaining") toast.info("Remaining quantity closed", { description: updated.reference });
      else toast.info("Purchase order put on hold", { description: updated.reference });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Failed to ${action} order`);
      toastApiError(err, `Failed to ${action} order`);
    }
  }

  async function handleReceiveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!po || !receiveLine) return;
    if (!recvLocationId) {
      setRecvError("Select a destination warehouse bin.");
      return;
    }
    const schema = z.object({
      quantityPacks: positiveQtySchema("Quantity (Packs)", { max: receiveLine.remaining }),
      batchCode: optionalTrimmed(100),
      notes: optionalTrimmed(500),
    });
    const parsed = validateWithZod(schema, {
      quantityPacks: recvQtyPacks,
      batchCode: recvBatchCode,
      notes: recvNotes,
    });
    if (!parsed.ok) {
      setRecvError(parsed.firstError);
      return;
    }

    setRecvError(null);
    setReceiving(true);
    try {
      await apiFetch(`/api/v1/purchase-orders/${po.id}/receive`, {
        method: "POST",
        body: JSON.stringify({
          lines: [
            {
              lineItemId: receiveLine.id,
              quantityPacks: parsed.data.quantityPacks,
              locationId: recvLocationId,
              batchCode: parsed.data.batchCode,
              notes: parsed.data.notes,
            },
          ],
          receivedDate: recvDate,
        }),
      });
      const partIpn = receiveLine.partIpn;
      setReceiveLine(null);
      toast.success("Received into warehouse stock", { description: partIpn });
      await loadAll();
    } catch (err) {
      setRecvError(err instanceof Error ? err.message : "Receiving failed");
      toastApiError(err, "Receiving failed");
    } finally {
      setReceiving(false);
    }
  }

  function handleOpenDocument() {
    if (!po) return;
    setShowDocDialog(true);
  }

  if (loading) {
    return <PageSkeleton variant="detail" />;
  }
  if (error || !po) {
    return <ErrorState message={error ?? "Purchase order not found"} onRetry={loadAll} />;
  }

  const canEditLines =
    hasPermission("ORDER:UPDATE") && po.status !== "COMPLETE" && po.status !== "CANCELLED";
  const canEditOrderDiscount =
    canEditLines && po.lines.every((l) => Number(l.received) === 0);
  // Goods already received can no longer be cancelled, only closed at that quantity.
  const partlyReceived = po.lines.some((l) => Number(l.received) > 0);
  const paymentRequired = isWalkIn && Number(po.balanceDue ?? 0) > 0;
  const awaitingReceipt = po.status === "PLACED" || po.status === "IN_PROGRESS";
  const canReceive = hasPermission("ORDER:UPDATE") && awaitingReceipt && !paymentRequired;
  const openReceiveLines = po.lines.filter((l) => Number(l.remaining) > 0);

  const selectedAutoBreak = selectedSpMeta
    ? resolveBestBreakPrice(selectedSpMeta.supplierPart.priceBreaks, Number(lineQty || 1))
    : null;
  const linePricePlaceholder = isWalkIn
    ? `Unit price (${po.currency})`
    : selectedSpMeta
    ? selectedAutoBreak
      ? `Auto: ${formatMoney(selectedAutoBreak.unitPrice)} ${po.currency}/pack`
      : `Enter price (0 if free)`
    : `Auto (${po.currency}/pack)`;

  const poLineColumns: ColumnDef<PurchaseOrderLineView>[] = [
    {
      accessorKey: "supplierSku",
      header: "Supplier SKU",
      cell: ({ row }) => <span className="font-mono font-semibold">{row.original.supplierSku}</span>,
    },
    {
      accessorKey: "partIpn",
      header: "Part",
      cell: ({ row }) => {
        const l = row.original;
        return (
          <div className="flex items-start gap-1">
            <div className="min-w-0">
              <RecordLink
                href={`/parts/${l.partId}`}
                className="font-mono text-primary hover:underline"
              >
                {l.partIpn}
              </RecordLink>
              <div className="text-[12px] text-muted-foreground">{l.partName}</div>
            </div>
            <StockSummaryPopover
              partId={l.partId}
              supplierPartId={l.supplierPartId}
              supplierId={po.supplierId}
              quantity={l.quantity}
              context="po"
            />
          </div>
        );
      },
    },
    {
      id: "qty",
      accessorFn: (l) => l.quantity,
      header: "Ordered / Received",
      meta: { align: "right" },
      cell: ({ row }) => {
        const l = row.original;
        return (
          <div className="font-mono text-[12px]">
            <div>
              {l.received} / {l.quantity} packs
            </div>
            <div className="text-[11px] text-muted-foreground">
              ({l.internalQuantityTotal} {l.partUnit} total)
            </div>
          </div>
        );
      },
    },
    {
      id: "unitPrice",
      accessorFn: (l) => l.unitPrice,
      header: "Unit Price",
      meta: { align: "right" },
      cell: ({ row }) => {
        const l = row.original;
        return (
          <div className="font-mono text-[12px]">
            {l.discountPercent > 0 ? (
              <>
                <div className="text-[11px] text-muted-foreground line-through">
                  {formatMoney(l.unitPrice)} {l.currency}
                </div>
                <div>
                  {formatMoney(l.netUnitPrice)} {l.currency}
                </div>
              </>
            ) : (
              <span>
                {formatMoney(l.unitPrice)} {l.currency}
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "discount",
      accessorFn: (l) => l.discountPercent,
      header: "Disc %",
      meta: { align: "right" },
      cell: ({ row }) => (
        <span className="font-mono text-[12px] text-muted-foreground">
          {row.original.discountPercent > 0 ? `${Number(row.original.discountPercent)}%` : "—"}
        </span>
      ),
    },
    {
      id: "total",
      accessorFn: (l) => l.lineTotal,
      header: "Line Total",
      meta: { align: "right" },
      cell: ({ row }) => (
        <span className="font-mono text-[12px] font-semibold">
          {formatMoney(row.original.lineTotal)} {row.original.currency}
        </span>
      ),
    },
    {
      id: "actions",
      enableSorting: false,
      header: "Actions",
      meta: { align: "right" },
      cell: ({ row }) => {
        const l = row.original;
        return (
          <div className="flex items-center justify-end gap-1.5">
            {canReceive && l.remaining > 0 && (
              <Button
                type="button"
                variant="success"
                size="xs"
                onClick={() => {
                  setReceiveLine(l);
                  setRecvQtyPacks(String(l.remaining));
                  setRecvLocationId(
                    l.destinationLocationId ?? po.destinationLocationId ?? ""
                  );
                  setRecvBatchCode("");
                  setRecvNotes("");
                  setRecvDate(today);
                  setRecvError(null);
                }}
              >
                <PackageCheck className="h-3.5 w-3.5" />
                <span>Receive</span>
              </Button>
            )}
            {canEditLines && l.received === 0 && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  title="Edit line"
                  onClick={() => {
                    setEditLine(l);
                    setEditLineQty(String(l.quantity));
                    setEditLinePrice(formatMoneyInput(l.unitPrice));
                    setEditLineDiscountPct(String(l.discountPercent ?? 0));
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setRemoveLineTarget(l)}
                  className="text-[var(--status-danger-fg)] hover:bg-[var(--status-danger-bg)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <FeatureGate feature="PURCHASING" fallback="not-in-plan">
      <div className="space-y-6">
        <DetailPageHeader
          backLink={<BackToListLink href="/purchasing">Back to Purchase Orders</BackToListLink>}
          code={po.reference}
          title={supplierLabel(po)}
          badges={
            <div className="flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={po.status} />
              <WalkInBadge order={po} />
            </div>
          }
          subtitle={[po.guestPhone && `Phone: ${po.guestPhone}`, po.description].filter(Boolean).join(" · ")}
          actions={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenDocument}
                className="flex-1 lg:flex-initial"
              >
                <FileText className="h-4 w-4 text-primary" />
                <span>PO Document</span>
              </Button>
              {hasPermission("ORDER:CREATE") &&
                (po.status === "IN_PROGRESS" || po.status === "COMPLETE") && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      try {
                        const created = await apiFetch<PurchaseReturnOrderView>("/api/v1/purchase-return-orders", {
                          method: "POST",
                          body: JSON.stringify({
                            supplierId: po.supplierId,
                            purchaseOrderId: po.id,
                            resolutionType: "REPLACEMENT",
                            currency: po.currency,
                            description: `Supplier return for ${po.reference}`,
                          }),
                        });
                        toast.success("Supplier return created", { description: created.reference });
                        router.push(recordHref(`/purchasing/returns/${created.id}`));
                      } catch (err) {
                        toastApiError(err, "Failed to create supplier return");
                      }
                    }}
                    className="flex-1 lg:flex-initial"
                  >
                    <RotateCcw className="h-4 w-4 text-primary" />
                    <span>Create Return (RTV)</span>
                  </Button>
                )}

              {hasPermission("ORDER:UPDATE") &&
                (po.status === "PENDING" || po.status === "ON_HOLD") && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={po.lines.length === 0}
                    onClick={() => handleTransition("place")}
                    className="flex-1 lg:flex-initial"
                  >
                    <Send className="h-4 w-4" />
                    <span>Place Order</span>
                  </Button>
                )}

              {hasPermission("ORDER:UPDATE") &&
                po.status !== "COMPLETE" &&
                po.status !== "CANCELLED" && (
                  <Button
                    type="button"
                    variant="destructive-outline"
                    size="sm"
                    onClick={() => setConfirmCancelOpen(true)}
                    className="flex-1 lg:flex-initial"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>{partlyReceived ? "Close Remaining" : "Cancel"}</span>
                  </Button>
                )}
            </>
          }
        />

        <OrderStatusStepper steps={STATUS_STEPS} currentStatus={po.status} />

        {actionError && (
          <Alert variant="destructive">
            <AlertDescription>{actionError}</AlertDescription>
          </Alert>
        )}

        {paymentRequired && po.status !== "COMPLETE" && po.status !== "CANCELLED" && (
          <Alert>
            <AlertDescription className="text-xs">
              <strong>Walk-in purchase:</strong> Record the full payment before you receive the items. The remaining
              balance is {po.currency} {formatMoney(po.balanceDue ?? 0)}.
            </AlertDescription>
          </Alert>
        )}

        {hasPermission("ORDER:UPDATE") &&
          po.status !== "CANCELLED" &&
          Number(po.balanceDue ?? 0) > 0 &&
          supplierSummary &&
          Number(supplierSummary.availableCreditNoteInSupplierCurrency ?? 0) > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0" />
                <span>
                  Supplier has{" "}
                  <strong className="font-mono">
                    {supplierSummary.defaultCurrency}{" "}
                    {Number(supplierSummary.availableCreditNoteInSupplierCurrency).toFixed(2)}
                  </strong>{" "}
                  in available RTV Credit Notes.
                </span>
              </div>
              <Button
                type="button"
                size="xs"
                disabled={payBusy}
                onClick={async () => {
                  const applyAmt = Math.min(
                    Number(po.balanceDue ?? 0),
                    Number(supplierSummary.availableCreditNoteInSupplierCurrency ?? 0)
                  );
                  setPayBusy(true);
                  try {
                    await apiFetch(`/api/v1/purchase-orders/${po.id}/payments`, {
                      method: "POST",
                      body: JSON.stringify({
                        amount: Math.round(applyAmt * 10000) / 10000,
                        paymentMethod: "SUPPLIER_CREDIT_NOTE",
                      }),
                    });
                    toast.success("Supplier credit note applied");
                    await loadAll();
                  } catch (err) {
                    toastApiError(err, "Failed to apply supplier credit note");
                  } finally {
                    setPayBusy(false);
                  }
                }}
              >
                Apply Supplier Credit Note
              </Button>
            </div>
          )}

        <StatGrid
          columns={4}
          items={[
            {
              label: "Order Total",
              value: `${formatMoney(po.totalAmount)} ${po.currency}`,
              hint:
                po.tenantBaseCurrency && po.currency !== po.tenantBaseCurrency
                  ? `Base: ${formatMoney(po.totalAmountInBase)} ${po.tenantBaseCurrency}`
                  : undefined,
              mono: true,
            },
            {
              label: "Paid / Offset",
              value: `${formatMoney(Number(po.paidAmount ?? 0) + Number(po.appliedRtvOffsetAmount ?? 0))} ${po.currency}`,
              mono: true,
            },
            {
              label: "Balance Due",
              value: `${formatMoney(po.balanceDue ?? 0)} ${po.currency}`,
              mono: true,
            },
            {
              label: "Payment Terms",
              value: termsLabel(po.paymentTerms),
              hint: dueLabel(po) ? `Due ${dueLabel(po)}` : undefined,
            },
          ]}
        />

        {/* Line Items Builder & Table */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-foreground">Purchase Order Line Items</h2>
            {canReceive && openReceiveLines.length > 0 && (
              <Button
                type="button"
                variant="success"
                size="sm"
                onClick={() => setBulkReceiveLines(openReceiveLines)}
              >
                <PackageCheck className="h-4 w-4" />
                <span>Receive All Remaining ({openReceiveLines.length})</span>
              </Button>
            )}
          </div>

          {canEditLines && (
            <form
              onSubmit={handleAddLine}
              className="flex flex-wrap items-center gap-2.5 rounded-[10px] border border-border bg-background p-3"
            >
              <div className="flex w-full min-w-0 items-center gap-1.5 sm:min-w-[260px] sm:flex-1">
                <div className="min-w-0 flex-1">
                  {fetchSupplierParts && (
                    <AsyncCombobox
                      title={isWalkIn ? "Select Item" : "Select Supplier SKU"}
                      value={selectedSpId}
                      fetchOptions={fetchSupplierParts}
                      onValueChange={(val, opt) => {
                        setSelectedSpId(val);
                        const meta = isWalkIn
                          ? null
                          : ((opt as ComboboxOption<SupplierPartOptionMeta> | undefined)?.meta ?? null);
                        setSelectedSpMeta(meta);
                      }}
                      placeholder={isWalkIn ? "Select item…" : "Select supplier SKU…"}
                      searchPlaceholder={isWalkIn ? "Search items…" : "Search supplier SKUs…"}
                    />
                  )}
                </div>
                {selectedSpMeta?.supplierPart.partId && (
                  <StockSummaryPopover
                    partId={selectedSpMeta.supplierPart.partId}
                    supplierPartId={selectedSpId}
                    supplierId={po.supplierId}
                    quantity={lineQty}
                    context="po"
                    onApplyPrice={(p) => setLinePrice(formatDecimalPriceInput(p))}
                  />
                )}
              </div>

              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.0001"
                required
                value={lineQty}
                onChange={(e) => setLineQty(e.target.value)}
                placeholder={isWalkIn ? "Qty" : "Packs"}
                className="w-24 bg-card font-mono"
              />

              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required={isWalkIn || (selectedSpMeta != null && !selectedAutoBreak)}
                value={linePrice}
                onChange={(e) => setLinePrice(e.target.value)}
                placeholder={linePricePlaceholder}
                className="min-w-[140px] flex-1 bg-card font-mono sm:w-44 sm:flex-none"
              />

              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                max="100"
                value={lineDiscountPct}
                onChange={(e) => setLineDiscountPct(e.target.value)}
                placeholder="Disc %"
                className="w-24 bg-card font-mono"
              />

              <Button type="submit" disabled={addingLine || !selectedSpId} className="ml-auto">
                <Plus className="h-4 w-4" />
                <span>{addingLine ? "Adding…" : "Add Line"}</span>
              </Button>
            </form>
          )}

          <DataTable
            showRowNumbers="fixed"
            columns={poLineColumns}
            data={po.lines}
            getRowId={(l) => l.id}
            enableRowSelection={canReceive ? (l) => Number(l.remaining) > 0 : false}
            onSelectedRowsChange={setSelectedLines}
            selectionResetKey={selectionResetKey}
            showColumnToggle={false}
            scrollable
            emptyTitle="No line items added yet."
            renderMobileCard={(l, { isSelected, toggleSelected, canSelect }) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    {canReceive && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={!canSelect}
                        onChange={toggleSelected}
                        aria-label={`Select ${l.partIpn}`}
                        className="mt-1 h-4 w-4 rounded border-border accent-primary disabled:opacity-40"
                      />
                    )}
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-foreground">{l.supplierSku}</span>
                      <div className="flex items-center gap-1 truncate text-[12px] text-muted-foreground">
                        <RecordLink href={`/parts/${l.partId}`} className="font-mono text-primary hover:underline">
                          {l.partIpn}
                        </RecordLink>
                        <span>· {l.partName}</span>
                        <StockSummaryPopover
                          partId={l.partId}
                          supplierPartId={l.supplierPartId}
                          supplierId={po.supplierId}
                          quantity={l.quantity}
                          context="po"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono font-semibold">
                    {formatMoney(l.lineTotal)} {l.currency}
                  </div>
                </div>
                <div className="flex items-center justify-between font-mono text-[12px] text-muted-foreground">
                  <span>Received: {l.received} / {l.quantity} packs</span>
                  <span>{formatMoney(l.unitPrice)} {l.currency}/pack</span>
                </div>
                {(canReceive && l.remaining > 0) || (canEditLines && l.received === 0) ? (
                  <div className="flex items-center gap-2 pt-1">
                    {canReceive && l.remaining > 0 && (
                      <Button
                        type="button"
                        variant="success"
                        size="sm"
                        className="flex-1"
                        onClick={() => {
                          setReceiveLine(l);
                          setRecvQtyPacks(String(l.remaining));
                          setRecvLocationId(
                            l.destinationLocationId ?? po.destinationLocationId ?? ""
                          );
                          setRecvBatchCode("");
                          setRecvNotes("");
                  setRecvDate(today);
                          setRecvError(null);
                        }}
                      >
                        <PackageCheck className="h-4 w-4" />
                        <span>Receive ({l.remaining} left)</span>
                      </Button>
                    )}
                    {canEditLines && l.received === 0 && (
                      <Button
                        type="button"
                        variant="destructive-outline"
                        size="sm"
                        onClick={() => setRemoveLineTarget(l)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ) : null}
              </div>
            )}
          />

          <div className="flex flex-col items-end gap-2 border-t border-border pt-4 text-[13px]">
            <div className="w-full max-w-xs space-y-1.5">
              <div className="flex justify-between text-muted-foreground">
                <span>Merchandise Subtotal</span>
                <span className="font-mono">{formatMoney(po.subtotal)} {po.currency}</span>
              </div>
              {po.lineDiscountTotal > 0 && (
                <div className="flex justify-between text-[var(--status-success-fg)]">
                  <span>Line Discounts Included</span>
                  <span className="font-mono">-{formatMoney(po.lineDiscountTotal)} {po.currency}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  Order Discount
                  {po.discountType === "PERCENT" && po.discountValue > 0 ? ` (${Number(po.discountValue)}%)` : ""}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[var(--status-success-fg)]">
                    {po.orderDiscountAmount > 0
                      ? `-${formatMoney(po.orderDiscountAmount)} ${po.currency}`
                      : "—"}
                  </span>
                  {canEditOrderDiscount && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setOrderDiscountType(po.discountType === "NONE" ? "PERCENT" : po.discountType);
                        setOrderDiscountValue(po.discountType === "NONE" ? "" : String(po.discountValue));
                        setShowOrderDiscountModal(true);
                      }}
                    >
                      <Percent className="h-3 w-3" />
                      <span>Edit</span>
                    </Button>
                  )}
                </div>
              </div>
              {po.extraLinesTotal > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Extra Charges</span>
                  <span className="font-mono">+{formatMoney(po.extraLinesTotal)} {po.currency}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-1.5 text-[15px] font-semibold">
                <span>Net Total</span>
                <span className="font-mono">{formatMoney(po.totalAmount)} {po.currency}</span>
              </div>
            </div>
          </div>
        </Card>

        {/* Dialog: Edit PO Line */}
        <FormModal
          open={Boolean(editLine)}
          onOpenChange={(open) => !open && setEditLine(null)}
          title={`Edit Line · ${editLine?.supplierSku ?? ""}`}
          maxWidthClass="sm:max-w-md"
          busy={savingEditLine}
          submitLabel={savingEditLine ? "Saving…" : "Save Changes"}
          onSubmit={handleEditLineSubmit}
        >
          {editLine && (
            <>
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
                <span className="font-medium text-foreground">
                  {editLine.partIpn} · {editLine.partName}
                </span>
                <StockSummaryPopover
                  partId={editLine.partId}
                  supplierPartId={editLine.supplierPartId}
                  supplierId={po.supplierId}
                  quantity={editLineQty}
                  context="po"
                  triggerVariant="pill"
                  onApplyPrice={(p) => setEditLinePrice(formatDecimalPriceInput(p))}
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <FormField label="Qty (Packs)" required>
                  <Input
                    type="number"
                    step="any"
                    min="0.0001"
                    required
                    value={editLineQty}
                    onChange={(e) => setEditLineQty(e.target.value)}
                    className="font-mono"
                  />
                </FormField>
                <FormField label={`Unit Price (${po.currency})`}>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    value={editLinePrice}
                    onChange={(e) => setEditLinePrice(e.target.value)}
                    className="font-mono"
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
                    className="font-mono"
                  />
                </FormField>
              </div>
            </>
          )}
        </FormModal>

        {/* Dialog: Order-Level Discount */}
        <FormModal
          open={showOrderDiscountModal}
          onOpenChange={setShowOrderDiscountModal}
          title={`Order Discount · ${po.reference}`}
          maxWidthClass="sm:max-w-sm"
          busy={savingOrderDiscount}
          submitLabel={savingOrderDiscount ? "Saving…" : "Apply Discount"}
          onSubmit={handleOrderDiscountSubmit}
        >
          <OrderDiscountFields
            discountType={orderDiscountType}
            discountValue={orderDiscountValue}
            currency={po.currency}
            typeLabel="Discount Type"
            percentValueLabel="Percent (%)"
            fixedValueLabel={`Amount (${po.currency})`}
            resetValueOnNone="0"
            onChange={({ discountType, discountValue }) => {
              setOrderDiscountType(discountType);
              setOrderDiscountValue(discountValue);
            }}
          />
        </FormModal>

        {/* Dialog: Receive Items into Stock */}
        <FormModal
          open={Boolean(receiveLine)}
          onOpenChange={(open) => !open && setReceiveLine(null)}
          title={`Receive into Stock · ${receiveLine?.partIpn ?? ""}`}
          maxWidthClass="sm:max-w-md"
          error={recvError}
          busy={receiving}
          submitVariant="success"
          submitDisabled={!recvLocationId || !recvDate}
          submitLabel={receiving ? "Receiving…" : "Confirm Receipt"}
          onSubmit={handleReceiveSubmit}
        >
          {receiveLine && (
            <>
              <div className="flex items-start justify-between gap-2 rounded-[8px] bg-background p-3 text-[12px]">
                <div>
                  <div>
                    Remaining: <strong>{receiveLine.remaining}</strong> packs (×{" "}
                    {receiveLine.packQuantity} {receiveLine.partUnit}/pack)
                  </div>
                  <div className="mt-0.5 font-mono text-primary">
                    Receiving {Number(recvQtyPacks || 0) * receiveLine.packQuantity}{" "}
                    {receiveLine.partUnit} into warehouse stock
                  </div>
                </div>
                <StockSummaryPopover
                  partId={receiveLine.partId}
                  supplierPartId={receiveLine.supplierPartId}
                  supplierId={po.supplierId}
                  context="po"
                  triggerVariant="pill"
                />
              </div>

              <FormField label="Quantity (Packs)" required>
                <Input
                  type="number"
                  step="any"
                  min="0.0001"
                  max={receiveLine.remaining}
                  required
                  value={recvQtyPacks}
                  onChange={(e) => setRecvQtyPacks(e.target.value)}
                  className="font-mono"
                />
              </FormField>

              <FormField label="Destination Bin" required>
                <Combobox
                  value={recvLocationId}
                  onValueChange={setRecvLocationId}
                  placeholder="Select warehouse bin…"
                  searchPlaceholder="Search bins…"
                  options={locations
                    .filter((l) => !l.structural)
                    .map((l) => ({ value: l.id, label: l.pathString }))}
                />
              </FormField>

              <FormField label="Received On" required hint="Credit days count from this date.">
                <Input
                  type="date"
                  aria-label="Received On"
                  required
                  max={today}
                  value={recvDate}
                  onChange={(e) => setRecvDate(e.target.value)}
                />
              </FormField>

              <FormField label="Batch / Lot Code">
                <Input
                  type="text"
                  maxLength={100}
                  value={recvBatchCode}
                  onChange={(e) => setRecvBatchCode(e.target.value)}
                  placeholder="LOT-RECV-01"
                  className="font-mono"
                />
              </FormField>
            </>
          )}
        </FormModal>

        {/* Dialog: Printable PO Document Preview */}
        <PurchaseOrderDocumentDialog
          open={showDocDialog}
          onOpenChange={setShowDocDialog}
          order={po}
          buyerName={me?.tenantName ?? "IMS Store"}
        />

        {/* Dialog: Bulk Receive Lines */}
        <PurchaseOrderBulkReceiveDialog
          open={Boolean(bulkReceiveLines)}
          onOpenChange={(open) => !open && setBulkReceiveLines(null)}
          po={po}
          lines={bulkReceiveLines ?? []}
          today={today}
          locations={locations}
          onReceived={async () => {
            setSelectedLines([]);
            setSelectionResetKey((k) => k + 1);
            await loadAll();
          }}
        />

        <BulkActionBar
          selectedCount={selectedLines.length}
          onClear={() => {
            setSelectedLines([]);
            setSelectionResetKey((k) => k + 1);
          }}
        >
          <Button
            type="button"
            variant="success"
            size="sm"
            onClick={() => setBulkReceiveLines(selectedLines)}
          >
            <PackageCheck className="h-4 w-4" />
            <span>Receive {selectedLines.length} Line{selectedLines.length === 1 ? "" : "s"}</span>
          </Button>
        </BulkActionBar>

        {/* Confirm Cancel PO */}
        <ConfirmDialog
          open={confirmCancelOpen}
          onOpenChange={setConfirmCancelOpen}
          title={partlyReceived ? `Close remaining quantity on ${po.reference}?` : `Cancel purchase order ${po.reference}?`}
          description={
            partlyReceived
              ? "The order will end at the quantity already received. You still owe the supplier for it. Use a supplier return to send goods back."
              : "This will cancel the purchase order and remove its quantity on order."
          }
          cancelLabel="Keep Order"
          confirmLabel={partlyReceived ? "Close Remaining" : "Cancel Order"}
          onConfirm={() => {
            setConfirmCancelOpen(false);
            void handleTransition(partlyReceived ? "close-remaining" : "cancel");
          }}
        />

        {/* Confirm Remove Line */}
        <ConfirmDialog
          open={Boolean(removeLineTarget)}
          onOpenChange={(open) => !open && setRemoveLineTarget(null)}
          title="Remove line item?"
          description={
            <>
              Remove{" "}
              <strong className="text-foreground">
                {removeLineTarget?.partIpn} ({removeLineTarget?.supplierSku})
              </strong>{" "}
              from this purchase order?
            </>
          }
          confirmLabel="Remove Line"
          onConfirm={() => {
            if (removeLineTarget) {
              void handleRemoveLine(removeLineTarget.id);
              setRemoveLineTarget(null);
            }
          }}
        />

        {/* Supplier Payments & Credit Notes Card */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold">Supplier Payments &amp; Credit Notes</h2>
                <PaymentStatusBadge
                  paymentStatus={po.paymentStatus}
                  overdue={po.overdue}
                  daysOverdue={po.daysOverdue}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                <strong>{termsLabel(po.paymentTerms)}</strong>
                {dueLabel(po) && ` · Due ${dueLabel(po)}`}
                {po.lastDeliveryDate && ` · Latest receipt ${formatDate(po.lastDeliveryDate)}`}
                {hasPermission("ORDER:UPDATE") && po.status !== "CANCELLED" && !isWalkIn && (
                  <button
                    type="button"
                    className="ml-2 text-primary underline"
                    onClick={() => {
                      setTermsValue((po.paymentTerms as PaymentTerms) || "DUE_ON_RECEIPT");
                      setTermsDueDate(po.dueDate ?? "");
                      setShowTermsModal(true);
                    }}
                  >
                    Edit Terms
                  </button>
                )}
              </p>
            </div>
            {hasPermission("ORDER:UPDATE") && po.status !== "CANCELLED" && Number(po.balanceDue ?? 0) > 0 && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setPayAmount(Number(po.balanceDue ?? 0).toFixed(2));
                  setPayMethod(isWalkIn ? "CASH" : "BANK_TRANSFER");
                  setPayRef("");
                  setPayNotes("");
                  payAccount.reset();
                  setShowPayModal(true);
                }}
              >
                <CreditCard className="h-3.5 w-3.5" /> Record Supplier Payment
              </Button>
            )}
          </div>

          <ResponsiveSubTable
            data={po.payments ?? []}
            getRowKey={(p) => p.id}
            emptyTitle="No supplier payments recorded yet."
            columns={buildPaymentHistoryColumns<PurchaseOrderPaymentView>({
              refHeader: "Reference / RTV",
              getReference: (p) => p.sourceRtvReference || p.reference || "—",
              renderActions: (p) => renderVoidPaymentButton(p),
            })}
            renderMobileCard={(p) => (
              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-medium ${p.voided ? "line-through text-muted-foreground" : ""}`}>
                    {p.paymentMethod} {p.voided ? "(VOIDED)" : ""}
                  </span>
                  <span className={`font-mono font-semibold ${p.voided ? "line-through text-muted-foreground" : ""}`}>
                    {Number(p.amount).toFixed(2)} {p.currency}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-muted-foreground">
                  <span className="font-mono truncate">{p.sourceRtvReference || p.reference || "—"}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span>{p.paidAt.slice(0, 10)}</span>
                    {renderVoidPaymentButton(p)}
                  </div>
                </div>
              </div>
            )}
          />
        </Card>

        <VoidPaymentDialog target={voidTarget} onClose={() => setVoidTarget(null)} onVoided={loadAll} />

        <FormModal
          open={showTermsModal}
          onOpenChange={setShowTermsModal}
          title="Edit Payment Terms"
          busy={savingTerms}
          submitLabel="Save Terms"
          submitDisabled={termsValue === "CUSTOM" && !termsDueDate}
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingTerms(true);
            try {
              await apiFetch(`/api/v1/purchase-orders/${po.id}/payment-terms`, {
                method: "PATCH",
                body: JSON.stringify({
                  paymentTerms: termsValue,
                  dueDate: dueDateForTerms(termsValue, termsDueDate),
                }),
              });
              setShowTermsModal(false);
              toast.success("Payment terms updated");
              await loadAll();
            } catch (err) {
              toastApiError(err, "Failed to update payment terms");
            } finally {
              setSavingTerms(false);
            }
          }}
        >
          <PaymentTermsFields
            side="purchase"
            terms={termsValue}
            dueDate={termsDueDate}
            lastDeliveryDate={po.lastDeliveryDate}
            onTermsChange={setTermsValue}
            onDueDateChange={setTermsDueDate}
          />
        </FormModal>

        <FormModal
          open={showPayModal}
          onOpenChange={setShowPayModal}
          title="Record Supplier Payment"
          busy={payBusy}
          submitLabel="Record Payment"
          submitDisabled={payAccount.missing}
          onSubmit={async (e) => {
            e.preventDefault();
            setPayBusy(true);
            try {
              await apiFetch(`/api/v1/purchase-orders/${po.id}/payments`, {
                method: "POST",
                body: JSON.stringify({
                  amount: Number(payAmount),
                  paymentMethod: payMethod,
                  reference: payRef.trim() || null,
                  notes: payNotes.trim() || null,
                  ...payAccount.body,
                }),
              });
              setShowPayModal(false);
              toast.success("Supplier payment recorded");
              await loadAll();
            } catch (err) {
              toastApiError(err, "Failed to record supplier payment");
            } finally {
              setPayBusy(false);
            }
          }}
        >
          <FormField label="Amount" required>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              max={Number(po.balanceDue ?? 0)}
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
                <SelectItem value="CHECK">Check</SelectItem>
                <SelectItem value="CARD">Card</SelectItem>
                {!isWalkIn && <SelectItem value="SUPPLIER_CREDIT_NOTE">Supplier Credit Note (FIFO)</SelectItem>}
                <SelectItem value="OTHER">Other</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          {payAccount.field}
          <FormField label="Reference">
            <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
          </FormField>
          <FormField label="Notes">
            <Input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
          </FormField>
        </FormModal>
      </div>
    </FeatureGate>
  );
}
