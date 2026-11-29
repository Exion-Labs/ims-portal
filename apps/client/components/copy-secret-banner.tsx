"use client";

import React from "react";
import { Alert, AlertDescription, Button, toast } from "@ims/ui";
import { Copy } from "lucide-react";

/**
 * Shared one-time secret reveal banner with clipboard copy button (used for API tokens and invite tokens).
 */
export function CopySecretBanner({
  title,
  secret,
  copyToastMessage = "Copied to clipboard",
}: {
  title: string;
  secret: string;
  copyToastMessage?: string;
}) {
  return (
    <Alert variant="success" className="mt-4">
      <AlertDescription className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
          <span>{title}</span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={async () => {
              await navigator.clipboard.writeText(secret);
              toast.success(copyToastMessage);
            }}
            className="border-[var(--border-success)] bg-card text-[var(--status-success-fg)] hover:bg-[var(--status-success-bg)]"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copy</span>
          </Button>
        </div>
        <code className="block break-all rounded bg-card p-2 font-mono text-[12px] font-bold text-foreground">
          {secret}
        </code>
      </AlertDescription>
    </Alert>
  );
}
