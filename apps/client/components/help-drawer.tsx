"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ExternalLink, Lightbulb } from "lucide-react";
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  StatusBadge,
} from "@ims/ui";
import { findGuideForPath, isNavItemVisible, USER_GUIDE_SECTIONS } from "@/lib/constants";
import { useEntitlements } from "@/lib/entitlements";

export function HelpDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const pathname = usePathname();
  const { hasFeature, hasPermission } = useEntitlements();

  const visibleSections = useMemo(
    () => USER_GUIDE_SECTIONS.filter((s) => isNavItemVisible(s, hasFeature, hasPermission)),
    [hasFeature, hasPermission]
  );

  const currentGuide = useMemo(
    () => findGuideForPath(pathname, visibleSections),
    [pathname, visibleSections]
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full max-w-md flex-col gap-0 p-0">
        <SheetHeader className="border-b border-border px-5 py-4 pr-12">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" />
            <StatusBadge label={currentGuide.category} tone="primary" showDot={false} />
          </div>
          <SheetTitle className="mt-1.5 text-[16px]">{currentGuide.title}</SheetTitle>
          <SheetDescription className="text-[13px]">{currentGuide.summary}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div className="space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              How to use this page
            </div>
            <ol className="space-y-3">
              {currentGuide.steps.map((step, index) => (
                <li
                  key={step.title}
                  className="rounded-[10px] border border-border bg-background/60 p-3.5"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-[11px] font-semibold text-primary">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-foreground">{step.title}</div>
                      <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                        {step.description}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {currentGuide.tips && currentGuide.tips.length > 0 && (
            <div className="rounded-[10px] border border-border bg-muted/40 p-3.5">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
                <Lightbulb className="h-3.5 w-3.5 text-primary" />
                <span>Tips</span>
              </div>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[12px] leading-relaxed text-muted-foreground">
                {currentGuide.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border bg-card px-5 py-3">
          <span className="text-[12px] text-muted-foreground">Need another module?</span>
          <Button asChild size="sm" variant="outline" onClick={() => onOpenChange(false)}>
            <Link href="/help">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Full User Guide</span>
              <ExternalLink className="h-3 w-3 opacity-60" />
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
