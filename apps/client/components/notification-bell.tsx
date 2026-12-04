"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  CheckCheck,
  Info,
  Loader2,
} from "lucide-react";
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ims/ui";
import {
  NotificationFilter,
  NotificationItem,
  NotificationSeverity,
  useNotifications,
  useNotificationStream,
} from "@/lib/use-notifications";

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(iso).toLocaleDateString();
}

function SeverityIcon({ severity }: { severity: NotificationSeverity }) {
  if (severity === "CRITICAL") {
    return (
      <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--status-danger-bg,rgba(239,68,68,0.12))] text-[var(--status-danger-fg,#dc2626)]">
        <AlertOctagon className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (severity === "WARNING") {
    return (
      <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--status-warning-bg,rgba(245,158,11,0.12))] text-[var(--status-warning-fg,#d97706)]">
        <AlertTriangle className="h-3.5 w-3.5" />
      </span>
    );
  }
  return (
    <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
      <Info className="h-3.5 w-3.5" />
    </span>
  );
}

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>("all");

  const {
    items,
    unreadCount,
    pulse,
    setPulse,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
    markRead,
    markAllRead,
    isMarkingAllRead,
  } = useNotifications(filter, true);

  useNotificationStream(true, () => {
    setPulse(true);
  });

  useEffect(() => {
    if (!pulse) return;
    const timer = setTimeout(() => setPulse(false), 1200);
    return () => clearTimeout(timer);
  }, [pulse]);

  function handleItemClick(item: NotificationItem) {
    if (item.readAt === null) {
      markRead(item.id);
    }
    setOpen(false);
    if (item.actionUrl) {
      router.push(item.actionUrl);
    }
  }

  const badgeLabel = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={
            unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : "Notifications"
          }
          title="Notifications"
          className={`relative inline-flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-border bg-card text-muted-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground ${
            pulse ? "ring-2 ring-primary/60" : ""
          }`}
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span
              data-testid="notification-unread-badge"
              className="absolute -right-1.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground shadow-xs"
            >
              {badgeLabel}
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 overflow-hidden p-0 sm:w-96">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold text-foreground">
              Notifications
            </span>
            {unreadCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                {unreadCount} unread
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              disabled={isMarkingAllRead}
              onClick={() => markAllRead()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
        </div>

        {/* Filter tabs */}
        <div className="flex border-b border-border bg-muted/30 px-4 py-1.5 gap-1">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
              filter === "all"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setFilter("unread")}
            className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
              filter === "unread"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Unread
          </button>
        </div>

        {/* List */}
        <div className="max-h-96 overflow-y-auto divide-y divide-border">
          {isLoading ? (
            <div className="flex items-center justify-center py-10 text-[12px] text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading notifications…
            </div>
          ) : isError ? (
            <div className="px-4 py-8 text-center">
              <p className="text-[12px] text-muted-foreground">
                Failed to load notifications.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => void refetch()}
              >
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-[13px] font-medium text-foreground">
                {filter === "unread" ? "All caught up" : "No notifications yet"}
              </p>
              <p className="mt-1 text-[12px] text-muted-foreground">
                {filter === "unread"
                  ? "You have no unread notifications."
                  : "Low stock and reorder alerts will appear here."}
              </p>
            </div>
          ) : (
            items.map((item) => {
              const isUnread = item.readAt === null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 ${
                    isUnread ? "bg-primary/[0.04]" : ""
                  }`}
                >
                  <SeverityIcon severity={item.severity} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-[12.5px] leading-snug text-foreground ${
                          isUnread ? "font-semibold" : "font-medium"
                        }`}
                      >
                        {item.title}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">
                      {item.message}
                    </p>
                  </div>
                  {isUnread && (
                    <span
                      aria-label="Unread"
                      className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary"
                    />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Pagination footer */}
        {hasNextPage && (
          <div className="border-t border-border bg-muted/20 p-2 text-center">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isFetchingNextPage}
              onClick={() => void fetchNextPage()}
              className="w-full text-[12px]"
            >
              {isFetchingNextPage ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Loading…
                </>
              ) : (
                "View more"
              )}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
