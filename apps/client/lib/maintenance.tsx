"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { MAINTENANCE_EVENT } from "@ims/api-client";
import { MaintenancePage } from "@/components/maintenance-page";

export type MaintenancePhase = "NONE" | "ANNOUNCED" | "ACTIVE";

export interface SystemStatus {
  phase: MaintenancePhase;
  message: string | null;
  plannedStartAt: string | null;
  plannedEndAt: string | null;
  serverTime: string;
}

const STATUS_KEY = "ims.maintenance.status";
const TESTING_KEY = "ims.maintenance.testing";
const NORMAL_POLL_MS = 60_000;
const ACTIVE_POLL_MS = 15_000;
const AUTH_ROUTES = ["/login", "/register", "/accept-invite", "/forgot-password", "/reset-password"];

interface MaintenanceContextValue {
  status: SystemStatus | null;
  /** Milliseconds to add to the local clock to obtain server time. */
  clockOffset: number;
  /** True while maintenance is active and this user belongs to the test tenant. */
  testAccess: boolean;
  completed: boolean;
  dismissCompleted: () => void;
}

const MaintenanceContext = createContext<MaintenanceContextValue>({
  status: null,
  clockOffset: 0,
  testAccess: false,
  completed: false,
  dismissCompleted: () => {},
});

export const useMaintenance = () => useContext(MaintenanceContext);

function readStored(): SystemStatus | null {
  try {
    const raw = window.localStorage.getItem(STATUS_KEY);
    return raw ? (JSON.parse(raw) as SystemStatus) : null;
  } catch {
    return null;
  }
}

export function MaintenanceProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [unreachable, setUnreachable] = useState(false);
  const [testAccess, setTestAccess] = useState(false);
  const [testing, setTesting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const failures = useRef(0);
  const phaseRef = useRef<MaintenancePhase | null>(null);
  const queryClient = useQueryClient();
  const answeredRef = useRef(false);
  // A page that loaded while locked has rejected requests behind it and no input to lose.
  const loadedLockedRef = useRef(false);
  const testAccessRef = useRef(false);
  testAccessRef.current = testAccess;

  const check = useCallback(async () => {
    try {
      const res = await fetch("/api/system/status", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as SystemStatus;
      if (!next?.phase) throw new Error("Unexpected status response");
      failures.current = 0;
      setUnreachable(false);
      if (!answeredRef.current && next.phase === "ACTIVE") loadedLockedRef.current = true;
      answeredRef.current = true;
      if (phaseRef.current === "ACTIVE" && next.phase !== "ACTIVE") {
        if (loadedLockedRef.current && !testAccessRef.current) {
          window.localStorage.setItem(STATUS_KEY, JSON.stringify(next));
          window.sessionStorage.removeItem(TESTING_KEY);
          window.location.reload();
          return;
        }
        // Screens that stayed open refetch whatever failed while locked, without losing form input.
        void queryClient.invalidateQueries();
        setCompleted(true);
        setTesting(false);
        window.sessionStorage.removeItem(TESTING_KEY);
      }
      if (next.phase === "ACTIVE") setCompleted(false);
      phaseRef.current = next.phase;
      window.localStorage.setItem(STATUS_KEY, JSON.stringify(next));
      setClockOffset(Date.parse(next.serverTime) - Date.now());
      setStatus(next);
    } catch {
      if (!answeredRef.current && phaseRef.current === "ACTIVE") loadedLockedRef.current = true;
      failures.current += 1;
      // Without any earlier status, a repeated failure means the system cannot be used at all.
      if (failures.current >= 2 && phaseRef.current === null) setUnreachable(true);
    }
  }, [queryClient]);

  useEffect(() => {
    // Read after mounting so that server and client render the same first frame.
    const stored = readStored();
    if (stored) {
      phaseRef.current = stored.phase;
      setStatus(stored);
    }
    setTesting(window.sessionStorage.getItem(TESTING_KEY) === "true");
    void check();
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    window.addEventListener(MAINTENANCE_EVENT, onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(MAINTENANCE_EVENT, onFocus);
    };
  }, [check]);

  const active = status?.phase === "ACTIVE";

  useEffect(() => {
    const id = window.setInterval(
      () => void check(),
      active || unreachable ? ACTIVE_POLL_MS : NORMAL_POLL_MS
    );
    return () => window.clearInterval(id);
  }, [active, unreachable, check]);

  const onAuthRoute = AUTH_ROUTES.some((route) => pathname.startsWith(route));

  // Only the test tenant can read its profile during maintenance.
  useEffect(() => {
    if (!active || onAuthRoute) {
      setTestAccess(false);
      return;
    }
    let ignore = false;
    fetch("/api/v1/me", { cache: "no-store" })
      .then((res) => {
        if (!ignore) setTestAccess(res.ok);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [active, onAuthRoute, pathname]);

  const startTesting = useCallback(() => {
    window.sessionStorage.setItem(TESTING_KEY, "true");
    setTesting(true);
    router.push("/login");
  }, [router]);

  const signingInToTest = testing && pathname.startsWith("/login");
  const locked = active && !testAccess && !signingInToTest;

  return (
    <MaintenanceContext.Provider
      value={{
        status,
        clockOffset,
        testAccess,
        completed,
        dismissCompleted: () => setCompleted(false),
      }}
    >
      {children}
      {(locked || unreachable) && (
        <MaintenancePage
          status={locked ? status : null}
          clockOffset={clockOffset}
          keepsInput={!onAuthRoute}
          onCheck={check}
          onTesting={locked ? startTesting : undefined}
        />
      )}
    </MaintenanceContext.Provider>
  );
}
