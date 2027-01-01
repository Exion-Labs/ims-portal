"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useEntitlements } from "@/lib/entitlements";
import { listHref, markReturningTo, subscribeToLists } from "@/lib/list-return-state";
import { readReturnTo } from "@/lib/return-to";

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

/** The page that opened the current record, or null if the record was opened from its own list or directly. */
export function useReturnTo() {
  return readReturnTo(usePathname(), useSearchParams());
}

/** The "Back to …" link at the top of a detail page. It opens this list unless another page opened the record. */
export function BackToListLink({ href, children }: { href: string; children: React.ReactNode }) {
  const returnTo = useReturnTo();
  return (
    <ListLink
      href={returnTo?.href ?? href}
      className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground hover:text-primary"
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      <span>{returnTo ? `Back to ${returnTo.label}` : children}</span>
    </ListLink>
  );
}
