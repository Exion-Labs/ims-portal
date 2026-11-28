"use client";

import React from "react";
import Link from "next/link";
import { Boxes } from "lucide-react";
import { AuthCardLayout, Button } from "@ims/ui";

export default function RegisterTenantDisabledPage() {
  return (
    <AuthCardLayout
      icon={<Boxes className="h-5 w-5" />}
      title="Tenant Registration Restricted"
      subtitle="New organizations are provisioned by a Platform Administrator."
    >
      <Button asChild size="lg" className="w-full">
        <Link href="/login">Back to Sign In</Link>
      </Button>
    </AuthCardLayout>
  );
}
