/** A walk-in order belongs to a shared company record, so its own name is the one to show. */
export function customerLabel(order: { customerName: string; guestName?: string | null }): string {
  return order.guestName || order.customerName;
}

export function supplierLabel(order: { supplierName: string; guestName?: string | null }): string {
  return order.guestName || order.supplierName;
}

export interface WalkInParty {
  walkIn: boolean;
  guestName: string;
  guestPhone: string;
  /** Creates a customer or supplier record, and the order is then an ordinary order. */
  saveAsCompany: boolean;
}

export const NO_WALK_IN: WalkInParty = { walkIn: false, guestName: "", guestPhone: "", saveAsCompany: false };

/** The guest fields of an order request, or null when a registered company is used. */
export function guestFields(party: WalkInParty) {
  if (!party.walkIn) return null;
  return { guestName: party.guestName.trim(), guestPhone: party.guestPhone.trim() || null };
}
