"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { apiFetch } from "@ims/api-client";
import { toast } from "@ims/ui";

export type NotificationSeverity = "INFO" | "WARNING" | "CRITICAL";

export interface NotificationItem {
  id: string;
  type: string;
  severity: NotificationSeverity;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPage {
  items: NotificationItem[];
  nextCursor: string | null;
  hasMore: boolean;
  unreadCount: number;
}

export type NotificationFilter = "all" | "unread";

const PAGE_SIZE = 10;
const HIDDEN_PAUSE_MS = 2 * 60 * 1000;
const BASE_RECONNECT_MS = 2_000;
const MAX_RECONNECT_MS = 30_000;

function queryKeyFor(filter: NotificationFilter) {
  return ["notifications", filter] as const;
}

function hasNotificationId(
  data: InfiniteData<NotificationPage> | undefined,
  id: string
): boolean {
  if (!data) return false;
  return data.pages.some((page) => page.items.some((item) => item.id === id));
}

function prependNotificationToCache(
  data: InfiniteData<NotificationPage> | undefined,
  item: NotificationItem
): InfiniteData<NotificationPage> | undefined {
  if (!data || data.pages.length === 0) return data;
  if (hasNotificationId(data, item.id)) return data;

  const isUnread = item.readAt === null;
  const nextPages = data.pages.map((page, index) => {
    const nextUnreadCount = isUnread ? page.unreadCount + 1 : page.unreadCount;
    if (index === 0) {
      return {
        ...page,
        items: [item, ...page.items],
        unreadCount: nextUnreadCount,
      };
    }
    return {
      ...page,
      unreadCount: nextUnreadCount,
    };
  });

  return {
    ...data,
    pages: nextPages,
  };
}

function markOneReadInCache(
  data: InfiniteData<NotificationPage> | undefined,
  id: string,
  filter: NotificationFilter,
  readAtIso: string
): InfiniteData<NotificationPage> | undefined {
  if (!data) return data;

  let wasUnread = false;
  for (const page of data.pages) {
    const match = page.items.find((item) => item.id === id);
    if (match && match.readAt === null) {
      wasUnread = true;
      break;
    }
  }
  if (!wasUnread) return data;

  const nextPages = data.pages.map((page) => ({
    ...page,
    unreadCount: Math.max(0, page.unreadCount - 1),
    items:
      filter === "unread"
        ? page.items.filter((item) => item.id !== id)
        : page.items.map((item) =>
            item.id === id ? { ...item, readAt: readAtIso } : item
          ),
  }));

  return {
    ...data,
    pages: nextPages,
  };
}

function markAllReadInCache(
  data: InfiniteData<NotificationPage> | undefined,
  filter: NotificationFilter,
  readAtIso: string
): InfiniteData<NotificationPage> | undefined {
  if (!data) return data;

  const nextPages = data.pages.map((page) => ({
    ...page,
    unreadCount: 0,
    items:
      filter === "unread"
        ? []
        : page.items.map((item) =>
            item.readAt === null ? { ...item, readAt: readAtIso } : item
          ),
  }));

  return {
    ...data,
    pages: nextPages,
  };
}

export function useNotifications(filter: NotificationFilter, enabled = true) {
  const queryClient = useQueryClient();
  const [pulse, setPulse] = useState(false);

  const query = useInfiniteQuery<
    NotificationPage,
    Error,
    InfiniteData<NotificationPage>,
    readonly ["notifications", NotificationFilter],
    string | undefined
  >({
    queryKey: queryKeyFor(filter),
    enabled,
    initialPageParam: undefined,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({
        unreadOnly: filter === "unread" ? "true" : "false",
        limit: String(PAGE_SIZE),
      });
      if (pageParam) {
        params.set("cursor", pageParam);
      }
      return apiFetch<NotificationPage>(`/api/v1/notifications?${params.toString()}`);
    },
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextCursor ? lastPage.nextCursor : undefined,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/v1/notifications/${id}/read`, { method: "PATCH" }),
    onMutate: async (id) => {
      const readAtIso = new Date().toISOString();
      await queryClient.cancelQueries({ queryKey: ["notifications"] });
      const prevAll = queryClient.getQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("all")
      );
      const prevUnread = queryClient.getQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("unread")
      );
      queryClient.setQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("all"),
        (old) => markOneReadInCache(old, id, "all", readAtIso)
      );
      queryClient.setQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("unread"),
        (old) => markOneReadInCache(old, id, "unread", readAtIso)
      );
      return { prevAll, prevUnread };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prevAll) {
        queryClient.setQueryData(queryKeyFor("all"), ctx.prevAll);
      }
      if (ctx?.prevUnread) {
        queryClient.setQueryData(queryKeyFor("unread"), ctx.prevUnread);
      }
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ markedCount: number }>("/api/v1/notifications/read-all", {
        method: "POST",
      }),
    onMutate: async () => {
      const readAtIso = new Date().toISOString();
      await queryClient.cancelQueries({ queryKey: ["notifications"] });
      const prevAll = queryClient.getQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("all")
      );
      const prevUnread = queryClient.getQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("unread")
      );
      queryClient.setQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("all"),
        (old) => markAllReadInCache(old, "all", readAtIso)
      );
      queryClient.setQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("unread"),
        (old) => markAllReadInCache(old, "unread", readAtIso)
      );
      return { prevAll, prevUnread };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prevAll) {
        queryClient.setQueryData(queryKeyFor("all"), ctx.prevAll);
      }
      if (ctx?.prevUnread) {
        queryClient.setQueryData(queryKeyFor("unread"), ctx.prevUnread);
      }
    },
  });

  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const unreadCount = query.data?.pages[0]?.unreadCount ?? 0;

  return {
    items,
    unreadCount,
    pulse,
    setPulse,
    isLoading: query.isLoading,
    isError: query.isError,
    hasNextPage: Boolean(query.hasNextPage),
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
    refetch: query.refetch,
    markRead: markReadMutation.mutate,
    markAllRead: markAllReadMutation.mutate,
    isMarkingAllRead: markAllReadMutation.isPending,
  };
}

/**
 * Maintains a single SSE stream per open tab, automatically pausing when hidden > 2 min
 * and reconnecting with exponential backoff + catch-up sync.
 */
export function useNotificationStream(
  enabled: boolean,
  onLiveNotification?: () => void
) {
  const queryClient = useQueryClient();
  const seenToastIdsRef = useRef<Set<string>>(new Set());
  const onLiveRef = useRef(onLiveNotification);
  onLiveRef.current = onLiveNotification;

  const handleIncoming = useCallback(
    (item: NotificationItem) => {
      const allData = queryClient.getQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("all")
      );
      const unreadData = queryClient.getQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("unread")
      );
      const alreadyInCache =
        hasNotificationId(allData, item.id) ||
        hasNotificationId(unreadData, item.id);

      queryClient.setQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("all"),
        (old) => prependNotificationToCache(old, item)
      );
      queryClient.setQueryData<InfiniteData<NotificationPage>>(
        queryKeyFor("unread"),
        (old) => prependNotificationToCache(old, item)
      );

      if (!alreadyInCache && !seenToastIdsRef.current.has(item.id)) {
        seenToastIdsRef.current.add(item.id);
        if (seenToastIdsRef.current.size > 100) {
          const oldest = seenToastIdsRef.current.values().next().value;
          if (oldest) seenToastIdsRef.current.delete(oldest);
        }
        onLiveRef.current?.();
        if (item.severity === "CRITICAL") {
          toast.error(item.title, { description: item.message });
        } else if (item.severity === "WARNING") {
          toast.warning(item.title, { description: item.message });
        } else {
          toast.info(item.title, { description: item.message });
        }
      }
    },
    [queryClient]
  );

  useEffect(() => {
    if (!enabled || typeof window === "undefined" || typeof EventSource === "undefined") {
      return;
    }

    let disposed = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let hiddenPauseTimer: ReturnType<typeof setTimeout> | null = null;
    let backoffMs = BASE_RECONNECT_MS;
    let hasConnectedOnce = false;

    const clearTimers = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (hiddenPauseTimer) {
        clearTimeout(hiddenPauseTimer);
        hiddenPauseTimer = null;
      }
    };

    const closeStream = () => {
      if (es) {
        es.close();
        es = null;
      }
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer) return;
      if (document.visibilityState === "hidden") return;
      const delay = backoffMs;
      backoffMs = Math.min(MAX_RECONNECT_MS, backoffMs * 2);
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void connect();
      }, delay);
    };

    async function connect() {
      if (disposed || es) return;
      try {
        const { ticket } = await apiFetch<{ ticket: string }>(
          "/api/v1/notifications/stream-ticket",
          { method: "POST" }
        );
        if (disposed) return;

        const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8080";
        const stream = new EventSource(
          `${baseUrl}/api/v1/notifications/stream?ticket=${encodeURIComponent(ticket)}`
        );
        es = stream;

        stream.addEventListener("connected", () => {
          backoffMs = BASE_RECONNECT_MS;
          if (hasConnectedOnce) {
            // Catch up any notifications created during the reconnect gap
            void queryClient.invalidateQueries({ queryKey: ["notifications"] });
          }
          hasConnectedOnce = true;
        });

        stream.addEventListener("notification", (event) => {
          try {
            const payload = JSON.parse((event as MessageEvent).data) as NotificationItem;
            handleIncoming(payload);
          } catch {
            // Ignore malformed payloads
          }
        });

        stream.onerror = () => {
          stream.close();
          if (es === stream) {
            es = null;
          }
          scheduleReconnect();
        };
      } catch {
        scheduleReconnect();
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (!hiddenPauseTimer) {
          hiddenPauseTimer = setTimeout(() => {
            hiddenPauseTimer = null;
            closeStream();
          }, HIDDEN_PAUSE_MS);
        }
      } else {
        if (hiddenPauseTimer) {
          clearTimeout(hiddenPauseTimer);
          hiddenPauseTimer = null;
        }
        if (!es) {
          backoffMs = BASE_RECONNECT_MS;
          void connect();
        }
        void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    void connect();

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearTimers();
      closeStream();
    };
  }, [enabled, handleIncoming, queryClient]);
}
