"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AddressView,
  apiFetch,
  CompanyView,
  ContactView,
  PurchaseOrderView,
} from "@ims/api-client";
import { formatMoney } from "@ims/ui";
import { dueLabel, termsLabel } from "@/lib/payment-terms";
import { supplierLabel } from "@/lib/walk-in";
import { PrintDocumentDialog } from "@/components/print-document-dialog";

export interface PurchaseOrderDocumentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: PurchaseOrderView;
  buyerName: string;
}

export function PurchaseOrderDocumentDialog({
  open,
  onOpenChange,
  order,
  buyerName,
}: PurchaseOrderDocumentDialogProps) {
  const printRef = useRef<HTMLDivElement>(null);
  const [supplier, setSupplier] = useState<CompanyView | null>(null);
  const [addresses, setAddresses] = useState<AddressView[]>([]);
  const [contacts, setContacts] = useState<ContactView[]>([]);

  useEffect(() => {
    if (!open || !order.supplierId) return;
    let active = true;
    Promise.all([
      apiFetch<CompanyView>(`/api/v1/companies/${order.supplierId}`).catch(() => null),
      apiFetch<AddressView[]>(`/api/v1/companies/${order.supplierId}/addresses`).catch(() => []),
      apiFetch<ContactView[]>(`/api/v1/companies/${order.supplierId}/contacts`).catch(() => []),
    ])
      .then(([c, addrs, cts]) => {
        if (!active) return;
        setSupplier(c);
        setAddresses(addrs);
        setContacts(cts);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, order.supplierId]);

  const primaryAddress =
    addresses.find((a) => a.primaryBilling) ??
    addresses.find((a) => a.primaryShipping) ??
    addresses[0] ??
    null;
  const primaryContact =
    contacts.find((c) => c.primaryContact) ?? contacts[0] ?? null;

  const hasLineDiscounts = order.lines.some((l) => Number(l.discountPercent ?? 0) > 0);
  const paidOrCredited = Number(order.paidAmount ?? 0) + Number(order.appliedRtvOffsetAmount ?? 0);

  return (
    <PrintDocumentDialog
      open={open}
      onOpenChange={onOpenChange}
      dialogTitle={`Purchase Order Document · ${order.reference}`}
      documentTitle={`Purchase Order - ${order.reference}`}
      printRef={printRef}
      printLabel="Print A4 PO"
      pdfUrl={`/api/v1/purchase-orders/${order.id}/document.pdf`}
      pdfFilename={`${order.reference}.pdf`}
      shareTitle={`Purchase Order ${order.reference}`}
      shareText={`Purchase Order ${order.reference} for ${supplierLabel(order)} (${order.currency} ${formatMoney(order.totalAmount)})`}
    >
      <div className="doc-header flex items-start justify-between border-b-2 border-gray-900 pb-4 mb-5">
        <div>
          <div className="doc-org text-xl font-bold text-gray-900">
            {buyerName || "IMS Store"}
          </div>
          {order.description && (
            <div className="mt-1 text-xs text-gray-600">{order.description}</div>
          )}
        </div>
        <div className="text-right">
          <div className="doc-title text-xl font-bold tracking-wider text-gray-900">
            PURCHASE ORDER
          </div>
          <div className="doc-meta mt-1 text-xs text-gray-600 space-y-0.5">
            <div>
              PO #: <span className="font-mono font-semibold text-gray-900">{order.reference}</span>
            </div>
            {order.supplierReference && (
              <div>
                Supplier Ref: <span className="font-mono">{order.supplierReference}</span>
              </div>
            )}
            <div>Issue Date: {order.issueDate ?? order.createdAt.slice(0, 10)}</div>
            <div>Terms: {termsLabel(order.paymentTerms)}</div>
            {dueLabel(order) && <div>Payment Due: {dueLabel(order)}</div>}
          </div>
        </div>
      </div>

      <div className="doc-grid mb-5 flex justify-between gap-6 text-sm">
        <div>
          <div className="doc-box-label text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1">
            Supplier
          </div>
          <div className="font-semibold text-gray-900">{supplierLabel(order)}</div>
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
            supplier?.phone && <div className="text-xs text-gray-600">{supplier.phone}</div>
          )}
          {supplier?.email && <div className="text-xs text-gray-600">{supplier.email}</div>}
          {supplier?.taxId && (
            <div className="text-xs text-gray-600 font-mono">Tax ID: {supplier.taxId}</div>
          )}
        </div>
        {order.destinationLocationPath && (
          <div className="text-right">
            <div className="doc-box-label text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1">
              Ship To
            </div>
            <div className="text-xs text-gray-700 font-medium">{order.destinationLocationPath}</div>
          </div>
        )}
      </div>

      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-gray-300 text-[11px] uppercase tracking-wider text-gray-500">
            <th className="py-2 px-1.5 text-left">#</th>
            <th className="py-2 px-1.5 text-left">Vendor SKU</th>
            <th className="py-2 px-1.5 text-left">Part</th>
            <th className="py-2 px-1.5 text-right">Qty (Packs)</th>
            <th className="py-2 px-1.5 text-right">Unit Price ({order.currency})</th>
            {hasLineDiscounts && <th className="py-2 px-1.5 text-right">Disc %</th>}
            <th className="py-2 px-1.5 text-right">Total ({order.currency})</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {order.lines.map((line, idx) => (
            <tr key={line.id}>
              <td className="py-2 px-1.5 text-gray-500">{idx + 1}</td>
              <td className="py-2 px-1.5 font-mono text-xs font-semibold text-gray-900">
                {line.supplierSku}
              </td>
              <td className="py-2 px-1.5">
                <div className="font-medium text-gray-900">{line.partName}</div>
                {line.partIpn && (
                  <div className="font-mono text-xs text-gray-500">{line.partIpn}</div>
                )}
              </td>
              <td className="num py-2 px-1.5 text-right font-mono">
                {Number(line.quantity).toLocaleString()} (×{line.packQuantity} {line.partUnit})
              </td>
              <td className="num py-2 px-1.5 text-right font-mono">
                {formatMoney(line.unitPrice)}
              </td>
              {hasLineDiscounts && (
                <td className="num py-2 px-1.5 text-right font-mono">
                  {Number(line.discountPercent ?? 0) > 0 ? `${Number(line.discountPercent)}%` : "—"}
                </td>
              )}
              <td className="num py-2 px-1.5 text-right font-mono font-semibold">
                {formatMoney(line.lineTotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="doc-totals mt-5 ml-auto w-72 space-y-1.5 text-xs">
        <div className="doc-totals-row flex justify-between text-gray-600">
          <span>Subtotal</span>
          <span className="font-mono">
            {order.currency} {formatMoney(order.subtotal)}
          </span>
        </div>
        {Number(order.lineDiscountTotal ?? 0) > 0 && (
          <div className="doc-totals-row flex justify-between text-emerald-700">
            <span>Line Discounts Included</span>
            <span className="font-mono">
              -{order.currency} {formatMoney(order.lineDiscountTotal)}
            </span>
          </div>
        )}
        {Number(order.orderDiscountAmount ?? 0) > 0 && (
          <div className="doc-totals-row flex justify-between text-emerald-700">
            <span>
              Order Discount
              {order.discountType === "PERCENT" && Number(order.discountValue ?? 0) > 0
                ? ` (${Number(order.discountValue)}%)`
                : ""}
            </span>
            <span className="font-mono">
              -{order.currency} {formatMoney(order.orderDiscountAmount)}
            </span>
          </div>
        )}
        {Number(order.extraLinesTotal ?? 0) > 0 && (
          <div className="doc-totals-row flex justify-between text-gray-600">
            <span>Extra Charges</span>
            <span className="font-mono">
              +{order.currency} {formatMoney(order.extraLinesTotal)}
            </span>
          </div>
        )}
        <div className="doc-totals-grand flex items-baseline justify-between border-t-2 border-gray-900 pt-2.5 text-base font-bold">
          <span>Grand Total</span>
          <span className="font-mono">
            {order.currency} {formatMoney(order.totalAmount)}
          </span>
        </div>
        {paidOrCredited > 0 && (
          <div className="doc-totals-row flex justify-between text-gray-700 pt-1">
            <span>Paid / Credited</span>
            <span className="font-mono">
              -{order.currency} {formatMoney(paidOrCredited)}
            </span>
          </div>
        )}
        <div className="flex justify-between border-t border-gray-300 pt-1.5 text-sm font-bold">
          <span>Balance Due</span>
          <span className="font-mono">
            {order.currency} {formatMoney(order.balanceDue ?? order.totalAmount)}
          </span>
        </div>
      </div>

      {order.notes && (
        <div className="mt-6 text-xs text-gray-600">
          <span className="font-semibold text-gray-800">Notes: </span>
          {order.notes}
        </div>
      )}

      <div className="doc-footer mt-8 flex justify-between border-t border-gray-200 pt-3 text-xs text-gray-500">
        <span>Status: {order.status}</span>
        <span>Payment: {order.paymentStatus}</span>
      </div>
    </PrintDocumentDialog>
  );
}
