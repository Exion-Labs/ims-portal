"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { apiFetch, MeResponse, refreshSession } from "@ims/api-client";
import { NotInPlan } from "@ims/ui";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

export function AppQueryProvider({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

const EntitlementContext = createContext<{
  me: MeResponse | null;
  isLoading: boolean;
  refetch: () => void;
}>({
  me: null,
  isLoading: true,
  refetch: () => {},
});

const SESSION_KEEPALIVE_MS = 20 * 60 * 1000;

export function EntitlementProvider({ children }: { children: React.ReactNode }) {
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiFetch<MeResponse>("/api/v1/me"),
  });

  const lastKeepaliveRef = useRef<number>(Date.now());
  const isFetchingRef = useRef(isFetching);
  isFetchingRef.current = isFetching;

  useEffect(() => {
    if (!data) return;

    const triggerKeepalive = () => {
      if (document.visibilityState !== "visible" || isFetchingRef.current) return;
      const now = Date.now();
      if (now - lastKeepaliveRef.current >= SESSION_KEEPALIVE_MS) {
        lastKeepaliveRef.current = now;
        void refreshSession();
      }
    };

    const intervalId = window.setInterval(triggerKeepalive, SESSION_KEEPALIVE_MS);
    document.addEventListener("visibilitychange", triggerKeepalive);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", triggerKeepalive);
    };
  }, [data]);

  return (
    <EntitlementContext.Provider value={{ me: data ?? null, isLoading, refetch }}>
      {children}
    </EntitlementContext.Provider>
  );
}

export function useEntitlements() {
  const ctx = useContext(EntitlementContext);
  const enabledFeatures = useMemo(
    () => new Set(ctx.me?.enabledFeatures ?? []),
    [ctx.me?.enabledFeatures]
  );
  const permissions = useMemo(
    () => new Set(ctx.me?.permissions ?? []),
    [ctx.me?.permissions]
  );

  const hasFeature = useCallback(
    (featureKey: string) => enabledFeatures.has(featureKey),
    [enabledFeatures]
  );
  const hasPermission = useCallback(
    (perm: string) => permissions.has(perm),
    [permissions]
  );

  return {
    ...ctx,
    hasFeature,
    hasPermission,
  };
}

export function FeatureGate({
  feature,
  fallback = "hide",
  children,
}: {
  feature: string;
  fallback?: "hide" | "not-in-plan";
  children: React.ReactNode;
}) {
  const { me, isLoading, hasFeature } = useEntitlements();
  if (isLoading) return null;
  if (!hasFeature(feature)) {
    if (fallback === "not-in-plan") {
      return <NotInPlan featureKey={feature} planName={me?.planName} />;
    }
    return null;
  }
  return <>{children}</>;
}
