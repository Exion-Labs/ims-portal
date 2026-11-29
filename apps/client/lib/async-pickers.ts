import {
  apiFetch,
  CategoryView,
  CompanyView,
  LocationView,
  PageResponse,
  PartView,
  SalesOrderView,
  StockItemView,
  SupplierPartView,
} from "@ims/api-client";
import type { AsyncComboboxPage, ComboboxOption } from "@ims/ui";

export function partToOption(p: PartView): ComboboxOption {
  return {
    value: p.id,
    label: `${p.ipn} — ${p.name}`,
    keywords: `${p.ipn} ${p.name} ${p.revision ?? ""}`,
  };
}

export function fetchPartOptions(filters?: {
  assembly?: boolean;
  salable?: boolean;
  purchaseable?: boolean;
}) {
  return async (query: string, page: number): Promise<AsyncComboboxPage> => {
    const params = new URLSearchParams({ page: String(page), size: "20" });
    if (query.trim()) params.set("q", query.trim());
    if (filters?.assembly !== undefined) params.set("assembly", String(filters.assembly));
    if (filters?.salable !== undefined) params.set("salable", String(filters.salable));
    if (filters?.purchaseable !== undefined) params.set("purchaseable", String(filters.purchaseable));
    const res = await apiFetch<PageResponse<PartView>>(`/api/v1/parts?${params.toString()}`);
    return {
      options: res.content.map(partToOption),
      hasMore: res.number + 1 < res.totalPages,
    };
  };
}

export async function resolvePartOption(id: string): Promise<ComboboxOption | null> {
  if (!id) return null;
  const p = await apiFetch<PartView>(`/api/v1/parts/${id}`);
  return partToOption(p);
}

export function companyToOption(c: CompanyView): ComboboxOption {
  return {
    value: c.id,
    label: c.code ? `${c.name} (${c.code})` : c.name,
    keywords: `${c.name} ${c.code ?? ""}`,
  };
}

export function fetchCompanyOptions(filters?: {
  supplier?: boolean;
  customer?: boolean;
  manufacturer?: boolean;
}) {
  return async (query: string, page: number): Promise<AsyncComboboxPage> => {
    const params = new URLSearchParams({ page: String(page), size: "20" });
    if (query.trim()) params.set("q", query.trim());
    if (filters?.supplier !== undefined) params.set("supplier", String(filters.supplier));
    if (filters?.customer !== undefined) params.set("customer", String(filters.customer));
    if (filters?.manufacturer !== undefined) params.set("manufacturer", String(filters.manufacturer));
    const res = await apiFetch<PageResponse<CompanyView>>(`/api/v1/companies?${params.toString()}`);
    return {
      options: res.content.map(companyToOption),
      hasMore: res.number + 1 < res.totalPages,
    };
  };
}

export async function resolveCompanyOption(id: string): Promise<ComboboxOption | null> {
  if (!id) return null;
  const c = await apiFetch<CompanyView>(`/api/v1/companies/${id}`);
  return companyToOption(c);
}

export function locationToOption(l: LocationView): ComboboxOption {
  return {
    value: l.id,
    label: l.structural ? `${l.pathString} (structural)` : l.pathString,
    keywords: `${l.name} ${l.pathString}`,
    disabled: l.structural,
  };
}

export async function fetchLocationOptions(
  query: string,
  page: number
): Promise<AsyncComboboxPage> {
  const params = new URLSearchParams({ page: String(page), size: "20" });
  if (query.trim()) params.set("q", query.trim());
  const res = await apiFetch<PageResponse<LocationView>>(
    `/api/v1/stock-locations/search?${params.toString()}`
  );
  return {
    options: res.content.map(locationToOption),
    hasMore: res.number + 1 < res.totalPages,
  };
}

export async function resolveLocationOption(id: string): Promise<ComboboxOption | null> {
  if (!id) return null;
  const l = await apiFetch<LocationView>(`/api/v1/stock-locations/${id}`);
  return locationToOption(l);
}

export function categoryToOption(c: CategoryView): ComboboxOption {
  return {
    value: c.id,
    label: c.pathString,
    keywords: `${c.name} ${c.pathString}`,
  };
}

export async function fetchCategoryOptions(
  query: string,
  page: number
): Promise<AsyncComboboxPage> {
  const params = new URLSearchParams({ page: String(page), size: "20" });
  if (query.trim()) params.set("q", query.trim());
  const res = await apiFetch<PageResponse<CategoryView>>(
    `/api/v1/part-categories/search?${params.toString()}`
  );
  return {
    options: res.content.map(categoryToOption),
    hasMore: res.number + 1 < res.totalPages,
  };
}

export async function resolveCategoryOption(id: string): Promise<ComboboxOption | null> {
  if (!id) return null;
  const c = await apiFetch<CategoryView>(`/api/v1/part-categories/${id}`);
  return categoryToOption(c);
}

export function stockItemToOption(s: StockItemView): ComboboxOption {
  const idTag = s.serialNumber
    ? `SN: ${s.serialNumber}`
    : s.batchCode
      ? `Batch: ${s.batchCode}`
      : `Qty: ${s.quantity}`;
  const loc = s.locationPathString ?? (s.customerId ? "Shipped" : "Unassigned");
  return {
    value: s.id,
    label: `${s.partIpn} — ${s.partName} (${idTag} · ${loc})`,
    keywords: `${s.partIpn} ${s.partName} ${s.serialNumber ?? ""} ${s.batchCode ?? ""}`,
  };
}

export function fetchStockItemOptions(filters?: {
  partId?: string;
  locationId?: string;
  status?: string;
  inWarehouseOnly?: boolean;
  shippedOnly?: boolean;
  building?: boolean;
}) {
  return async (query: string, page: number): Promise<AsyncComboboxPage> => {
    const params = new URLSearchParams({ page: String(page), size: "20" });
    if (query.trim()) params.set("q", query.trim());
    if (filters?.partId) params.set("partId", filters.partId);
    if (filters?.locationId) params.set("locationId", filters.locationId);
    if (filters?.status) params.set("status", filters.status);
    if (filters?.inWarehouseOnly !== undefined)
      params.set("inWarehouseOnly", String(filters.inWarehouseOnly));
    if (filters?.shippedOnly !== undefined) params.set("shippedOnly", String(filters.shippedOnly));
    if (filters?.building !== undefined) params.set("building", String(filters.building));
    const res = await apiFetch<PageResponse<StockItemView>>(
      `/api/v1/stock-items?${params.toString()}`
    );
    return {
      options: res.content.map(stockItemToOption),
      hasMore: res.number + 1 < res.totalPages,
    };
  };
}

export async function resolveStockItemOption(id: string): Promise<ComboboxOption | null> {
  if (!id) return null;
  const s = await apiFetch<StockItemView>(`/api/v1/stock-items/${id}`);
  return stockItemToOption(s);
}

export function fetchSalesOrderOptions(customerId?: string) {
  return async (query: string, page: number): Promise<AsyncComboboxPage> => {
    const params = new URLSearchParams({ page: String(page), size: "20" });
    if (query.trim()) params.set("q", query.trim());
    if (customerId) params.set("customerId", customerId);
    const res = await apiFetch<PageResponse<SalesOrderView>>(
      `/api/v1/sales-orders?${params.toString()}`
    );
    return {
      options: res.content.map((so) => ({
        value: so.id,
        label: `${so.reference} — ${so.customerName} (${so.status})`,
        keywords: `${so.reference} ${so.customerName}`,
      })),
      hasMore: res.number + 1 < res.totalPages,
    };
  };
}

export function fetchSupplierPartOptions(supplierId: string) {
  return async (query: string, page: number): Promise<AsyncComboboxPage> => {
    if (!supplierId) return { options: [], hasMore: false };
    const params = new URLSearchParams({ page: String(page), size: "20" });
    if (query.trim()) params.set("q", query.trim());
    const res = await apiFetch<PageResponse<SupplierPartView>>(
      `/api/v1/companies/${supplierId}/supplier-parts?${params.toString()}`
    );
    return {
      options: res.content.map((sp) => ({
        value: sp.id,
        label: `${sp.sku} — ${sp.partIpn} (${sp.partName})`,
        keywords: `${sp.sku} ${sp.partIpn} ${sp.partName}`,
      })),
      hasMore: res.number + 1 < res.totalPages,
    };
  };
}
