"use client";

import React, { useEffect, useRef, useState } from "react";
import { apiFetch, CustomerStatementView } from "@ims/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@ims/ui";
import { Printer } from "lucide-react";

export function CustomerStatementDialog({
  open,
  onOpenChange,
  customerId,
  sellerName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  sellerName: string;
}) {
  const printRef = useRef<HTMLDivElement>(null);
  const [statement, setStatement] = useState<CustomerStatementView | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !customerId) return;
    let active = true;
    setLoading(true);
    apiFetch<CustomerStatementView>(`/api/v1/sales-orders/customer-statement/${customerId}`)
      .then((res) => {
        if (active) setStatement(res);
      })
      .catch(() => {
        if (active) setStatement(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, customerId]);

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
    doc.write(`<!doctype html><html><head><title>Statement of Account</title>
      <style>
        body { font-family: Inter, system-ui, sans-serif; color: #111827; padding: 28px; font-size: 12px; }
        table { width: 100%; border-collapse: collapse; margin-top: 14px; }
        th, td { padding: 6px 8px; border-bottom: 1px solid #e5e7eb; }
        th { text-align: left; font-size: 11px; text-transform: uppercase; color: #6b7280; }
        .num { text-align: right; font-family: monospace; }
        .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 14px 0; }
        .box { border: 1px solid #d1d5db; padding: 8px; border-radius: 6px; }
      </style></head><body>${html}</body></html>`);
    doc.close();
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => document.body.removeChild(iframe), 500);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Customer Statement of Account</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Loading statement...
          </div>
        ) : !statement ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Unable to load customer statement.
          </div>
        ) : (
          <div className="rounded-lg border bg-white p-6 text-gray-900">
            <div ref={printRef}>
              <div className="flex items-start justify-between border-b-2 border-gray-900 pb-4 mb-4">
                <div>
                  <div className="text-xl font-bold">{sellerName || "IMS Store"}</div>
                  <div className="text-xs text-gray-600 mt-1">
                    Customer: <strong>{statement.customerName}</strong>
                    {statement.customerCode ? ` (${statement.customerCode})` : ""}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold tracking-wide">STATEMENT OF ACCOUNT</div>
                  <div className="text-xs text-gray-600">As of {statement.asOfDate}</div>
                  <div className="text-xs text-gray-600">Currency: {statement.currency}</div>
                </div>
              </div>

              <div className="grid-4 grid grid-cols-2 sm:grid-cols-4 gap-2 my-4 text-xs">
                <div className="box border rounded-md p-2.5">
                  <div className="text-gray-500">Current</div>
                  <div className="font-mono font-bold text-sm">
                    {statement.currency} {Number(statement.currentBucket).toFixed(2)}
                  </div>
                </div>
                <div className="box border rounded-md p-2.5">
                  <div className="text-gray-500">1–30 Days Overdue</div>
                  <div className="font-mono font-bold text-sm text-amber-700">
                    {statement.currency} {Number(statement.days1To30Bucket).toFixed(2)}
                  </div>
                </div>
                <div className="box border rounded-md p-2.5">
                  <div className="text-gray-500">31–60 Days Overdue</div>
                  <div className="font-mono font-bold text-sm text-orange-700">
                    {statement.currency} {Number(statement.days31To60Bucket).toFixed(2)}
                  </div>
                </div>
                <div className="box border rounded-md p-2.5">
                  <div className="text-gray-500">60+ Days Overdue</div>
                  <div className="font-mono font-bold text-sm text-red-700">
                    {statement.currency} {Number(statement.days61PlusBucket).toFixed(2)}
                  </div>
                </div>
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-300 text-gray-500 uppercase">
                    <th className="py-2 text-left">Invoice / SO #</th>
                    <th className="py-2 text-left">Order Date</th>
                    <th className="py-2 text-left">Due Date</th>
                    <th className="py-2 text-right">Overdue</th>
                    <th className="py-2 text-right">Total</th>
                    <th className="py-2 text-right">Paid</th>
                    <th className="py-2 text-right">Balance Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {statement.openInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-4 text-center text-gray-500">
                        No open invoices.
                      </td>
                    </tr>
                  ) : (
                    statement.openInvoices.map((inv) => (
                      <tr key={inv.salesOrderId}>
                        <td className="py-2 font-mono font-medium">{inv.reference}</td>
                        <td className="py-2">{inv.orderDate ?? "—"}</td>
                        <td className="py-2">{inv.dueDate ?? "—"}</td>
                        <td className="num py-2 text-right font-mono">
                          {inv.daysOverdue > 0 ? `${inv.daysOverdue}d` : "Current"}
                        </td>
                        <td className="num py-2 text-right font-mono">
                          {Number(inv.totalAmount).toFixed(2)}
                        </td>
                        <td className="num py-2 text-right font-mono">
                          {Number(inv.paidOrCreditedAmount).toFixed(2)}
                        </td>
                        <td className="num py-2 text-right font-mono font-semibold">
                          {Number(inv.balanceDue).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <div className="mt-5 flex justify-end">
                <div className="min-w-[280px] space-y-1.5 text-xs">
                  <div className="flex justify-between text-gray-600">
                    <span>Total Open Invoices</span>
                    <span className="font-mono">
                      {statement.currency} {Number(statement.totalOpenReceivable).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>Available Credits &amp; Advances</span>
                    <span className="font-mono">
                      -{statement.currency} {Number(statement.totalAvailableCredit).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t-2 border-gray-900 pt-2 text-sm font-bold">
                    <span>Net Balance Payable</span>
                    <span className="font-mono">
                      {statement.currency} {Number(statement.netBalancePayable).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button type="button" onClick={handlePrint} disabled={!statement}>
            <Printer className="h-4 w-4" />
            <span>Print A4 Statement</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
