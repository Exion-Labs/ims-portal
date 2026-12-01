import type { SortingState } from "@tanstack/react-table";

export interface OrderListQueryInput {
  pageIndex: number;
  pageSize: number;
  searchQuery?: string;
  statusFilter?: string;
  paymentFilter?: string;
  sorting?: SortingState;
}

/**
 * Builds query parameters for paginated order and return-order list endpoints.
 */
export function buildOrderListParams({
  pageIndex,
  pageSize,
  searchQuery,
  statusFilter,
  paymentFilter,
  sorting,
}: OrderListQueryInput): URLSearchParams {
  const params = new URLSearchParams();
  params.set("page", String(pageIndex));
  params.set("size", String(pageSize));
  if (searchQuery?.trim()) params.set("q", searchQuery.trim());
  if (statusFilter) params.set("status", statusFilter);
  if (paymentFilter === "OVERDUE") {
    params.set("overdue", "true");
  } else if (paymentFilter) {
    params.set("paymentStatus", paymentFilter);
  }
  if (sorting && sorting.length > 0) {
    params.set("sort", `${sorting[0].id},${sorting[0].desc ? "desc" : "asc"}`);
  }
  return params;
}
