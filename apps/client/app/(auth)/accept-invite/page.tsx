"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthCardLayout, Button, Input, Label, toast } from "@ims/ui";

export default function AcceptInvitePage() {
  const router = useRouter();
  const [inviteToken, setInviteToken] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/accept-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteToken, fullName, password }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        const msg = d.message ?? "Invalid invitation token";
        setError(msg);
        toast.error("Invitation failed", { description: msg });
        return;
      }
      toast.success("Account activated", {
        description: "Please sign in with your new password.",
      });
      router.push("/login");
    } catch (err: any) {
      const msg = err.message ?? "Failed to accept invite";
      setError(msg);
      toast.error("Invitation failed", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCardLayout
      title="Accept Invitation"
      subtitle="Complete your account profile to join your team's workspace."
      error={error}
      footer={
        <Link href="/login" className="text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="invite-token">Invitation Token</Label>
          <Input
            id="invite-token"
            type="text"
            required
            value={inviteToken}
            onChange={(e) => setInviteToken(e.target.value)}
            className="font-mono"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="invite-name">Full Name</Label>
          <Input
            id="invite-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="invite-password">Set Password</Label>
          <Input
            id="invite-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Activating…" : "Activate Account"}
        </Button>
      </form>
    </AuthCardLayout>
  );
}
