"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Lightbulb, Search } from "lucide-react";
import { Button, Card, EmptyState, Input, StatusBadge } from "@ims/ui";
import { isNavItemVisible, USER_GUIDE_SECTIONS } from "@/lib/constants";
import { useEntitlements } from "@/lib/entitlements";

export default function HelpPage() {
  const { hasFeature, hasPermission } = useEntitlements();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visibleSections = useMemo(
    () => USER_GUIDE_SECTIONS.filter((s) => isNavItemVisible(s, hasFeature, hasPermission)),
    [hasFeature, hasPermission]
  );

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return visibleSections;
    return visibleSections.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.steps.some(
          (st) =>
            st.title.toLowerCase().includes(q) || st.description.toLowerCase().includes(q)
        ) ||
        (s.tips ?? []).some((t) => t.toLowerCase().includes(q))
    );
  }, [visibleSections, searchQuery]);

  const activeSection = useMemo(() => {
    if (filteredSections.length === 0) return null;
    if (selectedId) {
      const match = filteredSections.find((s) => s.id === selectedId);
      if (match) return match;
    }
    return filteredSections[0];
  }, [filteredSections, selectedId]);

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
      <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-[18px] font-semibold text-foreground">
            <BookOpen className="h-5 w-5 text-primary" />
            <span>User Guide</span>
          </h1>
          <p className="text-[13px] text-muted-foreground">
            Step-by-step instructions for every module in the system.
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search topics or steps…"
            className="pl-9"
          />
        </div>
      </div>

      {filteredSections.length === 0 || !activeSection ? (
        <EmptyState
          title="No matching guide topics"
          description="Try a different keyword such as 'stock', 'invoice', or 'purchase'."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-12">
          {/* Left Topics Sidebar */}
          <div className="min-w-0 lg:col-span-4 lg:h-full lg:min-h-0">
            <Card className="flex flex-col p-3 lg:h-full lg:min-h-0">
              <div className="shrink-0 border-b border-border px-2 pb-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Topics ({filteredSections.length})
              </div>
              <div className="mt-2 space-y-1 overflow-y-auto lg:min-h-0 lg:flex-1">
                {filteredSections.map((section) => {
                  const isActive = activeSection.id === section.id;
                  return (
                    <button
                      key={section.id}
                      type="button"
                      onClick={() => setSelectedId(section.id)}
                      className={`flex w-full flex-col rounded-[8px] px-3 py-2 text-left transition-colors ${
                        isActive
                          ? "bg-accent text-accent-foreground"
                          : "hover:bg-muted/50 text-foreground"
                      }`}
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {section.category}
                      </span>
                      <span className="text-[13px] font-medium">{section.title}</span>
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Right Guide Content */}
          <div className="min-w-0 lg:col-span-8 lg:h-full lg:min-h-0">
            <Card className="flex flex-col p-5 sm:p-6 lg:h-full lg:min-h-0">
              <div className="flex shrink-0 flex-col gap-2 border-b border-border pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <StatusBadge label={activeSection.category} tone="primary" showDot={false} />
                  <h2 className="mt-2 text-[18px] font-semibold text-foreground">
                    {activeSection.title}
                  </h2>
                  <p className="mt-1 text-[13px] text-muted-foreground">{activeSection.summary}</p>
                </div>
                <Button asChild size="sm" variant="outline" className="shrink-0">
                  <Link href={activeSection.routePrefixes[0]}>
                    <span>Open Page</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>

              <div className="mt-4 space-y-4 overflow-y-auto pr-1 lg:min-h-0 lg:flex-1">
                <ol className="space-y-3">
                  {activeSection.steps.map((step, index) => (
                    <li
                      key={step.title}
                      className="rounded-[10px] border border-border bg-background/60 p-4"
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-[12px] font-semibold text-primary">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-foreground">
                            {step.title}
                          </div>
                          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                            {step.description}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>

                {activeSection.tips && activeSection.tips.length > 0 && (
                  <div className="rounded-[10px] border border-border bg-muted/40 p-4">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
                      <Lightbulb className="h-4 w-4 text-primary" />
                      <span>Helpful Tips</span>
                    </div>
                    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-muted-foreground">
                      {activeSection.tips.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
