import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import AppearanceSettingsPage from "@/app/(app)/settings/appearance/page";
import {
  COLOR_MODE_STORAGE_KEY,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
  THEMES,
} from "@/lib/constants/themes";
import { setColorMode, setTheme, toggleColorMode } from "@/lib/theme";

const root = document.documentElement;

describe("theme selection", () => {
  beforeEach(() => {
    act(() => {
      setTheme("forklift");
      setColorMode("light");
    });
    window.localStorage.clear();
  });

  it("applies and saves a theme chosen on the Appearance page", () => {
    render(<AppearanceSettingsPage />);
    expect(screen.getAllByRole("radio")).toHaveLength(THEMES.length + 3);
    expect(screen.getByRole("radio", { name: "Forklift Yellow" })).toBeChecked();

    fireEvent.click(screen.getByRole("radio", { name: "Harbor Teal" }));
    expect(root).toHaveAttribute("data-theme", "harbor");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("harbor");
    expect(screen.getByRole("radio", { name: "Harbor Teal" })).toBeChecked();
  });

  it("applies and saves dark mode without changing the theme", () => {
    setTheme("navy");
    render(<AppearanceSettingsPage />);
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(root).toHaveClass("dark");
    expect(root).toHaveAttribute("data-theme", "navy");
    expect(window.localStorage.getItem(COLOR_MODE_STORAGE_KEY)).toBe("dark");

    act(() => toggleColorMode());
    expect(root).not.toHaveClass("dark");
    expect(screen.getByRole("radio", { name: "Light" })).toBeChecked();
  });

  it("follows a change made in another tab and ignores unknown values", () => {
    render(<AppearanceSettingsPage />);
    window.localStorage.setItem(THEME_STORAGE_KEY, "slate");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: THEME_STORAGE_KEY }));
    });
    expect(screen.getByRole("radio", { name: "Slate and Stock Green" })).toBeChecked();

    window.localStorage.setItem(THEME_STORAGE_KEY, "not-a-theme");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: THEME_STORAGE_KEY }));
    });
    expect(root).toHaveAttribute("data-theme", "forklift");
  });

  it("restores the saved choice before the first paint", () => {
    root.removeAttribute("data-theme");
    window.localStorage.setItem(THEME_STORAGE_KEY, "cobalt");
    window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, "dark");
    new Function(THEME_INIT_SCRIPT)();
    expect(root).toHaveAttribute("data-theme", "cobalt");
    expect(root).toHaveClass("dark");
  });

  it("has complete light and dark tokens for every theme", () => {
    const file = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../../../../packages/ui/src/themes.css"
    );
    const css = readFileSync(file, "utf8");
    const tokens = (selector: string) => {
      const start = css.indexOf(`\n${selector} {`);
      expect(start, selector).toBeGreaterThan(-1);
      const block = css.slice(start, css.indexOf("\n}", start));
      return [...block.matchAll(/^ {2}(--[\w-]+):/gm)]
        .map((m) => m[1])
        .filter((name) => !/^--(theme-font|status|border-(success|warning|danger|violet))/.test(name))
        .sort();
    };
    const expected = tokens(`[data-theme="forklift"]`);
    for (const { id } of THEMES) {
      expect(tokens(`[data-theme="${id}"]`), id).toEqual(expected);
      expect(tokens(`.dark[data-theme="${id}"]`), `${id} dark`).toEqual(expected);
    }
  });
});
