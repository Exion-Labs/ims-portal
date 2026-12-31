"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  apiFetch,
  LocationView,
  PurchaseOrderLineView,
  PurchaseOrderView,
} from "@ims/api-client";
import {
  Button,
  Combobox,
  FormField,
  FormModal,
  Input,
  optionalTrimmed,
  positiveQtySchema,
  toast,
  toastApiError,
  useIsMobileBreakpoint,
  validateWithZod,
  z,
} from "@ims/ui";
import { Trash2 } from "lucide-react";

export interface PurchaseOrderBulkReceiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  po: PurchaseOrderView;
  lines: PurchaseOrderLineView[];
  locations: LocationView[];
  /** The current business date, which is the default and the latest accepted receiving date. */
  today: string;
  onReceived: () => void | Promise<void>;
}

interface BulkRowDraft {
  line: PurchaseOrderLineView;
  quantityPacks: string;
  locationId: string;
  batchCode: string;
}

export function PurchaseOrderBulkReceiveDialog({
  open,
  onOpenChange,
  po,
  lines,
  locations,
  today,
  onReceived,
}: PurchaseOrderBulkReceiveDialogProps) {
  const isMobile = useIsMobileBreakpoint(639);
  const [rows, setRows] = useState<BulkRowDraft[]>([]);
  const [applyAllLocationId, setApplyAllLocationId] = useState("");
  const [applyAllBatchCode, setApplyAllBatchCode] = useState("");
  const [notes, setNotes] = useState("");
  const [receivedDate, setReceivedDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [invalidLineIds, setInvalidLineIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const binOptions = useMemo(
    () =>
      locations
        .filter((l) => !l.structural)
        .map((l) => ({ value: l.id, label: l.pathString })),
    [locations]
  );

  useEffect(() => {
    if (!open) return;
    setRows(
      lines
        .filter((l) => Number(l.remaining) > 0)
        .map((l) => ({
          line: l,
          quantityPacks: String(l.remaining),
          locationId: l.destinationLocationId ?? po.destinationLocationId ?? "",
          batchCode: "",
        }))
    );
    setApplyAllLocationId(po.destinationLocationId ?? "");
    setApplyAllBatchCode("");
    setNotes("");
    setReceivedDate(today);
    setError(null);
    setInvalidLineIds(new Set());
  }, [open, lines, po.destinationLocationId, today]);

  function updateRow(lineId: string, patch: Partial<BulkRowDraft>) {
    setRows((prev) => prev.map((r) => (r.line.id === lineId ? { ...r, ...patch } : r)));
    setInvalidLineIds((prev) => {
      if (!prev.has(lineId)) return prev;
      const next = new Set(prev);
      next.delete(lineId);
      return next;
    });
  }

  function removeRow(lineId: string) {
    setRows((prev) => {
      const next = prev.filter((r) => r.line.id !== lineId);
      if (next.length === 0) {
        onOpenChange(false);
      }
      return next;
    });
  }

  function handleApplyLocationToAll() {
    if (!applyAllLocationId) return;
    setRows((prev) => prev.map((r) => ({ ...r, locationId: applyAllLocationId })));
  }

  function handleApplyBatchToAll() {
    setRows((prev) => prev.map((r) => ({ ...r, batchCode: applyAllBatchCode })));
  }

  const anyMissingBin = rows.some((r) => !r.locationId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (rows.length === 0) return;

    const notesParsed = validateWithZod(z.object({ notes: optionalTrimmed(500) }), { notes });
    if (!notesParsed.ok) {
      setError(notesParsed.firstError);
      return;
    }

    const badIds = new Set<string>();
    let firstErr: string | null = null;
    const payloadLines: Array<{
      lineItemId: string;
      quantityPacks: number;
      locationId: string;
      batchCode: string | null;
      notes: string | null;
    }> = [];

    for (const r of rows) {
      const rowSchema = z.object({
        quantityPacks: positiveQtySchema("Quantity (Packs)", { max: Number(r.line.remaining) }),
        locationId: z.string().min(1, "Destination bin is required"),
        batchCode: optionalTrimmed(100),
      });
      const res = validateWithZod(rowSchema, {
        quantityPacks: r.quantityPacks,
        locationId: r.locationId,
        batchCode: r.batchCode,
      });
      if (!res.ok) {
        badIds.add(r.line.id);
        if (!firstErr) {
          firstErr = `${r.line.partIpn}: ${res.firstError}`;
        }
      } else {
        payloadLines.push({
          lineItemId: r.line.id,
          quantityPacks: res.data.quantityPacks,
          locationId: res.data.locationId,
          batchCode: res.data.batchCode ?? null,
          notes: notesParsed.data.notes ?? null,
        });
      }
    }

    if (badIds.size > 0) {
      setInvalidLineIds(badIds);
      setError(firstErr);
      return;
    }

    setError(null);
    setBusy(true);
    try {
      await apiFetch(`/api/v1/purchase-orders/${po.id}/receive`, {
        method: "POST",
        body: JSON.stringify({ lines: payloadLines, receivedDate }),
      });
      toast.success(`Received ${payloadLines.length} line${payloadLines.length === 1 ? "" : "s"} into warehouse stock`);
      onOpenChange(false);
      await onReceived();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Bulk receiving failed";
      setError(msg);
      toastApiError(err, "Bulk receiving failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={`Receive into Stock · ${po.reference} (${rows.length} line${rows.length === 1 ? "" : "s"})`}
      maxWidthClass="sm:max-w-3xl"
      error={error}
      busy={busy}
      submitVariant="success"
      submitDisabled={rows.length === 0 || anyMissingBin || !receivedDate}
      submitLabel={busy ? "Receiving…" : `Confirm Receipt (${rows.length} line${rows.length === 1 ? "" : "s"})`}
      onSubmit={handleSubmit}
    >
      {/* Apply to all bar */}
      <div className="rounded-lg border border-border bg-muted/30 p-3">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Apply to all
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="flex items-center gap-1.5">
            <div className="min-w-0 flex-1">
              <Combobox
                value={applyAllLocationId}
                onValueChange={setApplyAllLocationId}
                placeholder="Destination bin…"
                searchPlaceholder="Search bins…"
                options={binOptions}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!applyAllLocationId}
              onClick={handleApplyLocationToAll}
            >
              Apply
            </Button>
          </div>
          <div className="flex items-center gap-1.5">
            <Input
              type="text"
              maxLength={100}
              value={applyAllBatchCode}
              onChange={(e) => setApplyAllBatchCode(e.target.value)}
              placeholder="Batch / Lot code…"
              className="flex-1 bg-card font-mono"
            />
            <Button type="button" variant="outline" size="sm" onClick={handleApplyBatchToAll}>
              Apply
            </Button>
          </div>
        </div>
      </div>

      {/* Rows */}
      {isMobile ? (
        <div className="max-h-[45dvh] space-y-2.5 overflow-y-auto pr-0.5">
          {rows.map((r) => {
            const qtyNum = Number(r.quantityPacks || 0);
            const internalQty = Number.isFinite(qtyNum) ? qtyNum * Number(r.line.packQuantity) : 0;
            const isInvalid = invalidLineIds.has(r.line.id);
            return (
              <div
                key={r.line.id}
                className={`space-y-2 rounded-lg border p-3 text-xs ${
                  isInvalid ? "border-[var(--status-danger-fg)] bg-[var(--status-danger-bg)]/20" : "border-border bg-card"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-foreground">
                      {r.line.supplierSku} · {r.line.partIpn}
                    </div>
                    <div className="truncate text-muted-foreground">{r.line.partName}</div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => removeRow(r.line.id)}
                    aria-label={`Remove ${r.line.partIpn}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <FormField label={`Receive (max ${r.line.remaining})`}>
                    <Input
                      type="number"
                      step="any"
                      min="0.0001"
                      max={r.line.remaining}
                      value={r.quantityPacks}
                      onChange={(e) => updateRow(r.line.id, { quantityPacks: e.target.value })}
                      className="font-mono"
                    />
                    <div className="mt-0.5 font-mono text-[11px] text-primary">
                      = {internalQty} {r.line.partUnit}
                    </div>
                  </FormField>
                  <FormField label="Batch">
                    <Input
                      type="text"
                      maxLength={100}
                      value={r.batchCode}
                      onChange={(e) => updateRow(r.line.id, { batchCode: e.target.value })}
                      placeholder="Optional"
                      className="font-mono"
                    />
                  </FormField>
                </div>
                <FormField label="Destination Bin" required>
                  <Combobox
                    value={r.locationId}
                    onValueChange={(val) => updateRow(r.line.id, { locationId: val })}
                    placeholder="Select bin…"
                    searchPlaceholder="Search bins…"
                    options={binOptions}
                  />
                </FormField>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="max-h-[45dvh] overflow-y-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-border bg-muted/80 backdrop-blur">
              <tr className="text-muted-foreground">
                <th className="px-3 py-2 font-medium">SKU / Part</th>
                <th className="px-2 py-2 text-right font-medium">Rem.</th>
                <th className="px-2 py-2 font-medium">Receive (packs)</th>
                <th className="px-2 py-2 font-medium">Bin *</th>
                <th className="px-2 py-2 font-medium">Batch</th>
                <th className="w-9 px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => {
                const qtyNum = Number(r.quantityPacks || 0);
                const internalQty = Number.isFinite(qtyNum) ? qtyNum * Number(r.line.packQuantity) : 0;
                const isInvalid = invalidLineIds.has(r.line.id);
                return (
                  <tr
                    key={r.line.id}
                    className={
                      isInvalid
                        ? "bg-[var(--status-danger-bg)]/25 outline outline-1 -outline-offset-1 outline-[var(--status-danger-fg)]"
                        : "bg-card"
                    }
                  >
                    <td className="max-w-[170px] px-3 py-2 align-top">
                      <div className="truncate font-mono font-semibold text-foreground">
                        {r.line.supplierSku} · {r.line.partIpn}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">{r.line.partName}</div>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right align-top font-mono text-muted-foreground">
                      {r.line.remaining} packs
                    </td>
                    <td className="px-2 py-2 align-top">
                      <Input
                        type="number"
                        step="any"
                        min="0.0001"
                        max={r.line.remaining}
                        value={r.quantityPacks}
                        onChange={(e) => updateRow(r.line.id, { quantityPacks: e.target.value })}
                        className="h-8 w-24 font-mono text-xs"
                      />
                      <div className="mt-0.5 font-mono text-[11px] text-primary">
                        = {internalQty} {r.line.partUnit}
                      </div>
                    </td>
                    <td className="min-w-[170px] px-2 py-2 align-top">
                      <Combobox
                        value={r.locationId}
                        onValueChange={(val) => updateRow(r.line.id, { locationId: val })}
                        placeholder="Select bin…"
                        searchPlaceholder="Search bins…"
                        options={binOptions}
                        className="h-8 text-xs"
                        aria-invalid={!r.locationId}
                      />
                    </td>
                    <td className="px-2 py-2 align-top">
                      <Input
                        type="text"
                        maxLength={100}
                        value={r.batchCode}
                        onChange={(e) => updateRow(r.line.id, { batchCode: e.target.value })}
                        placeholder="Optional"
                        className="h-8 w-28 font-mono text-xs"
                      />
                    </td>
                    <td className="px-2 py-2 text-center align-top">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => removeRow(r.line.id)}
                        aria-label={`Remove ${r.line.partIpn}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <FormField label="Received On" required hint="Credit days count from this date.">
        <Input
          type="date"
          aria-label="Received On"
          required
          max={today}
          value={receivedDate}
          onChange={(e) => setReceivedDate(e.target.value)}
        />
      </FormField>
      <FormField label="Notes (optional, applies to all lines)">
        <Input
          type="text"
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Receiving notes…"
        />
      </FormField>
    </FormModal>
  );
}
