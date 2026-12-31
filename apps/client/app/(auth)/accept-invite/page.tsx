"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AuthCardLayout,
  Button,
  FormField,
  Input,
  passwordSchema,
  toast,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { useUrlToken } from "@/lib/use-url-token";

const acceptInviteSchema = z
  .object({
    inviteToken: trimmedRequired("Invitation Token", 128),
    fullName: trimmedRequired("Full Name", 200),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export default function AcceptInvitePage() {
  const router = useRouter();
  const { token: urlToken } = useUrlToken();
  const [inviteToken, setInviteToken] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (urlToken) {
      setInviteToken(urlToken);
    }
  }, [urlToken]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(acceptInviteSchema, {
      inviteToken,
      fullName,
      password,
      confirmPassword,
    });
    if (!parsed.ok) {
      setFieldErrors(parsed.fieldErrors);
      setError(parsed.firstError);
      return;
    }

    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const res = await fetch("/api/v1/auth/accept-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteToken: parsed.data.inviteToken,
          fullName: parsed.data.fullName,
          password: parsed.data.password,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        const msg = d.message ?? "Invalid invitation token";
        setFieldErrors(d.fields ?? {});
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
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormField
          label="Invitation Token"
          htmlFor="invite-token"
          required
          error={fieldErrors.inviteToken}
        >
          <Input
            id="invite-token"
            type="text"
            maxLength={128}
            required
            value={inviteToken}
            onChange={(e) => {
              setInviteToken(e.target.value);
              setError(null);
              setFieldErrors((prev) => ({ ...prev, inviteToken: "" }));
            }}
            className="font-mono"
          />
        </FormField>

        <FormField label="Full Name" htmlFor="invite-name" required error={fieldErrors.fullName}>
          <Input
            id="invite-name"
            type="text"
            autoComplete="name"
            maxLength={200}
            required
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setError(null);
              setFieldErrors((prev) => ({ ...prev, fullName: "" }));
            }}
          />
        </FormField>

        <FormField
          label="Set Password"
          htmlFor="invite-password"
          required
          hint="8 to 72 characters"
          error={fieldErrors.password}
        >
          <Input
            id="invite-password"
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
          htmlFor="invite-confirm-password"
          required
          error={fieldErrors.confirmPassword}
        >
          <Input
            id="invite-confirm-password"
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

        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Activating…" : "Activate Account"}
        </Button>
      </form>
    </AuthCardLayout>
  );
}
