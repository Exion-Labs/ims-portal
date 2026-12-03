"use client";

import React from "react";
import { cn } from "./utils";

export interface FilterChipOption<T extends string = string> {
  id: T;
  label: string;
}

/**
 * Horizontal pill-chip selector supporting single-select or multi-toggle filtering.
 */
export function FilterChipGroup<T extends string = string>({
  options,
  isSelected,
  onToggle,
  mono = false,
  size = "default",
  className,
}: {
  options: readonly FilterChipOption<T>[];
  isSelected: (id: T) => boolean;
  onToggle: (id: T) => void;
  mono?: boolean;
  size?: "default" | "compact";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap",
        className
      )}
    >
      {options.map((opt) => {
        const active = isSelected(opt.id);
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onToggle(opt.id)}
            className={cn(
              "shrink-0 whitespace-nowrap border font-medium transition-colors",
              size === "compact"
                ? "rounded-md px-2 py-0.5 text-[11px]"
                : "h-8 rounded-full px-3 text-[12px]",
              mono && "font-mono text-[11px]",
              active
                ? "border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-primary)]"
                : "border-border bg-card text-muted-foreground hover:bg-muted/40 hover:text-foreground"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
