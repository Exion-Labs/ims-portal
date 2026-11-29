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
  useDebouncedValue,
} from "@ims/ui";
import type { PageResponse } from "@ims/api-client";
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
  const [tenantsPage, setTenantsPage] = useState<PageResponse<TenantSummary> | null>(null);
  const [tenantQuery, setTenantQuery] = useState("");
  const debouncedTenantQuery = useDebouncedValue(tenantQuery, 250);
  const [tenantPageIndex, setTenantPageIndex] = useState(0);
  const [tenantPageSize, setTenantPageSize] = useState(25);

  const [plans, setPlans] = useState<PlanView[]>([]);

  const [outboxPage, setOutboxPage] = useState<PageResponse<OutboxItem> | null>(null);
  const [outboxPageIndex, setOutboxPageIndex] = useState(0);
  const [outboxPageSize, setOutboxPageSize] = useState(25);

  const [auditPage, setAuditPage] = useState<PageResponse<PlatformAuditItem> | null>(null);
  const [auditPageIndex, setAuditPageIndex] = useState(0);
  const [auditPageSize, setAuditPageSize] = useState(25);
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

  const loadTenants = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        page: String(tenantPageIndex),
        size: String(tenantPageSize),
      });
      if (debouncedTenantQuery.trim()) params.set("q", debouncedTenantQuery.trim());
      const res = await fetch(`${PLATFORM_API_BASE}/tenants?${params.toString()}`);
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      setAuthed(true);
      if (res.ok) setTenantsPage(await res.json());
    } catch {
      // ignore initial check error
    }
  }, [tenantPageIndex, tenantPageSize, debouncedTenantQuery]);

  const loadPlans = useCallback(async () => {
    try {
      const res = await fetch(`${PLATFORM_API_BASE}/plans`);
      if (res.ok) setPlans(await res.json());
    } catch {
      // ignore
    }
  }, []);

  const loadOutbox = useCallback(async () => {
    try {
      const res = await fetch(
        `${PLATFORM_API_BASE}/outbox?page=${outboxPageIndex}&size=${outboxPageSize}`
      );
      if (res.ok) setOutboxPage(await res.json());
    } catch {
      // ignore
    }
  }, [outboxPageIndex, outboxPageSize]);

  const loadAudit = useCallback(async () => {
    try {
      const res = await fetch(
        `${PLATFORM_API_BASE}/audit-logs?page=${auditPageIndex}&size=${auditPageSize}`
      );
      if (res.ok) setAuditPage(await res.json());
    } catch {
      // ignore
    }
  }, [auditPageIndex, auditPageSize]);

  const loadAll = useCallback(async () => {
    if (tab === "tenants") await loadTenants();
    else if (tab === "plans") await loadPlans();
    else if (tab === "outbox") await loadOutbox();
    else if (tab === "audit") await loadAudit();
  }, [tab, loadTenants, loadPlans, loadOutbox, loadAudit]);

  useEffect(() => {
    loadTenants();
  }, [loadTenants]);

  useEffect(() => {
    if (!authed) return;
    if (tab === "plans") loadPlans();
    else if (tab === "outbox") loadOutbox();
    else if (tab === "audit") loadAudit();
  }, [authed, tab, loadPlans, loadOutbox, loadAudit]);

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
              data={tenantsPage?.content ?? []}
              emptyTitle="No registered tenants"
              emptyDescription="Provision your first tenant organization to get started."
              searchValue={tenantQuery}
              onSearchChange={(val) => {
                setTenantQuery(val);
                setTenantPageIndex(0);
              }}
              searchPlaceholder="Search tenants by name or slug…"
              pageIndex={tenantPageIndex}
              pageSize={tenantPageSize}
              onPageSizeChange={(next) => {
                setTenantPageSize(next);
                setTenantPageIndex(0);
              }}
              totalCount={tenantsPage?.totalElements}
              onPageChange={setTenantPageIndex}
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
          <DataTable
            columns={[
              {
                accessorKey: "eventType",
                header: "Event",
                cell: ({ row }) => (
                  <div>
                    <div className="font-mono text-xs font-semibold">
                      {row.original.eventType} ({row.original.status})
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Attempts: {row.original.attempts}
                      {row.original.lastError ? ` · ${row.original.lastError}` : ""}
                    </div>
                  </div>
                ),
              },
              {
                id: "actions",
                header: "",
                enableSorting: false,
                cell: ({ row }) => (
                  <div className="text-right">
                    <Button
                      type="button"
                      size="xs"
                      onClick={async () => {
                        try {
                          const res = await fetch(`${PLATFORM_API_BASE}/outbox/${row.original.id}/retry`, {
                            method: "POST",
                          });
                          if (!res.ok) {
                            toast.error("Failed to retry outbox event");
                            return;
                          }
                          toast.success("Outbox retry queued", { description: row.original.eventType });
                          await loadOutbox();
                        } catch {
                          toast.error("Failed to retry outbox event");
                        }
                      }}
                    >
                      Retry
                    </Button>
                  </div>
                ),
              },
            ]}
            data={outboxPage?.content ?? []}
            emptyTitle="No outbox events"
            emptyDescription="No pending or failed outbox events."
            pageIndex={outboxPageIndex}
            pageSize={outboxPageSize}
            onPageSizeChange={(next) => {
              setOutboxPageSize(next);
              setOutboxPageIndex(0);
            }}
            totalCount={outboxPage?.totalElements}
            onPageChange={setOutboxPageIndex}
            renderMobileCard={(ev) => (
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-mono font-semibold">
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
                      await loadOutbox();
                    } catch {
                      toast.error("Failed to retry outbox event");
                    }
                  }}
                >
                  Retry
                </Button>
              </div>
            )}
          />
        )}

        {tab === "audit" && (
          <DataTable
            columns={[
              {
                accessorKey: "action",
                header: "Action",
                cell: ({ row }) => (
                  <span className="font-mono text-xs font-semibold text-primary">
                    {row.original.action}
                  </span>
                ),
              },
              {
                accessorKey: "actorEmail",
                header: "Actor",
                cell: ({ row }) => (
                  <span className="text-xs text-muted-foreground">{row.original.actorEmail}</span>
                ),
              },
              {
                accessorKey: "occurredAt",
                header: "Timestamp",
                cell: ({ row }) => (
                  <span className="font-mono text-xs text-muted-foreground">
                    {new Date(row.original.occurredAt).toLocaleString()}
                  </span>
                ),
              },
            ]}
            data={auditPage?.content ?? []}
            emptyTitle="No platform audit logs"
            emptyDescription="Operator actions will appear here."
            pageIndex={auditPageIndex}
            pageSize={auditPageSize}
            onPageSizeChange={(next) => {
              setAuditPageSize(next);
              setAuditPageIndex(0);
            }}
            totalCount={auditPage?.totalElements}
            onPageChange={setAuditPageIndex}
            renderMobileCard={(log) => (
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-primary">{log.action}</div>
                  <div className="truncate text-muted-foreground">by {log.actorEmail}</div>
                </div>
                <span className="shrink-0 font-mono text-muted-foreground">
                  {new Date(log.occurredAt).toLocaleString()}
                </span>
              </div>
            )}
          />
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
