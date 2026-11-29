import React from "react";
import { cn } from "./utils";

export interface DetailPageHeaderProps {
  backLink?: React.ReactNode;
  code?: string;
  icon?: React.ReactNode;
  title: string;
  badges?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Shared header for entity detail pages (Part, Company, Purchase Order, Build Order, Sales Order, RMA).
 */
export function DetailPageHeader({
  backLink,
  code,
  icon,
  title,
  badges,
  subtitle,
  actions,
  className,
}: DetailPageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-4", className)}>
      <div className="min-w-0 flex-1 space-y-1.5">
        {backLink && <div>{backLink}</div>}
        <div className="flex flex-wrap items-center gap-2.5">
          {icon}
          {code && (
            <span className="rounded-[8px] border border-[var(--border-brand)] bg-[var(--brand-tint)] px-2.5 py-1 font-mono text-[14px] font-semibold text-[var(--brand-primary)]">
              {code}
            </span>
          )}
          <h1 className="text-[22px] font-semibold tracking-tight text-foreground sm:text-[24px]">
            {title}
          </h1>
          {badges}
        </div>
        {subtitle && (
          <div className="max-w-2xl text-[13px] text-muted-foreground">{subtitle}</div>
        )}
      </div>

      {actions && (
        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:justify-end">
          {actions}
        </div>
      )}
    </div>
  );
}
