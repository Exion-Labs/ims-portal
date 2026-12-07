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

export interface ComboboxOption {
  value: string;
  label: string;
  keywords?: string;
  disabled?: boolean;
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
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] min-w-[220px] p-0">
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
                  onSelect={() => {
                    onValueChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "size-4 shrink-0",
                      value === opt.value ? "opacity-100 text-primary" : "opacity-0"
                    )}
                  />
                  <span className="truncate" title={opt.label}>
                    {opt.label}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
