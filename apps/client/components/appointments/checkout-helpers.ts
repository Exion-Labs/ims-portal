import type { AppointmentView, OrderDiscountType } from "@ims/api-client";
import { useEntitlements } from "@/lib/entitlements";

export interface CheckoutRow {
  key: string;
  partId: string;
  name: string;
  kind: "SERVICE" | "GOODS";
  quantity: string;
  unitPrice: string;
  /** Free stock when the item was picked. Null for services and when the lookup failed. */
  available: number | null;
}

/** Rounds half up at the given number of decimals, tolerating binary floating-point noise. */
function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor + 1e-6) / factor;
}

/** Mirrors the rounding of the server's order discount calculator. */
export function computeCheckoutTotals(
  rows: Pick<CheckoutRow, "quantity" | "unitPrice">[],
  discountType: OrderDiscountType,
  discountValue: number
): { subtotal: number; discount: number; total: number } {
  const subtotal = round(
    rows.reduce((sum, r) => sum + round((Number(r.quantity) || 0) * (Number(r.unitPrice) || 0), 4), 0),
    4
  );
  const value = Number.isFinite(discountValue) ? discountValue : 0;
  const discount =
    discountType === "PERCENT"
      ? round((subtotal * value) / 100, 4)
      : discountType === "FIXED"
        ? Math.min(round(value, 4), subtotal)
        : 0;
  return { subtotal, discount, total: round(round(subtotal - discount, 4), 2) };
}

export function isBillable(apt: Pick<AppointmentView, "status" | "billed">): boolean {
  return apt.status !== "CANCELLED" && !apt.billed;
}

/** Whether checkout is offered for an appointment, for the current user and business. */
export function useCheckoutAccess(): (apt: AppointmentView) => boolean {
  const { me, hasFeature, hasPermission } = useEntitlements();
  const allowed =
    hasFeature("SALES") && hasPermission("ORDER:CREATE") && hasPermission("ORDER:UPDATE");
  const isSalon = me?.businessVertical === "SALON";
  return (apt) => allowed && isBillable(apt) && (isSalon || apt.services.length > 0);
}
