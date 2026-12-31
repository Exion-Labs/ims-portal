"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useEntitlements } from "@/lib/entitlements";
import { listHref, markReturningTo, subscribeToLists } from "@/lib/list-return-state";

/** A link to a list that reopens it with its last filters, page and scroll position. */
export function ListLink({
  href,
  onClick,
  ...props
}: Omit<React.ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { me } = useEntitlements();
  const target = useSyncExternalStore(
    subscribeToLists,
    () => listHref(href, me?.userId),
    () => href
  );
  return (
    <Link
      {...props}
      href={target}
      onClick={(event) => {
        onClick?.(event);
        const opensElsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
        if (!event.defaultPrevented && !opensElsewhere) markReturningTo(href);
      }}
    />
  );
}

/** The "Back to …" link at the top of a detail page. */
export function BackToListLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <ListLink
      href={href}
      className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground hover:text-primary"
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      <span>{children}</span>
    </ListLink>
  );
}
