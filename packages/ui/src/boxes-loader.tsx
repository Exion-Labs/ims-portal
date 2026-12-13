import React from "react";
import { cn } from "./utils";

export interface BoxesLoaderProps {
  size?: "sm" | "md" | "lg";
  variant?: "outline" | "tile";
  label?: string;
  description?: string;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<BoxesLoaderProps["size"]>, number> = {
  sm: 28,
  md: 44,
  lg: 56,
};

const TILE_SIZE_MAP: Record<NonNullable<BoxesLoaderProps["size"]>, string> = {
  sm: "h-10 w-10 rounded-[10px]",
  md: "h-14 w-14 rounded-[12px]",
  lg: "h-[72px] w-[72px] rounded-[16px]",
};

export function BoxesLoader({
  size = "md",
  variant = "outline",
  label,
  description,
  className,
}: BoxesLoaderProps) {
  const px = variant === "tile" ? Math.round(SIZE_MAP[size] * 0.72) : SIZE_MAP[size];
  const isTile = variant === "tile";

  const svg = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={px}
      height={px}
      viewBox="-3 -4 30 30"
      fill="none"
      stroke={isTile ? "currentColor" : "var(--primary)"}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("ims-boxes-loader", isTile && "ims-boxes-loader--tile")}
    >
      <g className="ims-box-group ims-box-bl">
        <path
          className="ims-box-shell"
          d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z"
        />
        <path d="m7 16.5-4.74-2.85" />
        <path d="m7 16.5 5-3" />
        <path d="M7 16.5v5.17" />
      </g>
      <g className="ims-box-group ims-box-br">
        <path
          className="ims-box-shell"
          d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z"
        />
        <path d="m17 16.5-5-3" />
        <path d="m17 16.5 4.74-2.85" />
        <path d="M17 16.5v5.17" />
      </g>
      <g className="ims-box-group ims-box-top">
        <path
          className="ims-box-shell"
          d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z"
        />
        <path d="M12 8 7.26 5.15" />
        <path d="m12 8 4.74-2.85" />
        <path d="M12 13.5V8" />
      </g>
    </svg>
  );

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      className={cn("flex flex-col items-center justify-center text-center", className)}
    >
      {isTile ? (
        <div
          className={cn(
            "inline-flex items-center justify-center bg-primary text-primary-foreground shadow-sm",
            TILE_SIZE_MAP[size]
          )}
        >
          {svg}
        </div>
      ) : (
        <div className="inline-flex items-center justify-center">{svg}</div>
      )}
      {label && (
        <div className="mt-2.5 text-[13px] font-medium text-foreground">{label}</div>
      )}
      {description && (
        <div className="mt-0.5 text-[12px] text-muted-foreground">{description}</div>
      )}
      {!label && <span className="sr-only">Loading…</span>}
    </div>
  );
}

export function LoadingScreen({
  title = "IMS Enterprise Console",
  description = "Loading workspace…",
  variant = "outline",
  fullScreen = false,
  overlay = false,
  className,
}: {
  title?: string;
  description?: string;
  variant?: "outline" | "tile";
  fullScreen?: boolean;
  overlay?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex w-full items-center justify-center px-4",
        overlay
          ? "fixed inset-0 z-50 bg-background/80 backdrop-blur-xs"
          : fullScreen
            ? "min-h-dvh bg-background"
            : "flex-1 min-h-[60dvh] py-12",
        className
      )}
    >
      <BoxesLoader
        size="lg"
        variant={variant}
        label={title}
        description={description}
      />
    </div>
  );
}
