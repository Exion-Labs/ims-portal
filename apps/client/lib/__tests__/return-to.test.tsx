import React from "react";
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BackToListLink } from "@/components/back-to-list-link";
import { RecordLink } from "@/components/record-link";
import { clearListStates, saveListQuery } from "@/lib/list-return-state";
import { readReturnTo, withReturnTo } from "@/lib/return-to";
import { setTestUrl } from "@/test-utils/navigation";

vi.mock("next/navigation", async () => (await import("@/test-utils/navigation")).navigationMock);
vi.mock("@/lib/entitlements", () => ({ useEntitlements: () => ({ me: { userId: "u1" } }) }));

const returnTo = (href: string) => {
  const url = new URL(href, "http://localhost");
  return readReturnTo(url.pathname, url.searchParams);
};

beforeEach(() => clearListStates());

describe("withReturnTo", () => {
  it.each([
    ["/parts/p1", "/stock", "Stock & Locations"],
    ["/parts/p1", "/sales/s1", "Sales Order"],
    ["/parts/p1", "/purchasing/returns/r1", "Supplier Return"],
    ["/companies/c1", "/sales/receivables", "Receivables"],
    ["/sales/s1", "/sales/appointments", "Appointments"],
    ["/sales/s1", "/", "Dashboard"],
  ])("returns from %s to %s", (record, origin, label) => {
    expect(returnTo(withReturnTo(record, origin, ""))).toEqual({ href: origin, label });
  });

  it("leaves the record's own list, the record itself and other pages unchanged", () => {
    expect(withReturnTo("/parts/p1", "/parts", "q=x")).toBe("/parts/p1");
    expect(withReturnTo("/parts/p1", "/parts/p1", "")).toBe("/parts/p1");
    expect(withReturnTo("/stock?cost=missing", "/settings/data-review", "")).toBe("/stock?cost=missing");
    expect(withReturnTo("/sales/returns", "/stock", "")).toBe("/sales/returns");
  });

  it("keeps the report period and the earlier pages of a chain", () => {
    const report = "/finance/reports/stock-value?from=2027-04-01&to=2027-04-30";
    const first = withReturnTo("/parts/p1", "/finance/reports/stock-value", report.split("?")[1]);
    const second = withReturnTo("/parts/p2", "/parts/p1", first.split("?")[1]);
    const back = returnTo(second);
    expect(back?.label).toBe("Item");
    expect(returnTo(back!.href)).toEqual({ href: report, label: "Report" });
  });

  it("limits the length of a long chain", () => {
    let href = "/parts/p0";
    for (let i = 1; i < 60; i++) {
      href = withReturnTo(`/parts/p${i}`, `/parts/p${i - 1}`, href.split("?")[1] ?? "");
      expect(returnTo(href)?.label).toBe("Item");
      expect(href.length).toBeLessThan(3100);
    }
  });
});

it.each(["https://evil.example", "//evil.example/parts/p1", "javascript:alert(1)", "/unknown", "/sales/../x", ""])(
  "does not accept %s",
  (value) => {
    expect(readReturnTo("/parts/p1", new URLSearchParams({ returnTo: value }))).toBeNull();
  }
);

it("goes from the stock list to an item and back to the filtered stock list", () => {
  setTestUrl("/stock?status=OK&page=2");
  saveListQuery("/stock", "u1", "status=OK&page=2");
  const view = render(<RecordLink href="/parts/p1">CAP-1</RecordLink>);
  const href = screen.getByRole("link", { name: "CAP-1" }).getAttribute("href")!;
  view.unmount();

  setTestUrl(href);
  render(<BackToListLink href="/parts">Back to Items</BackToListLink>);
  expect(screen.getByRole("link", { name: "Back to Stock & Locations" })).toHaveAttribute(
    "href",
    "/stock?status=OK&page=2"
  );
  act(() => setTestUrl("/parts/p1"));
  expect(screen.getByRole("link", { name: "Back to Items" })).toHaveAttribute("href", "/parts");
});
