"use client";

import React from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { Card, StatusBadge } from "@ims/ui";
import { DEFAULT_THEME, THEMES, type ColorMode, type ThemeId } from "@/lib/constants/themes";
import { setColorMode, setTheme, useTheme } from "@/lib/theme";

const MODES: Array<{ id: ColorMode; label: string; icon: typeof Sun }> = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "system", label: "Match device", icon: Monitor },
];

/** A miniature screen drawn with another theme's tokens. */
function ThemePreview({ theme, dark }: { theme: ThemeId; dark: boolean }) {
  return (
    <div
      aria-hidden="true"
      data-theme={theme}
      className={`flex h-32 overflow-hidden bg-background font-sans text-foreground ${
        dark ? "dark" : ""
      }`}
    >
      <div className="ims-sidebar w-14 shrink-0 space-y-2 border-r border-border p-2.5">
        <div className="size-5 rounded-[5px] bg-primary" />
        <div className="h-4 rounded-[4px] bg-accent" />
        <div className="h-1.5 rounded-full bg-muted-foreground/50" />
        <div className="h-1.5 rounded-full bg-muted-foreground/50" />
      </div>
      <div className="min-w-0 flex-1 p-3">
        <div className="flex h-full flex-col justify-between rounded-[8px] border border-border bg-card p-2.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-mono">CAP-0603</span>
            <span className="shrink-0 rounded-full border border-[var(--border-warning)] bg-[var(--status-warning-bg)] px-1.5 text-[var(--status-warning-fg)]">
              Low
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-muted-foreground">On hand</span>
            <span className="font-mono">180</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-link">Reorder</span>
            <span className="rounded-[6px] bg-primary px-2 py-1 font-medium text-primary-foreground">
              Receive
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AppearanceSettingsPage() {
  const { theme, colorMode, resolvedMode } = useTheme();

  return (
    <div className="space-y-6">
      <p className="text-[13px] text-muted-foreground">
        Changes apply immediately and are saved in this browser only. They do not affect other
        users.
      </p>

      <Card className="p-4 sm:p-5">
        <fieldset>
          <legend className="text-[15px] font-semibold text-foreground">Mode</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {MODES.map(({ id, label, icon: Icon }) => (
              <label
                key={id}
                className="flex h-10 cursor-pointer items-center gap-2 rounded-[8px] border border-border bg-card px-3.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring sm:h-9"
              >
                <input
                  type="radio"
                  name="color-mode"
                  value={id}
                  checked={colorMode === id}
                  onChange={() => setColorMode(id)}
                  className="sr-only"
                />
                <Icon className="h-4 w-4" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      </Card>

      <fieldset>
        <legend className="text-[15px] font-semibold text-foreground">Theme</legend>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {THEMES.map(({ id, name, description }) => {
            const selected = theme === id;
            return (
              <label
                key={id}
                className="relative cursor-pointer overflow-hidden rounded-[12px] border border-border bg-card transition-colors hover:border-[var(--border-strong)] has-checked:border-primary has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-2 has-focus-visible:ring-ring"
              >
                <input
                  type="radio"
                  name="theme"
                  value={id}
                  aria-label={name}
                  aria-describedby={`theme-${id}-description`}
                  checked={selected}
                  onChange={() => setTheme(id)}
                  className="sr-only"
                />
                <ThemePreview theme={id} dark={resolvedMode === "dark"} />
                <div className="flex items-start justify-between gap-3 border-t border-border p-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-foreground">
                      {name}
                      {id === DEFAULT_THEME && (
                        <StatusBadge label="Default" tone="neutral" showDot={false} />
                      )}
                    </div>
                    <p
                      id={`theme-${id}-description`}
                      className="mt-0.5 text-[12px] text-muted-foreground"
                    >
                      {description}
                    </p>
                  </div>
                  {selected && <Check aria-hidden="true" className="h-5 w-5 shrink-0 text-link" />}
                </div>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
