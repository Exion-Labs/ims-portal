import { useMemo, useSyncExternalStore } from "react";
import { vi } from "vitest";

/**
 * Replaces next/navigation with one that follows the address of the test browser, as Next.js does:
 *
 *   vi.mock("next/navigation", async () => (await import("@/test-utils/navigation")).navigationMock);
 */
const listeners = new Set<() => void>();
const original = window.history.replaceState.bind(window.history);
window.history.replaceState = (...args) => {
  original(...args);
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function setTestUrl(url: string) {
  window.history.replaceState(null, "", url);
}

export const testRouter = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
export const testParams: Record<string, string> = {};

export const navigationMock = {
  useRouter: () => testRouter,
  useParams: () => testParams,
  usePathname: () => useSyncExternalStore(subscribe, () => window.location.pathname),
  useSearchParams: () => {
    const search = useSyncExternalStore(subscribe, () => window.location.search);
    return useMemo(() => new URLSearchParams(search), [search]);
  },
};
