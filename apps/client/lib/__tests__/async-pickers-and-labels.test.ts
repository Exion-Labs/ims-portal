import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  companyToOption,
  fetchCompanyOptions,
  fetchLocationOptions,
  fetchPartOptions,
  locationToOption,
  partToOption,
  resolveCompanyOption,
  resolvePartOption,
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

  it("maps part, company, and location views to combobox options", () => {
    expect(
      partToOption({
        id: "p1",
        ipn: "IPN-100",
        name: "Resistor",
        revision: "A",
      } as never)
    ).toEqual({
      value: "p1",
      label: "IPN-100 — Resistor",
      keywords: "IPN-100 Resistor A",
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

  it("formats known and fallback audit labels", () => {
    expect(formatAuditLabel(AUDIT_CATEGORY_LABELS, "FULFILLMENT")).toBe("Fulfillment & Sales");
    expect(formatAuditLabel(AUDIT_ENTITY_LABELS, "SALES_ORDER")).toBe("Sales Order");
    expect(formatAuditLabel(AUDIT_ACTION_LABELS, "CREATE")).toBe("Create");
    expect(formatAuditLabel(AUDIT_OUTCOME_LABELS, "SUCCESS")).toBe("Success");
    expect(formatAuditLabel(AUDIT_ACTION_LABELS, "CUSTOM_ACTION")).toBe("Custom Action");
    expect(formatAuditLabel(AUDIT_ACTION_LABELS, null)).toBe("—");
  });
});
