"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  apiFetch,
  LocationView,
  ReturnOrderLineView,
  ReturnOrderView,
} from "@ims/api-client";
import {
  AsyncCombobox,
  Button,
  Card,
  Combobox,
  DetailPageHeader,
  ErrorState,
  FormField,
  FormModal,
  Input,
  PageSkeleton,
  ResponsiveSubTable,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatGrid,
  toast,
  toastApiError,
} from "@ims/ui";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { fetchStockItemOptions, resolveStockItemOption } from "@/lib/async-pickers";
import { ArrowLeft, CheckCircle2, Plus, RotateCcw } from "lucide-react";

export default function ReturnOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const rmaId = params.id;
  const { hasPermission } = useEntitlements();

  const [rma, setRma] = useState<ReturnOrderView | null>(null);
  const [locations, setLocations] = useState<LocationView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [showAddLine, setShowAddLine] = useState(false);
  const [lineStockId, setLineStockId] = useState("");
  const [lineQty, setLineQty] = useState("1");
  const [lineNotes, setLineNotes] = useState("");

  const [receiveTarget, setReceiveTarget] = useState<ReturnOrderLineView | null>(null);
  const [receiveLocId, setReceiveLocId] = useState("");
  const [receiveOutcome, setReceiveOutcome] = useState("QUARANTINED");
  const [receiveNotes, setReceiveNotes] = useState("");

  const fetchShippedStock = useMemo(() => fetchStockItemOptions({ shippedOnly: true }), []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [order, locs] = await Promise.all([
        apiFetch<ReturnOrderView>(`/api/v1/return-orders/${rmaId}`),
        apiFetch<LocationView[]>("/api/v1/stock-locations").catch(() => []),
      ]);
      setRma(order);
      setLocations(locs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load return order");
    } finally {
      setLoading(false);
    }
  }, [rmaId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function runAction(fn: () => Promise<unknown>, successTitle: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(successTitle);
      await loadData();
    } catch (err) {
      toastApiError(err, "Action failed");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <PageSkeleton variant="detail" />;
  if (error || !rma) return <ErrorState message={error ?? "Return order not found"} onRetry={loadData} />;

  const canUpdate = hasPermission("ORDER:UPDATE");

  return (
    <FeatureGate feature="RETURNS" fallback="not-in-plan">
      <div className="space-y-6">
        <DetailPageHeader
          backLink={
            <Link
              href="/sales?tab=returns"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground hover:text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Returns (RMA)
            </Link>
          }
          icon={<RotateCcw className="h-5 w-5 text-primary" />}
          code={rma.reference}
          title={rma.customerName}
          badges={<OrderStatusBadge status={rma.status} />}
          subtitle={
            rma.salesOrderId ? (
              <Link href={`/sales/${rma.salesOrderId}`} className="text-primary hover:underline">
                View Sales Order →
              </Link>
            ) : undefined
          }
        />

        <StatGrid
          columns={3}
          items={[
            { label: "Lines", value: rma.lines.length },
            { label: "Target Date", value: rma.targetDate ?? "—" },
            { label: "Completed", value: rma.completionDate ?? "—" },
          ]}
        />

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Return Line Items</h2>
            {canUpdate && rma.status !== "COMPLETE" && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setLineStockId("");
                  setLineQty("1");
                  setLineNotes("");
                  setShowAddLine(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Add Return Line
              </Button>
            )}
          </div>

          <ResponsiveSubTable
            data={rma.lines}
            getRowKey={(line) => line.id}
            emptyTitle="No return lines yet."
            columns={[
              {
                key: "part",
                header: "Part / Lot",
                cell: (line) => (
                  <div>
                    <Link href={`/parts/${line.partId}`} className="font-medium text-primary hover:underline">
                      {line.partIpn ? `${line.partIpn} · ` : ""}
                      {line.partName}
                    </Link>
                    <div className="font-mono text-xs text-muted-foreground">
                      {line.serialNumber ? `SN: ${line.serialNumber}` : line.batchCode ? `Lot: ${line.batchCode}` : "Standard lot"}
                    </div>
                  </div>
                ),
              },
              {
                key: "qty",
                header: "Quantity",
                align: "right",
                cell: (line) => <span className="font-mono">{line.quantity}</span>,
              },
              {
                key: "outcome",
                header: "Outcome",
                cell: (line) => <OrderStatusBadge status={line.outcome} />,
              },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                cell: (line) =>
                  canUpdate && line.outcome === "PENDING" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setReceiveTarget(line);
                        setReceiveLocId(locations.find((l) => !l.structural)?.id ?? "");
                        setReceiveOutcome("QUARANTINED");
                        setReceiveNotes("");
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Receive &amp; Disposition
                    </Button>
                  ) : null,
              },
            ]}
            renderMobileCard={(line) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/parts/${line.partId}`} className="font-medium text-primary hover:underline">
                      {line.partIpn ? `${line.partIpn} · ` : ""}
                      {line.partName}
                    </Link>
                    <div className="font-mono text-xs text-muted-foreground">
                      {line.serialNumber ? `SN: ${line.serialNumber}` : line.batchCode ? `Lot: ${line.batchCode}` : "Standard lot"}
                    </div>
                  </div>
                  <OrderStatusBadge status={line.outcome} />
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-mono">Qty: {line.quantity}</span>
                  {canUpdate && line.outcome === "PENDING" && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setReceiveTarget(line);
                        setReceiveLocId(locations.find((l) => !l.structural)?.id ?? "");
                        setReceiveOutcome("QUARANTINED");
                        setReceiveNotes("");
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Receive &amp; Disposition
                    </Button>
                  )}
                </div>
              </div>
            )}
          />
        </Card>

        {/* Add Return Line */}
        <FormModal
          open={showAddLine}
          onOpenChange={setShowAddLine}
          title="Add Return Line"
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitDisabled={!lineStockId}
          submitLabel="Add Line"
          onSubmit={(e) => {
            e.preventDefault();
            if (!lineStockId) {
              toast.error("Select a shipped stock item");
              return;
            }
            if (rma.lines.some((l) => l.stockItemId === lineStockId)) {
              toast.error("This stock item is already on the return order");
              return;
            }
            const qty = Number(lineQty);
            if (!Number.isFinite(qty) || qty <= 0) {
              toast.error("Quantity must be greater than 0");
              return;
            }
            runAction(async () => {
              await apiFetch(`/api/v1/return-orders/${rmaId}/lines`, {
                method: "POST",
                body: JSON.stringify({
                  stockItemId: lineStockId,
                  quantity: qty,
                  notes: lineNotes.trim() || null,
                }),
              });
              setShowAddLine(false);
            }, "Return line added");
          }}
        >
          <FormField label="Stock Item" required>
            <AsyncCombobox
              title="Select Stock Item"
              value={lineStockId}
              fetchOptions={fetchShippedStock}
              resolveSelected={resolveStockItemOption}
              onValueChange={setLineStockId}
              placeholder="Select stock item…"
              searchPlaceholder="Search part or serial…"
            />
          </FormField>
          <FormField label="Quantity" required>
            <Input
              type="number"
              step="any"
              min="0.0001"
              required
              value={lineQty}
              onChange={(e) => setLineQty(e.target.value)}
            />
          </FormField>
          <FormField label="Reason / Notes">
            <Input
              value={lineNotes}
              onChange={(e) => setLineNotes(e.target.value)}
              placeholder="Defective, wrong fitment, etc."
            />
          </FormField>
        </FormModal>

        {/* Receive & Disposition */}
        <FormModal
          open={receiveTarget !== null}
          onOpenChange={(open) => !open && setReceiveTarget(null)}
          title={`Receive Return · ${receiveTarget?.partName ?? ""}`}
          maxWidthClass="sm:max-w-md"
          busy={busy}
          submitDisabled={!receiveLocId}
          submitLabel="Confirm Disposition"
          onSubmit={(e) => {
            e.preventDefault();
            if (!receiveTarget) return;
            runAction(async () => {
              await apiFetch(`/api/v1/return-orders/${rmaId}/lines/${receiveTarget.id}/receive`, {
                method: "POST",
                body: JSON.stringify({
                  quarantineLocationId: receiveLocId || null,
                  outcome: receiveOutcome,
                  notes: receiveNotes.trim() || null,
                }),
              });
              setReceiveTarget(null);
            }, "Return received & dispositioned");
          }}
        >
          <FormField label="Disposition Outcome" required>
            <Select value={receiveOutcome} onValueChange={setReceiveOutcome}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="RESTOCK">RESTOCK (Available)</SelectItem>
                <SelectItem value="QUARANTINED">QUARANTINED (Hold for Inspection)</SelectItem>
                <SelectItem value="DAMAGED">DAMAGED</SelectItem>
                <SelectItem value="REJECTED">REJECTED</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Receiving Location">
            <Combobox
              value={receiveLocId}
              onValueChange={setReceiveLocId}
              placeholder="Select bin…"
              searchPlaceholder="Search locations…"
              options={locations.map((l) => ({
                value: l.id,
                label: `${l.pathString} ${l.structural ? "[Structural]" : ""}`,
                disabled: l.structural,
              }))}
            />
          </FormField>
          <FormField label="Inspection Notes">
            <Input
              value={receiveNotes}
              onChange={(e) => setReceiveNotes(e.target.value)}
            />
          </FormField>
        </FormModal>
      </div>
    </FeatureGate>
  );
}
