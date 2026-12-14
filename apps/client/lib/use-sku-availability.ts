"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiFetch,
  IpnAvailabilityView,
  SupplierSkuAvailabilityView,
} from "@ims/api-client";
import { INTERNAL_SKU_REGEX } from "@ims/ui";

export type SkuCheckStatus = "idle" | "invalid_format" | "checking" | "available" | "taken";

export interface SkuAvailabilityResult {
  status: SkuCheckStatus;
  isChecking: boolean;
  isAvailable: boolean;
  isTaken: boolean;
  conflictMessage: string | null;
  hintText: string | undefined;
}

const DEBOUNCE_MS = 350;

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/**
 * Checks internal catalog SKU (`parts.ipn`) availability with 350 ms debounce,
 * format gating (`^[A-Z]{1,3}-\d{3}$`), request cancellation, and short client caching.
 */
export function usePartIpnAvailability({
  ipn,
  revision = "A",
  excludeId,
  initialIpn,
  enabled = true,
}: {
  ipn: string;
  revision?: string;
  excludeId?: string;
  initialIpn?: string;
  enabled?: boolean;
}): SkuAvailabilityResult {
  const normalizedIpn = ipn.trim().toUpperCase();
  const normalizedInitial = (initialIpn ?? "").trim().toUpperCase();
  const normalizedRevision = (revision || "A").trim().toUpperCase();

  const isUnchanged = Boolean(normalizedInitial) && normalizedIpn === normalizedInitial;
  const isValidFormat = INTERNAL_SKU_REGEX.test(normalizedIpn);
  const shouldCheck = enabled && normalizedIpn.length > 0 && !isUnchanged && isValidFormat;

  const debouncedIpn = useDebouncedValue(shouldCheck ? normalizedIpn : "", DEBOUNCE_MS);
  const queryReady = shouldCheck && debouncedIpn === normalizedIpn;

  const query = useQuery({
    queryKey: ["sku-availability", "part", debouncedIpn, normalizedRevision, excludeId ?? ""],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        ipn: debouncedIpn,
        revision: normalizedRevision,
      });
      if (excludeId) {
        params.set("excludeId", excludeId);
      }
      return apiFetch<IpnAvailabilityView>(`/api/v1/parts/check-ipn?${params.toString()}`, {
        signal,
      });
    },
    enabled: queryReady,
    staleTime: 10_000,
    retry: false,
  });

  if (!enabled || normalizedIpn.length === 0 || isUnchanged) {
    return {
      status: "idle",
      isChecking: false,
      isAvailable: false,
      isTaken: false,
      conflictMessage: null,
      hintText: undefined,
    };
  }

  if (!isValidFormat) {
    return {
      status: "invalid_format",
      isChecking: false,
      isAvailable: false,
      isTaken: false,
      conflictMessage: null,
      hintText: "Format: 1–3 letters, hyphen, 3 digits (e.g. A-001, EL-001)",
    };
  }

  if (!queryReady || query.isFetching) {
    return {
      status: "checking",
      isChecking: true,
      isAvailable: false,
      isTaken: false,
      conflictMessage: null,
      hintText: "Checking availability…",
    };
  }

  if (query.data && !query.data.available) {
    const owner = query.data.existingName
      ? ` by ${query.data.existingName}`
      : "";
    return {
      status: "taken",
      isChecking: false,
      isAvailable: false,
      isTaken: true,
      conflictMessage: `SKU "${query.data.existingIpn ?? normalizedIpn}" is already used${owner}`,
      hintText: undefined,
    };
  }

  if (query.data?.available) {
    return {
      status: "available",
      isChecking: false,
      isAvailable: true,
      isTaken: false,
      conflictMessage: null,
      hintText: "SKU is available",
    };
  }

  return {
    status: "idle",
    isChecking: false,
    isAvailable: false,
    isTaken: false,
    conflictMessage: null,
    hintText: undefined,
  };
}

/**
 * Checks supplier/vendor SKU availability for a given supplier with 350 ms debounce.
 */
export function useSupplierSkuAvailability({
  supplierId,
  sku,
  enabled = true,
}: {
  supplierId: string;
  sku: string;
  enabled?: boolean;
}): SkuAvailabilityResult {
  const normalizedSupplierId = supplierId.trim();
  const normalizedSku = sku.trim().toUpperCase();
  const shouldCheck = enabled && normalizedSupplierId.length > 0 && normalizedSku.length > 0;

  const debouncedSku = useDebouncedValue(shouldCheck ? normalizedSku : "", DEBOUNCE_MS);
  const queryReady = shouldCheck && debouncedSku === normalizedSku;

  const query = useQuery({
    queryKey: ["sku-availability", "supplier", normalizedSupplierId, debouncedSku],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ sku: debouncedSku });
      return apiFetch<SupplierSkuAvailabilityView>(
        `/api/v1/companies/${normalizedSupplierId}/supplier-parts/check-sku?${params.toString()}`,
        { signal }
      );
    },
    enabled: queryReady,
    staleTime: 10_000,
    retry: false,
  });

  if (!shouldCheck) {
    return {
      status: "idle",
      isChecking: false,
      isAvailable: false,
      isTaken: false,
      conflictMessage: null,
      hintText: undefined,
    };
  }

  if (!queryReady || query.isFetching) {
    return {
      status: "checking",
      isChecking: true,
      isAvailable: false,
      isTaken: false,
      conflictMessage: null,
      hintText: "Checking availability…",
    };
  }

  if (query.data && !query.data.available) {
    const linkedPart = query.data.existingPartIpn
      ? ` (${query.data.existingPartIpn}${query.data.existingPartName ? ` — ${query.data.existingPartName}` : ""})`
      : "";
    return {
      status: "taken",
      isChecking: false,
      isAvailable: false,
      isTaken: true,
      conflictMessage: `Vendor SKU "${query.data.existingSku ?? normalizedSku}" is already linked${linkedPart}`,
      hintText: undefined,
    };
  }

  if (query.data?.available) {
    return {
      status: "available",
      isChecking: false,
      isAvailable: true,
      isTaken: false,
      conflictMessage: null,
      hintText: "Vendor SKU is available",
    };
  }

  return {
    status: "idle",
    isChecking: false,
    isAvailable: false,
    isTaken: false,
    conflictMessage: null,
    hintText: undefined,
  };
}
