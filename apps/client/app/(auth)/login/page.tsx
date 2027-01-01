"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Boxes } from "lucide-react";
import {
  AuthCardLayout,
  Button,
  FormField,
  Input,
  Label,
  strictEmailSchema,
  toast,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";

const loginSchema = z.object({
  email: strictEmailSchema,
  password: trimmedRequired("Password", 72),
});

const isDev = process.env.NODE_ENV !== "production";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState(isDev ? "admin@acme-robotics.dev" : "");
  const [password, setPassword] = useState(isDev ? "Password123!" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(loginSchema, { email, password });
    if (!parsed.ok) {
      setFieldErrors(parsed.fieldErrors);
      setError(parsed.firstError);
      return;
    }

    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.message ?? "Invalid email or password";
        setFieldErrors(data.fields ?? {});
        setError(msg);
        toast.error("Sign in failed", { description: msg });
        return;
      }
      toast.success("Signed in");
      router.push("/");
      router.refresh();
    } catch (err: any) {
      const msg = err.message ?? "Unable to connect to authentication server";
      setError(msg);
      toast.error("Sign in failed", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCardLayout
      icon={<Boxes className="h-5 w-5" />}
      title="Sign in to IMS"
      subtitle="Multi-Tenant Inventory & Manufacturing Console"
      error={error}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <FormField label="Work Email" htmlFor="login-email" required error={fieldErrors.email}>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            maxLength={255}
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
              setFieldErrors((prev) => ({ ...prev, email: "" }));
            }}
          />
        </FormField>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">
              <span>Password</span>
              <span className="text-[var(--status-danger-fg)]">*</span>
            </Label>
            <Link
              href="/forgot-password"
              className="text-[12px] text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            maxLength={72}
            required
            aria-invalid={Boolean(fieldErrors.password)}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
              setFieldErrors((prev) => ({ ...prev, password: "" }));
            }}
          />
          {fieldErrors.password && (
            <p role="alert" className="text-[11px] font-medium text-[var(--status-danger-fg)]">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      {isDev && (
        <div className="mt-6 rounded-[8px] border border-border bg-background p-3 text-[12px] text-muted-foreground">
          <div className="font-semibold text-foreground">Demo Seeded Accounts (Dev Profile)</div>
          <div className="mt-1 flex flex-col gap-1.5 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => {
                setEmail("admin@acme-robotics.dev");
                setPassword("Password123!");
                setError(null);
                setFieldErrors({});
                toast.info("Demo credentials filled", { description: "admin@acme-robotics.dev" });
              }}
              className="break-all text-left text-primary hover:underline"
            >
              Spare Parts &amp; Trade: admin@acme-robotics.dev / Password123!
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail("admin@luxe-salon.dev");
                setPassword("Password123!");
                setError(null);
                setFieldErrors({});
                toast.info("Demo credentials filled", { description: "admin@luxe-salon.dev" });
              }}
              className="break-all text-left text-primary hover:underline"
            >
              Salon &amp; Wellness: admin@luxe-salon.dev / Password123!
            </button>
          </div>
        </div>
      )}
    </AuthCardLayout>
  );
}
