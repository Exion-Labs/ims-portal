"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AuthCardLayout,
  Button,
  FormField,
  Input,
  strictEmailSchema,
  toast,
  validateWithZod,
  z,
} from "@ims/ui";

const forgotSchema = z.object({
  email: strictEmailSchema,
});

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(forgotSchema, { email });
    if (!parsed.ok) {
      setFieldErrors(parsed.fieldErrors);
      setError(parsed.firstError);
      return;
    }

    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const res = await fetch("/api/v1/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        const msg = d.message ?? "Failed to request password reset";
        setFieldErrors(d.fields ?? {});
        setError(msg);
        toast.error("Failed to request password reset", { description: msg });
        return;
      }
      setEmail(parsed.data.email);
      setSent(true);
      toast.success("Recovery link requested", { description: parsed.data.email });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error";
      setError(msg);
      toast.error("Failed to request password reset", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCardLayout
      title="Reset Password"
      subtitle="Enter your work email and we will send recovery instructions."
      error={error}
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
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormField label="Work Email" htmlFor="forgot-email" required error={fieldErrors.email}>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              maxLength={255}
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
                setFieldErrors({});
              }}
            />
          </FormField>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Sending…" : "Send Reset Link"}
          </Button>
        </form>
      )}
    </AuthCardLayout>
  );
}
