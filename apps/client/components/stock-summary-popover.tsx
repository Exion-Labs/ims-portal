"use client";

import React, { useState } from "react";
import { RecordLink } from "./record-link";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, PartQuickSummaryView } from "@ims/api-client";
import {
  Button,
  cn,
  formatMoney,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  StatusBadge,
  useIsMobileBreakpoint,
} from "@ims/ui";
import { AlertTriangle, ExternalLink, Info, Loader2, MapPin, Package, ReceiptText, Truck } from "lucide-react";

export type StockSummaryContext =
  | "po"
  | "so"
  | "rtv"
  | "rma"
  | "stock"
  | "allocate"
  | "transfer"
  | "purchasing";

export interface AppliedPriceDetails {
  packPrice: number;
  unitPrice: number;
  currency: string;
}

export interface StockSummaryPopoverProps {
  partId: string;
  supplierPartId?: string | null;
  supplierId?: string | null;
  stockItemId?: string | null;
  quantity?: number | string | null;
  context?: StockSummaryContext;
  priceMode?: "pack" | "unit";
  onApplyPrice?: (price: number, details?: AppliedPriceDetails) => void;
  triggerVariant?: "icon" | "pill";
  className?: string;
}

export function StockSummaryPopover({
  partId,
  supplierPartId,
  supplierId,
  stockItemId,
  quantity,
  context = "stock",
  priceMode,
  onApplyPrice,
  triggerVariant = "icon",
  className,
}: StockSummaryPopoverProps) {
  const isMobile = useIsMobileBreakpoint(639);
  const [open, setOpen] = useState(false);
  const resolvedPriceMode: "pack" | "unit" =
    priceMode ?? (context === "rtv" || context === "so" || context === "rma" ? "unit" : "pack");

  const parsedQty = quantity !== undefined && quantity !== null && quantity !== "" ? Number(quantity) : null;
  const normalizedQty = parsedQty !== null && Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : null;

  const { data, isLoading, isError, refetch } = useQuery<PartQuickSummaryView>({
    queryKey: [
      "part-quick-summary",
      partId,
      supplierPartId ?? null,
      supplierId ?? null,
      stockItemId ?? null,
      normalizedQty,
    ],
    enabled: open && Boolean(partId),
    staleTime: 30_000,
    queryFn: () => {
      const params = new URLSearchParams();
      if (supplierPartId) params.set("supplierPartId", supplierPartId);
      if (supplierId) params.set("supplierId", supplierId);
      if (stockItemId) params.set("stockItemId", stockItemId);
      if (normalizedQty !== null) params.set("quantity", String(normalizedQty));
      const qs = params.toString();
      return apiFetch<PartQuickSummaryView>(`/api/v1/parts/${partId}/quick-summary${qs ? `?${qs}` : ""}`);
    },
  });

  if (!partId) return null;

  const trigger =
    triggerVariant === "pill" ? (
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={isMobile ? () => setOpen(true) : undefined}
        className={cn("gap-1 font-normal", className)}
        aria-label="View stock & price summary"
      >
        <Info className="h-3.5 w-3.5 text-primary" />
        <span>Summary</span>
      </Button>
    ) : (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={isMobile ? () => setOpen(true) : undefined}
        className={cn("h-7 w-7 shrink-0 text-muted-foreground hover:text-primary", className)}
        title="View stock, pack & price summary"
        aria-label="View stock, pack & price summary"
      >
        <Info className="h-4 w-4" />
      </Button>
    );

  const showPricingFirst = context === "po" || context === "purchasing" || context === "so" || context === "rma" || context === "rtv";
  const showPurchaseHistory = context === "po" || context === "rtv" || context === "stock" || context === "purchasing";

  const body = (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading stock summary…</span>
        </div>
      ) : isError || !data ? (
        <div className="space-y-2 p-4 text-center text-xs text-muted-foreground">
          <p>Could not load stock summary.</p>
          <Button type="button" variant="outline" size="xs" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          {/* Header */}
          <div className="shrink-0 border-b border-border px-4 py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                    {data.ipn}
                  </span>
                  <span className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">
                    Unit: {data.unit}
                  </span>
                  {data.lowStock && (
                    <StatusBadge label="Low Stock" tone="warning" />
                  )}
                  {data.trackable && (
                    <StatusBadge label="Serialized" tone="neutral" />
                  )}
                </div>
                <div className="mt-1 truncate text-sm font-semibold text-foreground" title={data.name}>
                  {data.name}
                </div>
                {data.categoryPathString && (
                  <div className="truncate text-[11px] text-muted-foreground">{data.categoryPathString}</div>
                )}
              </div>
              <RecordLink
                href={`/parts/${data.partId}`}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-border px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent"
              >
                <span>Open</span>
                <ExternalLink className="h-3 w-3" />
              </RecordLink>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-xs">
            {/* Selected Lot Details (RTV / RMA / Transfer / Allocate) */}
            {data.selectedLot && (
              <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">Selected Stock Lot</span>
                  <span className="font-mono text-muted-foreground">
                    Qty: <strong className="text-foreground">{data.selectedLot.quantity} {data.unit}</strong>
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                  <span>Bin: <strong className="text-foreground">{data.selectedLot.locationPathString ?? "Unassigned"}</strong></span>
                  {data.selectedLot.serialNumber && <span>SN: <strong className="font-mono text-foreground">{data.selectedLot.serialNumber}</strong></span>}
                  {data.selectedLot.batchCode && <span>Batch: <strong className="font-mono text-foreground">{data.selectedLot.batchCode}</strong></span>}
                  {data.selectedLot.expiryDate && <span>Exp: <strong className="text-foreground">{data.selectedLot.expiryDate}</strong></span>}
                </div>
                {data.selectedLot.purchasePrice != null && (
                  <div className="flex items-center justify-between pt-1 border-t border-border/60">
                    <span className="text-muted-foreground">Lot Purchase Cost</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-foreground">
                        {data.selectedLot.currency ?? data.currency} {formatMoney(data.selectedLot.purchasePrice)}/{data.unit}
                      </span>
                      {onApplyPrice && context === "rtv" && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            const unitPrice = Number(data.selectedLot!.purchasePrice);
                            const currency = data.selectedLot!.currency ?? data.currency;
                            onApplyPrice(unitPrice, {
                              packPrice: unitPrice,
                              unitPrice,
                              currency,
                            });
                            setOpen(false);
                          }}
                        >
                          Use
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Pricing & Pack Section */}
            {showPricingFirst && data.selectedSupplierPart && (
              <div className="rounded-lg border border-border bg-background p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Package className="h-3.5 w-3.5 text-primary" />
                    <span>Pack &amp; &ldquo;Auto&rdquo; Price ({data.selectedSupplierPart.sku})</span>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    1 pack = {Number(data.selectedSupplierPart.packQuantity)} {data.unit}
                  </span>
                </div>

                {normalizedQty !== null && (
                  <div className="text-[11px] text-muted-foreground">
                    {normalizedQty} pack(s) ={" "}
                    <strong className="font-mono text-foreground">
                      {normalizedQty * Number(data.selectedSupplierPart.packQuantity)} {data.unit}
                    </strong>
                    {Number(data.selectedSupplierPart.moq) > 1 && ` · MOQ ${Number(data.selectedSupplierPart.moq)}`}
                    {data.selectedSupplierPart.leadTimeDays != null && ` · Lead ${data.selectedSupplierPart.leadTimeDays}d`}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-2.5 py-2">
                  <div>
                    <div className="text-[11px] text-muted-foreground">
                      Auto resolves to ({normalizedQty ?? 1}+ packs)
                    </div>
                    {data.selectedSupplierPart.autoPriceSource === "PRICE_BREAK" ? (
                      <div className="font-mono text-sm font-semibold text-foreground">
                        {data.currency} {formatMoney(data.selectedSupplierPart.resolvedAutoPackPrice)}/pack
                        <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                          ({formatMoney(data.selectedSupplierPart.resolvedAutoInternalUnitPrice)}/{data.unit})
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 font-medium text-[var(--status-warning-fg)]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>No price break (defaults to 0.00)</span>
                      </div>
                    )}
                  </div>
                  {onApplyPrice && data.selectedSupplierPart.autoPriceSource === "PRICE_BREAK" && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        const packPrice = Number(data.selectedSupplierPart!.resolvedAutoPackPrice);
                        const unitPrice = Number(
                          data.selectedSupplierPart!.resolvedAutoInternalUnitPrice
                        );
                        const currency = data.selectedSupplierPart!.currency ?? data.currency;
                        onApplyPrice(resolvedPriceMode === "unit" ? unitPrice : packPrice, {
                          packPrice,
                          unitPrice,
                          currency,
                        });
                        setOpen(false);
                      }}
                    >
                      Use
                    </Button>
                  )}
                </div>

                {data.selectedSupplierPart.priceBreaks.length > 0 && (
                  <div className="space-y-1 pt-1">
                    <div className="text-[11px] font-medium text-muted-foreground">Price Break Tiers</div>
                    <div className="divide-y divide-border rounded border border-border">
                      {data.selectedSupplierPart.priceBreaks.map((pb) => (
                        <div key={pb.id} className="flex items-center justify-between px-2.5 py-1.5 text-[11px]">
                          <span className="font-mono text-muted-foreground">{Number(pb.minQuantity)}+ packs</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-foreground">
                              {pb.currency} {formatMoney(pb.unitPrice)}
                            </span>
                            <span className="font-mono text-muted-foreground">
                              ({formatMoney(pb.internalUnitPrice)}/{data.unit})
                            </span>
                            {onApplyPrice && (
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                className="h-5 px-1.5 text-[11px]"
                                onClick={() => {
                                  const packPrice = Number(pb.unitPrice);
                                  const unitPrice = Number(pb.internalUnitPrice);
                                  const currency =
                                    pb.currency ??
                                    data.selectedSupplierPart!.currency ??
                                    data.currency;
                                  onApplyPrice(
                                    resolvedPriceMode === "unit" ? unitPrice : packPrice,
                                    {
                                      packPrice,
                                      unitPrice,
                                      currency,
                                    }
                                  );
                                  setOpen(false);
                                }}
                              >
                                Use
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Catalog Selling / Cost Price (SO, RMA, Stock) */}
            {(data.catalogSellingPrice != null || data.catalogCostPrice != null) && (
              <div className="grid grid-cols-2 gap-2">
                {data.catalogSellingPrice != null && (
                  <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2">
                    <div>
                      <div className="text-[11px] text-muted-foreground">Selling Price</div>
                      <div className="font-mono font-semibold text-foreground">
                        {data.currency} {formatMoney(data.catalogSellingPrice)}/{data.unit}
                      </div>
                    </div>
                    {onApplyPrice && (context === "so" || context === "rma") && (
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          const unitPrice = Number(data.catalogSellingPrice);
                          onApplyPrice(unitPrice, {
                            packPrice: unitPrice,
                            unitPrice,
                            currency: data.currency,
                          });
                          setOpen(false);
                        }}
                      >
                        Use
                      </Button>
                    )}
                  </div>
                )}
                {data.catalogCostPrice != null && (
                  <div className="rounded-lg border border-border bg-background px-3 py-2">
                    <div className="text-[11px] text-muted-foreground">Catalog Ref Cost</div>
                    <div className="font-mono font-semibold text-foreground">
                      {data.currency} {formatMoney(data.catalogCostPrice)}/{data.unit}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Stock Balances & Bins */}
            {data.stock && (
              <div className="rounded-lg border border-border bg-background p-3 space-y-2.5">
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="rounded bg-muted/40 p-1.5">
                    <div className="text-[10px] text-muted-foreground">Available</div>
                    <div className={cn("font-mono font-semibold", data.lowStock ? "text-[var(--status-warning-fg)]" : "text-foreground")}>
                      {Number(data.stock.availableStock)}
                    </div>
                  </div>
                  <div className="rounded bg-muted/40 p-1.5">
                    <div className="text-[10px] text-muted-foreground">In Stock</div>
                    <div className="font-mono font-semibold text-foreground">{Number(data.stock.inStock)}</div>
                  </div>
                  <div className="rounded bg-muted/40 p-1.5">
                    <div className="text-[10px] text-muted-foreground">Allocated</div>
                    <div className="font-mono font-semibold text-foreground">
                      {Number(data.stock.allocatedToSales) + Number(data.stock.allocatedToBuilds)}
                    </div>
                  </div>
                  <div className="rounded bg-muted/40 p-1.5">
                    <div className="text-[10px] text-muted-foreground">On Order</div>
                    <div className="font-mono font-semibold text-primary">{Number(data.stock.onOrder)}</div>
                  </div>
                </div>

                {Number(data.minimumStock) > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Minimum Stock Threshold</span>
                    <span className="font-mono font-medium text-foreground">
                      {Number(data.minimumStock)} {data.unit}
                    </span>
                  </div>
                )}

                {data.topLocations.length > 0 && (
                  <div className="space-y-1 border-t border-border pt-2">
                    <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                      <MapPin className="h-3 w-3" />
                      <span>Warehouse Bins</span>
                    </div>
                    <div className="space-y-1">
                      {data.topLocations.map((loc) => (
                        <div key={loc.locationId} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate text-foreground" title={loc.locationPathString}>
                            {loc.locationPathString}
                          </span>
                          <span className="shrink-0 font-mono font-medium text-foreground">
                            {Number(loc.quantity)} {data.unit}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Other Suppliers (when not on a specific SP or to compare) */}
            {!data.selectedSupplierPart && data.otherSupplierParts.length > 0 && (
              <div className="rounded-lg border border-border bg-background p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <Truck className="h-3.5 w-3.5" />
                  <span>Linked Suppliers</span>
                </div>
                <div className="divide-y divide-border">
                  {data.otherSupplierParts.slice(0, 4).map((sp) => (
                    <div key={sp.supplierPartId} className="flex items-center justify-between gap-2 py-1.5 text-[11px]">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-foreground">{sp.supplierName}</div>
                        <div className="font-mono text-muted-foreground">
                          {sp.sku} · 1 pack = {Number(sp.packQuantity)} {data.unit}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono font-semibold text-foreground">
                        {sp.autoPriceSource === "PRICE_BREAK"
                          ? `${sp.currency} ${formatMoney(sp.resolvedAutoPackPrice)}/pack`
                          : "No price"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Purchase History */}
            {showPurchaseHistory && data.recentPurchases.length > 0 && (
              <div className="rounded-lg border border-border bg-background p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <ReceiptText className="h-3.5 w-3.5" />
                  <span>Recent Purchase Orders</span>
                </div>
                <div className="divide-y divide-border">
                  {data.recentPurchases.map((h) => (
                    <div key={`${h.purchaseOrderId}-${h.supplierSku}`} className="flex items-center justify-between gap-2 py-1.5 text-[11px]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <RecordLink
                            href={`/purchasing/${h.purchaseOrderId}`}
                            className="font-mono font-semibold text-primary hover:underline"
                          >
                            {h.poReference}
                          </RecordLink>
                          <span className="text-muted-foreground">{h.orderDate}</span>
                          {h.sameSupplier && (
                            <span className="rounded bg-primary/10 px-1 py-0.5 text-[10px] font-medium text-primary">
                              Same supplier
                            </span>
                          )}
                        </div>
                        <div className="truncate text-muted-foreground">
                          {h.supplierName} · {Number(h.orderedPacks)} × {Number(h.packQuantity)} {data.unit}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <div className="text-right">
                          <div className="font-mono font-semibold text-foreground">
                            {h.currency} {formatMoney(h.netPackPrice)}/pack
                          </div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {formatMoney(h.internalUnitCost)}/{data.unit}
                          </div>
                        </div>
                        {onApplyPrice && context === "po" && (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => {
                              const packPrice = Number(h.netPackPrice);
                              const unitPrice = Number(h.internalUnitCost);
                              const currency = h.currency ?? data.currency;
                              onApplyPrice(resolvedPriceMode === "unit" ? unitPrice : packPrice, {
                                packPrice,
                                unitPrice,
                                currency,
                              });
                              setOpen(false);
                            }}
                          >
                            Use
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <>
        {trigger}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" className="flex max-h-[85dvh] flex-col overflow-hidden p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Stock &amp; Price Summary</SheetTitle>
            </SheetHeader>
            {body}
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        className="flex max-h-[min(calc(var(--radix-popover-content-available-height,80dvh)-8px),520px)] w-[380px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden p-0 sm:w-[440px]"
      >
        {body}
      </PopoverContent>
    </Popover>
  );
}
