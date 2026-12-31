import { describe, expect, it } from "vitest";
import type { PartView } from "@ims/api-client";
import { serviceMinutesSchema } from "@ims/ui";
import { partToOption } from "@/lib/async-pickers";
import { getSalesOrderStatusLabel } from "@/lib/vertical-labels";

const service = {
  id: "p1",
  ipn: "HC-001",
  name: "Haircut",
  unit: "service",
  itemType: "SERVICE",
  serviceDurationMins: 45,
  serviceBufferMins: 10,
  metadata: { sellingPrice: 3500 },
} as unknown as PartView;

describe("service items", () => {
  it("shows price and duration, never stock, in item pickers", () => {
    const option = partToOption(service, null, "sales", "LKR");
    expect(option.badge).toContain("LKR");
    expect(option.subtitle).toBe("Service · 45 min");
  });

  it("labels a fulfilled bill as completed only for salons", () => {
    expect(getSalesOrderStatusLabel("SHIPPED", "SALON")).toBe("COMPLETED");
    expect(getSalesOrderStatusLabel("SHIPPED", "TRADE_SPAREPARTS")).toBe("SHIPPED");
    expect(getSalesOrderStatusLabel("PENDING", "SALON")).toBe("PENDING");
  });

  it("validates service minutes", () => {
    const schema = serviceMinutesSchema("Duration", 5, 1440);
    expect(schema.parse("45")).toBe(45);
    for (const bad of ["", "4", "1441", "10.5", "abc"]) {
      expect(schema.safeParse(bad).success).toBe(false);
    }
  });
});
