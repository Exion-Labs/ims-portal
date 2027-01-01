"use client";

import React, { useRef } from "react";
import { PurchaseReturnOrderView } from "@ims/api-client";
import { formatMoney } from "@ims/ui";
import { PrintDocumentDialog } from "@/components/print-document-dialog";
import { supplierLabel } from "@/lib/walk-in";

export interface RtvDebitNoteDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly rtv: PurchaseReturnOrderView;
  readonly buyerName: string;
}

export function RtvDebitNoteDialog({
  open,
  onOpenChange,
  rtv,
  buyerName,
}: Readonly<RtvDebitNoteDialogProps>) {
  const printRef = useRef<HTMLDivElement>(null);

  return (
    <PrintDocumentDialog
      open={open}
      onOpenChange={onOpenChange}
      dialogTitle={`Supplier Return / Debit Note — ${rtv.reference}`}
      documentTitle={`Supplier Debit Note - ${rtv.reference}`}
      printRef={printRef}
      pdfUrl={`/api/v1/purchase-return-orders/${rtv.id}/document.pdf`}
      pdfFilename={`${rtv.reference}.pdf`}
      shareTitle={`Supplier Debit Note ${rtv.reference}`}
      shareText={`Supplier Debit Note ${rtv.reference} for ${supplierLabel(rtv)} (${rtv.currency} ${formatMoney(rtv.totalReturnValue)})`}
    >
      <div className="doc-header flex justify-between items-start border-b-2 border-zinc-900 pb-4 mb-5">
        <div>
          <div className="doc-org text-xl font-bold">{buyerName}</div>
          <div className="text-xs text-zinc-600 mt-1">
            Supplier: <strong>{supplierLabel(rtv)}</strong>
          </div>
          {rtv.purchaseOrderReference && (
            <div className="text-xs text-zinc-600">Original PO: {rtv.purchaseOrderReference}</div>
          )}
          {rtv.debitNoteReference && (
            <div className="text-xs text-zinc-600">Debit Note Ref: {rtv.debitNoteReference}</div>
          )}
        </div>
        <div className="text-right">
          <div className="doc-title text-lg font-bold tracking-wide">SUPPLIER DEBIT NOTE (RTV)</div>
          <div className="doc-meta text-xs text-zinc-600 mt-1 space-y-0.5">
            <div>
              RTV #: <strong>{rtv.reference}</strong>
            </div>
            <div>
              Resolution: <strong>{rtv.resolutionType}</strong>
            </div>
            <div>
              Status: <strong>{rtv.status}</strong>
            </div>
            {rtv.shippedDate && <div>Shipped: {rtv.shippedDate}</div>}
          </div>
        </div>
      </div>

      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-b border-zinc-300 text-xs uppercase text-zinc-500">
            <th className="py-2 pr-2 text-left">#</th>
            <th className="py-2 text-left">Item</th>
            <th className="py-2 text-left">Serial / Lot</th>
            <th className="py-2 text-right">Qty</th>
            <th className="py-2 text-right">Unit Debit</th>
            <th className="py-2 text-right">Repl. Expected</th>
            <th className="py-2 text-right">Line Value</th>
          </tr>
        </thead>
        <tbody>
          {rtv.lines.map((line, idx) => (
            <tr key={line.id} className="border-b border-zinc-100">
              <td className="py-2 pr-2 text-zinc-500">{idx + 1}</td>
              <td className="py-2">
                <div className="font-medium">
                  {line.partIpn ? `${line.partIpn} · ` : ""}
                  {line.partName}
                </div>
                {line.reason && <div className="text-xs text-zinc-500">{line.reason}</div>}
              </td>
              <td className="py-2 font-mono text-xs">{line.serialNumber ?? line.batchCode ?? "—"}</td>
              <td className="num py-2 text-right font-mono">{line.quantity}</td>
              <td className="num py-2 text-right font-mono">
                {formatMoney(line.unitDebitPrice)} {rtv.currency}
              </td>
              <td className="num py-2 text-right font-mono">{line.expectedReplacementQty}</td>
              <td className="num py-2 text-right font-mono font-semibold">
                {formatMoney(line.lineDebitTotal)} {rtv.currency}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="doc-totals mt-6 ml-auto w-80 space-y-1.5 text-sm">
        <div className="doc-totals-row flex justify-between">
          <span className="text-zinc-600">Total Return Value</span>
          <span className="font-mono">
            {formatMoney(rtv.totalReturnValue)} {rtv.currency}
          </span>
        </div>
        <div className="doc-totals-row flex justify-between">
          <span className="text-zinc-600">Replacement Offset</span>
          <span className="font-mono">
            -{formatMoney(rtv.expectedReplacementValue)} {rtv.currency}
          </span>
        </div>
        <div className="doc-totals-row flex justify-between font-medium">
          <span>Expected Financial Debit</span>
          <span className="font-mono">
            {formatMoney(rtv.expectedFinancialDebitTotal)} {rtv.currency}
          </span>
        </div>
        <div className="doc-totals-row flex justify-between">
          <span className="text-zinc-600">Settled Amount</span>
          <span className="font-mono">
            {formatMoney(rtv.settledFinancialTotal)} {rtv.currency}
          </span>
        </div>
        <div className="doc-totals-grand flex justify-between border-t-2 border-zinc-900 pt-2 font-bold text-base">
          <span>Remaining Debit Balance</span>
          <span className="font-mono">
            {formatMoney(rtv.remainingDebitBalance)} {rtv.currency}
          </span>
        </div>
      </div>
    </PrintDocumentDialog>
  );
}
