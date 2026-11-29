"use client";

import React, { useRef } from "react";
import { ReturnOrderView } from "@ims/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@ims/ui";
import { Printer } from "lucide-react";
import { printA4HtmlElement } from "@/lib/print-html";

export interface ReturnCreditNoteDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly rma: ReturnOrderView;
  readonly sellerName: string;
}

const CREDIT_NOTE_EXTRA_CSS = `
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 14px; margin-bottom: 18px; }
  .seller { font-size: 20px; font-weight: 700; }
  .title { font-size: 20px; font-weight: 700; text-align: right; }
  .meta { text-align: right; font-size: 12px; color: #4b5563; margin-top: 4px; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .totals { margin-top: 18px; margin-left: auto; width: 320px; font-size: 13px; }
  .totals-row { display: flex; justify-content: space-between; padding: 4px 0; }
  .totals-grand { border-top: 2px solid #111827; margin-top: 6px; padding-top: 8px; font-weight: 700; font-size: 15px; }
`;

export function ReturnCreditNoteDialog({
  open,
  onOpenChange,
  rma,
  sellerName,
}: Readonly<ReturnCreditNoteDialogProps>) {
  const printRef = useRef<HTMLDivElement>(null);

  function handlePrint() {
    printA4HtmlElement(
      printRef.current,
      `Return Credit Note - ${rma.reference}`,
      CREDIT_NOTE_EXTRA_CSS
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Return Credit &amp; Exchange Statement — {rma.reference}</DialogTitle>
        </DialogHeader>
        <div ref={printRef} className="rounded-lg border border-border bg-white p-6 text-zinc-900">
          <div className="header flex justify-between items-start border-b-2 border-zinc-900 pb-4 mb-5">
            <div>
              <div className="seller text-xl font-bold">{sellerName}</div>
              <div className="text-xs text-zinc-600 mt-1">Customer: <strong>{rma.customerName}</strong></div>
              {rma.salesOrderReference && (
                <div className="text-xs text-zinc-600">Original Order: {rma.salesOrderReference}</div>
              )}
              {rma.replacementSalesOrderReference && (
                <div className="text-xs text-zinc-600">Replacement Order: {rma.replacementSalesOrderReference}</div>
              )}
            </div>
            <div className="text-right">
              <div className="title text-lg font-bold tracking-wide">RETURN CREDIT NOTE</div>
              <div className="meta text-xs text-zinc-600 mt-1 space-y-0.5">
                <div>RMA #: <strong>{rma.reference}</strong></div>
                <div>Resolution: <strong>{rma.resolutionType}</strong></div>
                <div>Status: <strong>{rma.status}</strong></div>
                <div>Settlement: <strong>{rma.settlementStatus}</strong></div>
              </div>
            </div>
          </div>

          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-zinc-300 text-xs uppercase text-zinc-500">
                <th className="py-2 text-left">Item</th>
                <th className="py-2 text-left">Outcome</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Unit Credit</th>
                <th className="py-2 text-right">Line Credit</th>
              </tr>
            </thead>
            <tbody>
              {rma.lines.map((line) => (
                <tr key={line.id} className="border-b border-zinc-100">
                  <td className="py-2">
                    <div className="font-medium">{line.partIpn ? `${line.partIpn} · ` : ""}{line.partName}</div>
                    {line.serialNumber && <div className="text-xs text-zinc-500 font-mono">SN: {line.serialNumber}</div>}
                  </td>
                  <td className="py-2 text-xs">{line.outcome}</td>
                  <td className="py-2 text-right font-mono">{line.quantity}</td>
                  <td className="py-2 text-right font-mono">{Number(line.unitCreditPrice).toFixed(2)} {rma.currency}</td>
                  <td className="py-2 text-right font-mono font-semibold">{Number(line.lineCreditTotal).toFixed(2)} {rma.currency}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="totals mt-6 ml-auto w-80 space-y-1.5 text-sm">
            <div className="totals-row flex justify-between">
              <span className="text-zinc-600">Credit Subtotal</span>
              <span className="font-mono">{Number(rma.creditSubtotal).toFixed(2)} {rma.currency}</span>
            </div>
            {Number(rma.restockingFee) > 0 && (
              <div className="totals-row flex justify-between text-red-700">
                <span>Restocking Fee</span>
                <span className="font-mono">-{Number(rma.restockingFee).toFixed(2)} {rma.currency}</span>
              </div>
            )}
            <div className="totals-row flex justify-between font-medium">
              <span>Net Return Credit</span>
              <span className="font-mono">{Number(rma.returnCreditTotal).toFixed(2)} {rma.currency}</span>
            </div>
            {Number(rma.replacementOrderTotal) > 0 && (
              <div className="totals-row flex justify-between">
                <span className="text-zinc-600">Replacement Order ({rma.replacementSalesOrderReference})</span>
                <span className="font-mono">{Number(rma.replacementOrderTotal).toFixed(2)} {rma.currency}</span>
              </div>
            )}
            {Number(rma.refundedOrCreditedTotal) > 0 && (
              <div className="totals-row flex justify-between text-zinc-600">
                <span>Refund / Credit Issued</span>
                <span className="font-mono">{Number(rma.refundedOrCreditedTotal).toFixed(2)} {rma.currency}</span>
              </div>
            )}
            {Number(rma.collectedTopUpTotal) > 0 && (
              <div className="totals-row flex justify-between text-zinc-600">
                <span>Customer Top-Up Collected</span>
                <span className="font-mono">{Number(rma.collectedTopUpTotal).toFixed(2)} {rma.currency}</span>
              </div>
            )}
            <div className="totals-grand flex justify-between border-t-2 border-zinc-900 pt-2 font-bold text-base">
              <span>
                {Number(rma.remainingBalance) < 0
                  ? "Refund Due to Customer"
                  : Number(rma.remainingBalance) > 0
                    ? "Balance Due from Customer"
                    : "Net Remaining Balance"}
              </span>
              <span className="font-mono">
                {Math.abs(Number(rma.remainingBalance)).toFixed(2)} {rma.currency}
              </span>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button type="button" onClick={handlePrint}>
            <Printer className="h-4 w-4" /> Print / Save PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
