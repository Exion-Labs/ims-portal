import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cn, useDebouncedValue, useIsMobileBreakpoint } from "../utils";

describe("ui utils", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("merges Tailwind classes with cn", () => {
    expect(cn("px-2 py-1", "px-4", false && "hidden")).toBe("py-1 px-4");
  });

  it("debounces value updates", () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebouncedValue(value, 200),
      { initialProps: { value: "initial" } }
    );

    expect(result.current).toBe("initial");
    rerender({ value: "updated" });
    expect(result.current).toBe("initial");

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current).toBe("updated");
  });

  it("tracks mobile media query changes", () => {
    let listener: (() => void) | null = null;
    const mql = {
      matches: true,
      addEventListener: (_event: string, cb: () => void) => {
        listener = cb;
      },
      removeEventListener: vi.fn(),
    };
    window.matchMedia = vi.fn().mockReturnValue(mql) as unknown as typeof window.matchMedia;

    const { result } = renderHook(() => useIsMobileBreakpoint(767));
    expect(result.current).toBe(true);

    mql.matches = false;
    act(() => {
      listener?.();
    });
    expect(result.current).toBe(false);
  });
});
