"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import type { SortingState } from "@tanstack/react-table";
import { useEntitlements } from "@/lib/entitlements";
import {
  isReturningTo,
  markReturningTo,
  readListScroll,
  saveListQuery,
  saveListScroll,
} from "@/lib/list-return-state";

const PAGE_SIZES = [25, 50, 100];
const DEFAULT_PAGE_SIZE = 25;

export interface UrlFilter {
  defaultValue: string;
  accepts: (value: string) => boolean;
}

/** A filter with a fixed list of values. An unknown value in the address falls back to the default. */
export function oneOf(values: readonly string[], defaultValue = ""): UrlFilter {
  return { defaultValue, accepts: (value) => values.includes(value) };
}

export const idFilter: UrlFilter = {
  defaultValue: "",
  accepts: (value) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value),
};

export function dateFilter(defaultValue: string): UrlFilter {
  return {
    defaultValue,
    accepts: (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)),
  };
}

/** Changes query parameters in place. An empty value removes the parameter; all others are kept. */
export function replaceUrlParams(patch: Record<string, string | null>) {
  const params = new URLSearchParams(window.location.search);
  for (const [name, value] of Object.entries(patch)) {
    if (value) params.set(name, value);
    else params.delete(name);
  }
  const query = params.toString();
  const url = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
  // Next.js updates useSearchParams only if its own history state is not passed back to it.
  window.history.replaceState(null, "", url);
}

function readScroll() {
  return {
    table: document.querySelector('main [data-slot="table-container"]')?.scrollTop ?? 0,
    main: document.querySelector("main")?.scrollTop ?? 0,
    page: window.scrollY,
  };
}

/**
 * Keeps the search, filters, sorting and page of a list in the address, which is the only source of this state.
 * Changing anything except the page returns to the first page.
 *
 * `path` identifies the list for back links, `sortable` lists the column ids that the backend can sort by, and
 * `ready` is true when the rows are displayed, so that the scroll position can be restored.
 */
export function useListUrlState<K extends string>({
  path,
  sortable = [],
  filters: definitions,
  ready,
}: {
  path: string;
  sortable?: readonly string[];
  filters: Record<K, UrlFilter>;
  ready: boolean;
}) {
  const searchParams = useSearchParams();
  const { me } = useEntitlements();
  const userId = me?.userId;
  const query = searchParams.toString();
  const definitionsRef = useRef(definitions);
  definitionsRef.current = definitions;

  const searchQuery = searchParams.get("q") ?? "";
  const pageNumber = Number(searchParams.get("page"));
  const pageIndex = Number.isSafeInteger(pageNumber) && pageNumber > 1 ? pageNumber - 1 : 0;
  const requestedSize = Number(searchParams.get("size"));
  const pageSize = PAGE_SIZES.includes(requestedSize) ? requestedSize : DEFAULT_PAGE_SIZE;

  const sortParam = searchParams.get("sort") ?? "";
  const [sortColumn = "", sortDirection = ""] = sortParam.split(":");
  const sortValid = sortable.includes(sortColumn) && (sortDirection === "asc" || sortDirection === "desc");
  const sorting = useMemo<SortingState>(
    () => (sortValid ? [{ id: sortColumn, desc: sortDirection === "desc" }] : []),
    [sortValid, sortColumn, sortDirection]
  );

  const filters = {} as Record<K, string>;
  for (const name of Object.keys(definitions) as K[]) {
    const value = searchParams.get(name);
    filters[name] = value !== null && definitions[name].accepts(value) ? value : definitions[name].defaultValue;
  }

  const setSearchQuery = useCallback((value: string) => replaceUrlParams({ q: value, page: null }), []);

  const setPageIndex = useCallback(
    (index: number) => replaceUrlParams({ page: index > 0 ? String(index + 1) : null }),
    []
  );

  const setPageSize = useCallback(
    (size: number) => replaceUrlParams({ size: size === DEFAULT_PAGE_SIZE ? null : String(size), page: null }),
    []
  );

  const setSorting = useCallback(
    (next: SortingState) =>
      replaceUrlParams({ sort: next[0] ? `${next[0].id}:${next[0].desc ? "desc" : "asc"}` : null, page: null }),
    []
  );

  const setFilters = useCallback((patch: Partial<Record<K | "q", string>>) => {
    const params: Record<string, string | null> = { page: null };
    for (const [name, value] of Object.entries(patch) as [K | "q", string][]) {
      const isDefault = name !== "q" && definitionsRef.current[name as K].defaultValue === value;
      params[name] = isDefault ? null : value;
    }
    replaceUrlParams(params);
  }, []);

  /** Opens the last page if records were removed and the current page no longer exists. */
  const clampPage = useCallback(
    (totalCount: number) => {
      const lastIndex = Math.max(0, Math.ceil(totalCount / pageSize) - 1);
      if (pageIndex <= lastIndex) return false;
      setPageIndex(lastIndex);
      return true;
    },
    [pageIndex, pageSize, setPageIndex]
  );

  const firstSave = useRef(true);
  useEffect(() => {
    saveListQuery(path, userId, query, firstSave.current && !isReturningTo(path));
    firstSave.current = false;
  }, [path, userId, query]);

  const scrollRestored = useRef(false);
  useEffect(() => {
    if (!ready || scrollRestored.current) return;
    scrollRestored.current = true;
    if (!isReturningTo(path)) return;
    markReturningTo(null);
    const saved = readListScroll(path, userId, query);
    if (!saved) return;
    const table = document.querySelector('main [data-slot="table-container"]');
    const main = document.querySelector("main");
    if (table) table.scrollTop = saved.table;
    if (main) main.scrollTop = saved.main;
    if (saved.page > 0) window.scrollTo({ top: saved.page });
  }, [ready, path, userId, query]);

  useEffect(() => {
    let frame = 0;
    function onScroll() {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        // The next page can scroll before this list is removed.
        if (scrollRestored.current && window.location.pathname === path) {
          saveListScroll(path, userId, readScroll());
        }
      });
    }
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.cancelAnimationFrame(frame);
    };
  }, [path, userId]);

  return {
    searchQuery,
    pageIndex,
    pageSize,
    sorting,
    filters,
    setSearchQuery,
    setPageIndex,
    setPageSize,
    setSorting,
    setFilters,
    clampPage,
  };
}

/** Marks each new request, so that a slow response to an earlier filter does not replace a later one. */
export function useLatestRequest() {
  const latest = useRef(0);
  return useCallback(() => {
    const request = ++latest.current;
    return () => request === latest.current;
  }, []);
}
