"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  apiFetch,
  BuildLineView,
  BuildOrderView,
  LocationView,
  PageResponse,
  StockItemView,
} from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  Combobox,
  ConfirmDialog,
  DetailPageHeader,
  ErrorState,
  FormField,
  FormModal,
  Input,
  PageSkeleton,
  ResponsiveSubTable,
  StatGrid,
  Textarea,
  toast,
  toastApiError,
} from "@ims/ui";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { StockAllocateDialog } from "@/components/stock-allocate-dialog";
import {
  ArrowLeft,
  CheckCircle2,
  Factory,
  Layers,
  PackagePlus,
  Play,
  Sparkles,
  XCircle,
} from "lucide-react";

export default function BuildOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const buildId = params.id;
  const { hasPermission } = useEntitlements();

  const [build, setBuild] = useState<BuildOrderView | null>(null);
  const [locations, setLocations] = useState<LocationView[]>([]);
  const [inProductionOutputs, setInProductionOutputs] = useState<StockItemView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Manual allocation modal
  const [allocLine, setAllocLine] = useState<BuildLineView | null>(null);
  const [availableStock, setAvailableStock] = useState<StockItemView[]>([]);
  const [allocStockId, setAllocStockId] = useState("");
  const [allocQty, setAllocQty] = useState("");

  // Create output modal
  const [showOutputModal, setShowOutputModal] = useState(false);
  const [outputQty, setOutputQty] = useState("1");
  const [outputSerials, setOutputSerials] = useState("");
  const [outputLocationId, setOutputLocationId] = useState("");

  // Complete output modal
  const [completingOutput, setCompletingOutput] = useState<StockItemView | null>(null);
  const [completeLocationId, setCompleteLocationId] = useState("");
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [b, locs] = await Promise.all([
        apiFetch<BuildOrderView>(`/api/v1/builds/${buildId}`),
        apiFetch<LocationView[]>("/api/v1/stock-locations"),
      ]);
      setBuild(b);
      setLocations(locs);
      setOutputLocationId(b.destinationLocationId ?? "");
      setCompleteLocationId(b.destinationLocationId ?? "");

      const stockRes = await apiFetch<PageResponse<StockItemView>>(
        `/api/v1/stock-items?partId=${b.partId}&building=true&size=100`
      );
      setInProductionOutputs(stockRes.content);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load build order");
    } finally {
      setLoading(false);
    }
  }, [buildId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function runAction(
    fn: () => Promise<unknown>,
    successTitle?: string,
    tone: "success" | "info" = "success"
  ) {
    setActionError(null);
    setBusy(true);
    try {
      await fn();
      if (successTitle) {
        if (tone === "info") toast.info(successTitle);
        else toast.success(successTitle);
      }
      await loadData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Operation failed");
      toastApiError(err, "Operation failed");
    } finally {
      setBusy(false);
    }
  }

  function openAllocateModal(line: BuildLineView) {
    setAllocLine(line);
    setAllocStockId("");
    const remaining = Math.max(0, Number(line.quantity) - Number(line.allocated));
    setAllocQty(String(remaining > 0 ? remaining : line.quantity));
  }

  async function handleManualAllocate(e: React.FormEvent) {
    e.preventDefault();
    if (!allocLine || !allocStockId) return;
    const qty = Number(allocQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setActionError("Allocation quantity must be greater than 0.");
      return;
    }
    await runAction(async () => {
      await apiFetch(`/api/v1/builds/${buildId}/allocate`, {
        method: "POST",
        body: JSON.stringify({
          buildLineId: allocLine.id,
          stockItemId: allocStockId,
          quantity: qty,
        }),
      });
      setAllocLine(null);
    }, "Component allocated");
  }

  async function handleCreateOutput(e: React.FormEvent) {
    e.preventDefault();
    if (!build) return;
    const qty = Number(outputQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setActionError("Output quantity must be greater than 0.");
      return;
    }
    const serialNumbers = outputSerials
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (build.partTrackable) {
      if (!Number.isInteger(qty)) {
        setActionError("Output quantity for a serialized part must be a whole number.");
        return;
      }
      if (new Set(serialNumbers).size !== serialNumbers.length) {
        setActionError("Duplicate serial numbers are not allowed.");
        return;
      }
      if (serialNumbers.some((s) => s.length > 100)) {
        setActionError("Each serial number must be at most 100 characters.");
        return;
      }
      if (serialNumbers.length > 0 && serialNumbers.length !== qty) {
        setActionError(`Entered ${serialNumbers.length} serial(s), expected ${qty}.`);
        return;
      }
    }
    await runAction(async () => {
      await apiFetch(`/api/v1/builds/${buildId}/outputs`, {
        method: "POST",
        body: JSON.stringify({
          quantity: qty,
          serialNumbers: serialNumbers.length > 0 ? serialNumbers : null,
          locationId: outputLocationId || null,
        }),
      });
      setShowOutputModal(false);
      setOutputSerials("");
    }, "Build output created");
  }

  async function handleCompleteOutput(e: React.FormEvent) {
    e.preventDefault();
    if (!completingOutput) return;
    await runAction(async () => {
      await apiFetch(`/api/v1/builds/${buildId}/complete-output`, {
        method: "POST",
        body: JSON.stringify({
          outputStockItemId: completingOutput.id,
          destinationLocationId: completeLocationId || null,
          status: "OK",
        }),
      });
      setCompletingOutput(null);
    }, "Build output completed");
  }

  if (loading) return <PageSkeleton variant="detail" />;
  if (error || !build) return <ErrorState message={error ?? "Build order not found"} onRetry={loadData} />;

  const canUpdate = hasPermission("BUILD:UPDATE");
  const isEditable = build.status === "PENDING" || build.status === "PRODUCTION";

  return (
    <FeatureGate feature="MANUFACTURING" fallback="not-in-plan">
      <div className="space-y-6">
        <DetailPageHeader
          backLink={
            <Link
              href="/manufacturing"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground hover:text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Manufacturing
            </Link>
          }
          icon={<Factory className="h-5 w-5 text-primary" />}
          code={build.reference}
          title={build.title || build.partName}
          badges={<OrderStatusBadge status={build.status} />}
          subtitle={
            <>
              Assembly:{" "}
              <Link href={`/parts/${build.partId}`} className="font-medium text-primary hover:underline">
                {build.partIpn ? `${build.partIpn} · ` : ""}
                {build.partName}
              </Link>
            </>
          }
          actions={
            canUpdate && isEditable ? (
              <>
                {build.status === "PENDING" && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () => apiFetch(`/api/v1/builds/${buildId}/start`, { method: "POST" }),
                        `Build ${build.reference} started`
                      )
                    }
                  >
                    <Play className="h-4 w-4" /> Start Build
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () => apiFetch(`/api/v1/builds/${buildId}/auto-allocate`, { method: "POST" }),
                      "FIFO stock auto-allocated"
                    )
                  }
                >
                  <Sparkles className="h-4 w-4" /> Auto-Allocate FIFO
                </Button>
                {build.status === "PRODUCTION" && (
                  <Button
                    type="button"
                    variant="success"
                    size="sm"
                    disabled={busy}
                    onClick={() => setShowOutputModal(true)}
                  >
                    <PackagePlus className="h-4 w-4" /> Create Build Output
                  </Button>
                )}
                <Button
                  type="button"
                  variant="destructive-outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => setConfirmCancelOpen(true)}
                >
                  <XCircle className="h-4 w-4" /> Cancel
                </Button>
              </>
            ) : undefined
          }
        />

        {actionError && (
          <Alert variant="destructive">
            <AlertDescription>{actionError}</AlertDescription>
          </Alert>
        )}

        <StatGrid
          columns={4}
          items={[
            { label: "Target Quantity", value: `${build.quantity} ${build.partUnit ?? ""}`, mono: true },
            { label: "Completed", value: `${build.completed} ${build.partUnit ?? ""}`, mono: true },
            { label: "BOM Lines", value: build.lines.length },
            { label: "Destination", value: build.destinationLocationPath ?? "Unassigned" },
          ]}
        />

        {inProductionOutputs.length > 0 && (
          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Layers className="h-4 w-4 text-amber-500" /> In-Production Build Outputs
            </h2>
            <div className="divide-y">
              {inProductionOutputs.map((out) => (
                <div key={out.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div className="font-mono text-sm font-medium">
                      {out.serialNumber ? `SN: ${out.serialNumber}` : `Qty: ${out.quantity}`}{" "}
                      <span className="text-xs text-muted-foreground">({out.locationPathString ?? "No location"})</span>
                    </div>
                    <div className="text-xs text-muted-foreground">Status: Building in progress</div>
                  </div>
                  {canUpdate && (
                    <Button
                      type="button"
                      variant="success"
                      size="xs"
                      onClick={() => setCompletingOutput(out)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Complete Output
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}

        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Required Components (BOM Lines)</h2>

          <ResponsiveSubTable
            data={build.lines}
            getRowKey={(line) => line.id}
            emptyTitle="No BOM lines"
            columns={[
              {
                key: "component",
                header: "Component",
                cell: (line) => (
                  <div className="space-y-1">
                    <Link href={`/parts/${line.subPartId}`} className="font-medium text-primary hover:underline">
                      {line.subPartIpn ? `${line.subPartIpn} · ` : ""}
                      {line.subPartName}
                    </Link>
                    {line.allocations.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        {line.allocations.map((a) => (
                          <span
                            key={a.id}
                            className="inline-flex items-center gap-1 rounded border bg-background px-2 py-0.5 font-mono"
                          >
                            {a.serialNumber ? `SN:${a.serialNumber}` : a.batchCode ? `Batch:${a.batchCode}` : "Lot"} ·{" "}
                            {a.quantity} {a.consumed ? "(Consumed)" : "(Reserved)"}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                key: "ref",
                header: "Ref",
                cell: (line) => <span className="font-mono text-xs text-muted-foreground">{line.reference ?? "—"}</span>,
              },
              {
                key: "req",
                header: "Required",
                align: "right",
                cell: (line) => <span className="font-mono">{line.quantity}</span>,
              },
              {
                key: "alloc",
                header: "Allocated",
                align: "right",
                cell: (line) => <span className="font-mono">{line.allocated}</span>,
              },
              {
                key: "consumed",
                header: "Consumed",
                align: "right",
                cell: (line) => <span className="font-mono">{line.consumed}</span>,
              },
              ...(canUpdate && isEditable
                ? [
                    {
                      key: "actions",
                      header: "Actions",
                      align: "right" as const,
                      cell: (line: BuildLineView) => (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => openAllocateModal(line)}
                        >
                          Allocate Stock
                        </Button>
                      ),
                    },
                  ]
                : []),
            ]}
            renderMobileCard={(line) => (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/parts/${line.subPartId}`} className="font-medium text-primary hover:underline">
                      {line.subPartIpn ? `${line.subPartIpn} · ` : ""}
                      {line.subPartName}
                    </Link>
                    {line.reference && (
                      <div className="font-mono text-xs text-muted-foreground">Ref: {line.reference}</div>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    Req: <strong className="text-foreground">{line.quantity}</strong>
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono text-xs text-muted-foreground">
                  <span>Allocated: {line.allocated}</span>
                  <span>Consumed: {line.consumed}</span>
                </div>
                {line.allocations.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {line.allocations.map((a) => (
                      <span
                        key={a.id}
                        className="inline-flex items-center gap-1 rounded border bg-background px-2 py-0.5 font-mono"
                      >
                        {a.serialNumber ? `SN:${a.serialNumber}` : a.batchCode ? `Batch:${a.batchCode}` : "Lot"} ·{" "}
                        {a.quantity} {a.consumed ? "(Consumed)" : "(Reserved)"}
                      </span>
                    ))}
                  </div>
                )}
                {canUpdate && isEditable && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => openAllocateModal(line)}
                  >
                    Allocate Stock
                  </Button>
                )}
              </div>
            )}
          />
        </Card>

        <StockAllocateDialog
          open={Boolean(allocLine)}
          onOpenChange={(open) => !open && setAllocLine(null)}
          title={`Allocate Stock: ${allocLine?.subPartName ?? ""}`}
          partId={allocLine?.subPartId}
          stockItemId={allocStockId}
          onStockItemChange={setAllocStockId}
          quantity={allocQty}
          onQuantityChange={setAllocQty}
          maxQuantity={
            allocLine
              ? Math.max(0.0001, Number(allocLine.quantity) - Number(allocLine.allocated))
              : undefined
          }
          error={actionError}
          busy={busy}
          onSubmit={handleManualAllocate}
        />

        <FormModal
          open={showOutputModal}
          onOpenChange={setShowOutputModal}
          title="Create Build Output"
          maxWidthClass="sm:max-w-md"
          error={actionError}
          busy={busy}
          submitLabel="Create Output"
          onSubmit={handleCreateOutput}
        >
          <FormField label="Output Quantity" required>
            <Input
              type="number"
              step={build.partTrackable ? "1" : "any"}
              min={build.partTrackable ? "1" : "0.0001"}
              required
              value={outputQty}
              onChange={(e) => setOutputQty(e.target.value)}
            />
          </FormField>
          {build.partTrackable && (
            <FormField label="Serial Numbers (comma or newline separated)">
              <Textarea
                rows={2}
                value={outputSerials}
                onChange={(e) => setOutputSerials(e.target.value)}
                placeholder="SN-1001, SN-1002"
                className="font-mono"
              />
            </FormField>
          )}
          <FormField label="Output Location">
            <Combobox
              value={outputLocationId}
              onValueChange={setOutputLocationId}
              placeholder="Default location"
              searchPlaceholder="Search locations…"
              options={[
                { value: "", label: "Default location" },
                ...locations
                  .filter((l) => !l.structural)
                  .map((l) => ({ value: l.id, label: l.pathString })),
              ]}
            />
          </FormField>
        </FormModal>

        <FormModal
          open={Boolean(completingOutput)}
          onOpenChange={(open) => !open && setCompletingOutput(null)}
          title="Complete Build Output"
          maxWidthClass="sm:max-w-md"
          error={actionError}
          busy={busy}
          submitVariant="success"
          submitLabel="Complete & Consume"
          onSubmit={handleCompleteOutput}
        >
          {completingOutput && (
            <>
              <p className="text-[13px] text-muted-foreground">
                Complete{" "}
                <span className="font-mono font-medium text-foreground">
                  {completingOutput.serialNumber
                    ? `SN: ${completingOutput.serialNumber}`
                    : `Qty ${completingOutput.quantity}`}
                </span>{" "}
                and consume allocated components.
              </p>
              <FormField label="Destination Location">
                <Combobox
                  value={completeLocationId}
                  onValueChange={setCompleteLocationId}
                  placeholder="Keep current location"
                  searchPlaceholder="Search locations…"
                  options={[
                    { value: "", label: "Keep current location" },
                    ...locations
                      .filter((l) => !l.structural)
                      .map((l) => ({ value: l.id, label: l.pathString })),
                  ]}
                />
              </FormField>
            </>
          )}
        </FormModal>

        <ConfirmDialog
          open={confirmCancelOpen}
          onOpenChange={setConfirmCancelOpen}
          title={`Cancel build order ${build.reference}?`}
          description="This will mark the build order as CANCELLED and release reserved components."
          cancelLabel="Keep Build"
          confirmLabel="Cancel Build"
          onConfirm={() => {
            setConfirmCancelOpen(false);
            void runAction(
              () => apiFetch(`/api/v1/builds/${buildId}/cancel`, { method: "POST" }),
              `Build ${build.reference} cancelled`,
              "info"
            );
          }}
        />
      </div>
    </FeatureGate>
  );
}
