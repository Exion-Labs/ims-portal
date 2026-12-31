import { describe, expect, it } from "vitest";
import { addMonths, comparisonPeriods, financialYear, movesMoney, periodLabel, periodPresets } from "@/lib/finance";
import { FINANCE_REPORTS } from "@/lib/finance-reports";
import { formatCell, toCsv } from "@/lib/report-table";

const march = { from: "2027-03-01", to: "2027-03-31" };

describe("report periods", () => {
  it("uses the financial year of the business", () => {
    expect(financialYear("2027-03-31", 4)).toEqual({ from: "2026-04-01", to: "2027-03-31" });
    expect(financialYear("2027-04-01", 4)).toEqual({ from: "2027-04-01", to: "2028-03-31" });
    expect(financialYear("2027-04-01", 1)).toEqual({ from: "2027-01-01", to: "2027-12-31" });
    const presets = Object.fromEntries(periodPresets("2027-01-10", 4).map((p) => [p.id, [p.from, p.to]]));
    expect(presets["last-month"]).toEqual(["2026-12-01", "2026-12-31"]);
    expect(presets["last-year"]).toEqual(["2025-04-01", "2026-03-31"]);
  });

  it("limits a moved date to the last day of the month", () => {
    expect(addMonths("2027-03-31", -1)).toBe("2027-02-28");
    expect(addMonths("2028-03-31", -1)).toBe("2028-02-29");
    expect(addMonths("2026-12-15", 2)).toBe("2027-02-15");
  });

  it("compares whole months with whole months, and other periods by the number of days", () => {
    expect(comparisonPeriods(march, "previous")[1]).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(comparisonPeriods({ from: "2027-03-11", to: "2027-03-20" }, "previous")[1]).toEqual({ from: "2027-03-01", to: "2027-03-10" });
    expect(comparisonPeriods({ from: "2027-02-01", to: "2027-02-28" }, "last-year")[1]).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(comparisonPeriods({ from: "2029-02-01", to: "2029-02-28" }, "last-year")[1].to).toBe("2028-02-29");
    expect(comparisonPeriods({ from: "2026-12-10", to: "2027-02-05" }, "months")).toEqual([
      { from: "2026-12-10", to: "2026-12-31" },
      { from: "2027-01-01", to: "2027-01-31" },
      { from: "2027-02-01", to: "2027-02-05" },
    ]);
  });

  it("names a period by its season or month", () => {
    const season = { id: "s", name: "New Year", startDate: "2027-04-01", endDate: "2027-04-20" };
    expect(periodLabel({ from: "2027-04-01", to: "2027-04-20" }, [season])).toBe("New Year");
    expect(periodLabel(march)).toBe("March 2027");
  });
});

it("knows which payment methods move money", () => {
  expect(["CASH", "CHECK", "OTHER"].every(movesMoney)).toBe(true);
  expect(["AUTO_CREDIT", "STORE_CREDIT", "CREDIT_NOTE", "SUPPLIER_CREDIT_NOTE", ""].some(movesMoney)).toBe(false);
});

describe("report tables", () => {
  it("writes plain numbers to the file, and never a formula from the data", () => {
    const csv = toCsv({ columns: [{ label: "Name" }, { label: "Amount", type: "money" }], rows: [{ cells: ['=HYPERLINK("x")', -1234.5] }] }, ["Report"]);
    expect(csv.split("\r\n").at(-1)).toBe(`"'=HYPERLINK(""x"")",-1234.5`);
    expect(formatCell(-1234.5, "money")).toBe("(1,234.50)");
  });

  it("gives every row of the profit and loss one cell for each column", () => {
    const two = [10, 5];
    const input = { period: march, periods: comparisonPeriods(march, "previous"), asOf: "", accountId: "", seasons: [] };
    const table = FINANCE_REPORTS["profit-and-loss"].table(
      {
        booksStartDate: "2027-03-10",
        periods: input.periods,
        sales: two, salesReturns: two, netSales: two, costOfGoodsSold: two, grossProfit: two,
        otherCosts: [], expenses: [{ accountId: "a", name: "Rent", amounts: two }], totalExpenses: two,
        otherIncome: [], netProfit: [-3, 5], ordersWithoutCost: ["SO-1"],
      } as never,
      input
    );
    expect(table.rows.every((r) => r.cells.length === table.columns.length)).toBe(true);
    expect(table.rows.at(-1)).toEqual({ kind: "total", cells: ["Net profit", -3, 5] });
    expect(table.rows.find((r) => r.cells[0] === "Rent")?.href).toBe("/finance/reports/account?account=a&from=2027-03-01&to=2027-03-31");
    expect(table.warnings?.map((w) => w.text).join(" ")).toMatch(/SO-1.*The books started on Mar 10, 2027/);
    expect(FINANCE_REPORTS["profit-and-loss"].url(input)).toBe(
      "/api/v1/finance/reports/profit-and-loss?periods=2027-03-01/2027-03-31,2027-02-01/2027-02-28"
    );
  });
});
