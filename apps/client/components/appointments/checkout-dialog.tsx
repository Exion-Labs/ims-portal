"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  apiFetch,
  type AppointmentCheckoutResult,
  type AppointmentView,
  type CreditLimitDetails,
  type OrderDiscountType,
  type SalesOrderView,
} from "@ims/api-client";
import {
  AsyncCombobox,
  Button,
  FormField,
  FormModal,
  formatMoney,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  toastApiError,
  type ComboboxOption,
} from "@ims/ui";
import { Plus, X } from "lucide-react";
import { MoneyAccountSelect, usePaymentAccounts } from "@/components/finance/money-account-field";
import { CreditLimitDialog, creditLimitDetails } from "@/components/credit-limit-dialog";
import { OrderDiscountFields } from "@/components/order-discount-fields";
import { SalesInvoiceDialog } from "@/components/sales-invoice-dialog";
import { fetchCompanyOptions, fetchPartOptions, type PartOptionMeta, resolveCompanyOption } from "@/lib/async-pickers";
import { useEntitlements } from "@/lib/entitlements";
import { MONEY_METHODS, movesMoney } from "@/lib/finance";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";
import { computeCheckoutTotals, type CheckoutRow } from "./checkout-helpers";

type BillTo = "walkin" | "save" | "existing";

interface PaymentRow {
  key: string;
  method: string;
  /** Null follows the remaining balance until staff type an amount. */
  amount: string | null;
  /** Unset follows the usual account of the method until staff select another. */
  accountId?: string;
}

let nextKey = 0;
const newKey = () => `row-${nextKey++}`;

function rowsFromAppointment(apt: AppointmentView): CheckoutRow[] {
  return apt.services.map((s) => ({
    key: newKey(),
    partId: s.partId,
    name: s.serviceName,
    kind: "SERVICE",
    quantity: "1",
    unitPrice: s.unitPrice == null ? "" : String(Number(s.unitPrice)),
    available: null,
  }));
}

export function AppointmentCheckoutDialog({
  appointment,
  onOpenChange,
  onCheckedOut,
}: {
  appointment: AppointmentView | null;
  onOpenChange: (open: boolean) => void;
  onCheckedOut: (updated: AppointmentView) => void;
}) {
  const { me, hasPermission } = useEntitlements();
  const currency = me?.baseCurrency ?? "LKR";
  const { booksStarted, usualAccount } = usePaymentAccounts();

  const [rows, setRows] = useState<CheckoutRow[]>([]);
  const [discountType, setDiscountType] = useState<OrderDiscountType>("NONE");
  const [discountValue, setDiscountValue] = useState("");
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [billTo, setBillTo] = useState<BillTo>("walkin");
  const [customerId, setCustomerId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creditBlock, setCreditBlock] = useState<CreditLimitDetails | null>(null);
  const [invoice, setInvoice] = useState<SalesOrderView | null>(null);

  const { getKey, reset: resetKey } = useIdempotencyKey();
  /** The last request sent. Null makes the next submit use a new idempotency key. */
  const lastBody = useRef<string | null>(null);

  useEffect(() => {
    lastBody.current = null;
    if (!appointment) return;
    setRows(rowsFromAppointment(appointment));
    setDiscountType("NONE");
    setDiscountValue("");
    setPayments([{ key: newKey(), method: "CASH", amount: null }]);
    setBillTo("walkin");
    setCustomerId("");
    setError(null);
    setCreditBlock(null);
  }, [appointment]);

  const fetchServices = useMemo(
    () => fetchPartOptions({ itemType: "SERVICE", salable: true, active: true, baseCurrency: currency }),
    [currency]
  );
  const fetchGoods = useMemo(
    () => fetchPartOptions({ itemType: "GOODS", salable: true, active: true, baseCurrency: currency }),
    [currency]
  );
  const fetchCustomers = useMemo(() => fetchCompanyOptions({ customer: true }), []);

  const isGuest = !appointment?.customerId;
  const isWalkInBill = isGuest && billTo === "walkin";
  const { subtotal, discount, total } = computeCheckoutTotals(rows, discountType, Number(discountValue));

  const typedPaid = payments.reduce((sum, p) => sum + (p.amount == null ? 0 : Number(p.amount) || 0), 0);
  const remaining = Math.max(0, Math.round((total - typedPaid) * 100) / 100);
  const followingKey = payments.find((p) => p.amount == null)?.key;
  const paymentAmount = (p: PaymentRow) =>
    p.amount == null ? (p.key === followingKey ? remaining : 0) : Number(p.amount) || 0;
  const paid = payments.reduce((sum, p) => sum + paymentAmount(p), 0);
  const needsAccount = (p: PaymentRow) => booksStarted && movesMoney(p.method);
  const accountOf = (p: PaymentRow) => p.accountId ?? usualAccount(p.method);
  const balance = Math.round((total - paid) * 100) / 100;

  const invalidRow = rows.some(
    (r) => !(Number(r.quantity) > 0) || r.unitPrice.trim() === "" || !(Number(r.unitPrice) >= 0)
  );
  const shortRow = rows.find((r) => r.available != null && Number(r.quantity) > r.available);
  const problem = rows.length === 0
    ? "Add at least one service or product."
    : invalidRow
      ? "Enter a quantity and a price for every item."
      : shortRow
        ? `Only ${shortRow.available} of ${shortRow.name} available.`
        : discountType === "PERCENT" && Number(discountValue) > 100
          ? "The discount cannot exceed 100%."
          : discountType === "FIXED" && Number(discountValue) > subtotal
            ? "The discount cannot exceed the subtotal."
            : balance < 0
              ? "Payments exceed the total."
              : isWalkInBill && balance > 0
                ? "A walk-in guest must pay in full."
                : isGuest && billTo === "existing" && !customerId
                  ? "Select the client to bill."
                  : payments.some((p) => paymentAmount(p) > 0 && needsAccount(p) && !accountOf(p))
                    ? "Select the cash or bank account of each payment."
                    : null;

  function addItem(kind: CheckoutRow["kind"], option?: ComboboxOption) {
    const meta = option?.meta as PartOptionMeta | undefined;
    if (!meta) return;
    if (kind === "GOODS" && meta.part.trackable) {
      setError(`${meta.part.name} is tracked by serial number. Sell it from a sales order.`);
      return;
    }
    setError(null);
    const priceCurrency = meta.part.metadata?.currency;
    const price = !priceCurrency || priceCurrency === currency ? meta.sellingPrice : null;
    setRows((prev) => [
      ...prev,
      {
        key: newKey(),
        partId: meta.part.id,
        name: meta.part.name,
        kind,
        quantity: "1",
        unitPrice: price == null ? "" : String(price),
        available: kind === "GOODS" && meta.stockSummary ? Number(meta.stockSummary.availableStock) : null,
      },
    ]);
  }

  function updateRow(key: string, patch: Partial<CheckoutRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function updatePayment(key: string, patch: Partial<PaymentRow>) {
    setPayments((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  }

  function changeBillTo(next: BillTo) {
    setBillTo(next);
    if (next === "walkin") {
      setPayments((prev) => prev.map((p) => (p.method === "AUTO_CREDIT" ? { ...p, method: "CASH" } : p)));
    }
  }

  async function submit(creditApprovalReason: string | null) {
    if (!appointment || problem) return;
    const toLines = (kind: CheckoutRow["kind"]) =>
      rows
        .filter((r) => r.kind === kind)
        .map((r) => ({ partId: r.partId, quantity: Number(r.quantity), unitPrice: Number(r.unitPrice) }));

    const body = JSON.stringify({
      customerId: isGuest && billTo === "existing" ? customerId : null,
      saveAsClient: isGuest && billTo === "save",
      services: toLines("SERVICE"),
      goods: toLines("GOODS"),
      discountType,
      discountValue: discountType === "NONE" ? 0 : Number(discountValue) || 0,
      payments: payments
        .map((p) => ({
          method: p.method,
          amount: paymentAmount(p),
          ...(needsAccount(p) ? { moneyAccountId: accountOf(p) } : {}),
        }))
        .filter((p) => p.amount > 0),
      ...(creditApprovalReason ? { creditApprovalReason } : {}),
    });
    // The server replays a repeated key, and refuses it when the request differs.
    if (lastBody.current !== body) {
      resetKey();
      lastBody.current = body;
    }

    setError(null);
    setCreditBlock(null);
    setBusy(true);
    try {
      const result = await apiFetch<AppointmentCheckoutResult>(
        `/api/v1/appointments/${appointment.id}/checkout`,
        {
          method: "POST",
          body,
          idempotencyKey: getKey(),
        }
      );
      lastBody.current = null;
      toast.success("Checkout complete", { description: result.order.reference });
      onCheckedOut(result.appointment);
      onOpenChange(false);
      setInvoice(result.order);
    } catch (err) {
      const details = creditLimitDetails(err);
      if (details) {
        setCreditBlock(details);
        return;
      }
      setError(err instanceof Error ? err.message : "Checkout failed");
      toastApiError(err, "Checkout failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <FormModal
        open={Boolean(appointment)}
        onOpenChange={onOpenChange}
        title={appointment ? `Checkout · ${appointment.reference}` : "Checkout"}
        description={appointment?.customerName ?? appointment?.guestName ?? "Walk-in"}
        error={error}
        busy={busy}
        maxWidthClass="sm:max-w-2xl"
        submitDisabled={Boolean(problem)}
        submitLabel={busy ? "Processing…" : "Complete Checkout"}
        onSubmit={(e) => {
          e.preventDefault();
          return submit(null);
        }}
      >
        {isGuest && (
          <FormField label="Bill To">
            <Select value={billTo} onValueChange={(v) => changeBillTo(v as BillTo)}>
              <SelectTrigger aria-label="Bill To">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="walkin">Walk-in guest (pays in full)</SelectItem>
                {hasPermission("COMPANY:CREATE") && (
                  <SelectItem value="save">Save {appointment?.guestName ?? "guest"} as a new client</SelectItem>
                )}
                <SelectItem value="existing">Existing client</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        )}
        {isGuest && billTo === "existing" && (
          <FormField label="Client" required>
            <AsyncCombobox
              title="Select Client"
              value={customerId}
              fetchOptions={fetchCustomers}
              resolveSelected={resolveCompanyOption}
              onValueChange={setCustomerId}
              placeholder="Select client…"
              searchPlaceholder="Search clients…"
            />
          </FormField>
        )}

        <div className="space-y-2">
          {rows.map((r) => (
            <div
              key={r.key}
              className="flex flex-wrap items-center gap-2 rounded-[8px] border border-border px-3 py-2 text-[13px]"
            >
              <div className="min-w-[140px] flex-1">
                <div className="truncate font-medium text-foreground" title={r.name}>{r.name}</div>
                <div className="text-xs text-muted-foreground">
                  {r.kind === "SERVICE" ? "Service" : r.available == null ? "Product" : `Product · ${r.available} available`}
                </div>
              </div>
              <Input
                type="number"
                min="0"
                step="any"
                aria-label={`Quantity of ${r.name}`}
                className="w-[72px]"
                value={r.quantity}
                onChange={(e) => updateRow(r.key, { quantity: e.target.value })}
              />
              <Input
                type="number"
                min="0"
                step="any"
                aria-label={`Price of ${r.name}`}
                placeholder="Price"
                className="w-[110px]"
                value={r.unitPrice}
                onChange={(e) => updateRow(r.key, { unitPrice: e.target.value })}
              />
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Remove ${r.name}`}
                onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <AsyncCombobox
              title="Add Service"
              value=""
              fetchOptions={fetchServices}
              onValueChange={(_, option) => addItem("SERVICE", option)}
              placeholder="Add service…"
              searchPlaceholder="Search services…"
            />
            <AsyncCombobox
              title="Add Product"
              value=""
              fetchOptions={fetchGoods}
              onValueChange={(_, option) => addItem("GOODS", option)}
              placeholder="Add product…"
              searchPlaceholder="Search products…"
            />
          </div>
        </div>

        <OrderDiscountFields
          discountType={discountType}
          discountValue={discountValue}
          currency={currency}
          typeLabel="Discount"
          onChange={(next) => {
            setDiscountType(next.discountType);
            setDiscountValue(next.discountValue);
          }}
        />

        <FormField label="Payment">
          <div className="space-y-2">
            {payments.map((p, index) => (
              <div key={p.key} className="flex flex-wrap items-center gap-2">
                <Select value={p.method} onValueChange={(method) => updatePayment(p.key, { method, accountId: undefined })}>
                  <SelectTrigger className="min-w-[130px] flex-1" aria-label={`Payment method ${index + 1}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONEY_METHODS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                    ))}
                    {!isWalkInBill && <SelectItem value="AUTO_CREDIT">Client Credit</SelectItem>}
                  </SelectContent>
                </Select>
                {needsAccount(p) && (
                  <MoneyAccountSelect
                    className="min-w-[130px] flex-1"
                    label={`Payment account ${index + 1}`}
                    value={accountOf(p)}
                    onChange={(accountId) => updatePayment(p.key, { accountId })}
                  />
                )}
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  aria-label={`Payment amount ${index + 1}`}
                  className="w-[140px]"
                  value={p.amount ?? String(paymentAmount(p))}
                  onChange={(e) => updatePayment(p.key, { amount: e.target.value })}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove payment ${index + 1}`}
                  onClick={() => setPayments((prev) => prev.filter((x) => x.key !== p.key))}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={payments.length >= 10}
              onClick={() =>
                setPayments((prev) => [
                  ...prev,
                  { key: newKey(), method: prev.length === 0 ? "CASH" : "CARD", amount: followingKey ? "" : null },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" /> {payments.length === 0 ? "Add payment" : "Split payment"}
            </Button>
          </div>
        </FormField>

        <div className="space-y-1 rounded-[8px] border border-border bg-muted/40 px-3 py-2 text-[13px] tabular-nums">
          {discount > 0 && (
            <>
              <TotalRow label="Subtotal" value={`${currency} ${formatMoney(subtotal)}`} />
              <TotalRow label="Discount" value={`-${currency} ${formatMoney(discount)}`} />
            </>
          )}
          <TotalRow label="Total" value={`${currency} ${formatMoney(total)}`} strong />
          {balance > 0 && !isWalkInBill && (
            <TotalRow label="Left on client account" value={`${currency} ${formatMoney(balance)}`} />
          )}
          {problem && <p className="pt-1 text-xs text-destructive">{problem}</p>}
        </div>
      </FormModal>

      <CreditLimitDialog
        details={creditBlock}
        customerName={appointment?.customerName ?? "the client"}
        canApprove={hasPermission("ORDER:CREDIT_APPROVE")}
        busy={busy}
        paymentLabel="Change Payment"
        onClose={() => setCreditBlock(null)}
        onPayment={() => setCreditBlock(null)}
        onApprove={(reason) => void submit(reason)}
      />

      {invoice && (
        <SalesInvoiceDialog
          open
          onOpenChange={(open) => {
            if (!open) setInvoice(null);
          }}
          order={invoice}
          sellerName={me?.tenantName ?? "IMS Store"}
          businessVertical={me?.businessVertical}
          shop={me}
        />
      )}
    </>
  );
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? "text-[15px] font-semibold" : "text-muted-foreground"}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
