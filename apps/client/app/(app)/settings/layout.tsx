"use client";

import React from "react";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="min-w-0 flex-1 lg:flex lg:h-full lg:min-h-0 lg:flex-col">{children}</div>;
}
