"use client";

import React, { useState } from "react";
import { apiFetch, type DataReviewItemView } from "@ims/api-client";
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
import { DATA_REVIEW_TYPES, mergedCostNote } from "@/lib/data-review";

/** Records the decision on one entry. Render it with a key so that each entry starts with empty fields. */
export function DataReviewDialog({
  item,
  onClose,
  onSaved,
}: {
  item: DataReviewItemView;
  onClose: () => void;
  onSaved: () => void;
}) {
  const type = DATA_REVIEW_TYPES[item.type];
  const [resolution, setResolution] = useState<"CORRECT" | "KEEP" | "">(type.keepLabel ? "" : "CORRECT");
  const [price, setPrice] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const needsPrice = resolution === "CORRECT" && item.correction === "ENTER_PRICE";
  const note = mergedCostNote(item, formatMoney);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!resolution) {
      setError("Select a decision.");
      return;
    }
    const parsed = validateWithZod(
      z.object({
        reason: trimmedRequired("Reason", 500),
        ...(needsPrice ? { price: nonNegativeDecimalSchema("Price").refine((v) => v > 0, "Enter a price greater than 0.") } : {}),
      }),
      needsPrice ? { reason, price } : { reason }
    );
    if (!parsed.ok) {
      setError(parsed.firstError);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await apiFetch("/api/v1/data-review/resolve", {
        method: "POST",
        body: JSON.stringify({ type: item.type, entityId: item.entityId, resolution, ...parsed.data }),
      });
      toast.success("Decision saved", { description: item.reference });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save the decision");
    } finally {
      setSaving(false);
    }
  }

  const options = [
    { value: "CORRECT" as const, label: type.correctLabel },
    ...(type.keepLabel ? [{ value: "KEEP" as const, label: type.keepLabel }] : []),
  ];

  return (
    <FormModal
      open
      onOpenChange={(open) => !open && onClose()}
      title={type.label}
      maxWidthClass="sm:max-w-md"
      error={error}
      busy={saving}
      submitLabel={saving ? "Saving…" : "Save Decision"}
      onSubmit={handleSubmit}
    >
      <div className="rounded-[8px] bg-background p-2.5 text-[12px]">
        <div className="font-mono font-semibold text-foreground">{item.reference}</div>
        <div className="text-muted-foreground">{item.description}</div>
      </div>
      <p className="text-[12px] text-muted-foreground">{type.explanation}</p>
      {note && <p className="text-[12px] font-medium text-foreground">{note}</p>}
      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-[12px] font-medium text-foreground">Decision</legend>
        {options.map((option) => (
          <label key={option.value} className="flex cursor-pointer items-center gap-2 text-[13px]">
            <input
              type="radio"
              name="resolution"
              value={option.value}
              checked={resolution === option.value}
              onChange={() => setResolution(option.value)}
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      {needsPrice && (
        <FormField label={`Price per Unit${item.currency ? ` (${item.currency})` : ""}`} required>
          <Input
            type="number"
            step="any"
            min="0"
            required
            aria-label="Price per Unit"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="font-mono"
          />
        </FormField>
      )}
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
