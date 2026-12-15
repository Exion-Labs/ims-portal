"use client";

import * as React from "react";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { cn, useDebouncedValue, useIsMobileBreakpoint } from "../../utils";
import { Button } from "./button";
import type { ComboboxOption } from "./combobox";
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
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "./sheet";

export interface AsyncComboboxPage {
  options: ComboboxOption[];
  hasMore: boolean;
}

export interface AsyncComboboxProps {
  value: string;
  onValueChange: (value: string, option?: ComboboxOption) => void;
  fetchOptions: (query: string, page: number) => Promise<AsyncComboboxPage>;
  resolveSelected?: (value: string) => Promise<ComboboxOption | null>;
  selectedLabel?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  title?: string;
}

export function AsyncCombobox({
  value,
  onValueChange,
  fetchOptions,
  resolveSelected,
  selectedLabel,
  placeholder = "Select option…",
  searchPlaceholder = "Type to search…",
  emptyText = "No matching option.",
  disabled = false,
  className,
  title = "Select Option",
}: AsyncComboboxProps) {
  const isMobile = useIsMobileBreakpoint(639);
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebouncedValue(search, 250);

  const [options, setOptions] = React.useState<ComboboxOption[]>([]);
  const [resolvedOption, setResolvedOption] = React.useState<ComboboxOption | null>(null);
  const [page, setPage] = React.useState(0);
  const [hasMore, setHasMore] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);

  const fetchRef = React.useRef(fetchOptions);
  fetchRef.current = fetchOptions;
  const resolveRef = React.useRef(resolveSelected);
  resolveRef.current = resolveSelected;
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  const requestSeqRef = React.useRef(0);

  React.useEffect(() => {
    if (!value) {
      setResolvedOption(null);
      return;
    }
    const inLoaded = options.find((o) => o.value === value);
    if (inLoaded) {
      setResolvedOption(inLoaded);
      return;
    }
    if (selectedLabel) {
      setResolvedOption({ value, label: selectedLabel });
      return;
    }
    if (!resolveRef.current) {
      return;
    }
    let cancelled = false;
    resolveRef.current(value).then((opt) => {
      if (!cancelled && opt) {
        setResolvedOption(opt);
      }
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [value, selectedLabel, options]);

  const loadPage = React.useCallback(async (q: string, nextPage: number, append: boolean) => {
    const seq = ++requestSeqRef.current;
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetchRef.current(q, nextPage);
      if (seq !== requestSeqRef.current) return;
      setOptions((prev) => {
        if (!append) return res.options;
        const seen = new Set(prev.map((o) => o.value));
        return [...prev, ...res.options.filter((o) => !seen.has(o.value))];
      });
      setPage(nextPage);
      setHasMore(res.hasMore);
    } catch {
      if (seq === requestSeqRef.current && !append) {
        setOptions([]);
        setHasMore(false);
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  React.useEffect(() => {
    if (!open) return;
    loadPage(debouncedSearch, 0, false);
  }, [open, debouncedSearch, loadPage]);

  React.useEffect(() => {
    if (!open || !hasMore || loading || loadingMore) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadPage(debouncedSearch, page + 1, true);
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, hasMore, loading, loadingMore, debouncedSearch, page, loadPage]);

  const displayLabel =
    options.find((o) => o.value === value)?.label ??
    (resolvedOption?.value === value ? resolvedOption.label : undefined) ??
    (value ? selectedLabel : undefined);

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
  }, [labelEl, displayLabel, measureOverflow]);

  const commandContent = (
    <Command shouldFilter={false}>
      <CommandInput
        value={search}
        onValueChange={setSearch}
        placeholder={searchPlaceholder}
      />
      <CommandList className={isMobile ? "max-h-[55dvh]" : "max-h-72"}>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-[13px] text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            <span>Searching…</span>
          </div>
        ) : options.length === 0 ? (
          <CommandEmpty>{emptyText}</CommandEmpty>
        ) : (
          <CommandGroup>
            {options.map((opt) => (
              <CommandItem
                key={opt.value}
                value={opt.value}
                disabled={opt.disabled}
                className={cn(
                  isMobile && "min-h-11 py-2.5 text-[14px]",
                  (opt.subtitle || opt.badge) && "items-start py-2"
                )}
                onSelect={() => {
                  setResolvedOption(opt);
                  onValueChange(opt.value, opt);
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
        )}
        {hasMore && !loading && (
          <div ref={sentinelRef} className="px-2 py-1.5 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => loadPage(debouncedSearch, page + 1, true)}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-primary hover:underline disabled:opacity-50"
            >
              {loadingMore && <Loader2 className="size-3.5 animate-spin" />}
              <span>{loadingMore ? "Loading more…" : "Load more"}</span>
            </button>
          </div>
        )}
      </CommandList>
    </Command>
  );

  const trigger = (
    <Button
      type="button"
      variant="outline"
      role="combobox"
      aria-expanded={open}
      disabled={disabled}
      onClick={isMobile ? () => setOpen(true) : undefined}
      className={cn(
        "h-10 w-full justify-between px-3 font-normal sm:h-9",
        !displayLabel && "text-muted-foreground",
        className
      )}
    >
      <span ref={setLabelEl} className="truncate">
        {displayLabel ?? placeholder}
      </span>
      <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
    </Button>
  );

  if (isMobile) {
    return (
      <>
        {trigger}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" showCloseButton={false} className="max-h-[82dvh] p-0">
            <SheetHeader className="border-b border-border px-4 py-3">
              <SheetTitle className="text-[15px]">{title}</SheetTitle>
            </SheetHeader>
            {commandContent}
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {displayLabel && isOverflowing ? (
        <TooltipProvider delayDuration={150}>
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>{trigger}</PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs break-words">{displayLabel}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : (
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      )}
      <PopoverContent
        className={cn(
          "max-w-[calc(100vw-2rem)] p-0",
          options.some((o) => Boolean(o.subtitle) || Boolean(o.badge))
            ? "w-[max(var(--radix-popover-trigger-width),24rem)] min-w-[260px]"
            : "w-[var(--radix-popover-trigger-width)] min-w-[240px]"
        )}
      >
        {commandContent}
      </PopoverContent>
    </Popover>
  );
}
