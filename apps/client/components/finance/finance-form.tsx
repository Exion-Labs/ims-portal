"use client";

import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@ims/api-client";
import { FormModal, toast } from "@ims/ui";

/** A dialog that sends one request. Everything read from the ledger is loaded again after it succeeds. */
export function FinanceForm({
  title,
  description,
  submitLabel = "Save",
  destructive = false,
  success,
  request,
  onClose,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  submitLabel?: string;
  destructive?: boolean;
  success: string;
  /** Returns the request, or the message for a field that is not filled in correctly. */
  request: () => { url: string; method?: "POST" | "PUT" | "DELETE"; body?: unknown } | string;
  /** Called with true after the request succeeded. */
  onClose: (saved?: boolean) => void;
  children?: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next = request();
    if (typeof next === "string") {
      setError(next);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await apiFetch(next.url, { method: next.method ?? "POST", body: next.body === undefined ? undefined : JSON.stringify(next.body) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
      setBusy(false);
      return;
    }
    toast.success(success);
    onClose(true);
    await queryClient.invalidateQueries({ queryKey: ["finance"] });
  }

  return (
    <FormModal
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={description}
      maxWidthClass="sm:max-w-md"
      error={error}
      busy={busy}
      submitLabel={busy ? "Saving…" : submitLabel}
      submitVariant={destructive ? "destructive" : "default"}
      onSubmit={handleSubmit}
    >
      {children}
    </FormModal>
  );
}

/** Reads an amount with at most two decimals. Returns null when it is not valid. */
export function parseAmount(value: string, { allowZero = false, allowNegative = false } = {}): number | null {
  const text = value.trim();
  if (!/^-?\d{1,15}(\.\d{1,2})?$/.test(text)) return null;
  const amount = Number(text);
  if (amount < 0) return allowNegative ? amount : null;
  return amount > 0 || allowZero ? amount : null;
}
