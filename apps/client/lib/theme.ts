"use client";

import { useSyncExternalStore } from "react";
import {
  COLOR_MODE_STORAGE_KEY,
  DEFAULT_COLOR_MODE,
  DEFAULT_THEME,
  THEME_STORAGE_KEY,
  THEMES,
  type ColorMode,
  type ThemeId,
} from "./constants/themes";

interface ThemeState {
  theme: ThemeId;
  colorMode: ColorMode;
  /** The mode on screen, after "system" is resolved. */
  resolvedMode: "light" | "dark";
}

const SERVER_STATE: ThemeState = {
  theme: DEFAULT_THEME,
  colorMode: DEFAULT_COLOR_MODE,
  resolvedMode: "light",
};

let state: ThemeState | null = null;
const listeners = new Set<() => void>();

function systemDarkQuery(): MediaQueryList | null {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;
}

function buildState(theme: ThemeId, colorMode: ColorMode): ThemeState {
  const dark =
    colorMode === "dark" || (colorMode === "system" && Boolean(systemDarkQuery()?.matches));
  return { theme, colorMode, resolvedMode: dark ? "dark" : "light" };
}

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readState(): ThemeState {
  const theme = readStored(THEME_STORAGE_KEY);
  const mode = readStored(COLOR_MODE_STORAGE_KEY);
  return buildState(
    THEMES.find((t) => t.id === theme)?.id ?? DEFAULT_THEME,
    mode === "light" || mode === "dark" || mode === "system" ? mode : DEFAULT_COLOR_MODE
  );
}

function getState(): ThemeState {
  state ??= readState();
  return state;
}

function commit(next: ThemeState) {
  state = next;
  const root = document.documentElement;
  root.setAttribute("data-theme", next.theme);
  root.classList.toggle("dark", next.resolvedMode === "dark");
  listeners.forEach((listener) => listener());
}

function save(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // The choice still applies to this page when storage is unavailable.
  }
}

export function setTheme(theme: ThemeId) {
  save(THEME_STORAGE_KEY, theme);
  commit(buildState(theme, getState().colorMode));
}

export function setColorMode(colorMode: ColorMode) {
  save(COLOR_MODE_STORAGE_KEY, colorMode);
  commit(buildState(getState().theme, colorMode));
}

export function toggleColorMode() {
  setColorMode(getState().resolvedMode === "dark" ? "light" : "dark");
}

function handleStorage(event: StorageEvent) {
  // A null key means that storage was cleared.
  if (
    event.key === null ||
    event.key === THEME_STORAGE_KEY ||
    event.key === COLOR_MODE_STORAGE_KEY
  ) {
    commit(readState());
  }
}

function handleSystemChange() {
  const { theme, colorMode } = getState();
  if (colorMode === "system") commit(buildState(theme, colorMode));
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    window.addEventListener("storage", handleStorage);
    systemDarkQuery()?.addEventListener("change", handleSystemChange);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener("storage", handleStorage);
      systemDarkQuery()?.removeEventListener("change", handleSystemChange);
    }
  };
}

/** The saved theme and mode for this browser. Changes sync across open tabs. */
export function useTheme(): ThemeState {
  return useSyncExternalStore(subscribe, getState, () => SERVER_STATE);
}
