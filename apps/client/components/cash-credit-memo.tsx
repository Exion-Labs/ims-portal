import React from "react";
import { AddressView, SalesOrderView } from "@ims/api-client";
import { formatMoney } from "@ims/ui";
import { amountInWords } from "@/lib/amount-in-words";
import { customerLabel } from "@/lib/walk-in";

export interface BillShop {
  tenantAddress?: string | null;
  tenantPhone?: string | null;
  billTerms?: string | null;
  billStyle?: string | null;
}

// The print window has no Tailwind, so the style goes with the markup and applies to the preview as well.
const MEMO_CSS = `
  .memo { font-size: 12px; line-height: 1.45; color: #111827; }
  .memo table { width: 100%; border-collapse: collapse; margin: 0; }
  .memo td, .memo th { padding: 1px 4px; border: 0; text-align: left; vertical-align: top; font-size: 12px; color: #111827; text-transform: none; letter-spacing: normal; }
  .memo .r { text-align: right; white-space: nowrap; }
  .memo .center { text-align: center; }
  .memo .shop { font-size: 20px; font-weight: 700; }
  .memo .underline { font-weight: 700; text-decoration: underline; }
  .memo .pre { white-space: pre-line; }
  .memo .items { margin-top: 16px; }
  .memo .items th { padding-bottom: 6px; font-weight: 700; }
  .memo tr, .memo .keep { break-inside: avoid; }
`;

const quantity = (value: number) =>
  value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 });

function TotalRow({ label, qty, rate, amount, bold }: {
  label?: string;
  qty?: string;
  rate?: string;
  amount: number | string;
  bold?: boolean;
}) {
  return (
    <tr style={{ fontWeight: bold ? 700 : 400 }}>
      <td className="r" style={{ width: "45%" }}>{label}</td>
      <td className="r" style={{ width: "20%" }}>{qty}</td>
      <td className="r" style={{ width: "17%" }}>{rate}</td>
      <td className="r">{formatMoney(amount)}</td>
    </tr>
  );
}

/** The "Cash/Credit Memo" bill. SalesBillService.java renders the same layout for the shared PDF. */
export function CashCreditMemo({ order, shop, sellerName, address, invoiceNumber, invoiceDate }: {
  order: SalesOrderView;
  shop: BillShop;
  sellerName: string;
  address: AddressView | null;
  invoiceNumber: string;
  invoiceDate: string;
}) {
  const units = new Set(order.lines.map((l) => l.partUnit ?? ""));
  const totalQuantity = order.lines.reduce((sum, l) => sum + Number(l.quantity), 0);
  const discount = Number(order.orderDiscountAmount ?? 0);
  const paid = Number(order.paidAmount ?? 0);
  const offset = Number(order.appliedRmaOffsetAmount ?? 0);
  const total = Number(order.totalAmount ?? 0);
  const party = address
    ? [
        address.line1,
        address.line2,
        [address.city, address.stateRegion, address.postalCode].filter(Boolean).join(", "),
        address.country,
      ].filter(Boolean)
    : [];

  return (
    <div className="memo">
      <style>{MEMO_CSS}</style>
      <div className="center">
        <div className="underline">Cash/Credit Memo</div>
        <div className="shop">{sellerName}</div>
        {shop.tenantAddress && <div className="pre">{shop.tenantAddress}</div>}
        {shop.tenantPhone && <div><b>Tel. : {shop.tenantPhone}</b></div>}
      </div>

      <table style={{ marginTop: 12 }}>
        <tbody>
          <tr>
            <td style={{ width: "55%" }}>
              <b>Party Details :</b>
              <div>{customerLabel(order)}</div>
              {party.map((line, i) => <div key={i}>{line}</div>)}
              {order.guestPhone && <div>{order.guestPhone}</div>}
            </td>
            <td>
              <table>
                <tbody>
                  <tr><td style={{ width: "35%" }}>Invoice No.</td><td>: {invoiceNumber}</td></tr>
                  <tr><td>Dated</td><td>: {invoiceDate.slice(0, 10).split("-").reverse().join("-")}</td></tr>
                  {order.salespersonName && <tr><td>Salesman</td><td>: {order.salespersonName}</td></tr>}
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>

      <table className="items">
        <thead>
          <tr>
            <th className="r" style={{ width: "5%" }}>S.N</th>
            <th style={{ width: "13%" }}>Code</th>
            <th>Description of Goods</th>
            <th className="r" style={{ width: "15%" }}>Qty. Unit</th>
            <th className="r" style={{ width: "13%" }}>Price</th>
            <th className="r" style={{ width: "16%" }}>Amount({order.currency === "LKR" ? "Rs." : order.currency})</th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((line, idx) => (
            <tr key={line.id}>
              <td className="r">{idx + 1}</td>
              <td>{line.partIpn}</td>
              <td>
                {line.partName}
                {Number(line.discountPercent ?? 0) > 0 && ` (Less ${Number(line.discountPercent)}%)`}
              </td>
              <td className="r">{quantity(Number(line.quantity))} {line.partUnit}</td>
              <td className="r">{line.salePrice != null ? formatMoney(line.salePrice) : "—"}</td>
              <td className="r">{line.salePrice != null ? formatMoney(line.lineTotal) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="keep">
        <table style={{ marginTop: 32 }}>
          <tbody>
            {discount > 0 && (
              <>
                <TotalRow amount={order.subtotal} />
                <TotalRow
                  label="Less : Discount"
                  rate={order.discountType === "PERCENT" ? `@ ${Number(order.discountValue)} %` : ""}
                  amount={discount}
                />
              </>
            )}
            <TotalRow
              bold
              label="Grand Total"
              // A sum of different units has no meaning.
              qty={units.size === 1 ? `${quantity(totalQuantity)} ${[...units][0]}` : ""}
              amount={total}
            />
            {paid > 0 && <TotalRow label="Amount Paid" amount={paid} />}
            {offset > 0 && <TotalRow label="Return Offsets" amount={offset} />}
            {(paid > 0 || offset > 0) && <TotalRow bold label="Balance Due" amount={order.balanceDue} />}
          </tbody>
        </table>

        <div style={{ marginTop: 8, fontWeight: 700 }}>{order.currency} {amountInWords(total)}</div>

        <table style={{ marginTop: 12 }}>
          <tbody>
            <tr>
              <td style={{ width: "45%", fontSize: 10 }}>
                {shop.billTerms && (
                  <>
                    <div className="underline">Terms &amp; Conditions</div>
                    <div className="pre">{shop.billTerms}</div>
                  </>
                )}
              </td>
              <td style={{ width: "25%" }}>
                <b>Receiver&apos;s Signature :</b>
                <div style={{ marginTop: 48, borderBottom: "1px dotted #111827" }} />
              </td>
              <td style={{ textAlign: "right" }}>
                <b>for {sellerName}</b>
                <div style={{ marginTop: 40 }}><b>Authorised Signatory</b></div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
