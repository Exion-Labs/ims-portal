import { describe, expect, it } from "vitest";
import { buildOrderListParams } from "../order-list-params";

describe("buildOrderListParams", () => {
  it("builds pagination, search, status, payment, and sorting params", () => {
    const params = buildOrderListParams({
      pageIndex: 2,
      pageSize: 50,
      searchQuery: "  SO-0042  ",
      statusFilter: "IN_PROGRESS",
      paymentFilter: "PARTIALLY_PAID",
      sorting: [{ id: "totalAmount", desc: true }],
    });

    expect(params.get("page")).toBe("2");
    expect(params.get("size")).toBe("50");
    expect(params.get("q")).toBe("SO-0042");
    expect(params.get("status")).toBe("IN_PROGRESS");
    expect(params.get("paymentStatus")).toBe("PARTIALLY_PAID");
    expect(params.get("overdue")).toBeNull();
    expect(params.get("sort")).toBe("totalAmount,desc");
  });

  it("maps OVERDUE paymentFilter to overdue=true", () => {
    const params = buildOrderListParams({
      pageIndex: 0,
      pageSize: 25,
      paymentFilter: "OVERDUE",
      sorting: [{ id: "reference", desc: false }],
    });

    expect(params.get("overdue")).toBe("true");
    expect(params.get("paymentStatus")).toBeNull();
    expect(params.get("sort")).toBe("reference,asc");
  });
});
