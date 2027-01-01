import {
  apiFetch,
  CategoryView,
  CompanyView,
  ItemType,
  LocationView,
  PageResponse,
  PartView,
  SalesOrderView,
  StockItemView,
  StockSummaryView,
  SupplierPartView,
  SupplierPriceBreakView,
} from "@ims/api-client";
import { customerLabel } from "@/lib/walk-in";
import { formatMoney, type AsyncComboboxPage, type ComboboxOption } from "@ims/ui";

export type PartPickerContext = "sales" | "purchasing" | "stock";

export interface PartOptionMeta {
  part: PartView;
  stockSummary: StockSummaryView | null;
  sellingPrice: number | null;
  costPrice: number | null;
}

export interface SupplierPartOptionMeta {
  supplierPart: SupplierPartView;
  stockSummary: StockSummaryView | null;
}

function readNumericMeta(meta: Record<string, unknown> | undefined, key: string): number | null {
  const raw = meta?.[key];
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim() !== "") {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function readStringMeta(meta: Record<string, unknown> | undefined, key: string): string | null {
  const raw = meta?.[key];
  if (typeof raw === "string" && raw.trim() !== "") return raw.trim();
  return null;
}

export function resolveBestBreakPrice(
  priceBreaks: SupplierPriceBreakView[] | undefined,
  quantity = 1
): SupplierPriceBreakView | null {
  if (!priceBreaks || priceBreaks.length === 0) return null;
  const qty = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
  let best: SupplierPriceBreakView | null = null;
  for (const pb of priceBreaks) {
    if (Number(pb.minQuantity) <= qty) {
      if (!best || Number(pb.minQuantity) > Number(best.minQuantity)) {
        best = pb;
      }
    }
  }
  return best;
}

async function fetchStockSummariesMap(partIds: string[]): Promise<Record<string, StockSummaryView>> {
  const unique = Array.from(new Set(partIds.filter(Boolean)));
  if (unique.length === 0) return {};
  try {
    return await apiFetch<Record<string, StockSummaryView>>("/api/v1/stock/summaries", {
      method: "POST",
      body: JSON.stringify({ partIds: unique }),
    });
  } catch {
    return {};
  }
}

export function partToOption(
  p: PartView,
  stockSummary?: StockSummaryView | null,
  context: PartPickerContext = "stock",
  tenantBaseCurrency?: string | null
): ComboboxOption<PartOptionMeta> {
  const sellingPrice = readNumericMeta(p.metadata, "sellingPrice");
  const costPrice = readNumericMeta(p.metadata, "costPrice");
  const partCurrency =
    readStringMeta(p.metadata, "currency") ||
    (tenantBaseCurrency && tenantBaseCurrency.trim() !== "" ? tenantBaseCurrency.trim() : null) ||
    "LKR";
  const avail = stockSummary ? Number(stockSummary.availableStock) : null;
  const inStock = stockSummary ? Number(stockSummary.inStock) : null;

  let badge: string | undefined;
  let subtitle: string | undefined;

  if (p.itemType === "SERVICE") {
    badge = sellingPrice != null ? `${partCurrency} ${formatMoney(sellingPrice)}` : undefined;
    subtitle = p.serviceDurationMins ? `Service · ${p.serviceDurationMins} min` : "Service";
  } else if (context === "sales") {
    badge =
      sellingPrice != null
        ? `${partCurrency} ${formatMoney(sellingPrice)}/${p.unit}`
        : avail != null
          ? `${avail} ${p.unit}`
          : p.unit;
    const parts: string[] = [`Unit: ${p.unit}`];
    if (avail != null) parts.push(`Avail: ${avail} ${p.unit}`);
    if (inStock != null && inStock !== avail) parts.push(`In stock: ${inStock}`);
    if (p.trackable) parts.push("Serialized");
    subtitle = parts.join(" · ");
  } else if (context === "purchasing") {
    badge = avail != null ? `Avail: ${avail} ${p.unit}` : `Unit: ${p.unit}`;
    const parts: string[] = [`Unit: ${p.unit}`];
    if (inStock != null) parts.push(`In stock: ${inStock}`);
    if (Number(p.minimumStock) > 0) parts.push(`Min: ${p.minimumStock}`);
    if (costPrice != null) parts.push(`Ref cost: ${partCurrency} ${formatMoney(costPrice)}`);
    subtitle = parts.join(" · ");
  } else {
    badge = avail != null ? `${avail} ${p.unit}` : p.unit;
    const parts: string[] = [`Unit: ${p.unit}`];
    if (inStock != null) parts.push(`In stock: ${inStock}`);
    if (Number(p.minimumStock) > 0) parts.push(`Min: ${p.minimumStock}`);
    if (p.trackable) parts.push("Serialized");
    if (costPrice != null) parts.push(`Cost: ${partCurrency} ${formatMoney(costPrice)}`);
    subtitle = parts.join(" · ");
  }

  return {
    value: p.id,
    label: `${p.ipn} — ${p.name}`,
    badge,
    subtitle,
    keywords: `${p.ipn} ${p.name} ${p.revision ?? ""}`,
    meta: {
      part: p,
      stockSummary: stockSummary ?? null,
      sellingPrice,
      costPrice,
    },
  };
}

export function fetchPartOptions(filters?: {
  assembly?: boolean;
  salable?: boolean;
  purchaseable?: boolean;
  itemType?: ItemType;
  active?: boolean;
  context?: PartPickerContext;
  baseCurrency?: string | null;
}) {
  const context: PartPickerContext =
    filters?.context ?? (filters?.salable ? "sales" : filters?.purchaseable ? "purchasing" : "stock");

  return async (query: string, page: number): Promise<AsyncComboboxPage> => {
    const params = new URLSearchParams({ page: String(page), size: "20" });
    if (query.trim()) params.set("q", query.trim());
    if (filters?.assembly !== undefined) params.set("assembly", String(filters.assembly));
    if (filters?.salable !== undefined) params.set("salable", String(filters.salable));
    if (filters?.purchaseable !== undefined) params.set("purchaseable", String(filters.purchaseable));
    if (filters?.itemType) params.set("itemType", filters.itemType);
    if (filters?.active !== undefined) params.set("active", String(filters.active));
    const res = await apiFetch<PageResponse<PartView>>(`/api/v1/parts?${params.toString()}`);
    // Services hold no stock.
    const summaries = await fetchStockSummariesMap(
      res.content.filter((p) => p.itemType !== "SERVICE").map((p) => p.id)
    );
    return {
      options: res.content.map((p) =>
        partToOption(p, summaries[p.id] ?? null, context, filters?.baseCurrency)
      ),
      hasMore: res.number + 1 < res.totalPages,
    };
  };
}

export async function resolvePartOption(
  id: string,
  opts?: { context?: PartPickerContext; baseCurrency?: string | null }
): Promise<ComboboxOption<PartOptionMeta> | null> {
  if (!id) return null;
  const p = await apiFetch<PartView>(`/api/v1/parts/${id}`);
  const summaries = await fetchStockSummariesMap([p.id]);
  return partToOption(p, summaries[p.id] ?? null, opts?.context, opts?.baseCurrency);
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
    // The shared walk-in records are used by the system and cannot be selected.
    const params = new URLSearchParams({ page: String(page), size: "20", walkIn: "false" });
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

export function stockItemToOption(s: StockItemView): ComboboxOption<StockItemView> {
  const idTag = s.serialNumber
    ? `SN: ${s.serialNumber}`
    : s.batchCode
      ? `Batch: ${s.batchCode}`
      : `Qty: ${s.quantity}`;
  const loc = s.locationPathString ?? (s.customerId ? "Shipped" : "Unassigned");
  const subtitleParts: string[] = [loc];
  if (s.serialNumber) subtitleParts.push(`SN: ${s.serialNumber}`);
  else if (s.batchCode) subtitleParts.push(`Batch: ${s.batchCode}`);
  if (s.expiryDate) subtitleParts.push(`Exp: ${s.expiryDate}`);
  if (s.packaging) subtitleParts.push(s.packaging);
  if (s.purchasePrice != null) {
    subtitleParts.push(`Cost: ${s.currency ?? "LKR"} ${formatMoney(s.purchasePrice)}`);
  }

  return {
    value: s.id,
    label: `${s.partIpn} — ${s.partName} (${idTag} · ${loc})`,
    badge: `${s.quantity} ${s.partUnit ?? "pcs"}`,
    subtitle: subtitleParts.join(" · "),
    keywords: `${s.partIpn} ${s.partName} ${s.serialNumber ?? ""} ${s.batchCode ?? ""}`,
    meta: s,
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

export async function resolveStockItemOption(id: string): Promise<ComboboxOption<StockItemView> | null> {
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
        label: `${so.reference} — ${customerLabel(so)} (${so.status})`,
        keywords: `${so.reference} ${customerLabel(so)} ${so.guestPhone ?? ""}`,
        meta: so,
      })),
      hasMore: res.number + 1 < res.totalPages,
    };
  };
}

export function supplierPartToOption(
  sp: SupplierPartView,
  stockSummary?: StockSummaryView | null,
  quantity = 1
): ComboboxOption<SupplierPartOptionMeta> {
  const bestBreak = resolveBestBreakPrice(sp.priceBreaks, quantity);
  const badge = bestBreak
    ? `${sp.currency} ${formatMoney(bestBreak.unitPrice)}/pack`
    : "No price break";

  const subParts: string[] = [`1 pack = ${Number(sp.packQuantity)} ${sp.partUnit}`];
  if (Number(sp.moq) > 1) subParts.push(`MOQ ${Number(sp.moq)}`);
  if (stockSummary) {
    subParts.push(`Avail: ${Number(stockSummary.availableStock)} ${sp.partUnit}`);
    if (Number(stockSummary.onOrder) > 0) subParts.push(`On order: ${Number(stockSummary.onOrder)}`);
  }

  return {
    value: sp.id,
    label: `${sp.sku} — ${sp.partIpn} (${sp.partName})`,
    badge,
    subtitle: subParts.join(" · "),
    keywords: `${sp.sku} ${sp.partIpn} ${sp.partName}`,
    meta: {
      supplierPart: sp,
      stockSummary: stockSummary ?? null,
    },
  };
}

export function fetchSupplierPartOptions(supplierId: string, opts?: { quantity?: number }) {
  return async (query: string, page: number): Promise<AsyncComboboxPage> => {
    if (!supplierId) return { options: [], hasMore: false };
    const params = new URLSearchParams({ page: String(page), size: "20" });
    if (query.trim()) params.set("q", query.trim());
    const res = await apiFetch<PageResponse<SupplierPartView>>(
      `/api/v1/companies/${supplierId}/supplier-parts?${params.toString()}`
    );
    const summaries = await fetchStockSummariesMap(res.content.map((sp) => sp.partId));
    return {
      options: res.content.map((sp) =>
        supplierPartToOption(sp, summaries[sp.partId] ?? null, opts?.quantity ?? 1)
      ),
      hasMore: res.number + 1 < res.totalPages,
    };
  };
}
