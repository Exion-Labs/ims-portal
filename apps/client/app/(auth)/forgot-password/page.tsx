"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AuthCardLayout, Button, Input, Label, toast } from "@ims/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/v1/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error("Failed to request password reset", { description: d.message });
        return;
      }
      setSent(true);
      toast.success("Recovery link requested", { description: email });
    } catch (err) {
      toast.error("Failed to request password reset", {
        description: err instanceof Error ? err.message : "Network error",
      });
    }
  }

  return (
    <AuthCardLayout
      title="Reset Password"
      subtitle="Enter your work email and we will send recovery instructions."
      successMessage={
        sent ? (
          <>
            If an account exists for <strong>{email}</strong>, a recovery link has been dispatched.
          </>
        ) : undefined
      }
      footer={
        <Link href="/login" className="text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      {!sent && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="forgot-email">Work Email</Label>
            <Input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full">
            Send Reset Link
          </Button>
        </form>
      )}
    </AuthCardLayout>
  );
}
