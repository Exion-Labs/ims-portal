"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  CompanyView,
  LocationView,
  PageResponse,
  ReturnOrderView,
  StockItemView,
  TransferOrderView,
} from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  Button,
  Combobox,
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
  PageSkeleton,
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
} from "@ims/ui";
import { useEntitlements } from "@/lib/entitlements";
import { ListToolbar } from "@/components/list-toolbar";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { ArrowLeftRight, MoreVertical, RefreshCw, RotateCcw } from "lucide-react";

export default function TransfersAndReturnsPage() {
  const { me, isLoading: entitlementsLoading, hasFeature, hasPermission } = useEntitlements();
  const transfersEnabled = hasFeature("TRANSFERS");
  const returnsEnabled = hasFeature("RETURNS");
  const [tab, setTab] = useState<"transfers" | "returns">("transfers");

  const [transfers, setTransfers] = useState<TransferOrderView[]>([]);
  const [returns, setReturns] = useState<ReturnOrderView[]>([]);
  const [locations, setLocations] = useState<LocationView[]>([]);
  const [customers, setCustomers] = useState<CompanyView[]>([]);
  const [stockItems, setStockItems] = useState<StockItemView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Create Transfer modal
  const [showCreateTransfer, setShowCreateTransfer] = useState(false);
  const [trfForm, setTrfForm] = useState({
    sourceLocationId: "",
    destinationLocationId: "",
    stockItemId: "",
    quantity: "1",
    description: "",
  });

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
      const [trfs, rmas, locs, comps, stocks] = await Promise.all([
        transfersEnabled
          ? apiFetch<PageResponse<TransferOrderView>>("/api/v1/transfer-orders?size=50").then((r) => r.content)
          : Promise.resolve([]),
        returnsEnabled
          ? apiFetch<PageResponse<ReturnOrderView>>("/api/v1/return-orders?size=50").then((r) => r.content)
          : Promise.resolve([]),
        apiFetch<LocationView[]>("/api/v1/stock-locations"),
        apiFetch<PageResponse<CompanyView>>("/api/v1/companies?customer=true&size=200").then((r) => r.content),
        apiFetch<PageResponse<StockItemView>>("/api/v1/stock-items?size=100").then((r) => r.content),
      ]);
      setTransfers(trfs);
      setReturns(rmas);
      setLocations(locs);
      setCustomers(comps);
      setStockItems(stocks);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transfers and returns");
    } finally {
      setLoading(false);
    }
  }, [entitlementsLoading, transfersEnabled, returnsEnabled]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreateTransferModal() {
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
    setRmaForm({
      customerId: "",
      stockItemId: "",
      description: "",
    });
    setShowCreateReturn(true);
  }

  async function runAction(fn: () => Promise<unknown>, successTitle?: string) {
    setActionError(null);
    try {
      await fn();
      if (successTitle) toast.success(successTitle);
      await loadData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed");
      toastApiError(err, "Action failed");
    }
  }

  async function handleCreateTransfer(e: React.FormEvent) {
    e.preventDefault();
    await runAction(async () => {
      const created = await apiFetch<TransferOrderView>("/api/v1/transfer-orders", {
        method: "POST",
        body: JSON.stringify({
          sourceLocationId: trfForm.sourceLocationId,
          destinationLocationId: trfForm.destinationLocationId,
          description: trfForm.description || null,
        }),
      });
      if (trfForm.stockItemId) {
        await apiFetch(`/api/v1/transfer-orders/${created.id}/lines`, {
          method: "POST",
          body: JSON.stringify({
            stockItemId: trfForm.stockItemId,
            quantity: Number(trfForm.quantity),
          }),
        });
      }
      setShowCreateTransfer(false);
    }, "Transfer order created");
  }

  async function handleCreateReturn(e: React.FormEvent) {
    e.preventDefault();
    await runAction(async () => {
      const created = await apiFetch<ReturnOrderView>("/api/v1/return-orders", {
        method: "POST",
        body: JSON.stringify({
          customerId: rmaForm.customerId,
          description: rmaForm.description || null,
        }),
      });
      if (rmaForm.stockItemId) {
        await apiFetch(`/api/v1/return-orders/${created.id}/lines`, {
          method: "POST",
          body: JSON.stringify({ stockItemId: rmaForm.stockItemId }),
        });
      }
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
        filters={
          <Tabs value={tab} onValueChange={(v) => setTab(v as "transfers" | "returns")}>
            <TabsList>
              {transfersEnabled && (
                <TabsTrigger value="transfers">
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Transfer Orders ({transfers.length})</span>
                </TabsTrigger>
              )}
              {returnsEnabled && (
                <TabsTrigger value="returns">
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Return Orders ({returns.length})</span>
                </TabsTrigger>
              )}
            </TabsList>
          </Tabs>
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
          data={transfers}
          emptyTitle="No transfer orders"
          emptyDescription="Create a transfer order to move stock between bins."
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
          data={returns}
          emptyTitle="No return orders"
          emptyDescription="Create an RMA to process customer returns."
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
        submitDisabled={
          !trfForm.sourceLocationId ||
          !trfForm.destinationLocationId ||
          !trfForm.stockItemId
        }
        submitLabel="Create Transfer"
        onSubmit={handleCreateTransfer}
      >
        <FormField label="Source Location" required>
          <Combobox
            value={trfForm.sourceLocationId}
            onValueChange={(val) => setTrfForm({ ...trfForm, sourceLocationId: val })}
            placeholder="Select source…"
            searchPlaceholder="Search locations…"
            options={locations.map((l) => ({ value: l.id, label: l.path }))}
          />
        </FormField>
        <FormField label="Destination Location" required>
          <Combobox
            value={trfForm.destinationLocationId}
            onValueChange={(val) =>
              setTrfForm({ ...trfForm, destinationLocationId: val })
            }
            placeholder="Select destination…"
            searchPlaceholder="Search locations…"
            options={locations.map((l) => ({ value: l.id, label: l.path }))}
          />
        </FormField>
        <FormField label="Stock Item" required>
          <Combobox
            value={trfForm.stockItemId}
            onValueChange={(val) => setTrfForm({ ...trfForm, stockItemId: val })}
            placeholder="Select stock item…"
            searchPlaceholder="Search stock items…"
            options={stockItems
              .filter((s) => !s.building && Number(s.quantity) > 0)
              .map((s) => ({
                value: s.id,
                label: `${s.partName} (${s.locationPathString ?? "Unassigned"}) · Qty: ${s.quantity}`,
              }))}
          />
        </FormField>
        <FormField label="Quantity" required>
          <Input
            type="number"
            step="any"
            min="0.0001"
            required
            value={trfForm.quantity}
            onChange={(e) => setTrfForm({ ...trfForm, quantity: e.target.value })}
          />
        </FormField>
        <FormField label="Description">
          <Input
            type="text"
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
        submitDisabled={!rmaForm.customerId || !rmaForm.stockItemId}
        submitLabel="Create RMA"
        onSubmit={handleCreateReturn}
      >
        <FormField label="Customer" required>
          <Combobox
            value={rmaForm.customerId}
            onValueChange={(val) => setRmaForm({ ...rmaForm, customerId: val })}
            placeholder="Select customer…"
            searchPlaceholder="Search customers…"
            options={customers.map((c) => ({ value: c.id, label: c.name }))}
          />
        </FormField>
        <FormField label="Shipped Stock Item" required>
          <Combobox
            value={rmaForm.stockItemId}
            onValueChange={(val) => setRmaForm({ ...rmaForm, stockItemId: val })}
            placeholder="Select shipped stock item…"
            searchPlaceholder="Search stock items…"
            options={stockItems
              .filter((s) => s.customerId != null)
              .map((s) => ({
                value: s.id,
                label: `${s.partName} ${s.serialNumber ? `SN:${s.serialNumber}` : `Qty:${s.quantity}`}`,
              }))}
          />
        </FormField>
        <FormField label="Description">
          <Input
            type="text"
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
        submitVariant="success"
        submitLabel="Confirm Receipt"
        onSubmit={(e) => {
          e.preventDefault();
          if (!receivingRma) return;
          runAction(async () => {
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
          <Combobox
            value={receiveLocId}
            onValueChange={setReceiveLocId}
            placeholder="Select location…"
            searchPlaceholder="Search locations…"
            options={[
              { value: "", label: "Default location" },
              ...locations.map((l) => ({ value: l.id, label: l.path })),
            ]}
          />
        </FormField>
      </FormModal>
    </div>
  );
}
