"use client";

import React, { useEffect, useRef, useState } from "react";
import { apiFetch, CustomerStatementView } from "@ims/api-client";
import { formatMoney } from "@ims/ui";
import { dueLabel } from "@/lib/payment-terms";
import { PrintDocumentDialog } from "@/components/print-document-dialog";

const STATEMENT_EXTRA_CSS = `
  .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 14px 0; }
  .box { border: 1px solid #d1d5db; padding: 8px; border-radius: 6px; }
`;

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

  return (
    <PrintDocumentDialog
      open={open}
      onOpenChange={onOpenChange}
      dialogTitle="Customer Statement of Account"
      documentTitle={statement ? `Statement - ${statement.customerName}` : "Statement of Account"}
      printRef={printRef}
      extraCss={STATEMENT_EXTRA_CSS}
      maxWidthClass="sm:max-w-4xl"
      printLabel="Print A4 Statement"
      loading={loading}
      pdfUrl={`/api/v1/sales-orders/customer-statement/${customerId}/pdf`}
      pdfFilename={
        statement
          ? `Statement-${statement.customerCode || statement.customerName}.pdf`
          : `Statement-${customerId}.pdf`
      }
      shareTitle={statement ? `Statement of Account - ${statement.customerName}` : "Statement of Account"}
      shareText={
        statement
          ? `Statement of Account for ${statement.customerName} as of ${statement.asOfDate} (${statement.currency} ${formatMoney(statement.netBalancePayable)})`
          : undefined
      }
      emptyState={
        !statement ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Unable to load customer statement.
          </div>
        ) : undefined
      }
    >
      {statement && (
        <>
          <div className="doc-header flex items-start justify-between border-b-2 border-gray-900 pb-4 mb-4">
            <div>
              <div className="doc-org text-xl font-bold">{sellerName || "IMS Store"}</div>
              <div className="text-xs text-gray-600 mt-1">
                Customer: <strong>{statement.customerName}</strong>
                {statement.customerCode ? ` (${statement.customerCode})` : ""}
              </div>
            </div>
            <div className="text-right">
              <div className="doc-title text-lg font-bold tracking-wide">STATEMENT OF ACCOUNT</div>
              <div className="doc-meta text-xs text-gray-600">As of {statement.asOfDate}</div>
              <div className="text-xs text-gray-600">Currency: {statement.currency}</div>
            </div>
          </div>

          <div className="grid-4 grid grid-cols-2 sm:grid-cols-4 gap-2 my-4 text-xs">
            <div className="box border rounded-md p-2.5">
              <div className="text-gray-500">Current</div>
              <div className="font-mono font-bold text-sm">
                {statement.currency} {formatMoney(statement.currentBucket)}
              </div>
            </div>
            <div className="box border rounded-md p-2.5">
              <div className="text-gray-500">1–30 Days Overdue</div>
              <div className="font-mono font-bold text-sm text-amber-700">
                {statement.currency} {formatMoney(statement.days1To30Bucket)}
              </div>
            </div>
            <div className="box border rounded-md p-2.5">
              <div className="text-gray-500">31–60 Days Overdue</div>
              <div className="font-mono font-bold text-sm text-orange-700">
                {statement.currency} {formatMoney(statement.days31To60Bucket)}
              </div>
            </div>
            <div className="box border rounded-md p-2.5">
              <div className="text-gray-500">60+ Days Overdue</div>
              <div className="font-mono font-bold text-sm text-red-700">
                {statement.currency} {formatMoney(statement.days61PlusBucket)}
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
                    <td className="py-2">{dueLabel(inv) ?? "—"}</td>
                    <td className="num py-2 text-right font-mono">
                      {inv.daysOverdue > 0 ? `${inv.daysOverdue}d` : "Current"}
                    </td>
                    <td className="num py-2 text-right font-mono">
                      {formatMoney(inv.totalAmount)}
                    </td>
                    <td className="num py-2 text-right font-mono">
                      {formatMoney(inv.paidOrCreditedAmount)}
                    </td>
                    <td className="num py-2 text-right font-mono font-semibold">
                      {formatMoney(inv.balanceDue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="doc-totals mt-5 ml-auto w-72 space-y-1.5 text-xs">
            <div className="doc-totals-row flex justify-between text-gray-600">
              <span>Total Open Invoices</span>
              <span className="font-mono">
                {statement.currency} {formatMoney(statement.totalOpenReceivable)}
              </span>
            </div>
            <div className="doc-totals-row flex justify-between text-emerald-700">
              <span>Available Credits &amp; Advances</span>
              <span className="font-mono">
                -{statement.currency} {formatMoney(statement.totalAvailableCredit)}
              </span>
            </div>
            <div className="doc-totals-grand flex justify-between border-t-2 border-gray-900 pt-2 text-sm font-bold">
              <span>Net Balance Payable</span>
              <span className="font-mono">
                {statement.currency} {formatMoney(statement.netBalancePayable)}
              </span>
            </div>
          </div>
        </>
      )}
    </PrintDocumentDialog>
  );
}
