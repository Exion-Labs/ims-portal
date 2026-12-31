"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AuthCardLayout,
  Button,
  FormField,
  Input,
  passwordSchema,
  toast,
  validateWithZod,
  z,
} from "@ims/ui";
import { useUrlToken } from "@/lib/use-url-token";

const resetSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export default function ResetPasswordPage() {
  const router = useRouter();
  const { token, ready } = useUrlToken();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const missingToken = ready && !token;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(resetSchema, { password, confirmPassword });
    if (!parsed.ok) {
      setFieldErrors(parsed.fieldErrors);
      setError(parsed.firstError);
      return;
    }

    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const res = await fetch("/api/v1/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetToken: token, newPassword: parsed.data.password }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        const msg = d.message ?? "Failed to reset password";
        setFieldErrors(d.fields ?? {});
        setError(msg);
        toast.error("Password reset failed", { description: msg });
        return;
      }
      toast.success("Password changed", {
        description: "Please sign in with your new password.",
      });
      router.push("/login");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error";
      setError(msg);
      toast.error("Password reset failed", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCardLayout
      title="Choose a New Password"
      subtitle="Enter a new password for your account."
      error={missingToken ? "This reset link is incomplete. Please request a new one." : error}
      footer={
        <div className="flex justify-between gap-4">
          <Link href="/forgot-password" className="text-primary hover:underline">
            Request a new link
          </Link>
          <Link href="/login" className="text-primary hover:underline">
            Back to sign in
          </Link>
        </div>
      }
    >
      {!missingToken && (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormField
            label="New Password"
            htmlFor="reset-password"
            required
            hint="8 to 72 characters"
            error={fieldErrors.password}
          >
            <Input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
                setFieldErrors((prev) => ({ ...prev, password: "" }));
              }}
            />
          </FormField>

          <FormField
            label="Confirm Password"
            htmlFor="reset-confirm-password"
            required
            error={fieldErrors.confirmPassword}
          >
            <Input
              id="reset-confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setError(null);
                setFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
              }}
            />
          </FormField>

          <Button type="submit" disabled={busy || !ready} className="w-full">
            {busy ? "Saving…" : "Change Password"}
          </Button>
        </form>
      )}
    </AuthCardLayout>
  );
}
