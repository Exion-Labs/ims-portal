"use client";

import React, { useCallback } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { withReturnTo } from "@/lib/return-to";

/** Returns a function that adds the current page to the address of a record, for use with router.push. */
export function useRecordHref() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return useCallback((href: string) => withReturnTo(href, pathname, search), [pathname, search]);
}

/** A link to a record whose "Back to …" link returns to the current page. */
export function RecordLink({
  href,
  ...props
}: Omit<React.ComponentProps<typeof Link>, "href"> & { href: string }) {
  const recordHref = useRecordHref();
  return <Link {...props} href={recordHref(href)} />;
}
