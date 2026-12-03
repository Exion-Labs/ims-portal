"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isNavItemVisible, SETTINGS_NAV } from "@/lib/constants";
import { useEntitlements } from "@/lib/entitlements";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { hasFeature, hasPermission } = useEntitlements();

  return (
    <div className="space-y-6">
      <nav
        aria-label="Tenant Settings Navigation"
        className="no-scrollbar flex w-full items-center gap-6 overflow-x-auto border-b border-border"
      >
        {SETTINGS_NAV.map((item) => {
          if (!isNavItemVisible(item, hasFeature, hasPermission)) {
            return null;
          }
          const active =
            pathname === item.href ||
            (pathname === "/settings" && item.href === "/settings/organization");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap border-b-2 py-2.5 text-[13px] font-medium transition-colors ${
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
