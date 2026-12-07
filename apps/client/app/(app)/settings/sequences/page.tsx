"use client";

import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, ReferenceSequenceView } from "@ims/api-client";
import {
  Button,
  Card,
  getApiFieldErrors,
  Input,
  positiveQtySchema,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { useEntitlements } from "@/lib/entitlements";

const sequenceSchema = z.object({
  prefix: trimmedRequired("Prefix", 20).regex(
    /^[A-Za-z0-9_-]+$/,
    "Prefix may only contain letters, numbers, hyphens, and underscores"
  ),
  padding: positiveQtySchema("Padding", { integer: true, max: 12 }),
  nextValue: positiveQtySchema("Next Value", { integer: true }),
});

function SequenceRow({
  seq,
  onSaved,
}: {
  seq: ReferenceSequenceView;
  onSaved: () => void;
}) {
  const [prefix, setPrefix] = useState(seq.prefix);
  const [padding, setPadding] = useState(String(seq.padding));
  const [nextValue, setNextValue] = useState(String(seq.nextValue));
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setPrefix(seq.prefix);
    setPadding(String(seq.padding));
    setNextValue(String(seq.nextValue));
    setFieldErrors({});
  }, [seq.prefix, seq.padding, seq.nextValue]);

  const isDirty =
    prefix !== seq.prefix ||
    padding !== String(seq.padding) ||
    nextValue !== String(seq.nextValue);

  const previewPad = Math.min(12, Math.max(1, Math.trunc(Number(padding) || seq.padding)));
  const previewNext = Math.max(1, Math.trunc(Number(nextValue) || seq.nextValue));
  const preview = `${prefix}${String(previewNext).padStart(previewPad, "0")}`;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(sequenceSchema, { prefix, padding, nextValue });
    if (!parsed.ok) {
      setFieldErrors(parsed.fieldErrors);
      toast.error(`Invalid ${seq.sequenceKey} sequence`, { description: parsed.firstError });
      return;
    }

    setSaving(true);
    setFieldErrors({});
    try {
      await apiFetch(`/api/v1/settings/sequences/${seq.sequenceKey}`, {
        method: "PUT",
        body: JSON.stringify(parsed.data),
      });
      toast.success("Sequence updated", { description: seq.sequenceKey });
      onSaved();
    } catch (err) {
      setFieldErrors(getApiFieldErrors(err));
      toastApiError(err, `Failed to update ${seq.sequenceKey}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
    >
      <div>
        <div className="font-mono text-[14px] font-semibold text-foreground">
          {seq.sequenceKey}
        </div>
        <div className="text-[12px] text-muted-foreground">
          Next generated reference:{" "}
          <code className="rounded bg-[var(--brand-tint)] px-1.5 py-0.5 font-mono text-[var(--brand-primary)]">
            {preview}
          </code>
        </div>
        {(fieldErrors.prefix || fieldErrors.padding || fieldErrors.nextValue) && (
          <p role="alert" className="mt-1 text-[11px] font-medium text-[var(--status-danger-fg)]">
            {fieldErrors.prefix || fieldErrors.padding || fieldErrors.nextValue}
          </p>
        )}
      </div>

      <div className="grid grid-cols-4 items-end gap-2 sm:flex sm:items-center">
        <label className="space-y-1">
          <span className="block text-[10px] font-medium uppercase text-muted-foreground sm:hidden">
            Prefix
          </span>
          <Input
            type="text"
            maxLength={20}
            aria-invalid={Boolean(fieldErrors.prefix)}
            value={prefix}
            onChange={(e) => {
              setPrefix(e.target.value);
              setFieldErrors((p) => ({ ...p, prefix: "" }));
            }}
            className="w-full px-2 font-mono sm:h-8 sm:w-24 sm:text-[12px]"
            aria-label={`${seq.sequenceKey} prefix`}
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] font-medium uppercase text-muted-foreground sm:hidden">
            Pad
          </span>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={12}
            step={1}
            aria-invalid={Boolean(fieldErrors.padding)}
            value={padding}
            onChange={(e) => {
              setPadding(e.target.value);
              setFieldErrors((p) => ({ ...p, padding: "" }));
            }}
            className="w-full px-2 text-right font-mono tabular-nums sm:h-8 sm:w-20 sm:text-[12px]"
            aria-label={`${seq.sequenceKey} padding`}
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] font-medium uppercase text-muted-foreground sm:hidden">
            Next #
          </span>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            aria-invalid={Boolean(fieldErrors.nextValue)}
            value={nextValue}
            onChange={(e) => {
              setNextValue(e.target.value);
              setFieldErrors((p) => ({ ...p, nextValue: "" }));
            }}
            className="w-full px-2 text-right font-mono tabular-nums sm:h-8 sm:w-24 sm:text-[12px]"
            aria-label={`${seq.sequenceKey} next value`}
          />
        </label>
        <Button
          type="submit"
          size="sm"
          disabled={saving || !isDirty}
          className="h-10 sm:h-8"
        >
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}

export default function SequencesSettingsPage() {
  const { hasFeature } = useEntitlements();
  const manufacturingEnabled = hasFeature("MANUFACTURING");
  const { data: sequences, refetch } = useQuery({
    queryKey: ["settings-sequences"],
    queryFn: () => apiFetch<ReferenceSequenceView[]>("/api/v1/settings/sequences"),
  });

  return (
    <Card className="p-4 sm:p-6">
      <h2 className="text-[15px] font-semibold text-foreground">
        Reference Number Sequences
      </h2>
      <p className="mt-0.5 text-[13px] text-muted-foreground">
        Configure automatic numbering prefixes and starting numbers for orders and receipts.
      </p>

      <div className="mt-5 divide-y divide-border rounded-[8px] border border-border">
        {(sequences ?? [])
          .filter((seq) => manufacturingEnabled || seq.sequenceKey !== "BUILD_ORDER")
          .map((seq) => (
            <SequenceRow key={seq.id} seq={seq} onSaved={refetch} />
          ))}
      </div>
    </Card>
  );
}
