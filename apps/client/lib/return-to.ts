/**
 * Lets a record link back to the page that opened it. The address of that page is kept in the `returnTo` parameter,
 * so it survives a reload and a new tab. Only the pages listed here are accepted.
 */
const PARAM = "returnTo";
const MAX_LENGTH = 1000;

/** Pages with a fixed address. `savesState` marks the lists whose filters are restored by ListLink. */
const PAGES: Record<string, { label: string; savesState?: boolean }> = {
  "/": { label: "Dashboard" },
  "/parts": { label: "Items", savesState: true },
  "/stock": { label: "Stock & Locations", savesState: true },
  "/stock/missing-costs": { label: "Enter Missing Costs" },
  "/transfers": { label: "Stock Transfers", savesState: true },
  "/companies": { label: "Companies", savesState: true },
  "/manufacturing": { label: "Manufacturing", savesState: true },
  "/purchasing": { label: "Purchase Orders", savesState: true },
  "/purchasing/returns": { label: "Supplier Returns (RTV)", savesState: true },
  "/purchasing/payables": { label: "Payables" },
  "/sales": { label: "Sales Orders", savesState: true },
  "/sales/appointments": { label: "Appointments", savesState: true },
  "/sales/receivables": { label: "Receivables", savesState: true },
  "/sales/returns": { label: "Returns (RMA)", savesState: true },
  "/settings/data-review": { label: "Data Review" },
  "/settings/finance": { label: "Finance Settings" },
};

/** Pages of a single record, by the address of their list. */
const RECORDS: Record<string, string> = {
  "/parts": "Item",
  "/companies": "Company",
  "/manufacturing": "Build Order",
  "/purchasing": "Purchase Order",
  "/purchasing/returns": "Supplier Return",
  "/sales": "Sales Order",
  "/sales/returns": "Customer Return",
};

const pathOf = (href: string) => href.split(/[?#]/, 1)[0];

/** The list that a record belongs to, or null if the path is not a record. */
function recordList(path: string): string | null {
  if (Object.hasOwn(PAGES, path)) return null;
  const list = /^(\/.+)\/[\w-]+$/.exec(path)?.[1];
  return list && Object.hasOwn(RECORDS, list) ? list : null;
}

function labelOf(path: string): string | null {
  if (Object.hasOwn(PAGES, path)) return PAGES[path].label;
  const list = recordList(path);
  if (list) return RECORDS[list];
  return /^\/finance\/reports\/[\w-]+$/.test(path) ? "Report" : null;
}

/** Adds the current page to the address of a record. Other addresses are returned unchanged. */
export function withReturnTo(href: string, pathname: string, search: string): string {
  const path = pathOf(href);
  const list = recordList(path);
  // The back link of a record already opens its own list.
  if (!list || pathname === list || pathname === path || !labelOf(pathname)) return href;

  let origin = pathname;
  if (search && !PAGES[pathname]?.savesState) {
    origin = `${pathname}?${search}`;
    if (origin.length > MAX_LENGTH) {
      // A long chain of records forgets its oldest pages.
      const params = new URLSearchParams(search);
      params.delete(PARAM);
      origin = params.size > 0 ? `${pathname}?${params}` : pathname;
    }
  }
  return `${href}${href.includes("?") ? "&" : "?"}${PARAM}=${encodeURIComponent(origin)}`;
}

/** The page that opened this record, or null if there is none or it is not a known page. */
export function readReturnTo(pathname: string, search: URLSearchParams): { href: string; label: string } | null {
  const href = search.get(PARAM);
  if (!href || !recordList(pathname)) return null;
  const label = labelOf(pathOf(href));
  return label ? { href, label } : null;
}
