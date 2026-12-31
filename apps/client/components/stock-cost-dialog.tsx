"use client";

import React, { useState } from "react";
import { apiFetch, type StockItemView } from "@ims/api-client";
import {
  FormField,
  FormModal,
  Input,
  formatMoney,
  nonNegativeDecimalSchema,
  toast,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { LastPurchaseCostHint } from "@/components/last-purchase-cost-hint";

export type StockCostChange = { item: StockItemView; mode: "correct" | "write-down" };

/** Changes the unit cost of one lot. Render it with a key so that each lot starts with empty fields. */
export function StockCostDialog({
  change,
  onClose,
  onSaved,
}: {
  change: StockCostChange;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { item, mode } = change;
  const [unitCost, setUnitCost] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const unknown = item.purchasePrice == null;
  const title = mode === "write-down" ? "Write Down Stock" : unknown ? "Enter Cost" : "Correct Cost";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(
      z.object({ unitCost: nonNegativeDecimalSchema("New unit cost"), reason: trimmedRequired("Reason", 500) }),
      { unitCost, reason }
    );
    if (!parsed.ok) {
      setError(parsed.firstError);
      return;
    }
    if (mode === "write-down" && parsed.data.unitCost >= Number(item.purchasePrice)) {
      setError("A write-down must be lower than the current cost.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const action = mode === "write-down" ? "write-down" : "correct-cost";
      await apiFetch(`/api/v1/stock-items/${item.id}/${action}`, {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      toast.success(mode === "write-down" ? "Stock written down" : "Unit cost saved", { description: item.partIpn });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save the unit cost");
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormModal
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      maxWidthClass="sm:max-w-md"
      error={error}
      busy={saving}
      submitLabel={saving ? "Saving…" : title}
      onSubmit={handleSubmit}
    >
      <div className="rounded-[8px] bg-background p-2.5 text-[12px]">
        <div className="font-mono font-semibold text-foreground">
          {item.partIpn} — {item.partName}
        </div>
        <div className="text-muted-foreground">
          Quantity: {item.quantity} {item.partUnit} · Current unit cost:{" "}
          {unknown ? "Unknown" : `${item.currency ?? ""} ${formatMoney(item.purchasePrice)}`}
        </div>
      </div>
      <p className="text-[12px] text-muted-foreground">
        {mode === "write-down"
          ? "Use this when the stock has lost value, for example through damage or a lower market price."
          : "Use this when the cost is missing or was entered incorrectly. If the stock has lost value, use Write Down instead."}
      </p>
      <FormField label="New Unit Cost" required>
        <Input
          type="number"
          step="any"
          min="0"
          required
          aria-label="New Unit Cost"
          value={unitCost}
          onChange={(e) => setUnitCost(e.target.value)}
          className="font-mono"
        />
      </FormField>
      {mode === "correct" && <LastPurchaseCostHint partId={item.partId} />}
      <FormField label="Reason" required>
        <Input
          required
          maxLength={500}
          aria-label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
    </FormModal>
  );
}
