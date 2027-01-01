"use client";

import React, { useRef } from "react";
import { ReturnOrderView } from "@ims/api-client";
import { formatMoney } from "@ims/ui";
import { PrintDocumentDialog } from "@/components/print-document-dialog";
import { customerLabel } from "@/lib/walk-in";

export interface ReturnCreditNoteDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly rma: ReturnOrderView;
  readonly sellerName: string;
}

export function ReturnCreditNoteDialog({
  open,
  onOpenChange,
  rma,
  sellerName,
}: Readonly<ReturnCreditNoteDialogProps>) {
  const printRef = useRef<HTMLDivElement>(null);

  return (
    <PrintDocumentDialog
      open={open}
      onOpenChange={onOpenChange}
      dialogTitle={`Return Credit & Exchange Statement — ${rma.reference}`}
      documentTitle={`Return Credit Note - ${rma.reference}`}
      printRef={printRef}
      pdfUrl={`/api/v1/return-orders/${rma.id}/document.pdf`}
      pdfFilename={`${rma.reference}.pdf`}
      shareTitle={`Return Credit Note ${rma.reference}`}
      shareText={`Return Credit Note ${rma.reference} for ${customerLabel(rma)} (${rma.currency} ${formatMoney(rma.returnCreditTotal)})`}
    >
      <div className="doc-header flex justify-between items-start border-b-2 border-zinc-900 pb-4 mb-5">
        <div>
          <div className="doc-org text-xl font-bold">{sellerName}</div>
          <div className="text-xs text-zinc-600 mt-1">
            Customer: <strong>{customerLabel(rma)}</strong>
          </div>
          {rma.salesOrderReference && (
            <div className="text-xs text-zinc-600">Original Order: {rma.salesOrderReference}</div>
          )}
          {rma.replacementSalesOrderReference && (
            <div className="text-xs text-zinc-600">
              Replacement Order: {rma.replacementSalesOrderReference}
            </div>
          )}
        </div>
        <div className="text-right">
          <div className="doc-title text-lg font-bold tracking-wide">RETURN CREDIT NOTE</div>
          <div className="doc-meta text-xs text-zinc-600 mt-1 space-y-0.5">
            <div>
              RMA #: <strong>{rma.reference}</strong>
            </div>
            <div>
              Resolution: <strong>{rma.resolutionType}</strong>
            </div>
            <div>
              Status: <strong>{rma.status}</strong>
            </div>
            <div>
              Settlement: <strong>{rma.settlementStatus}</strong>
            </div>
          </div>
        </div>
      </div>

      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-b border-zinc-300 text-xs uppercase text-zinc-500">
            <th className="py-2 pr-2 text-left">#</th>
            <th className="py-2 text-left">Item</th>
            <th className="py-2 text-left">Outcome</th>
            <th className="py-2 text-right">Qty</th>
            <th className="py-2 text-right">Unit Credit</th>
            <th className="py-2 text-right">Line Credit</th>
          </tr>
        </thead>
        <tbody>
          {rma.lines.map((line, idx) => (
            <tr key={line.id} className="border-b border-zinc-100">
              <td className="py-2 pr-2 text-zinc-500">{idx + 1}</td>
              <td className="py-2">
                <div className="font-medium">
                  {line.partIpn ? `${line.partIpn} · ` : ""}
                  {line.partName}
                </div>
                {line.serialNumber && (
                  <div className="text-xs text-zinc-500 font-mono">SN: {line.serialNumber}</div>
                )}
              </td>
              <td className="py-2 text-xs">{line.outcome}</td>
              <td className="num py-2 text-right font-mono">{line.quantity}</td>
              <td className="num py-2 text-right font-mono">
                {formatMoney(line.unitCreditPrice)} {rma.currency}
              </td>
              <td className="num py-2 text-right font-mono font-semibold">
                {formatMoney(line.lineCreditTotal)} {rma.currency}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="doc-totals mt-6 ml-auto w-80 space-y-1.5 text-sm">
        <div className="doc-totals-row flex justify-between">
          <span className="text-zinc-600">Credit Subtotal</span>
          <span className="font-mono">
            {formatMoney(rma.creditSubtotal)} {rma.currency}
          </span>
        </div>
        {Number(rma.restockingFee) > 0 && (
          <div className="doc-totals-row flex justify-between text-red-700">
            <span>Restocking Fee</span>
            <span className="font-mono">
              -{formatMoney(rma.restockingFee)} {rma.currency}
            </span>
          </div>
        )}
        <div className="doc-totals-row flex justify-between font-medium">
          <span>Net Return Credit</span>
          <span className="font-mono">
            {formatMoney(rma.returnCreditTotal)} {rma.currency}
          </span>
        </div>
        {Number(rma.replacementOrderTotal) > 0 && (
          <div className="doc-totals-row flex justify-between">
            <span className="text-zinc-600">
              Replacement Order ({rma.replacementSalesOrderReference})
            </span>
            <span className="font-mono">
              {formatMoney(rma.replacementOrderTotal)} {rma.currency}
            </span>
          </div>
        )}
        {Number(rma.refundedOrCreditedTotal) > 0 && (
          <div className="doc-totals-row flex justify-between text-zinc-600">
            <span>Refund / Credit Issued</span>
            <span className="font-mono">
              {formatMoney(rma.refundedOrCreditedTotal)} {rma.currency}
            </span>
          </div>
        )}
        {Number(rma.collectedTopUpTotal) > 0 && (
          <div className="doc-totals-row flex justify-between text-zinc-600">
            <span>Customer Top-Up Collected</span>
            <span className="font-mono">
              {formatMoney(rma.collectedTopUpTotal)} {rma.currency}
            </span>
          </div>
        )}
        <div className="doc-totals-grand flex justify-between border-t-2 border-zinc-900 pt-2 font-bold text-base">
          <span>
            {Number(rma.remainingBalance) < 0
              ? "Refund Due to Customer"
              : Number(rma.remainingBalance) > 0
                ? "Balance Due from Customer"
                : "Net Remaining Balance"}
          </span>
          <span className="font-mono">
            {formatMoney(Math.abs(Number(rma.remainingBalance)))} {rma.currency}
          </span>
        </div>
      </div>
    </PrintDocumentDialog>
  );
}
