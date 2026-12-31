"use client";

import { useEffect, useSyncExternalStore } from "react";

let recordTitle: string | null = null;
const listeners = new Set<() => void>();

function publish(next: string | null) {
  recordTitle = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Called by a detail page to show its record (for example "PO-0142") in the header trail. */
export function useRecordTitle(title: string | null | undefined) {
  useEffect(() => {
    publish(title ?? null);
    return () => publish(null);
  }, [title]);
}

/** The record published by the current detail page, or null while it loads. */
export function useCurrentRecordTitle(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => recordTitle,
    () => null
  );
}
