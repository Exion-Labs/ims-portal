"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  apiFetch,
  PageResponse,
  ReturnOrderView,
  TransferOrderView,
} from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  AsyncCombobox,
  Button,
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
  PageSkeleton,
  positiveQtySchema,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
  toastApiError,
  validateWithZod,
  z,
} from "@ims/ui";
import {
  fetchCompanyOptions,
  fetchLocationOptions,
  fetchStockItemOptions,
  resolveCompanyOption,
  resolveLocationOption,
  resolveStockItemOption,
} from "@/lib/async-pickers";
import { useEntitlements } from "@/lib/entitlements";
import { ListToolbar } from "@/components/list-toolbar";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { ArrowLeftRight, MoreVertical, RefreshCw, RotateCcw } from "lucide-react";

export default function TransfersAndReturnsPage() {
  const { me, isLoading: entitlementsLoading, hasFeature, hasPermission } = useEntitlements();
  const transfersEnabled = hasFeature("TRANSFERS");
  const returnsEnabled = hasFeature("RETURNS");
  const [tab, setTab] = useState<"transfers" | "returns">("transfers");

  const [transfersPage, setTransfersPage] = useState<PageResponse<TransferOrderView> | null>(null);
  const [returnsPage, setReturnsPage] = useState<PageResponse<ReturnOrderView> | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [trfFieldErrors, setTrfFieldErrors] = useState<Record<string, string>>({});
  const [createdTransferId, setCreatedTransferId] = useState<string | null>(null);
  const [rmaFieldErrors, setRmaFieldErrors] = useState<Record<string, string>>({});
  const [createdReturnId, setCreatedReturnId] = useState<string | null>(null);

  const fetchCustomers = useMemo(() => fetchCompanyOptions({ customer: true }), []);
  const fetchShippedStock = useMemo(() => fetchStockItemOptions({ shippedOnly: true }), []);

  // Create Transfer modal
  const [showCreateTransfer, setShowCreateTransfer] = useState(false);
  const [trfForm, setTrfForm] = useState({
    sourceLocationId: "",
    destinationLocationId: "",
    stockItemId: "",
    quantity: "1",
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

  // Create Return modal
  const [showCreateReturn, setShowCreateReturn] = useState(false);
  const [rmaForm, setRmaForm] = useState({
    customerId: "",
    stockItemId: "",
    description: "",
  });

  // Receive Return modal
  const [receivingRma, setReceivingRma] = useState<{ rmaId: string; lineId: string } | null>(null);
  const [receiveLocId, setReceiveLocId] = useState("");
  const [receiveOutcome, setReceiveOutcome] = useState("RESTOCK");

  useEffect(() => {
    if (!entitlementsLoading && !transfersEnabled && returnsEnabled) {
      setTab("returns");
    }
  }, [entitlementsLoading, transfersEnabled, returnsEnabled]);

  const loadData = useCallback(async () => {
    if (entitlementsLoading || (!transfersEnabled && !returnsEnabled)) {
      return;
    }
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

      if (tab === "transfers" && transfersEnabled) {
        const res = await apiFetch<PageResponse<TransferOrderView>>(
          `/api/v1/transfer-orders?${params.toString()}`
        );
        setTransfersPage(res);
      } else if (returnsEnabled) {
        const res = await apiFetch<PageResponse<ReturnOrderView>>(
          `/api/v1/return-orders?${params.toString()}`
        );
        setReturnsPage(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transfers and returns");
    } finally {
      setLoading(false);
    }
  }, [entitlementsLoading, transfersEnabled, returnsEnabled, tab, pageIndex, pageSize, sorting, searchQuery, statusFilter]);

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
      quantity: "1",
      description: "",
    });
    setShowCreateTransfer(true);
  }

  function openCreateReturnModal() {
    setActionError(null);
    setRmaFieldErrors({});
    setCreatedReturnId(null);
    setRmaForm({
      customerId: "",
      stockItemId: "",
      description: "",
    });
    setShowCreateReturn(true);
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
    const parsed = validateWithZod(schema, trfForm);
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

  async function handleCreateReturn(e: React.FormEvent) {
    e.preventDefault();
    const schema = z.object({
      customerId: z.string().min(1, "Customer is required"),
      stockItemId: z.string().min(1, "Shipped stock item is required"),
      description: optionalTrimmed(500),
    });
    const parsed = validateWithZod(schema, rmaForm);
    if (!parsed.ok) {
      setRmaFieldErrors(parsed.fieldErrors);
      setActionError(parsed.firstError);
      return;
    }
    setRmaFieldErrors({});

    await runAction(async () => {
      let returnId = createdReturnId;
      if (!returnId) {
        const created = await apiFetch<ReturnOrderView>("/api/v1/return-orders", {
          method: "POST",
          body: JSON.stringify({
            customerId: parsed.data.customerId,
            description: parsed.data.description,
          }),
        });
        returnId = created.id;
        setCreatedReturnId(returnId);
      }
      await apiFetch(`/api/v1/return-orders/${returnId}/lines`, {
        method: "POST",
        body: JSON.stringify({ stockItemId: parsed.data.stockItemId }),
      });
      setCreatedReturnId(null);
      setShowCreateReturn(false);
    }, "Return order created");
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
          <div>
            <div className="text-[13px] font-medium text-foreground">
              {row.original.sourceLocationPath} → {row.original.destinationLocationPath}
            </div>
            {row.original.description && (
              <div className="text-[12px] text-muted-foreground">{row.original.description}</div>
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

  const returnColumns = useMemo<ColumnDef<ReturnOrderView, unknown>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "RMA Ref",
        cell: ({ row }) => <span className="font-mono font-semibold">{row.original.reference}</span>,
      },
      {
        accessorKey: "customerName",
        header: "Customer",
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-foreground">{row.original.customerName}</div>
            {row.original.description && (
              <div className="text-[12px] text-muted-foreground">{row.original.description}</div>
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
          const rma = row.original;
          if (!hasPermission("ORDER:UPDATE") || rma.status === "COMPLETE") return null;
          return (
            <div className="flex justify-end">
              <Button
                type="button"
                size="xs"
                onClick={async () => {
                  try {
                    const detail = await apiFetch<ReturnOrderView>(`/api/v1/return-orders/${rma.id}`);
                    const pendingLine = detail.lines.find((l) => l.outcome === "PENDING");
                    if (pendingLine) {
                      setReceivingRma({ rmaId: rma.id, lineId: pendingLine.id });
                    } else {
                      toast.warning("No pending return lines to receive");
                    }
                  } catch (err) {
                    toastApiError(err, "Failed to load return order");
                  }
                }}
              >
                Receive &amp; Disposition
              </Button>
            </div>
          );
        },
      },
    ],
    [hasPermission]
  );

  if (!entitlementsLoading && !transfersEnabled && !returnsEnabled) {
    return <NotInPlan featureKey="TRANSFERS" planName={me?.planName} />;
  }

  return (
    <div className="space-y-6">
      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as "transfers" | "returns");
          setPageIndex(0);
          setStatusFilter("");
          setSorting([]);
        }}
      >
        <TabsList>
          {transfersEnabled && (
            <TabsTrigger value="transfers">
              <ArrowLeftRight className="h-4 w-4" />
              <span>Transfer Orders ({transfersPage?.totalElements ?? 0})</span>
            </TabsTrigger>
          )}
          {returnsEnabled && (
            <TabsTrigger value="returns">
              <RotateCcw className="h-4 w-4" />
              <span>Return Orders ({returnsPage?.totalElements ?? 0})</span>
            </TabsTrigger>
          )}
        </TabsList>
      </Tabs>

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
              {hasPermission("ORDER:CREATE") && returnsEnabled && (
                <DropdownMenuItem onSelect={openCreateReturnModal}>
                  <RotateCcw className="h-4 w-4 text-muted-foreground" />
                  <span>New RMA</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        }
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPageIndex(0);
        }}
        searchPlaceholder={
          tab === "transfers" ? "Search transfer reference or description…" : "Search RMA reference…"
        }
        filters={
          <Select
            value={statusFilter || "__all__"}
            onValueChange={(val) => {
              setStatusFilter(val === "__all__" ? "" : val);
              setPageIndex(0);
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
        secondaryAction={
          hasPermission("ORDER:CREATE") && returnsEnabled ? (
            <Button
              type="button"
              variant="outline"
              onClick={openCreateReturnModal}
            >
              <RotateCcw className="h-4 w-4 text-muted-foreground" />
              <span>New RMA</span>
            </Button>
          ) : undefined
        }
        primaryAction={
          hasPermission("ORDER:CREATE")
            ? tab === "returns" && returnsEnabled
              ? { label: "New RMA", onClick: openCreateReturnModal }
              : transfersEnabled
                ? { label: "New Transfer", onClick: openCreateTransferModal }
                : undefined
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
      ) : loading ? (
        <PageSkeleton variant="table" />
      ) : tab === "transfers" ? (
        <DataTable
          columns={transferColumns}
          data={transfersPage?.content ?? []}
          emptyTitle="No transfer orders"
          emptyDescription="Create a transfer order to move stock between bins."
          pageIndex={pageIndex}
          pageSize={pageSize}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPageIndex(0);
          }}
          totalCount={transfersPage?.totalElements}
          onPageChange={setPageIndex}
          sorting={sorting}
          onSortingChange={(next) => {
            setSorting(next);
            setPageIndex(0);
          }}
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
      ) : (
        <DataTable
          columns={returnColumns}
          data={returnsPage?.content ?? []}
          emptyTitle="No return orders"
          emptyDescription="Create an RMA to process customer returns."
          pageIndex={pageIndex}
          pageSize={pageSize}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPageIndex(0);
          }}
          totalCount={returnsPage?.totalElements}
          onPageChange={setPageIndex}
          sorting={sorting}
          onSortingChange={(next) => {
            setSorting(next);
            setPageIndex(0);
          }}
          renderMobileCard={(rma) => (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold">{rma.reference}</span>
                <OrderStatusBadge status={rma.status} />
              </div>
              <div className="text-[12px] text-muted-foreground">
                Customer: {rma.customerName}
                {rma.description ? ` · ${rma.description}` : ""}
              </div>
              {hasPermission("ORDER:UPDATE") && rma.status !== "COMPLETE" && (
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  onClick={async () => {
                    try {
                      const detail = await apiFetch<ReturnOrderView>(`/api/v1/return-orders/${rma.id}`);
                      const pendingLine = detail.lines.find((l) => l.outcome === "PENDING");
                      if (pendingLine) {
                        setReceivingRma({ rmaId: rma.id, lineId: pendingLine.id });
                      } else {
                        toast.warning("No pending return lines to receive");
                      }
                    } catch (err) {
                      toastApiError(err, "Failed to load return order");
                    }
                  }}
                >
                  Receive &amp; Disposition
                </Button>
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
          <AsyncCombobox
            title="Select Stock Item"
            value={trfForm.stockItemId}
            fetchOptions={fetchTransferableStock}
            resolveSelected={resolveStockItemOption}
            onValueChange={(val) => {
              setTrfFieldErrors((p) => ({ ...p, stockItemId: "" }));
              setTrfForm({ ...trfForm, stockItemId: val });
            }}
            placeholder="Select stock item…"
            searchPlaceholder="Search stock items…"
          />
        </FormField>
        <FormField label="Quantity" required error={trfFieldErrors.quantity}>
          <Input
            type="number"
            step="any"
            min="0.0001"
            required
            value={trfForm.quantity}
            onChange={(e) => {
              setTrfFieldErrors((p) => ({ ...p, quantity: "" }));
              setTrfForm({ ...trfForm, quantity: e.target.value });
            }}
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

      <FormModal
        open={showCreateReturn}
        onOpenChange={setShowCreateReturn}
        title="Create Return Order (RMA)"
        maxWidthClass="sm:max-w-md"
        error={actionError}
        busy={acting}
        submitDisabled={!rmaForm.customerId || !rmaForm.stockItemId}
        submitLabel={acting ? "Creating…" : "Create RMA"}
        onSubmit={handleCreateReturn}
      >
        <FormField label="Customer" required error={rmaFieldErrors.customerId}>
          <AsyncCombobox
            title="Select Customer"
            value={rmaForm.customerId}
            fetchOptions={fetchCustomers}
            resolveSelected={resolveCompanyOption}
            onValueChange={(val) => {
              setRmaFieldErrors((p) => ({ ...p, customerId: "" }));
              setRmaForm({ ...rmaForm, customerId: val, stockItemId: "" });
            }}
            placeholder="Select customer…"
            searchPlaceholder="Search customers…"
          />
        </FormField>
        <FormField label="Shipped Stock Item" required error={rmaFieldErrors.stockItemId}>
          <AsyncCombobox
            title="Select Shipped Stock Item"
            value={rmaForm.stockItemId}
            fetchOptions={fetchShippedStock}
            resolveSelected={resolveStockItemOption}
            onValueChange={(val) => {
              setRmaFieldErrors((p) => ({ ...p, stockItemId: "" }));
              setRmaForm({ ...rmaForm, stockItemId: val });
            }}
            placeholder="Select shipped stock item…"
            searchPlaceholder="Search shipped items…"
          />
        </FormField>
        <FormField label="Description" error={rmaFieldErrors.description}>
          <Input
            type="text"
            maxLength={500}
            value={rmaForm.description}
            onChange={(e) => setRmaForm({ ...rmaForm, description: e.target.value })}
            placeholder="Optional RMA reason…"
          />
        </FormField>
      </FormModal>

      <FormModal
        open={Boolean(receivingRma)}
        onOpenChange={(open) => !open && setReceivingRma(null)}
        title="Receive & Disposition Return"
        maxWidthClass="sm:max-w-md"
        error={actionError}
        busy={acting}
        submitVariant="success"
        submitLabel={acting ? "Confirming…" : "Confirm Receipt"}
        onSubmit={(e) => {
          e.preventDefault();
          if (!receivingRma) return;
          void runAction(async () => {
            await apiFetch(`/api/v1/return-orders/${receivingRma.rmaId}/lines/${receivingRma.lineId}/receive`, {
              method: "POST",
              body: JSON.stringify({
                quarantineLocationId: receiveLocId || null,
                outcome: receiveOutcome,
              }),
            });
            setReceivingRma(null);
          }, `Return received (${receiveOutcome})`);
        }}
      >
        <FormField label="Outcome" required>
          <Select value={receiveOutcome} onValueChange={setReceiveOutcome}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="RESTOCK">RESTOCK (Status: OK)</SelectItem>
              <SelectItem value="REPAIR">QUARANTINE / REPAIR</SelectItem>
              <SelectItem value="SCRAP">SCRAP (Status: DAMAGED)</SelectItem>
              <SelectItem value="REJECTED">REJECTED</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Receiving / Quarantine Location">
          <AsyncCombobox
            title="Select Location"
            value={receiveLocId}
            fetchOptions={fetchLocationOptions}
            resolveSelected={resolveLocationOption}
            onValueChange={setReceiveLocId}
            placeholder="Default location"
            searchPlaceholder="Search locations…"
          />
        </FormField>
      </FormModal>
    </div>
  );
}
