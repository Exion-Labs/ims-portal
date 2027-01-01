"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  apiFetch,
  CompanyView,
  CustomerPaymentReceiptView,
  PageResponse,
  SalesOrderView,
} from "@ims/api-client";
import {
  AsyncCombobox,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  toastApiError,
} from "@ims/ui";
import { dueLabel } from "@/lib/payment-terms";
import { useMoneyAccount } from "@/components/finance/money-account-field";
import { fetchCompanyOptions, resolveCompanyOption } from "@/lib/async-pickers";

export interface ReceiveCustomerPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCustomerId?: string;
  defaultCustomerName?: string;
  defaultCurrency?: string;
  onSuccess?: (receipt: CustomerPaymentReceiptView) => void;
}

export function ReceiveCustomerPaymentDialog({
  open,
  onOpenChange,
  defaultCustomerId,
  defaultCustomerName,
  defaultCurrency = "LKR",
  onSuccess,
}: ReceiveCustomerPaymentDialogProps) {
  const fetchCustomers = useMemo(() => fetchCompanyOptions({ customer: true }), []);
  const [customerId, setCustomerId] = useState(defaultCustomerId ?? "");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState((defaultCurrency || "LKR").toUpperCase());
  const [resolvedCustomerCurrency, setResolvedCustomerCurrency] = useState<string | null>(null);
  const currencyOverriddenRef = useRef(false);
  const [initializedForOpen, setInitializedForOpen] = useState(false);
  const loadOrdersSeqRef = useRef(0);
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER");
  const account = useMoneyAccount(paymentMethod);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [autoFifo, setAutoFifo] = useState(true);
  const [openOrders, setOpenOrders] = useState<SalesOrderView[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [manualAllocations, setManualAllocations] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const effectiveCurrency = (
    currency.trim() ||
    resolvedCustomerCurrency ||
    defaultCurrency ||
    "LKR"
  ).toUpperCase();

  useEffect(() => {
    if (!open) {
      loadOrdersSeqRef.current += 1;
      setInitializedForOpen(false);
      setLoadingOrders(false);
      setOpenOrders([]);
      return;
    }
    currencyOverriddenRef.current = false;
    setCustomerId(defaultCustomerId ?? "");
    setCurrency((defaultCurrency || "LKR").toUpperCase());
    setResolvedCustomerCurrency(null);
    setAmount("");
    setReference("");
    setNotes("");
    setAutoFifo(true);
    setManualAllocations({});
    setInitializedForOpen(true);
  }, [open, defaultCustomerId, defaultCurrency]);

  useEffect(() => {
    if (!open || !initializedForOpen || !customerId) {
      setResolvedCustomerCurrency(null);
      return;
    }
    let active = true;
    apiFetch<CompanyView>(`/api/v1/companies/${customerId}`)
      .then((company) => {
        if (!active) return;
        const custCurrency = company.defaultCurrency?.trim().toUpperCase() || null;
        setResolvedCustomerCurrency(custCurrency);
        if (!currencyOverriddenRef.current) {
          setCurrency(custCurrency || (defaultCurrency || "LKR").toUpperCase());
        }
      })
      .catch(() => {
        if (!active) return;
        setResolvedCustomerCurrency(null);
        if (!currencyOverriddenRef.current) {
          setCurrency((defaultCurrency || "LKR").toUpperCase());
        }
      });
    return () => {
      active = false;
    };
  }, [open, initializedForOpen, customerId, defaultCurrency]);

  useEffect(() => {
    setManualAllocations({});
  }, [customerId, effectiveCurrency]);

  const loadOpenOrders = useCallback(async (cid: string, curr: string) => {
    const seq = ++loadOrdersSeqRef.current;
    if (!cid) {
      setOpenOrders([]);
      setLoadingOrders(false);
      return;
    }
    setLoadingOrders(true);
    try {
      const page = await apiFetch<PageResponse<SalesOrderView>>(
        `/api/v1/sales-orders?customerId=${cid}&size=100`
      );
      if (seq !== loadOrdersSeqRef.current) return;
      const filtered = page.content
        .filter(
          (so) =>
            so.status !== "CANCELLED" &&
            Number(so.balanceDue ?? 0) > 0 &&
            (!curr || so.currency.toUpperCase() === curr.toUpperCase())
        )
        .sort((a, b) => {
          const da = a.dueDate ?? a.orderDate ?? a.createdAt;
          const db = b.dueDate ?? b.orderDate ?? b.createdAt;
          return da.localeCompare(db);
        });
      setOpenOrders(filtered);
    } catch {
      if (seq !== loadOrdersSeqRef.current) return;
      setOpenOrders([]);
    } finally {
      if (seq === loadOrdersSeqRef.current) {
        setLoadingOrders(false);
      }
    }
  }, []);

  useEffect(() => {
    if (open && initializedForOpen && customerId) {
      loadOpenOrders(customerId, effectiveCurrency);
    } else {
      loadOrdersSeqRef.current += 1;
      setOpenOrders([]);
      setLoadingOrders(false);
    }
  }, [open, initializedForOpen, customerId, effectiveCurrency, loadOpenOrders]);

  const numericAmount = Math.max(0, Number(amount) || 0);

  const previewAllocations = useMemo(() => {
    if (autoFifo) {
      let rem = numericAmount;
      const map: Record<string, number> = {};
      for (const so of openOrders) {
        if (rem <= 0) {
          map[so.id] = 0;
          continue;
        }
        const due = Number(so.balanceDue ?? 0);
        const take = Math.min(rem, due);
        map[so.id] = Math.round(take * 10000) / 10000;
        rem = Math.round((rem - take) * 10000) / 10000;
      }
      return map;
    }
    const map: Record<string, number> = {};
    for (const so of openOrders) {
      map[so.id] = Math.max(0, Number(manualAllocations[so.id] ?? 0) || 0);
    }
    return map;
  }, [autoFifo, numericAmount, openOrders, manualAllocations]);

  const totalAllocated = useMemo(
    () =>
      Object.values(previewAllocations).reduce((acc, v) => acc + (Number(v) || 0), 0),
    [previewAllocations]
  );

  const unappliedExcess = Math.max(0, Math.round((numericAmount - totalAllocated) * 10000) / 10000);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customerId) {
      toast.error("Please select a customer");
      return;
    }
    if (numericAmount <= 0) {
      toast.error("Payment amount must be greater than 0");
      return;
    }
    if (!autoFifo && totalAllocated > numericAmount + 0.0001) {
      toast.error("Sum of invoice allocations exceeds receipt amount");
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        customerId,
        amount: numericAmount,
        currency: effectiveCurrency,
        paymentMethod,
        reference: reference.trim() || null,
        notes: notes.trim() || null,
        ...account.body,
      };
      if (!autoFifo) {
        payload.allocations = openOrders
          .filter((so) => (previewAllocations[so.id] ?? 0) > 0)
          .map((so) => ({
            salesOrderId: so.id,
            amount: previewAllocations[so.id],
          }));
      }
      const created = await apiFetch<CustomerPaymentReceiptView>(
        "/api/v1/sales-orders/customer-receipts",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
      toast.success(`Receipt ${created.receiptNumber} recorded`, {
        description:
          created.unappliedAmount > 0
            ? `${created.currency} ${created.unappliedAmount.toFixed(2)} saved as Customer Advance`
            : "Applied to open invoices",
      });
      onOpenChange(false);
      onSuccess?.(created);
    } catch (err) {
      toastApiError(err, "Failed to record customer payment");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Receive Customer Payment (Lump-Sum Receipt)</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Customer" required>
              {defaultCustomerId ? (
                <Input value={defaultCustomerName || defaultCustomerId} disabled />
              ) : (
                <AsyncCombobox
                  title="Select Customer"
                  value={customerId}
                  onValueChange={setCustomerId}
                  fetchOptions={fetchCustomers}
                  resolveSelected={resolveCompanyOption}
                  placeholder="Select customer..."
                />
              )}
            </FormField>

            <FormField label="Payment Amount" required>
              <div className="flex gap-2">
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  required
                />
                <Input
                  className="w-20 font-mono uppercase"
                  maxLength={3}
                  value={currency}
                  onChange={(e) => {
                    currencyOverriddenRef.current = true;
                    setCurrency(e.target.value.toUpperCase());
                  }}
                />
              </div>
            </FormField>

            <FormField label="Payment Method" required>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BANK_TRANSFER">Bank Transfer / Wire</SelectItem>
                  <SelectItem value="CHECK">Check</SelectItem>
                  <SelectItem value="CASH">Cash</SelectItem>
                  <SelectItem value="CARD">Card</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            {account.field}

            <FormField label="Reference (Check # / Wire Ref)">
              <Input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. CHK-4012 or WIRE-8821"
              />
            </FormField>
          </div>

          <FormField label="Notes">
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional payment memo"
            />
          </FormField>

          <div className="rounded-lg border border-border p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-medium">
                Invoice Allocation Preview ({openOrders.length} open in {effectiveCurrency})
              </div>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoFifo}
                  onChange={(e) => setAutoFifo(e.target.checked)}
                />
                <span>Auto-Allocate FIFO (Oldest Due First)</span>
              </label>
            </div>

            {loadingOrders ? (
              <div className="text-xs text-muted-foreground py-4 text-center">
                Loading open invoices...
              </div>
            ) : openOrders.length === 0 ? (
              <div className="text-xs text-muted-foreground py-4 text-center">
                No open invoices in {effectiveCurrency}. Full amount will be stored as Customer Advance Credit.
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto border rounded-md">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="p-2 text-left">Order #</th>
                      <th className="p-2 text-left">Due Date</th>
                      <th className="p-2 text-right">Balance Due</th>
                      <th className="p-2 text-right">Allocated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {openOrders.map((so) => {
                      const allocVal = previewAllocations[so.id] ?? 0;
                      return (
                        <tr key={so.id}>
                          <td className="p-2 font-mono font-medium">
                            {so.reference}
                            {so.overdue && (
                              <span className="ml-1.5 text-[10px] text-[var(--status-danger-fg)] font-sans font-semibold">
                                OVERDUE {so.daysOverdue}d
                              </span>
                            )}
                          </td>
                          <td className="p-2 text-muted-foreground">
                            {dueLabel(so) ?? so.orderDate ?? "—"}
                          </td>
                          <td className="p-2 text-right font-mono">
                            {so.currency} {Number(so.balanceDue).toFixed(2)}
                          </td>
                          <td className="p-2 text-right">
                            {autoFifo ? (
                              <span className="font-mono font-semibold">
                                {allocVal.toFixed(2)}
                              </span>
                            ) : (
                              <Input
                                type="number"
                                step="0.01"
                                min="0"
                                max={so.balanceDue}
                                className="h-7 w-28 ml-auto text-right font-mono text-xs"
                                value={manualAllocations[so.id] ?? ""}
                                onChange={(e) =>
                                  setManualAllocations((prev) => ({
                                    ...prev,
                                    [so.id]: e.target.value,
                                  }))
                                }
                              />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap justify-between gap-2 pt-2 text-xs border-t border-border">
              <span>
                Allocated to Invoices:{" "}
                <strong className="font-mono">
                  {effectiveCurrency} {totalAllocated.toFixed(2)}
                </strong>
              </span>
              <span className={unappliedExcess > 0 ? "text-[var(--status-warning-fg)] font-medium" : "text-muted-foreground"}>
                Unapplied Excess → Customer Credit:{" "}
                <strong className="font-mono">
                  {effectiveCurrency} {unappliedExcess.toFixed(2)}
                </strong>
              </span>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || account.missing}>
              {submitting ? "Recording..." : "Record Receipt"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
