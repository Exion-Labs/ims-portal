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
  className,
}: {
  options: readonly FilterChipOption<T>[];
  isSelected: (id: T) => boolean;
  onToggle: (id: T) => void;
  mono?: boolean;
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
              "h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-[12px] font-medium transition-colors",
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
