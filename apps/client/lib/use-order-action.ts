"use client";

import { useCallback, useState } from "react";
import { toast, toastApiError } from "@ims/ui";

/**
 * Manages busy/error state and toast notifications for async detail-page mutations.
 */
export function useOrderAction(
  onSuccess: () => Promise<void>,
  fallbackError = "Action failed"
) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const runAction = useCallback(
    async (
      fn: () => Promise<unknown>,
      successTitle?: string,
      tone: "success" | "info" = "success"
    ) => {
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
