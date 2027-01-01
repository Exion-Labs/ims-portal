"use client";

import React, { useEffect, useRef, useState } from "react";
import { Boxes } from "lucide-react";
import { Button } from "@ims/ui";
import type { SystemStatus } from "@/lib/maintenance";
import { formatDay, formatTime } from "@/lib/maintenance-time";

/**
 * Covers the current screen without navigating, so that input in open forms is retained. A native modal
 * dialog is used because it sits above every other layer, including open dialogs and sheets.
 */
export function MaintenancePage({
  status,
  clockOffset,
  keepsInput,
  onCheck,
  onTesting,
}: {
  /** Null when the backend cannot be reached and no earlier status is known. */
  status: SystemStatus | null;
  clockOffset: number;
  keepsInput: boolean;
  onCheck: () => Promise<void>;
  onTesting?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    // Keep the dialogs underneath from treating interaction here as "outside" and closing.
    const contain = (e: Event) => e.stopPropagation();
    const events = ["pointerdown", "focusin"];
    events.forEach((name) => dialog.addEventListener(name, contain));
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", escape, true);
    return () => {
      events.forEach((name) => dialog.removeEventListener(name, contain));
      window.removeEventListener("keydown", escape, true);
      if (typeof dialog.close === "function") dialog.close();
    };
  }, []);

  const end = status?.plannedEndAt;
  const overdue = !!end && Date.now() + clockOffset > Date.parse(end);
  const title = !status
    ? "The system is temporarily unavailable"
    : overdue
      ? "Maintenance is taking longer than expected"
      : "The system is unavailable during maintenance";

  return (
    <dialog
      ref={ref}
      aria-labelledby="maintenance-title"
      onCancel={(e) => e.preventDefault()}
      style={{ pointerEvents: "auto" }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-auto border-0 bg-background p-0 text-foreground"
    >
      <div className="flex min-h-full flex-col">
        <div className="flex items-center gap-2.5 px-6 py-5 text-[15px] font-semibold">
          <span className="flex size-9 items-center justify-center rounded-[8px] bg-primary text-primary-foreground">
            <Boxes className="size-5" aria-hidden />
          </span>
          IMS
        </div>

        <div className="mx-auto flex w-full max-w-[600px] flex-1 flex-col justify-start px-6 pt-[9vh] pb-6 md:justify-center md:pt-6">
          <h1 id="maintenance-title" className="text-[25px] font-bold leading-8 text-balance md:text-[30px] md:leading-[38px]">
            {title}
          </h1>
          {status?.message && (
            <p className="mt-3 max-w-[56ch] text-[16px] leading-[25px] text-muted-foreground">{status.message}</p>
          )}
          {end && (
            <div className="mt-6 border-l-4 border-primary py-0.5 pl-4">
              <span className="block text-muted-foreground">
                {overdue ? "Originally expected to end at" : "Expected to end at"}
              </span>
              <b className="block text-[22px] font-semibold leading-[30px]">
                {formatTime(end)}, {formatDay(end)}
              </b>
            </div>
          )}
          {status && keepsInput && (
            <p className="mt-6 rounded-[8px] border border-border-strong bg-card px-3.5 py-3 text-[14px] leading-[21px]">
              <b>Keep this tab open.</b> Anything you were entering is still here and will be available when
              maintenance ends.
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-muted-foreground">
            <span>{checked ? "Checked just now." : "This page will update automatically."}</span>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              onClick={() => void onCheck().then(() => setChecked(true))}
            >
              Check now
            </Button>
          </div>
        </div>

        {onTesting && (
          <div className="px-6 py-4 text-center">
            <Button type="button" variant="link" className="text-[12px] text-muted-foreground" onClick={onTesting}>
              Authorized testing
            </Button>
          </div>
        )}
      </div>
    </dialog>
  );
}
