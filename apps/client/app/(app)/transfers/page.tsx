"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  PageResponse,
  TransferOrderView,
} from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  AsyncCombobox,
  Button,
  ComboboxOption,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ErrorState,
  FormField,
  FormModal,
  Input,
  NotInPlan,
  optionalTrimmed,
  positiveQtySchema,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TruncatedText,
  toast,
  toastApiError,
  validateWithZod,
  z,
} from "@ims/ui";
import {
  fetchLocationOptions,
  fetchStockItemOptions,
  resolveLocationOption,
  resolveStockItemOption,
} from "@/lib/async-pickers";
import { oneOf, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { useEntitlements } from "@/lib/entitlements";
import { ListToolbar } from "@/components/list-toolbar";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { StockSummaryPopover } from "@/components/stock-summary-popover";
import { MoreVertical, Plus, RefreshCw } from "lucide-react";

function StockTransfersPageContent() {
  const { me, isLoading: entitlementsLoading, hasFeature, hasPermission } = useEntitlements();
  const transfersEnabled = hasFeature("TRANSFERS");

  const [transfersPage, setTransfersPage] = useState<PageResponse<TransferOrderView> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const {
    searchQuery,
    pageIndex,
    pageSize,
    sorting,
    filters,
    setSearchQuery,
    setPageIndex,
    setPageSize,
    setSorting,
    setFilters,
    clampPage,
  } = useListUrlState({
    path: "/transfers",
    sortable: ["reference", "status"],
    filters: {
      status: oneOf(["PENDING", "IN_PROGRESS", "COMPLETE", "CANCELLED"]),
    },
    ready: !loading && transfersPage !== null,
  });
  const statusFilter = filters.status;
  const startRequest = useLatestRequest();
  const [actionError, setActionError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [trfFieldErrors, setTrfFieldErrors] = useState<Record<string, string>>({});
  const [trfStockPartId, setTrfStockPartId] = useState("");
  const [createdTransferId, setCreatedTransferId] = useState<string | null>(null);

  const [showCreateTransfer, setShowCreateTransfer] = useState(false);
  const [trfForm, setTrfForm] = useState({
    sourceLocationId: "",
    destinationLocationId: "",
    stockItemId: "",
    quantity: "",
    description: "",
  });
  const fetchTransferableStock = useMemo(
    () =>
      fetchStockItemOptions({
        locationId: trfForm.sourceLocationId || undefined,
        inWarehouseOnly: true,
        building: false,
      }),
    [trfForm.sourceLocationId]
  );

  const loadData = useCallback(async () => {
    if (entitlementsLoading || !transfersEnabled) {
      return;
    }
    const isCurrent = startRequest();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(pageIndex),
        size: String(pageSize),
      });
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (sorting.length > 0) {
        params.set("sort", `${sorting[0].id},${sorting[0].desc ? "desc" : "asc"}`);
      }

      const res = await apiFetch<PageResponse<TransferOrderView>>(
        `/api/v1/transfer-orders?${params.toString()}`
      );
      if (!isCurrent() || clampPage(res.totalElements)) return;
      setTransfersPage(res);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to load transfer orders");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [entitlementsLoading, transfersEnabled, pageIndex, pageSize, sorting, searchQuery, statusFilter, clampPage, startRequest]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreateTransferModal() {
    setActionError(null);
    setTrfFieldErrors({});
    setCreatedTransferId(null);
    setTrfForm({
      sourceLocationId: "",
      destinationLocationId: "",
      stockItemId: "",
      quantity: "",
      description: "",
    });
    setShowCreateTransfer(true);
  }

  async function runAction(fn: () => Promise<unknown>, successTitle?: string) {
    setActionError(null);
    setActing(true);
    try {
      await fn();
      if (successTitle) toast.success(successTitle);
      await loadData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed");
      toastApiError(err, "Action failed");
    } finally {
      setActing(false);
    }
  }

  async function handleCreateTransfer(e: React.FormEvent) {
    e.preventDefault();
    const schema = z
      .object({
        sourceLocationId: z.string().min(1, "Source location is required"),
        destinationLocationId: z.string().min(1, "Destination location is required"),
        stockItemId: z.string().min(1, "Stock item is required"),
        quantity: positiveQtySchema("Quantity"),
        description: optionalTrimmed(500),
      })
      .refine((d) => d.sourceLocationId !== d.destinationLocationId, {
        path: ["destinationLocationId"],
        message: "Source and destination locations must differ",
      });
    const parsed = validateWithZod(schema, {
      ...trfForm,
      quantity: trfForm.quantity.trim() || "1",
    });
    if (!parsed.ok) {
      setTrfFieldErrors(parsed.fieldErrors);
      setActionError(parsed.firstError);
      return;
    }
    setTrfFieldErrors({});

    await runAction(async () => {
      let transferId = createdTransferId;
      if (!transferId) {
        const created = await apiFetch<TransferOrderView>("/api/v1/transfer-orders", {
          method: "POST",
          body: JSON.stringify({
            sourceLocationId: parsed.data.sourceLocationId,
            destinationLocationId: parsed.data.destinationLocationId,
            description: parsed.data.description,
          }),
        });
        transferId = created.id;
        setCreatedTransferId(transferId);
      }
      await apiFetch(`/api/v1/transfer-orders/${transferId}/lines`, {
        method: "POST",
        body: JSON.stringify({
          stockItemId: parsed.data.stockItemId,
          quantity: parsed.data.quantity,
        }),
      });
      setCreatedTransferId(null);
      setShowCreateTransfer(false);
    }, "Transfer order created");
  }

  const transferColumns = useMemo<ColumnDef<TransferOrderView, unknown>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "Reference",
        cell: ({ row }) => <span className="font-mono font-semibold">{row.original.reference}</span>,
      },
      {
        id: "route",
        header: "Route",
        cell: ({ row }) => (
          <div className="min-w-0">
            <TruncatedText
              text={`${row.original.sourceLocationPath} → ${row.original.destinationLocationPath}`}
              label="Transfer Route"
              maxWidthClass="max-w-md"
              className="text-[13px] font-medium text-foreground"
            />
            {row.original.description && (
              <TruncatedText
                text={row.original.description}
                label="Transfer Description"
                maxWidthClass="max-w-md"
                className="mt-0.5 text-[12px] text-muted-foreground"
              />
            )}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const trf = row.original;
          if (!hasPermission("ORDER:UPDATE")) return null;
          return (
            <div className="flex justify-end gap-2">
              {trf.status === "PENDING" && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() =>
                    runAction(
                      () => apiFetch(`/api/v1/transfer-orders/${trf.id}/dispatch`, { method: "POST" }),
                      `Transfer ${trf.reference} dispatched`
                    )
                  }
                >
                  Dispatch
                </Button>
              )}
              {(trf.status === "PENDING" || trf.status === "IN_TRANSIT") && (
                <Button
                  type="button"
                  variant="success"
                  size="xs"
                  onClick={() =>
                    runAction(
                      () => apiFetch(`/api/v1/transfer-orders/${trf.id}/receive`, { method: "POST" }),
                      `Transfer ${trf.reference} received`
                    )
                  }
                >
                  Receive at Destination
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [hasPermission]
  );

  if (!entitlementsLoading && !transfersEnabled) {
    return <NotInPlan featureKey="TRANSFERS" planName={me?.planName} />;
  }

  return (
    <div className="flex flex-col gap-6 lg:h-full lg:min-h-0">
      <ListToolbar
        hideActionsOnMobile
        mobileTopAction={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="More actions"
              >
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onSelect={() => loadData()}>
                <RefreshCw className="h-4 w-4 text-primary" />
                <span>Refresh</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search transfer reference or description…"
        filters={
          <Select
            value={statusFilter || "__all__"}
            onValueChange={(val) => {
              setFilters({ status: val === "__all__" ? "" : val });
            }}
          >
            <SelectTrigger className="h-9 w-[160px] text-[12px]">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All Statuses</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
              <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
              <SelectItem value="COMPLETE">Complete</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        }
        primaryAction={
          hasPermission("ORDER:CREATE")
            ? {
                label: "New Transfer",
                onClick: openCreateTransferModal,
              }
            : undefined
        }
      />

      {actionError && (
        <Alert variant="destructive">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      {error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : (
        <DataTable
          showRowNumbers
          fillHeight
          isLoading={loading || entitlementsLoading}
          columns={transferColumns}
          data={transfersPage?.content ?? []}
          emptyTitle="No transfer orders"
          emptyDescription="Create a transfer order to move stock between bins."
          emptyAction={
            hasPermission("ORDER:CREATE") ? (
              <Button type="button" onClick={openCreateTransferModal}>
                <Plus className="h-4 w-4" />
                <span>New Transfer</span>
              </Button>
            ) : undefined
          }
          pageIndex={pageIndex}
          pageSize={pageSize}
          onPageSizeChange={setPageSize}
          totalCount={transfersPage?.totalElements}
          onPageChange={setPageIndex}
          sorting={sorting}
          onSortingChange={setSorting}
          renderMobileCard={(trf) => (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold">{trf.reference}</span>
                <OrderStatusBadge status={trf.status} />
              </div>
              <div className="text-[12px] text-muted-foreground">
                {trf.sourceLocationPath} → {trf.destinationLocationPath}
                {trf.description ? ` · ${trf.description}` : ""}
              </div>
              {hasPermission("ORDER:UPDATE") && (
                <div className="flex flex-wrap gap-2">
                  {trf.status === "PENDING" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() =>
                        runAction(
                          () => apiFetch(`/api/v1/transfer-orders/${trf.id}/dispatch`, { method: "POST" }),
                          `Transfer ${trf.reference} dispatched`
                        )
                      }
                    >
                      Dispatch
                    </Button>
                  )}
                  {(trf.status === "PENDING" || trf.status === "IN_TRANSIT") && (
                    <Button
                      type="button"
                      variant="success"
                      size="sm"
                      className="flex-1"
                      onClick={() =>
                        runAction(
                          () => apiFetch(`/api/v1/transfer-orders/${trf.id}/receive`, { method: "POST" }),
                          `Transfer ${trf.reference} received`
                        )
                      }
                    >
                      Receive at Destination
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        />
      )}

      <FormModal
        open={showCreateTransfer}
        onOpenChange={setShowCreateTransfer}
        title="Create Transfer Order"
        maxWidthClass="sm:max-w-md"
        error={actionError}
        busy={acting}
        submitDisabled={
          !trfForm.sourceLocationId ||
          !trfForm.destinationLocationId ||
          !trfForm.stockItemId
        }
        submitLabel={acting ? "Creating…" : "Create Transfer"}
        onSubmit={handleCreateTransfer}
      >
        <FormField label="Source Location" required error={trfFieldErrors.sourceLocationId}>
          <AsyncCombobox
            title="Select Source Location"
            value={trfForm.sourceLocationId}
            fetchOptions={fetchLocationOptions}
            resolveSelected={resolveLocationOption}
            onValueChange={(val) => {
              setTrfFieldErrors((p) => ({ ...p, sourceLocationId: "" }));
              setTrfForm({ ...trfForm, sourceLocationId: val, stockItemId: "" });
            }}
            placeholder="Select source…"
            searchPlaceholder="Search locations…"
          />
        </FormField>
        <FormField
          label="Destination Location"
          required
          error={trfFieldErrors.destinationLocationId}
        >
          <AsyncCombobox
            title="Select Destination Location"
            value={trfForm.destinationLocationId}
            fetchOptions={fetchLocationOptions}
            resolveSelected={resolveLocationOption}
            onValueChange={(val) => {
              setTrfFieldErrors((p) => ({ ...p, destinationLocationId: "" }));
              setTrfForm({ ...trfForm, destinationLocationId: val });
            }}
            placeholder="Select destination…"
            searchPlaceholder="Search locations…"
          />
        </FormField>
        <FormField label="Stock Item" required error={trfFieldErrors.stockItemId}>
          <div className="flex items-center gap-1.5">
            <div className="min-w-0 flex-1">
              <AsyncCombobox
                title="Select Stock Item"
                value={trfForm.stockItemId}
                fetchOptions={fetchTransferableStock}
                resolveSelected={resolveStockItemOption}
                onValueChange={(val, opt) => {
                  setTrfFieldErrors((p) => ({ ...p, stockItemId: "" }));
                  setTrfForm({ ...trfForm, stockItemId: val });
                  const meta = (opt as ComboboxOption<{ partId?: string }> | undefined)?.meta;
                  setTrfStockPartId(meta?.partId ?? "");
                }}
                placeholder="Select stock item…"
                searchPlaceholder="Search stock items…"
              />
            </div>
            {trfForm.stockItemId && trfStockPartId && (
              <StockSummaryPopover
                partId={trfStockPartId}
                stockItemId={trfForm.stockItemId}
                context="transfer"
              />
            )}
          </div>
        </FormField>
        <FormField label="Quantity" required error={trfFieldErrors.quantity}>
          <Input
            type="number"
            step="any"
            min="0.0001"
            value={trfForm.quantity}
            onChange={(e) => {
              setTrfFieldErrors((p) => ({ ...p, quantity: "" }));
              setTrfForm({ ...trfForm, quantity: e.target.value });
            }}
            placeholder="1"
          />
        </FormField>
        <FormField label="Description" error={trfFieldErrors.description}>
          <Input
            type="text"
            maxLength={500}
            value={trfForm.description}
            onChange={(e) => setTrfForm({ ...trfForm, description: e.target.value })}
            placeholder="Optional transfer notes…"
          />
        </FormField>
      </FormModal>
    </div>
  );
}

export default function StockTransfersPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading transfers...</div>}>
      <StockTransfersPageContent />
    </React.Suspense>
  );
}
