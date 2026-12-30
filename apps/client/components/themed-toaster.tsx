"use client";

import React from "react";
import { Toaster } from "@ims/ui";
import { useTheme } from "@/lib/theme";

export function ThemedToaster() {
  const { resolvedMode } = useTheme();
  return <Toaster theme={resolvedMode} />;
}
