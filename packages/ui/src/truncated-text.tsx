"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./components/ui/tooltip";
import { cn } from "./utils";

export interface TruncatedTextProps {
  text: string | null | undefined;
  fallback?: string;
  label?: string;
  lines?: 1 | 2;
  maxWidthClass?: string;
  className?: string;
  mono?: boolean;
  copyable?: boolean;
  alwaysInteractive?: boolean;
}

/**
 * Clamps long field values cleanly and shows a click/tap Popover (plus native hover title)
 * with the full scrollable text and copy button whenever the value overflows.
 */
export function TruncatedText({
  text,
  fallback = "—",
  label,
  lines = 1,
  maxWidthClass = "max-w-xs",
  className,
  mono = false,
  copyable = true,
  alwaysInteractive = false,
}: TruncatedTextProps) {
  const value = text?.trim() ?? "";
  const [textEl, setTextEl] = useState<HTMLSpanElement | null>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [copied, setCopied] = useState(false);

  const measureOverflow = useCallback((el: HTMLSpanElement | null) => {
    if (!el) return;
    const overflowing = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    setIsOverflowing(overflowing);
  }, []);

  useEffect(() => {
    if (!value) {
      setIsOverflowing(false);
      return;
    }
    measureOverflow(textEl);
    if (!textEl || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measureOverflow(textEl));
    observer.observe(textEl);
    return () => observer.disconnect();
  }, [textEl, value, measureOverflow]);

  if (!value) {
    return <span className={cn("text-muted-foreground", className)}>{fallback}</span>;
  }

  const clampClass = lines === 2 ? "line-clamp-2" : "truncate";
  const interactive = isOverflowing || alwaysInteractive;

  const contentSpan = (
    <span
      ref={setTextEl}
      className={cn(
        "block",
        clampClass,
        maxWidthClass,
        mono && "font-mono",
        interactive &&
          "cursor-pointer decoration-muted-foreground/60 decoration-dotted underline-offset-2 hover:underline",
        className
      )}
    >
      {value}
    </span>
  );

  if (!interactive) {
    return contentSpan;
  }

  async function handleCopy(e: React.MouseEvent) {
    e.stopPropagation();
    if (!navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <Popover>
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                type="button"
                onClick={(e) => e.stopPropagation()}
                aria-label={label ? `View full ${label}` : "View full text"}
                className="inline-flex min-w-0 max-w-full items-center rounded text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                {contentSpan}
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs whitespace-pre-wrap break-words">
            {value}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <PopoverContent
        align="start"
        onClick={(e) => e.stopPropagation()}
        className="w-80 max-w-[calc(100vw-2rem)] p-3"
      >
        {(label || copyable) && (
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-border pb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {label ?? "Full Value"}
            </span>
            {copyable && (
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy full value"
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-[var(--status-success-fg)]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
        <div
          className={cn(
            "max-h-60 overflow-y-auto whitespace-pre-wrap break-words text-[13px] leading-relaxed text-foreground",
            mono && "font-mono text-[12px]"
          )}
        >
          {value}
        </div>
      </PopoverContent>
    </Popover>
  );
}
