"use client";

import React, { useRef } from "react";
import { PurchaseReturnOrderView } from "@ims/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@ims/ui";
import { Printer } from "lucide-react";

export interface RtvDebitNoteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rtv: PurchaseReturnOrderView;
  buyerName: string;
}

export function RtvDebitNoteDialog({
  open,
  onOpenChange,
  rtv,
  buyerName,
}: RtvDebitNoteDialogProps) {
  const printRef = useRef<HTMLDivElement>(null);

  function handlePrint() {
    if (!printRef.current) return;
    const html = printRef.current.innerHTML;
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }

    doc.open();
    doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Supplier Debit Note - ${rtv.reference}</title>
    <style>
      @page { size: A4; margin: 16mm; }
      * { box-sizing: border-box; }
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; margin: 0; padding: 0; font-size: 13px; line-height: 1.45; }
      table { width: 100%; border-collapse: collapse; margin-top: 16px; }
      th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #4b5563; border-bottom: 1px solid #d1d5db; padding: 8px 6px; }
      td { padding: 8px 6px; border-bottom: 1px solid #f3f4f6; }
    </style>
  </head>
  <body>${html}</body>
</html>`);
    doc.close();
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (document.body.contains(iframe)) document.body.removeChild(iframe);
    }, 500);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Supplier Return / Debit Note — {rtv.reference}</DialogTitle>
        </DialogHeader>
        <div ref={printRef} className="rounded-lg border border-border bg-white p-6 text-zinc-900">
          <div className="flex justify-between items-start border-b-2 border-zinc-900 pb-4 mb-5">
            <div>
              <div className="text-xl font-bold">{buyerName}</div>
              <div className="text-xs text-zinc-600 mt-1">Supplier: <strong>{rtv.supplierName}</strong></div>
              {rtv.purchaseOrderReference && (
                <div className="text-xs text-zinc-600">Original PO: {rtv.purchaseOrderReference}</div>
              )}
              {rtv.debitNoteReference && (
                <div className="text-xs text-zinc-600">Debit Note Ref: {rtv.debitNoteReference}</div>
              )}
            </div>
            <div className="text-right">
              <div className="text-lg font-bold tracking-wide">SUPPLIER DEBIT NOTE (RTV)</div>
              <div className="text-xs text-zinc-600 mt-1 space-y-0.5">
                <div>RTV #: <strong>{rtv.reference}</strong></div>
                <div>Resolution: <strong>{rtv.resolutionType}</strong></div>
                <div>Status: <strong>{rtv.status}</strong></div>
                {rtv.shippedDate && <div>Shipped: {rtv.shippedDate}</div>}
              </div>
            </div>
          </div>

          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-zinc-300 text-xs uppercase text-zinc-500">
                <th className="py-2 text-left">Item</th>
                <th className="py-2 text-left">Serial / Lot</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Unit Debit</th>
                <th className="py-2 text-right">Repl. Expected</th>
                <th className="py-2 text-right">Line Value</th>
              </tr>
            </thead>
            <tbody>
              {rtv.lines.map((line) => (
                <tr key={line.id} className="border-b border-zinc-100">
                  <td className="py-2">
                    <div className="font-medium">{line.partIpn ? `${line.partIpn} · ` : ""}{line.partName}</div>
                    {line.reason && <div className="text-xs text-zinc-500">{line.reason}</div>}
                  </td>
                  <td className="py-2 font-mono text-xs">{line.serialNumber ?? line.batchCode ?? "—"}</td>
                  <td className="py-2 text-right font-mono">{line.quantity}</td>
                  <td className="py-2 text-right font-mono">{Number(line.unitDebitPrice).toFixed(2)} {rtv.currency}</td>
                  <td className="py-2 text-right font-mono">{line.expectedReplacementQty}</td>
                  <td className="py-2 text-right font-mono font-semibold">{Number(line.lineDebitTotal).toFixed(2)} {rtv.currency}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-6 ml-auto w-80 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-zinc-600">Total Return Value</span>
              <span className="font-mono">{Number(rtv.totalReturnValue).toFixed(2)} {rtv.currency}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-600">Replacement Offset</span>
              <span className="font-mono">-{Number(rtv.expectedReplacementValue).toFixed(2)} {rtv.currency}</span>
            </div>
            <div className="flex justify-between font-medium">
              <span>Expected Financial Debit</span>
              <span className="font-mono">{Number(rtv.expectedFinancialDebitTotal).toFixed(2)} {rtv.currency}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-600">Settled Amount</span>
              <span className="font-mono">{Number(rtv.settledFinancialTotal).toFixed(2)} {rtv.currency}</span>
            </div>
            <div className="flex justify-between border-t-2 border-zinc-900 pt-2 font-bold text-base">
              <span>Remaining Debit Balance</span>
              <span className="font-mono">{Number(rtv.remainingDebitBalance).toFixed(2)} {rtv.currency}</span>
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
