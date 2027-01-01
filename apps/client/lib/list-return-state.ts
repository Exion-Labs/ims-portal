/**
 * Remembers the last query string and scroll position of each list, so that a back link can reopen it.
 * Entries are kept per browser tab and per user, because a search can contain customer names.
 */
const PREFIX = "ims.list.";

export interface ListScroll {
  table: number;
  main: number;
  page: number;
}

interface ListEntry {
  query: string;
  scroll: ListScroll;
}

const NO_SCROLL: ListScroll = { table: 0, main: 0, page: 0 };

const listeners = new Set<() => void>();
let returningTo: string | null = null;

function storageKey(path: string, userId: string | undefined) {
  return `${PREFIX}${userId ?? "unknown"}.${path}`;
}

function readEntry(path: string, userId: string | undefined): ListEntry | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(path, userId));
    return raw ? (JSON.parse(raw) as ListEntry) : null;
  } catch {
    return null;
  }
}

function writeEntry(path: string, userId: string | undefined, entry: ListEntry) {
  try {
    window.sessionStorage.setItem(storageKey(path, userId), JSON.stringify(entry));
  } catch {
    // Storage is unavailable or full. The back link then opens the default list.
  }
}

/** Stores the query of a list. The scroll position is kept only while the query stays the same. */
export function saveListQuery(path: string, userId: string | undefined, query: string, resetScroll = false) {
  const previous = readEntry(path, userId);
  const keepScroll = !resetScroll && previous?.query === query;
  writeEntry(path, userId, { query, scroll: keepScroll ? previous.scroll : NO_SCROLL });
  listeners.forEach((listener) => listener());
}

export function saveListScroll(path: string, userId: string | undefined, scroll: ListScroll) {
  const previous = readEntry(path, userId);
  if (previous) writeEntry(path, userId, { ...previous, scroll });
}

export function readListScroll(path: string, userId: string | undefined, query: string): ListScroll | null {
  const entry = readEntry(path, userId);
  return entry && entry.query === query ? entry.scroll : null;
}

/** The address of a list with its last filters, or the plain list if none are stored. */
export function listHref(path: string, userId: string | undefined): string {
  const query = readEntry(path, userId)?.query;
  return query ? `${path}?${query}` : path;
}

export function subscribeToLists(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Records that the user is going back to this path, so that its scroll position is restored. */
export function markReturningTo(path: string | null) {
  returningTo = path;
}

export function isReturningTo(path: string): boolean {
  return returningTo === path;
}

export function clearListStates() {
  returningTo = null;
  try {
    for (const key of Object.keys(window.sessionStorage)) {
      if (key.startsWith(PREFIX)) window.sessionStorage.removeItem(key);
    }
  } catch {
    // Nothing was stored if storage is unavailable.
  }
  listeners.forEach((listener) => listener());
}
