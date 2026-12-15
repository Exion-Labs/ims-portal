"use client";

import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "../../utils";
import { Button } from "./button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

export interface ComboboxOption<TMeta = unknown> {
  value: string;
  label: string;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  keywords?: string;
  disabled?: boolean;
  meta?: TMeta;
}

export function Combobox({
  id,
  options,
  value,
  onValueChange,
  placeholder = "Select option…",
  searchPlaceholder = "Search…",
  emptyText = "No matching option.",
  disabled = false,
  className,
  "aria-invalid": ariaInvalid,
}: {
  id?: string;
  options: ComboboxOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean | "true" | "false";
}) {
  const [open, setOpen] = React.useState(false);
  const selected = options.find((o) => o.value === value);
  const [labelEl, setLabelEl] = React.useState<HTMLSpanElement | null>(null);
  const [isOverflowing, setIsOverflowing] = React.useState(false);

  const measureOverflow = React.useCallback((el: HTMLSpanElement | null) => {
    if (!el) return;
    setIsOverflowing(el.scrollWidth > el.clientWidth + 1);
  }, []);

  React.useEffect(() => {
    measureOverflow(labelEl);
    if (!labelEl || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measureOverflow(labelEl));
    observer.observe(labelEl);
    return () => observer.disconnect();
  }, [labelEl, selected?.label, measureOverflow]);

  const triggerButton = (
    <Button
      id={id}
      type="button"
      variant="outline"
      role="combobox"
      aria-expanded={open}
      aria-invalid={ariaInvalid}
      disabled={disabled}
      className={cn(
        "h-10 w-full justify-between px-3 font-normal aria-invalid:border-[var(--status-danger-fg)] aria-invalid:ring-2 aria-invalid:ring-[var(--status-danger-fg)]/20 sm:h-9",
        !selected && "text-muted-foreground",
        className
      )}
    >
      <span ref={setLabelEl} className="truncate">
        {selected ? selected.label : placeholder}
      </span>
      <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
    </Button>
  );

  const hasRichOptions = React.useMemo(
    () => options.some((o) => Boolean(o.subtitle) || Boolean(o.badge)),
    [options]
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {selected && isOverflowing ? (
        <TooltipProvider delayDuration={150}>
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs break-words">{selected.label}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : (
        <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      )}
      <PopoverContent
        className={cn(
          "max-w-[calc(100vw-2rem)] p-0",
          hasRichOptions
            ? "w-[max(var(--radix-popover-trigger-width),24rem)] min-w-[260px]"
            : "w-[var(--radix-popover-trigger-width)] min-w-[220px]"
        )}
      >
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {options.map((opt) => (
                <CommandItem
                  key={opt.value}
                  value={`${opt.label} ${opt.keywords ?? ""}`}
                  disabled={opt.disabled}
                  className={opt.subtitle || opt.badge ? "items-start py-2" : undefined}
                  onSelect={() => {
                    onValueChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "size-4 shrink-0",
                      (opt.subtitle || opt.badge) && "mt-0.5",
                      value === opt.value ? "opacity-100 text-primary" : "opacity-0"
                    )}
                  />
                  {opt.subtitle || opt.badge ? (
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium" title={opt.label}>
                          {opt.label}
                        </span>
                        {opt.badge && (
                          <span className="shrink-0 font-mono text-[11px] font-medium text-foreground">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.subtitle && (
                        <div className="truncate text-[11px] leading-snug text-muted-foreground">
                          {opt.subtitle}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="truncate" title={opt.label}>
                      {opt.label}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
