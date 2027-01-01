"use client";

import { useCallback, useRef, useState } from "react";
import { toast, toastApiError } from "@ims/ui";

/**
 * Manages busy/error state and toast notifications for async detail-page mutations.
 */
export function useOrderAction(
  onSuccess: () => Promise<void>,
  fallbackError = "Action failed",
  /** Returns true when it handles the error itself. `retry` repeats the same action. */
  onError?: (err: unknown, retry: () => Promise<void>) => boolean
) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const runAction = useCallback(
    async function run(
      fn: () => Promise<unknown>,
      successTitle?: string,
      tone: "success" | "info" = "success"
    ): Promise<void> {
      setActionError(null);
      setBusy(true);
      try {
        await fn();
        if (successTitle) {
          if (tone === "info") toast.info(successTitle);
          else toast.success(successTitle);
        }
        await onSuccess();
      } catch (err) {
        if (onErrorRef.current?.(err, () => run(fn, successTitle, tone))) return;
        setActionError(err instanceof Error ? err.message : fallbackError);
        toastApiError(err, fallbackError);
      } finally {
        setBusy(false);
      }
    },
    [onSuccess, fallbackError]
  );

  return { busy, setBusy, actionError, setActionError, runAction };
}
