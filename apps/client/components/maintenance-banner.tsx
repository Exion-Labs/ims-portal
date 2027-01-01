"use client";

import React, { useEffect, useState } from "react";
import { CalendarDays, CircleCheck, Clock, X } from "lucide-react";
import { Button, cn } from "@ims/ui";
import { useMaintenance } from "@/lib/maintenance";
import { formatDay, formatTime } from "@/lib/maintenance-time";

const DISMISSED_KEY = "ims.maintenance.dismissed";
const WARNING_MS = 15 * 60 * 1000;

const TONES = {
  info: "bg-[var(--brand-tint)] border-[var(--border-brand)]",
  warning: "bg-[var(--status-warning-bg)] border-[var(--border-warning)] text-[var(--status-warning-fg)]",
  done: "bg-[var(--status-success-bg)] border-[var(--border-success)] text-[var(--status-success-fg)]",
};

function Banner({
  tone,
  icon,
  children,
  onDismiss,
  action,
}: {
  tone: keyof typeof TONES;
  icon: React.ReactNode;
  children: React.ReactNode;
  onDismiss?: () => void;
  action?: React.ReactNode;
}) {
  return (
    <div role="status" className={cn("flex shrink-0 items-start gap-2.5 border-b px-3.5 py-2 text-[13px] md:items-center", TONES[tone])}>
      <span className="shrink-0" aria-hidden>
        {icon}
      </span>
      <p className="min-w-0 flex-1">{children}</p>
      {action}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="-my-1 flex size-8 shrink-0 items-center justify-center rounded-[6px] hover:bg-black/5"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

export function MaintenanceBanner() {
  const { status, clockOffset, testAccess, completed, dismissCompleted } = useMaintenance();
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    setDismissed(window.localStorage.getItem(DISMISSED_KEY));
  }, []);

  if (status?.phase === "ACTIVE") {
    return (
      <Banner tone="warning" icon={<Clock className="size-4" />}>
        <b>Maintenance is active.</b> {testAccess ? "You have test access." : "Only authorized testers can continue."}
      </Banner>
    );
  }

  if (status?.phase === "ANNOUNCED" && status.plannedStartAt && status.plannedEndAt) {
    const start = status.plannedStartAt;
    const remaining = Date.parse(start) - (Date.now() + clockOffset);
    if (remaining <= WARNING_MS) {
      return (
        <Banner tone="warning" icon={<Clock className="size-4" />}>
          <b>
            {remaining > 0
              ? `Maintenance is planned to begin at ${formatTime(start)}`
              : "Maintenance will begin shortly."}
          </b>{" "}
          Save your work now.
        </Banner>
      );
    }
    // Keyed by the times, so that the banner returns when they change.
    const key = `${start}|${status.plannedEndAt}`;
    if (dismissed === key) return null;
    return (
      <Banner
        tone="info"
        icon={<CalendarDays className="size-4 text-[var(--link)]" />}
        onDismiss={() => {
          window.localStorage.setItem(DISMISSED_KEY, key);
          setDismissed(key);
        }}
      >
        <b>Scheduled maintenance:</b> {formatDay(start)}, {formatTime(start)} to {formatTime(status.plannedEndAt)} The
        system will be unavailable during this time. {status.message}
      </Banner>
    );
  }

  if (completed) {
    return (
      <Banner
        tone="done"
        icon={<CircleCheck className="size-4" />}
        onDismiss={dismissCompleted}
        action={
          <Button type="button" variant="outline" size="sm" className="text-foreground" onClick={() => window.location.reload()}>
            Reload
          </Button>
        }
      >
        <b>Maintenance is complete.</b> Reload the page to use the latest version.
      </Banner>
    );
  }

  return null;
}
