"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  AlertDescription,
  AuthCardLayout,
  Button,
  Card,
  type ColumnDef,
  CurrencySelect,
  DataTable,
  EmptyState,
  FormField,
  FormModal,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
} from "@ims/ui";
import { Shield } from "lucide-react";

const PLATFORM_API_BASE = "/platform/api/platform/v1";

interface TenantSummary {
  id: string;
  name: string;
  slug: string;
  status: string;
  baseCurrency: string;
  planCode: string;
  planName: string;
  userCount: number;
  createdAt: string;
}

interface PlanView {
  id: string;
  code: string;
  name: string;
  description: string;
  features: { featureKey: string; enabled: boolean; limitValue: number | null }[];
}

interface OutboxItem {
  id: string;
  tenantId: string;
  eventType: string;
  status: string;
  attempts: number;
  lastError: string | null;
}

interface PlatformAuditItem {
  id: string;
  actorEmail: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  occurredAt: string;
}

export default function PlatformConsolePage() {
  const [authed, setAuthed] = useState(false);
  const [email, setEmail] = useState("platform@ims.dev");
  const [password, setPassword] = useState("Password123!");
  const [loginError, setLoginError] = useState<string | null>(null);

  const [tab, setTab] = useState<"tenants" | "plans" | "outbox" | "audit">("tenants");
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [plans, setPlans] = useState<PlanView[]>([]);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<PlatformAuditItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [tenantForm, setTenantForm] = useState({
    tenantName: "",
    tenantSlug: "",
    baseCurrency: "USD",
    planCode: "TRIAL",
    adminFullName: "",
    adminEmail: "",
    adminPassword: "",
  });

  const loadAll = useCallback(async () => {
    try {
      const [tRes, pRes, oRes, aRes] = await Promise.all([
        fetch(`${PLATFORM_API_BASE}/tenants`),
        fetch(`${PLATFORM_API_BASE}/plans`),
        fetch(`${PLATFORM_API_BASE}/outbox`),
        fetch(`${PLATFORM_API_BASE}/audit-logs`),
      ]);
      if (tRes.status === 401) {
        setAuthed(false);
        return;
      }
      setAuthed(true);
      setTenants(await tRes.json());
      setPlans(await pRes.json());
      setOutbox(await oRes.json());
      setAuditLogs(await aRes.json());
    } catch {
      // ignore initial check error
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await fetch(`${PLATFORM_API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        setLoginError("Invalid platform operator credentials");
        toast.error("Invalid platform operator credentials");
        return;
      }
      setAuthed(true);
      toast.success("Signed in to Platform Console");
      await loadAll();
    } catch {
      setLoginError("Unable to reach platform authentication server");
      toast.error("Unable to reach platform authentication server");
    }
  }

  async function handleRegisterTenant(e: React.FormEvent) {
    e.preventDefault();
    setRegisterError(null);
    setRegistering(true);
    try {
      const res = await fetch(`${PLATFORM_API_BASE}/tenants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantName: tenantForm.tenantName,
          tenantSlug: tenantForm.tenantSlug,
          baseCurrency: tenantForm.baseCurrency,
          planCode: tenantForm.planCode,
          adminFullName: tenantForm.adminFullName,
          adminEmail: tenantForm.adminEmail,
          adminPassword: tenantForm.adminPassword,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.message ?? "Failed to register tenant";
        setRegisterError(msg);
        toast.error("Failed to register tenant", { description: msg });
        return;
      }
      setShowRegisterModal(false);
      setTenantForm({
        tenantName: "",
        tenantSlug: "",
        baseCurrency: "USD",
        planCode: "TRIAL",
        adminFullName: "",
        adminEmail: "",
        adminPassword: "",
      });
      setMessage(`Registered tenant ${data.name} (${data.slug})`);
      toast.success("Tenant provisioned", { description: `${data.name} (${data.slug})` });
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to register tenant";
      setRegisterError(msg);
      toast.error("Failed to register tenant", { description: msg });
    } finally {
      setRegistering(false);
    }
  }

  const tenantColumns = useMemo<ColumnDef<TenantSummary, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Tenant",
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-foreground">{row.original.name}</div>
            <div className="font-mono text-xs text-muted-foreground">{row.original.slug}</div>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <StatusBadge
            label={row.original.status}
            tone={row.original.status === "ACTIVE" ? "success" : "danger"}
          />
        ),
      },
      {
        accessorKey: "planCode",
        header: "Plan",
        cell: ({ row }) => {
          const t = row.original;
          return (
            <Select
              value={t.planCode}
              onValueChange={async (planCode) => {
                try {
                  const res = await fetch(`${PLATFORM_API_BASE}/tenants/${t.id}/plan`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ planCode }),
                  });
                  if (!res.ok) {
                    const err = await res.json().catch(() => ({}));
                    toast.error("Failed to update plan", { description: err.message });
                    return;
                  }
                  setMessage(`Updated ${t.slug} plan to ${planCode}`);
                  toast.success(`Updated ${t.slug} plan to ${planCode}`);
                  await loadAll();
                } catch {
                  toast.error("Failed to update plan");
                }
              }}
            >
              <SelectTrigger className="h-8 w-[120px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.code}>
                    {p.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          );
        },
      },
      {
        accessorKey: "userCount",
        header: () => <div className="text-right">Users</div>,
        cell: ({ row }) => <div className="text-right font-mono">{row.original.userCount}</div>,
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const t = row.original;
          return (
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={async () => {
                  const next = t.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
                  try {
                    const res = await fetch(`${PLATFORM_API_BASE}/tenants/${t.id}/status`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ status: next }),
                    });
                    if (!res.ok) {
                      toast.error("Failed to update tenant status");
                      return;
                    }
                    toast.success(`Tenant ${t.slug} is now ${next}`);
                    await loadAll();
                  } catch {
                    toast.error("Failed to update tenant status");
                  }
                }}
              >
                {t.status === "ACTIVE" ? "Suspend" : "Activate"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={async () => {
                  try {
                    const res = await fetch(`${PLATFORM_API_BASE}/tenants/${t.id}/usage-snapshots`, {
                      method: "POST",
                    });
                    if (!res.ok) {
                      toast.error("Failed to capture usage snapshot");
                      return;
                    }
                    const snap = await res.json();
                    const msg = `${snap.partsCount} parts, ${snap.locationsCount} locations`;
                    setMessage(`Snapshot for ${t.slug}: ${msg}`);
                    toast.success(`Snapshot for ${t.slug}`, { description: msg });
                  } catch {
                    toast.error("Failed to capture usage snapshot");
                  }
                }}
              >
                Snapshot
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="border-[var(--border-warning)] bg-[var(--status-warning-bg)]/50 text-[var(--status-warning-fg)] hover:bg-[var(--status-warning-bg)]"
                onClick={async () => {
                  try {
                    const res = await fetch(`${PLATFORM_API_BASE}/tenants/${t.id}/support-sessions`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ reason: "Platform Console support check" }),
                    });
                    if (!res.ok) {
                      toast.error("Failed to start support session");
                      return;
                    }
                    const sess = await res.json();
                    setMessage(`Started support session ${sess.sessionId} for ${t.slug}`);
                    toast.warning("Support session started", {
                      description: `Session ${sess.sessionId} for ${t.slug} (audited)`,
                    });
                    await loadAll();
                  } catch {
                    toast.error("Failed to start support session");
                  }
                }}
              >
                Support Session
              </Button>
            </div>
          );
        },
      },
    ],
    [plans, loadAll]
  );

  if (!authed) {
    return (
      <AuthCardLayout
        icon={<Shield className="h-5 w-5" />}
        title="IMS Platform Admin Console"
        subtitle="Sign in with your operator account (platform@ims.dev)."
        error={loginError}
      >
        <form onSubmit={handleLogin} className="space-y-4">
          <FormField label="Email" required>
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </FormField>
          <FormField label="Password" required>
            <Input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </FormField>
          <Button type="submit" className="w-full">
            Sign In
          </Button>
        </form>
      </AuthCardLayout>
    );
  }

  return (
    <div className="min-h-dvh bg-background p-3 text-foreground sm:p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div>
            <h1 className="text-2xl font-bold">IMS Platform Control Plane</h1>
            <p className="text-xs text-muted-foreground">
              Tenants, Plan Entitlements, Support Impersonation &amp; Outbox
            </p>
          </div>
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList>
              {(["tenants", "plans", "outbox", "audit"] as const).map((t) => (
                <TabsTrigger key={t} value={t} className="text-xs uppercase">
                  {t}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        {message && (
          <Alert className="flex items-center justify-between">
            <AlertDescription>{message}</AlertDescription>
            <Button type="button" variant="ghost" size="xs" onClick={() => setMessage(null)}>
              Dismiss
            </Button>
          </Alert>
        )}

        {tab === "tenants" && (
          <div className="space-y-4">
            <DataTable
              columns={tenantColumns}
              data={tenants}
              emptyTitle="No registered tenants"
              emptyDescription="Provision your first tenant organization to get started."
              rightActions={
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setRegisterError(null);
                    setShowRegisterModal(true);
                  }}
                >
                  + Register Tenant
                </Button>
              }
              renderMobileCard={(t) => (
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-foreground">{t.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">{t.slug}</div>
                    </div>
                    <StatusBadge
                      label={t.status}
                      tone={t.status === "ACTIVE" ? "success" : "danger"}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Plan: {t.planCode}</span>
                    <span className="font-mono">{t.userCount} users</span>
                  </div>
                </div>
              )}
            />
          </div>
        )}

        {tab === "plans" && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {plans.map((p) => (
              <Card key={p.id} className="space-y-3 p-4">
                <div>
                  <div className="font-bold">
                    {p.name} ({p.code})
                  </div>
                  <div className="text-xs text-muted-foreground">{p.description}</div>
                </div>
                <div className="max-h-96 space-y-1.5 overflow-y-auto">
                  {p.features.map((f) => (
                    <label
                      key={f.featureKey}
                      className="flex items-center justify-between border-b border-border/60 py-1 text-xs"
                    >
                      <span className="font-mono">{f.featureKey}</span>
                      <Switch
                        checked={f.enabled}
                        onCheckedChange={async (checked) => {
                          try {
                            const res = await fetch(
                              `${PLATFORM_API_BASE}/plans/${p.id}/features/${f.featureKey}`,
                              {
                                method: "PUT",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ enabled: checked, limitValue: f.limitValue }),
                              }
                            );
                            if (!res.ok) {
                              const err = await res.json().catch(() => ({}));
                              const msg = err.message ?? "Feature dependency conflict";
                              setMessage(msg);
                              toast.error("Feature dependency conflict", { description: msg });
                              return;
                            }
                            toast.success(`Updated ${p.code} · ${f.featureKey}`);
                            await loadAll();
                          } catch {
                            toast.error("Failed to update feature");
                          }
                        }}
                      />
                    </label>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        )}

        {tab === "outbox" && (
          <Card className="divide-y divide-border overflow-hidden p-0">
            {outbox.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No outbox events"
                  description="No pending or failed outbox events."
                />
              </div>
            ) : (
              outbox.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between p-4 text-xs">
                  <div>
                    <div className="font-mono font-semibold">
                      {ev.eventType} ({ev.status})
                    </div>
                    <div className="text-muted-foreground">
                      Attempts: {ev.attempts} {ev.lastError ? `· ${ev.lastError}` : ""}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    onClick={async () => {
                      try {
                        const res = await fetch(`${PLATFORM_API_BASE}/outbox/${ev.id}/retry`, {
                          method: "POST",
                        });
                        if (!res.ok) {
                          toast.error("Failed to retry outbox event");
                          return;
                        }
                        toast.success("Outbox retry queued", { description: ev.eventType });
                        await loadAll();
                      } catch {
                        toast.error("Failed to retry outbox event");
                      }
                    }}
                  >
                    Retry
                  </Button>
                </div>
              ))
            )}
          </Card>
        )}

        {tab === "audit" && (
          <Card className="divide-y divide-border overflow-hidden p-0">
            {auditLogs.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No platform audit logs"
                  description="Operator actions will appear here."
                />
              </div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between p-3 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-primary">{log.action}</span>{" "}
                    <span className="text-muted-foreground">by {log.actorEmail}</span>
                  </div>
                  <span className="font-mono text-muted-foreground">
                    {new Date(log.occurredAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </Card>
        )}
      </div>

      <FormModal
        open={showRegisterModal}
        onOpenChange={setShowRegisterModal}
        title="Register New Tenant"
        maxWidthClass="sm:max-w-md"
        error={registerError}
        busy={registering}
        submitLabel={registering ? "Provisioning…" : "Register Tenant"}
        onSubmit={handleRegisterTenant}
      >
        <FormField label="Organization Name" required>
          <Input
            type="text"
            required
            value={tenantForm.tenantName}
            onChange={(e) => {
              const name = e.target.value;
              setTenantForm((prev) => ({
                ...prev,
                tenantName: name,
                tenantSlug: prev.tenantSlug
                  ? prev.tenantSlug
                  : name
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/^-|-$/g, ""),
              }));
            }}
            placeholder="Apex Precision Systems"
          />
        </FormField>

        <div className="grid grid-cols-3 gap-2">
          <FormField label="Tenant Slug" required className="col-span-2">
            <Input
              type="text"
              required
              value={tenantForm.tenantSlug}
              onChange={(e) => setTenantForm({ ...tenantForm, tenantSlug: e.target.value })}
              placeholder="apex-precision"
              className="font-mono"
            />
          </FormField>
          <FormField label="Currency">
            <CurrencySelect
              compact
              value={tenantForm.baseCurrency}
              onValueChange={(val) => setTenantForm({ ...tenantForm, baseCurrency: val })}
            />
          </FormField>
        </div>

        <FormField label="Plan">
          <Select
            value={tenantForm.planCode}
            onValueChange={(val) => setTenantForm({ ...tenantForm, planCode: val })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {plans.length === 0 ? (
                <SelectItem value="TRIAL">TRIAL</SelectItem>
              ) : (
                plans.map((p) => (
                  <SelectItem key={p.id} value={p.code}>
                    {p.name} ({p.code})
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="Administrator Name" required>
          <Input
            type="text"
            required
            value={tenantForm.adminFullName}
            onChange={(e) => setTenantForm({ ...tenantForm, adminFullName: e.target.value })}
            placeholder="Jordan Chen"
          />
        </FormField>

        <FormField label="Administrator Email" required>
          <Input
            type="email"
            required
            value={tenantForm.adminEmail}
            onChange={(e) => setTenantForm({ ...tenantForm, adminEmail: e.target.value })}
            placeholder="jordan@apex-precision.com"
          />
        </FormField>

        <FormField label="Password (min 8 chars)" required>
          <Input
            type="password"
            required
            minLength={8}
            value={tenantForm.adminPassword}
            onChange={(e) => setTenantForm({ ...tenantForm, adminPassword: e.target.value })}
          />
        </FormField>
      </FormModal>
    </div>
  );
}
