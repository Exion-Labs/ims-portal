import React from "react";
import { MaintenanceBanner } from "@/components/maintenance-banner";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MaintenanceBanner />
      {children}
    </>
  );
}
