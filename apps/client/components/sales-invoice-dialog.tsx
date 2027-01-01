"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AddressView,
  apiFetch,
  CompanyView,
  ContactView,
  SalesOrderView,
} from "@ims/api-client";
import { formatMoney } from "@ims/ui";
import { dueLabel, termsLabel } from "@/lib/payment-terms";
import { customerLabel } from "@/lib/walk-in";
import { BillShop, CashCreditMemo } from "@/components/cash-credit-memo";
import { PrintDocumentDialog } from "@/components/print-document-dialog";
import { getSalesOrderStatusLabel } from "@/lib/vertical-labels";

export interface SalesInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: SalesOrderView;
  sellerName: string;
  businessVertical?: string | null;
  /** Shop details and bill style from the organization settings. */
  shop?: BillShop | null;
}

export function SalesInvoiceDialog({
  open,
  onOpenChange,
  order,
  sellerName,
  businessVertical,
  shop,
}: SalesInvoiceDialogProps) {
  const printRef = useRef<HTMLDivElement>(null);
  const [customer, setCustomer] = useState<CompanyView | null>(null);
  const [addresses, setAddresses] = useState<AddressView[]>([]);
  const [contacts, setContacts] = useState<ContactView[]>([]);

  useEffect(() => {
    if (!open || !order.customerId) return;
    let active = true;
    Promise.all([
      apiFetch<CompanyView>(`/api/v1/companies/${order.customerId}`).catch(() => null),
      apiFetch<AddressView[]>(`/api/v1/companies/${order.customerId}/addresses`).catch(() => []),
      apiFetch<ContactView[]>(`/api/v1/companies/${order.customerId}/contacts`).catch(() => []),
    ])
      .then(([c, addrs, cts]) => {
        if (!active) return;
        setCustomer(c);
        setAddresses(addrs);
        setContacts(cts);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, order.customerId]);

  const primaryAddress =
    addresses.find((a) => a.primaryBilling) ??
    addresses.find((a) => a.primaryShipping) ??
    addresses[0] ??
    null;
  const primaryContact =
    contacts.find((c) => c.primaryContact) ?? contacts[0] ?? null;

  const isMemo = shop?.billStyle === "CASH_CREDIT_MEMO";
  const shipped = order.shipments.filter((s) => s.shipped);
  // The memo lists the whole order, so it uses a shipment's number and date only when that one shipment completed it.
  const memoShipment = order.status === "SHIPPED" && shipped.length === 1 ? shipped[0]! : null;
  const latestShipped = isMemo
    ? memoShipment
    : (shipped.find((s) => s.invoiceNumber) ?? shipped[0] ?? order.shipments[0] ?? null);

  const invoiceNumber = latestShipped?.invoiceNumber || order.reference;
  const invoiceDate =
    latestShipped?.shipmentDate || (isMemo ? null : order.shipmentDate) || order.orderDate || order.createdAt.slice(0, 10);
  const isFinalInvoice = order.status === "SHIPPED" || Boolean(latestShipped?.invoiceNumber);

  const hasLineDiscounts = order.lines.some((l) => Number(l.discountPercent ?? 0) > 0);
  const subtotal = Number(order.subtotal ?? 0);
  const lineDiscountTotal = Number(order.lineDiscountTotal ?? 0);
  const orderDiscountAmount = Number(order.orderDiscountAmount ?? 0);
  const grandTotal = Number(order.totalAmount ?? 0);

  return (
    <PrintDocumentDialog
      open={open}
      onOpenChange={onOpenChange}
      dialogTitle="Customer Bill / Invoice Preview (A4)"
      documentTitle={`${isFinalInvoice ? "Invoice" : "Order Bill"} - ${invoiceNumber}`}
      printRef={printRef}
      printLabel="Print A4 Invoice"
      pdfUrl={`/api/v1/sales-orders/${order.id}/document.pdf`}
      pdfFilename={`${invoiceNumber}.pdf`}
      shareTitle={`${isFinalInvoice ? "Invoice" : "Order Bill"} ${invoiceNumber}`}
      shareText={`${isFinalInvoice ? "Invoice" : "Order Bill"} ${invoiceNumber} for ${customerLabel(order)} (${order.currency} ${formatMoney(grandTotal)})`}
    >
      {isMemo ? (
        <CashCreditMemo
          order={order}
          shop={shop}
          sellerName={sellerName}
          address={order.guestName ? null : primaryAddress}
          invoiceNumber={invoiceNumber}
          invoiceDate={invoiceDate}
        />
      ) : (
        <>
      <div className="doc-header flex items-start justify-between border-b-2 border-gray-900 pb-4 mb-5">
        <div>
          <div className="doc-org text-xl font-bold text-gray-900">
            {sellerName || "IMS Store"}
          </div>
          {shop?.tenantAddress && (
            <div className="text-xs text-gray-600" style={{ whiteSpace: "pre-line" }}>{shop.tenantAddress}</div>
          )}
          {shop?.tenantPhone && <div className="text-xs text-gray-600">Tel: {shop.tenantPhone}</div>}
        </div>
        <div className="text-right">
          <div className="doc-title text-xl font-bold tracking-wider text-gray-900">
            {isFinalInvoice ? "INVOICE" : "ORDER BILL"}
          </div>
          <div className="doc-meta mt-1 text-xs text-gray-600 space-y-0.5">
            <div>
              Invoice #: <span className="font-mono font-semibold text-gray-900">{invoiceNumber}</span>
            </div>
            <div>
              Order Ref: <span className="font-mono">{order.reference}</span>
            </div>
            {order.customerReference && (
              <div>
                Customer Ref: <span className="font-mono">{order.customerReference}</span>
              </div>
            )}
            <div>Date: {invoiceDate}</div>
            <div>Terms: {termsLabel(order.paymentTerms)}</div>
            {dueLabel(order) && <div>Payment Due: {dueLabel(order)}</div>}
          </div>
        </div>
      </div>

      <div className="doc-grid mb-5 flex justify-between gap-6 text-sm">
        <div>
          <div className="doc-box-label text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1">
            Bill To
          </div>
          <div className="font-semibold text-gray-900">{customerLabel(order)}</div>
          {order.guestPhone && <div className="text-xs text-gray-600">{order.guestPhone}</div>}
          {primaryContact && (
            <div className="text-xs text-gray-600">
              Attn: {primaryContact.name}
              {primaryContact.phone ? ` · ${primaryContact.phone}` : ""}
            </div>
          )}
          {primaryAddress ? (
            <div className="text-xs text-gray-600">
              <div>{primaryAddress.line1}</div>
              {primaryAddress.line2 && <div>{primaryAddress.line2}</div>}
              <div>
                {[primaryAddress.city, primaryAddress.stateRegion, primaryAddress.postalCode]
                  .filter(Boolean)
                  .join(", ")}
              </div>
              {primaryAddress.country && <div>{primaryAddress.country}</div>}
            </div>
          ) : (
            customer?.phone && <div className="text-xs text-gray-600">{customer.phone}</div>
          )}
          {customer?.email && <div className="text-xs text-gray-600">{customer.email}</div>}
          {customer?.taxId && (
            <div className="text-xs text-gray-600 font-mono">Tax ID: {customer.taxId}</div>
          )}
        </div>
      </div>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-gray-300 text-[11px] uppercase tracking-wider text-gray-500">
            <th className="py-2 px-1.5 text-left">#</th>
            <th className="py-2 px-1.5 text-left">Item</th>
            <th className="py-2 px-1.5 text-right">Qty</th>
            <th className="py-2 px-1.5 text-right">Unit Price ({order.currency})</th>
            {hasLineDiscounts && (
              <th className="py-2 px-1.5 text-right">Disc %</th>
            )}
            <th className="py-2 px-1.5 text-right">Total ({order.currency})</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {order.lines.map((line, idx) => {
            const unitPrice = Number(line.salePrice ?? 0);
            const lineTotal = Number(line.lineTotal ?? Number(line.quantity) * unitPrice);
            return (
              <tr key={line.id}>
                <td className="py-2 px-1.5 text-gray-500">{idx + 1}</td>
                <td className="py-2 px-1.5">
                  <div className="font-medium text-gray-900">{line.partName}</div>
                  {line.partIpn && (
                    <div className="font-mono text-xs text-gray-500">{line.partIpn}</div>
                  )}
                </td>
                <td className="num py-2 px-1.5 text-right font-mono">
                  {Number(line.quantity).toLocaleString()} {line.partUnit ?? ""}
                </td>
                <td className="num py-2 px-1.5 text-right font-mono">
                  {line.salePrice != null ? formatMoney(unitPrice) : "—"}
                </td>
                {hasLineDiscounts && (
                  <td className="num py-2 px-1.5 text-right font-mono">
                    {line.discountPercent > 0 ? `${Number(line.discountPercent)}%` : "—"}
                  </td>
                )}
                <td className="num py-2 px-1.5 text-right font-mono font-semibold">
                  {line.salePrice != null ? formatMoney(lineTotal) : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="doc-totals mt-5 ml-auto w-72 space-y-1.5 text-xs">
        <div className="doc-totals-row flex justify-between text-gray-600">
          <span>Subtotal</span>
          <span className="font-mono">
            {order.currency} {formatMoney(subtotal)}
          </span>
        </div>
        {lineDiscountTotal > 0 && (
          <div className="doc-totals-row flex justify-between text-emerald-700">
            <span>Line Discounts Included</span>
            <span className="font-mono">
              -{order.currency} {formatMoney(lineDiscountTotal)}
            </span>
          </div>
        )}
        {orderDiscountAmount > 0 && (
          <div className="doc-totals-row flex justify-between text-emerald-700">
            <span>
              Order Discount
              {order.discountType === "PERCENT" && order.discountValue > 0
                ? ` (${Number(order.discountValue)}%)`
                : ""}
            </span>
            <span className="font-mono">
              -{order.currency} {formatMoney(orderDiscountAmount)}
            </span>
          </div>
        )}
        <div className="doc-totals-grand flex items-baseline justify-between border-t-2 border-gray-900 pt-2.5 text-base font-bold">
          <span>Grand Total</span>
          <span className="font-mono">
            {order.currency} {formatMoney(grandTotal)}
          </span>
        </div>
        {Number(order.paidAmount ?? 0) > 0 && (
          <div className="doc-totals-row flex justify-between text-gray-700 pt-1">
            <span>Amount Paid</span>
            <span className="font-mono">
              -{order.currency} {formatMoney(order.paidAmount)}
            </span>
          </div>
        )}
        {Number(order.appliedRmaOffsetAmount ?? 0) > 0 && (
          <div className="doc-totals-row flex justify-between text-emerald-700">
            <span>Return Offsets</span>
            <span className="font-mono">
              -{order.currency} {formatMoney(order.appliedRmaOffsetAmount)}
            </span>
          </div>
        )}
        <div className="flex justify-between border-t border-gray-300 pt-1.5 text-sm font-bold">
          <span>Balance Due</span>
          <span className="font-mono">
            {order.currency} {formatMoney(order.balanceDue ?? grandTotal)}
          </span>
        </div>
        {order.paymentStatus === "PAID" && (
          <div className="mt-2 text-right">
            <span className="inline-block rounded border-2 border-emerald-700 px-2 py-0.5 text-xs font-bold tracking-widest text-emerald-700">
              PAID IN FULL
            </span>
          </div>
        )}
      </div>

      {order.notes && (
        <div className="mt-6 text-xs text-gray-600">
          <span className="font-semibold text-gray-800">Notes: </span>
          {order.notes}
        </div>
      )}

      <div className="doc-footer mt-8 flex justify-between border-t border-gray-200 pt-3 text-xs text-gray-500">
        <span>Thank you for your business!</span>
        <span>Status: {getSalesOrderStatusLabel(order.status, businessVertical)}</span>
      </div>
        </>
      )}
    </PrintDocumentDialog>
  );
}
