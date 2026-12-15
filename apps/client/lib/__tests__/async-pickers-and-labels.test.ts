import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  companyToOption,
  fetchCompanyOptions,
  fetchLocationOptions,
  fetchPartOptions,
  fetchSupplierPartOptions,
  locationToOption,
  partToOption,
  resolveCompanyOption,
  resolvePartOption,
  stockItemToOption,
} from "../async-pickers";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_CATEGORY_LABELS,
  AUDIT_ENTITY_LABELS,
  AUDIT_OUTCOME_LABELS,
  formatAuditLabel,
} from "../constants/audit-labels";

describe("async pickers and audit labels", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("maps part, company, stock item, and location views to combobox options", () => {
    const partOpt = partToOption({
      id: "p1",
      ipn: "IPN-100",
      name: "Resistor",
      revision: "A",
      unit: "pcs",
      minimumStock: 10,
      trackable: false,
      metadata: {},
    } as never);
    expect(partOpt).toMatchObject({
      value: "p1",
      label: "IPN-100 — Resistor",
      keywords: "IPN-100 Resistor A",
      badge: "pcs",
      subtitle: "Unit: pcs · Min: 10",
    });

    const metaCurOpt = partToOption(
      {
        id: "p2",
        ipn: "IPN-200",
        name: "Capacitor",
        unit: "pcs",
        minimumStock: 0,
        trackable: false,
        metadata: { currency: "USD", sellingPrice: 12.5, costPrice: 8 },
      } as never,
      null,
      "sales",
      "EUR"
    );
    expect(metaCurOpt.badge).toBe("USD 12.50/pcs");

    const tenantCurOpt = partToOption(
      {
        id: "p3",
        ipn: "IPN-300",
        name: "Inductor",
        unit: "pcs",
        minimumStock: 0,
        trackable: false,
        metadata: { costPrice: 15 },
      } as never,
      null,
      "purchasing",
      "EUR"
    );
    expect(tenantCurOpt.subtitle).toContain("Ref cost: EUR 15.00");

    const fallbackCurOpt = partToOption(
      {
        id: "p4",
        ipn: "IPN-400",
        name: "Diode",
        unit: "pcs",
        minimumStock: 0,
        trackable: false,
        metadata: { costPrice: 20 },
      } as never,
      null,
      "stock"
    );
    expect(fallbackCurOpt.subtitle).toContain("Cost: LKR 20.00");

    const stockOpt = stockItemToOption({
      id: "s1",
      partIpn: "EL-001",
      partName: "Scanner",
      partUnit: "pcs",
      quantity: 5,
      batchCode: "B-01",
      locationPathString: "WH/Bin 1",
      expiryDate: "2027-01-01",
      purchasePrice: 1200,
      currency: "LKR",
    } as never);
    expect(stockOpt).toMatchObject({
      value: "s1",
      badge: "5 pcs",
      subtitle: "WH/Bin 1 · Batch: B-01 · Exp: 2027-01-01 · Cost: LKR 1,200.00",
    });

    expect(
      companyToOption({ id: "c1", name: "Acme", code: "ACM" } as never)
    ).toEqual({
      value: "c1",
      label: "Acme (ACM)",
      keywords: "Acme ACM",
    });

    expect(
      locationToOption({
        id: "l1",
        name: "Zone A",
        pathString: "WH/Zone A",
        structural: true,
      } as never)
    ).toEqual({
      value: "l1",
      label: "WH/Zone A (structural)",
      keywords: "Zone A WH/Zone A",
      disabled: true,
    });
  });

  it("fetches and resolves part, company, and location pages", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/api/v1/parts?")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              content: [{ id: "p1", ipn: "IPN-1", name: "Cap", revision: "1" }],
              number: 0,
              totalPages: 2,
            }),
            { status: 200 }
          )
        );
      }
      if (url.includes("/api/v1/parts/p1")) {
        return Promise.resolve(
          new Response(JSON.stringify({ id: "p1", ipn: "IPN-1", name: "Cap" }), { status: 200 })
        );
      }
      if (url.includes("/api/v1/companies?")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              content: [{ id: "c1", name: "Nordic", code: null }],
              number: 0,
              totalPages: 1,
            }),
            { status: 200 }
          )
        );
      }
      if (url.includes("/api/v1/companies/c1")) {
        return Promise.resolve(
          new Response(JSON.stringify({ id: "c1", name: "Nordic", code: null }), { status: 200 })
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            content: [
              { id: "l1", name: "Bin 1", pathString: "WH/Bin 1", structural: false },
              { id: "l2", name: "Aisle", pathString: "WH/Aisle", structural: true },
            ],
            number: 0,
            totalPages: 1,
          }),
          { status: 200 }
        )
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const partsPage = await fetchPartOptions({ salable: true })("cap", 0);
    expect(partsPage.hasMore).toBe(true);
    expect(partsPage.options[0].value).toBe("p1");
    expect(await resolvePartOption("")).toBeNull();
    expect((await resolvePartOption("p1"))?.label).toBe("IPN-1 — Cap");

    const compPage = await fetchCompanyOptions({ supplier: true })("", 0);
    expect(compPage.hasMore).toBe(false);
    expect(await resolveCompanyOption("")).toBeNull();
    expect((await resolveCompanyOption("c1"))?.label).toBe("Nordic");

    const locPage = await fetchLocationOptions("bin", 0);
    expect(locPage.options).toHaveLength(2);
    expect(locPage.options[0].value).toBe("l1");
    expect(locPage.options[1].disabled).toBe(true);
  });

  it("enriches supplier part options with price breaks and gracefully falls back when stock summaries fail", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/supplier-parts")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              content: [
                {
                  id: "sp1",
                  partId: "p1",
                  partIpn: "EL-001",
                  partName: "Scanner",
                  partUnit: "pcs",
                  sku: "SUP-001",
                  packQuantity: 10,
                  moq: 2,
                  currency: "LKR",
                  priceBreaks: [{ id: "pb1", minQuantity: 1, unitPrice: 450, currency: "LKR" }],
                },
              ],
              number: 0,
              totalPages: 1,
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response("Forbidden", { status: 403 }));
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const spPage = await fetchSupplierPartOptions("sup-1")("", 0);
    expect(spPage.options).toHaveLength(1);
    expect(spPage.options[0].badge).toBe("LKR 450.00/pack");
    expect(spPage.options[0].subtitle).toBe("1 pack = 10 pcs · MOQ 2");
  });

  it("formats known and fallback audit labels", () => {
    expect(formatAuditLabel(AUDIT_CATEGORY_LABELS, "FULFILLMENT")).toBe("Fulfillment & Sales");
    expect(formatAuditLabel(AUDIT_ENTITY_LABELS, "SALES_ORDER")).toBe("Sales Order");
    expect(formatAuditLabel(AUDIT_ACTION_LABELS, "CREATE")).toBe("Create");
    expect(formatAuditLabel(AUDIT_OUTCOME_LABELS, "SUCCESS")).toBe("Success");
    expect(formatAuditLabel(AUDIT_ACTION_LABELS, "CUSTOM_ACTION")).toBe("Custom Action");
    expect(formatAuditLabel(AUDIT_ACTION_LABELS, null)).toBe("—");
  });
});
