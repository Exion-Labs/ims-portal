import React from "react";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BackToListLink } from "@/components/back-to-list-link";
import {
  clearListStates,
  isReturningTo,
  listHref,
  markReturningTo,
  readListScroll,
  saveListQuery,
  saveListScroll,
} from "@/lib/list-return-state";
import { idFilter, oneOf, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { setTestUrl } from "@/test-utils/navigation";

vi.mock("next/navigation", async () => (await import("@/test-utils/navigation")).navigationMock);
const user = vi.hoisted(() => ({ me: { userId: "u1" } }));
vi.mock("@/lib/entitlements", () => ({ useEntitlements: () => user }));

const ID = "3f2b8c1e-0000-4000-8000-123456789abc";
const search = () => window.location.search;

function useParts(ready = true) {
  return useListUrlState({
    path: "/parts",
    sortable: ["name"],
    filters: { filter: oneOf(["all", "goods"], "all"), categoryId: idFilter },
    ready,
  });
}

beforeEach(() => {
  clearListStates();
  setTestUrl("/parts");
});

describe("useListUrlState", () => {
  it("reads the state from the address", () => {
    setTestUrl(`/parts?q=bolt&filter=goods&categoryId=${ID}&sort=name:desc&page=3&size=50`);
    const { result } = renderHook(() => useParts());
    expect(result.current).toMatchObject({
      searchQuery: "bolt",
      pageIndex: 2,
      pageSize: 50,
      sorting: [{ id: "name", desc: true }],
      filters: { filter: "goods", categoryId: ID },
    });
  });

  it("uses the defaults for invalid values", () => {
    setTestUrl("/parts?filter=nope&categoryId=abc&sort=secret:asc&page=-4&size=7");
    const { result } = renderHook(() => useParts());
    expect(result.current).toMatchObject({
      pageIndex: 0,
      pageSize: 25,
      sorting: [],
      filters: { filter: "all", categoryId: "" },
    });
  });

  it("returns to page 1 on a filter change, omits defaults and keeps other parameters", () => {
    setTestUrl("/parts?page=4&keep=1");
    const { result } = renderHook(() => useParts());
    const entries = window.history.length;
    act(() => result.current.setFilters({ filter: "goods" }));
    expect(search()).toBe("?keep=1&filter=goods");
    act(() => {
      result.current.setSearchQuery("a & b");
      result.current.setSorting([{ id: "name", desc: false }]);
    });
    expect(result.current.searchQuery).toBe("a & b");
    expect(result.current.sorting).toEqual([{ id: "name", desc: false }]);
    act(() => {
      result.current.setFilters({ filter: "all", q: "" });
      result.current.setSorting([]);
    });
    expect(search()).toBe("?keep=1");
    expect(window.history.length).toBe(entries);
  });

  it("opens the last page when the current page no longer exists", () => {
    setTestUrl("/parts?page=5");
    const { result } = renderHook(() => useParts());
    let changed = false;
    act(() => {
      changed = result.current.clampPage(60);
    });
    expect(changed).toBe(true);
    expect(result.current.pageIndex).toBe(2);
    expect(result.current.clampPage(60)).toBe(false);
  });

  it("restores the scroll position only when the user goes back", () => {
    const main = document.createElement("main");
    document.body.append(main);
    setTestUrl("/parts?q=x");
    saveListQuery("/parts", "u1", "q=x");
    saveListScroll("/parts", "u1", { table: 0, main: 120, page: 0 });

    markReturningTo("/parts");
    const back = renderHook(({ ready }) => useParts(ready), { initialProps: { ready: false } });
    expect(main.scrollTop).toBe(0);
    back.rerender({ ready: true });
    expect(main.scrollTop).toBe(120);
    expect(isReturningTo("/parts")).toBe(false);
    back.unmount();

    main.scrollTop = 0;
    renderHook(() => useParts());
    expect(main.scrollTop).toBe(0);
    expect(readListScroll("/parts", "u1", "q=x")?.main).toBe(0);
    main.remove();
  });
});

describe("BackToListLink", () => {
  const link = () => screen.getByRole("link", { name: "Back to Items" });

  it("opens the default list when nothing is stored, and the last state otherwise", () => {
    render(<BackToListLink href="/parts">Back to Items</BackToListLink>);
    expect(link()).toHaveAttribute("href", "/parts");
    act(() => saveListQuery("/parts", "u1", "q=bolt&page=2"));
    expect(link()).toHaveAttribute("href", "/parts?q=bolt&page=2");
    act(() => clearListStates());
    expect(link()).toHaveAttribute("href", "/parts");
  });

  it("does not use the state of another user", () => {
    saveListQuery("/parts", "u2", "q=private");
    expect(listHref("/parts", "u1")).toBe("/parts");
  });

  it("marks the return on a normal click but not for a new tab", () => {
    render(<BackToListLink href="/parts">Back to Items</BackToListLink>);
    link().addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link(), { ctrlKey: true });
    expect(isReturningTo("/parts")).toBe(false);
  });

  it("opens the default list when storage is unavailable", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(listHref("/parts", "u1")).toBe("/parts");
    spy.mockRestore();
  });
});

it("useLatestRequest marks earlier requests as outdated", () => {
  const { result } = renderHook(() => useLatestRequest());
  const first = result.current();
  const second = result.current();
  expect(first()).toBe(false);
  expect(second()).toBe(true);
});
