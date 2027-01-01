"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { TenantFeaturesSheet } from "@/components/tenant-features-sheet";
import { MaintenanceTab, useMaintenanceOverview } from "@/components/maintenance-tab";
import {
  Alert,
  AlertDescription,
  AuthCardLayout,
  Button,
  Card,
  type ColumnDef,
  Combobox,
  ConfirmDialog,
  CurrencySelect,
  DataTable,
  FormField,
  FormModal,
  ianaTimezoneSchema,
  Input,
  isoCurrencySchema,
  passwordSchema,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  strictEmailSchema,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  tenantSlugSchema,
  Textarea,
  toast,
  trimmedRequired,
  useDebouncedValue,
  validateWithZod,
  z,
} from "@ims/ui";
import type {
  CursorPage,
  PageResponse,
  PlatformAuditEntryDetailDto,
  PlatformAuditEntryDto,
} from "@ims/api-client";
import { Shield } from "lucide-react";

const PLATFORM_API_BASE = "/platform/api/platform/v1";
const isDev = process.env.NODE_ENV !== "production";

interface TenantSummary {
  id: string;
  name: string;
  slug: string;
  status: string;
  baseCurrency: string;
  businessVertical?: string;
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

const platformLoginSchema = z.object({
  email: strictEmailSchema,
  password: trimmedRequired("Password", 72),
});

const registerTenantSchema = z
  .object({
    tenantName: trimmedRequired("Organization Name", 200),
    tenantSlug: tenantSlugSchema,
    baseCurrency: isoCurrencySchema,
    businessVertical: trimmedRequired("Business Type", 32),
    timezone: ianaTimezoneSchema,
    address: trimmedRequired("Address", 500),
    phone: trimmedRequired("Phone Number", 80),
    adminFullName: trimmedRequired("Administrator Name", 200),
    adminEmail: strictEmailSchema,
    adminPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm the administrator password"),
  })
  .refine((d) => d.adminPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

const supportSessionSchema = z.object({
  reason: trimmedRequired("Support Reason", 500),
});

function deriveSlug(name: string): string {
  let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (slug.startsWith("-")) slug = slug.slice(1);
  if (slug.endsWith("-")) slug = slug.slice(0, -1);
  return slug.slice(0, 63);
}

export default function PlatformConsolePage() {
  const [authed, setAuthed] = useState(false);
  const [email, setEmail] = useState(isDev ? "platform@ims.dev" : "");
  const [password, setPassword] = useState(isDev ? "Password123!" : "");
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginFieldErrors, setLoginFieldErrors] = useState<Record<string, string>>({});

  const [tab, setTab] = useState<"tenants" | "plans" | "outbox" | "audit" | "maintenance">("tenants");
  const maintenance = useMaintenanceOverview(authed);
  const [tenantsPage, setTenantsPage] = useState<PageResponse<TenantSummary> | null>(null);
  const [tenantQuery, setTenantQuery] = useState("");
  const debouncedTenantQuery = useDebouncedValue(tenantQuery, 250);
  const [tenantPageIndex, setTenantPageIndex] = useState(0);
  const [tenantPageSize, setTenantPageSize] = useState(25);

  const [plans, setPlans] = useState<PlanView[]>([]);

  const [outboxPage, setOutboxPage] = useState<PageResponse<OutboxItem> | null>(null);
  const [outboxPageIndex, setOutboxPageIndex] = useState(0);
  const [outboxPageSize, setOutboxPageSize] = useState(25);

  const [auditCursorPage, setAuditCursorPage] = useState<CursorPage<PlatformAuditEntryDto> | null>(null);
  const [auditCursorStack, setAuditCursorStack] = useState<(string | null)[]>([null]);
  const [auditActionFilter, setAuditActionFilter] = useState("");
  const [auditOutcomeFilter, setAuditOutcomeFilter] = useState("");
  const [auditSearchFilter, setAuditSearchFilter] = useState("");
  const [selectedPlatformAudit, setSelectedPlatformAudit] = useState<PlatformAuditEntryDetailDto | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registerFieldErrors, setRegisterFieldErrors] = useState<Record<string, string>>({});
  const [registering, setRegistering] = useState(false);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [tenantForm, setTenantForm] = useState({
    tenantName: "",
    tenantSlug: "",
    baseCurrency: "LKR",
    businessVertical: "TRADE_SPAREPARTS",
    timezone:
      typeof Intl !== "undefined"
        ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
        : "UTC",
    address: "",
    phone: "",
    adminFullName: "",
    adminEmail: "",
    adminPassword: "",
    confirmPassword: "",
  });

  const [statusTarget, setStatusTarget] = useState<{
    tenant: TenantSummary;
    nextStatus: "ACTIVE" | "SUSPENDED";
  } | null>(null);
  const [planTarget, setPlanTarget] = useState<{
    tenant: TenantSummary;
    planCode: string;
  } | null>(null);
  const [supportTarget, setSupportTarget] = useState<TenantSummary | null>(null);
  const [featuresTarget, setFeaturesTarget] = useState<TenantSummary | null>(null);
  const [supportReason, setSupportReason] = useState("");
  const [supportError, setSupportError] = useState<string | null>(null);
  const [supportFieldErrors, setSupportFieldErrors] = useState<Record<string, string>>({});

  const timezoneOptions = useMemo(() => {
    try {
      const supported =
        (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone") ??
        [];
      const list = supported.includes("UTC") ? supported : ["UTC", ...supported];
      if (tenantForm.timezone && !list.includes(tenantForm.timezone)) {
        list.unshift(tenantForm.timezone);
      }
      return list.map((tz) => ({ value: tz, label: tz }));
    } catch {
      return [{ value: "UTC", label: "UTC" }];
    }
  }, [tenantForm.timezone]);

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
      const currentCursor = auditCursorStack[auditCursorStack.length - 1] ?? null;
      const res = await fetch(`${PLATFORM_API_BASE}/audit-logs/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cursor: currentCursor,
          size: 25,
          action: auditActionFilter || null,
          outcome: auditOutcomeFilter || null,
          search: auditSearchFilter.trim() || null,
        }),
      });
      if (res.ok) setAuditCursorPage(await res.json());
    } catch {
      // ignore
    }
  }, [auditCursorStack, auditActionFilter, auditOutcomeFilter, auditSearchFilter]);

  const openPlatformAuditDetail = useCallback(async (id: string) => {
    try {
      const res = await fetch(`${PLATFORM_API_BASE}/audit-logs/${id}`);
      if (res.ok) {
        setSelectedPlatformAudit(await res.json());
      }
    } catch {
      // ignore
    }
  }, []);

  const loadAll = useCallback(async () => {
    if (tab === "tenants") await loadTenants();
    else if (tab === "plans") await loadPlans();
    else if (tab === "outbox") await loadOutbox();
    else if (tab === "audit") await loadAudit();
  }, [tab, loadTenants, loadPlans, loadOutbox, loadAudit]);

  useEffect(() => {
    void loadTenants();
  }, [loadTenants]);

  useEffect(() => {
    if (!authed) return;
    if (tab === "plans") void loadPlans();
    else if (tab === "outbox") void loadOutbox();
    else if (tab === "audit") void loadAudit();
  }, [authed, tab, loadPlans, loadOutbox, loadAudit]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(platformLoginSchema, { email, password });
    if (!parsed.ok) {
      setLoginFieldErrors(parsed.fieldErrors);
      setLoginError(parsed.firstError);
      return;
    }

    setLoggingIn(true);
    setLoginError(null);
    setLoginFieldErrors({});
    try {
      const res = await fetch(`${PLATFORM_API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        const msg = d.message ?? "Invalid platform operator credentials";
        setLoginError(msg);
        toast.error(msg);
        return;
      }
      setAuthed(true);
      toast.success("Signed in to Platform Console");
      await loadAll();
    } catch {
      setLoginError("Unable to reach platform authentication server");
      toast.error("Unable to reach platform authentication server");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleRegisterTenant(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(registerTenantSchema, tenantForm);
    if (!parsed.ok) {
      setRegisterFieldErrors(parsed.fieldErrors);
      setRegisterError(parsed.firstError);
      return;
    }

    setRegisterError(null);
    setRegisterFieldErrors({});
    setRegistering(true);
    try {
      const res = await fetch(`${PLATFORM_API_BASE}/tenants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantName: parsed.data.tenantName,
          tenantSlug: parsed.data.tenantSlug,
          baseCurrency: parsed.data.baseCurrency,
          planCode: "PRO",
          businessVertical: parsed.data.businessVertical,
          timezone: parsed.data.timezone,
          address: parsed.data.address,
          phone: parsed.data.phone,
          adminFullName: parsed.data.adminFullName,
          adminEmail: parsed.data.adminEmail,
          adminPassword: parsed.data.adminPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.message ?? "Failed to register tenant";
        setRegisterFieldErrors(data.fields ?? {});
        setRegisterError(msg);
        toast.error("Failed to register tenant", { description: msg });
        return;
      }
      setShowRegisterModal(false);
      setSlugManuallyEdited(false);
      setTenantForm({
        tenantName: "",
        tenantSlug: "",
        baseCurrency: "LKR",
        businessVertical: "TRADE_SPAREPARTS",
        timezone:
          typeof Intl !== "undefined"
            ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
            : "UTC",
        address: "",
    phone: "",
    adminFullName: "",
        adminEmail: "",
        adminPassword: "",
        confirmPassword: "",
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

  async function handleStartSupportSession(e: React.FormEvent) {
    e.preventDefault();
    if (!supportTarget) return;
    const parsed = validateWithZod(supportSessionSchema, { reason: supportReason });
    if (!parsed.ok) {
      setSupportFieldErrors(parsed.fieldErrors);
      setSupportError(parsed.firstError);
      return;
    }

    setSupportError(null);
    setSupportFieldErrors({});
    const target = supportTarget;
    const res = await fetch(`${PLATFORM_API_BASE}/tenants/${target.id}/support-sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: parsed.data.reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.message ?? "Failed to start support session";
      setSupportError(msg);
      toast.error(msg);
      return;
    }
    setSupportTarget(null);
    setSupportReason("");
    setMessage(`Started support session ${data.sessionId} for ${target.slug}`);
    toast.warning("Support session started", {
      description: `Session ${data.sessionId} for ${target.slug} (audited)`,
    });
    await loadAll();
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
              disabled={busyKey === `plan-${t.id}`}
              onValueChange={(planCode) => {
                if (planCode !== t.planCode) {
                  setPlanTarget({ tenant: t, planCode });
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
          const nextStatus = t.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
          return (
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setFeaturesTarget(t)}
              >
                Features
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={busyKey === `status-${t.id}`}
                onClick={() => setStatusTarget({ tenant: t, nextStatus })}
              >
                {t.status === "ACTIVE" ? "Suspend" : "Activate"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={busyKey === `snap-${t.id}`}
                onClick={async () => {
                  setBusyKey(`snap-${t.id}`);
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
                  } finally {
                    setBusyKey(null);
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
                onClick={() => {
                  setSupportReason("");
                  setSupportError(null);
                  setSupportFieldErrors({});
                  setSupportTarget(t);
                }}
              >
                Support Session
              </Button>
            </div>
          );
        },
      },
    ],
    [plans, busyKey]
  );

  if (!authed) {
    return (
      <AuthCardLayout
        icon={<Shield className="h-5 w-5" />}
        title="IMS Platform Admin Console"
        subtitle="Sign in with your operator account."
        error={loginError}
      >
        <form onSubmit={handleLogin} noValidate className="space-y-4">
          <FormField label="Email" htmlFor="platform-email" required error={loginFieldErrors.email}>
            <Input
              id="platform-email"
              type="email"
              autoComplete="email"
              maxLength={255}
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setLoginError(null);
                setLoginFieldErrors((p) => ({ ...p, email: "" }));
              }}
            />
          </FormField>
          <FormField
            label="Password"
            htmlFor="platform-password"
            required
            error={loginFieldErrors.password}
          >
            <Input
              id="platform-password"
              type="password"
              autoComplete="current-password"
              maxLength={72}
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setLoginError(null);
                setLoginFieldErrors((p) => ({ ...p, password: "" }));
              }}
            />
          </FormField>
          <Button type="submit" disabled={loggingIn} className="w-full">
            {loggingIn ? "Signing In…" : "Sign In"}
          </Button>
        </form>
      </AuthCardLayout>
    );
  }

  return (
    <div className="min-h-dvh bg-background p-3 text-foreground sm:p-6">
      {maintenance.overview?.current?.status === "ACTIVE" && (
        <div role="status" className="sticky top-0 z-20 mb-4 flex flex-wrap items-center justify-center gap-3 rounded-md bg-[var(--status-danger-bg)] px-4 py-2 text-sm font-medium text-[var(--status-danger-fg)]">
          Maintenance is active. All customers are locked out.
          {tab !== "maintenance" && (
            <Button type="button" variant="link" size="xs" onClick={() => setTab("maintenance")}>
              Open maintenance
            </Button>
          )}
        </div>
      )}
      {maintenance.unreachable && (
        <Alert className="mb-4">
          <AlertDescription>The backend cannot be reached. It may be restarting.</AlertDescription>
        </Alert>
      )}
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div>
            <h1 className="text-2xl font-bold">IMS Platform Control Plane</h1>
            <p className="text-xs text-muted-foreground">
              Tenants, Plan Entitlements, Support Impersonation, Outbox &amp; Maintenance
            </p>
          </div>
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList>
              {(["tenants", "plans", "outbox", "audit", "maintenance"] as const).map((t) => (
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

        {tab === "maintenance" && (
          <MaintenanceTab overview={maintenance.overview} onChange={maintenance.setOverview} />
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
                    setRegisterFieldErrors({});
                    setSlugManuallyEdited(false);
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
                    <span>Type: {t.businessVertical === "SALON" ? "Salon" : "Spare Parts"}</span>
                    <span className="font-mono">{t.userCount} users</span>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => setFeaturesTarget(t)}
                    >
                      Features
                    </Button>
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
                  {p.features.map((f) => {
                    const featureBusy = busyKey === `feat-${p.id}-${f.featureKey}`;
                    return (
                      <div
                        key={f.featureKey}
                        className="flex items-center justify-between gap-2 border-b border-border/60 py-1 text-xs"
                      >
                        <span className="truncate font-mono">{f.featureKey}</span>
                        <div className="flex items-center gap-2">
                          {f.limitValue !== null && (
                            <Input
                              type="number"
                              min={0}
                              step={1}
                              disabled={featureBusy}
                              defaultValue={f.limitValue}
                              aria-label={`${p.code} ${f.featureKey} limit`}
                              className="h-6 w-20 px-1.5 text-right font-mono text-[11px]"
                              onBlur={async (e) => {
                                const raw = e.target.value.trim();
                                const parsedVal = Number(raw);
                                if (
                                  raw === "" ||
                                  !Number.isInteger(parsedVal) ||
                                  parsedVal < 0 ||
                                  parsedVal === f.limitValue
                                ) {
                                  e.target.value = String(f.limitValue);
                                  return;
                                }
                                setBusyKey(`feat-${p.id}-${f.featureKey}`);
                                try {
                                  const res = await fetch(
                                    `${PLATFORM_API_BASE}/plans/${p.id}/features/${f.featureKey}`,
                                    {
                                      method: "PUT",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({
                                        enabled: f.enabled,
                                        limitValue: parsedVal,
                                      }),
                                    }
                                  );
                                  if (!res.ok) {
                                    const err = await res.json().catch(() => ({}));
                                    toast.error(err.message ?? "Failed to update limit");
                                    e.target.value = String(f.limitValue);
                                    return;
                                  }
                                  toast.success(`Updated ${p.code} · ${f.featureKey} limit`);
                                  await loadAll();
                                } finally {
                                  setBusyKey(null);
                                }
                              }}
                            />
                          )}
                          <Switch
                            checked={f.enabled}
                            disabled={featureBusy}
                            onCheckedChange={async (checked) => {
                              setBusyKey(`feat-${p.id}-${f.featureKey}`);
                              try {
                                const res = await fetch(
                                  `${PLATFORM_API_BASE}/plans/${p.id}/features/${f.featureKey}`,
                                  {
                                    method: "PUT",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      enabled: checked,
                                      limitValue: f.limitValue,
                                    }),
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
                              } finally {
                                setBusyKey(null);
                              }
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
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
                      disabled={busyKey === `outbox-${row.original.id}`}
                      onClick={async () => {
                        setBusyKey(`outbox-${row.original.id}`);
                        try {
                          const res = await fetch(
                            `${PLATFORM_API_BASE}/outbox/${row.original.id}/retry`,
                            { method: "POST" }
                          );
                          if (!res.ok) {
                            toast.error("Failed to retry outbox event");
                            return;
                          }
                          toast.success("Outbox retry queued", {
                            description: row.original.eventType,
                          });
                          await loadOutbox();
                        } catch {
                          toast.error("Failed to retry outbox event");
                        } finally {
                          setBusyKey(null);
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
                  disabled={busyKey === `outbox-${ev.id}`}
                  onClick={async () => {
                    setBusyKey(`outbox-${ev.id}`);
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
                    } finally {
                      setBusyKey(null);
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
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-lg border border-border bg-card p-3">
              <input
                type="text"
                value={auditSearchFilter}
                onChange={(e) => {
                  setAuditSearchFilter(e.target.value);
                  setAuditCursorStack([null]);
                }}
                placeholder="Search actor email, target, reason..."
                className="rounded-md border border-border bg-background px-2.5 py-1.5 text-sm sm:col-span-2"
              />
              <input
                type="text"
                value={auditActionFilter}
                onChange={(e) => {
                  setAuditActionFilter(e.target.value);
                  setAuditCursorStack([null]);
                }}
                placeholder="Action (e.g. LOGIN, TENANT_CREATED)"
                className="rounded-md border border-border bg-background px-2.5 py-1.5 text-sm"
              />
              <select
                value={auditOutcomeFilter}
                onChange={(e) => {
                  setAuditOutcomeFilter(e.target.value);
                  setAuditCursorStack([null]);
                }}
                className="rounded-md border border-border bg-background px-2.5 py-1.5 text-sm"
              >
                <option value="">All Outcomes</option>
                <option value="SUCCESS">Success</option>
                <option value="REJECTED">Rejected</option>
                <option value="FAILED">Failed</option>
              </select>
            </div>

            <DataTable
              columns={[
                {
                  accessorKey: "occurredAt",
                  header: "Occurred",
                  cell: ({ row }) => (
                    <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(row.original.occurredAt).toLocaleString()}
                    </span>
                  ),
                },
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
                  accessorKey: "outcome",
                  header: "Outcome",
                  cell: ({ row }) => (
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        row.original.outcome === "SUCCESS"
                          ? "bg-emerald-500/15 text-emerald-700"
                          : row.original.outcome === "REJECTED"
                            ? "bg-amber-500/15 text-amber-700"
                            : "bg-red-500/15 text-red-700"
                      }`}
                    >
                      {row.original.outcome}
                    </span>
                  ),
                },
                {
                  accessorKey: "actorEmail",
                  header: "Actor",
                  cell: ({ row }) => (
                    <span className="text-xs">{row.original.actorEmail || row.original.actorType}</span>
                  ),
                },
                {
                  accessorKey: "targetType",
                  header: "Target",
                  cell: ({ row }) => (
                    <span className="text-xs text-muted-foreground">
                      {row.original.targetLabel || row.original.targetType || "—"}
                    </span>
                  ),
                },
                {
                  id: "details",
                  header: "",
                  cell: ({ row }) => (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        void openPlatformAuditDetail(row.original.id);
                      }}
                    >
                      Details
                    </Button>
                  ),
                },
              ]}
              data={auditCursorPage?.content ?? []}
              emptyTitle="No platform audit logs"
              emptyDescription="Operator actions and failed tenant lookups will appear here."
              renderMobileCard={(log) => (
                <button
                  type="button"
                  className="w-full text-left flex items-center justify-between gap-2 text-xs cursor-pointer"
                  onClick={() => void openPlatformAuditDetail(log.id)}
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-primary">{log.action}</div>
                    <div className="truncate text-muted-foreground">
                      {log.actorEmail || log.actorType} · {log.outcome}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-muted-foreground">
                    {new Date(log.occurredAt).toLocaleString()}
                  </span>
                </button>
              )}
            />

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Page {auditCursorStack.length}</span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={auditCursorStack.length <= 1}
                  onClick={() =>
                    setAuditCursorStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev))
                  }
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!auditCursorPage?.hasMore || !auditCursorPage?.nextCursor}
                  onClick={() => {
                    if (auditCursorPage?.nextCursor) {
                      setAuditCursorStack((prev) => [...prev, auditCursorPage.nextCursor]);
                    }
                  }}
                >
                  Next
                </Button>
              </div>
            </div>

            {selectedPlatformAudit && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                <button
                  type="button"
                  aria-label="Close audit detail modal"
                  className="fixed inset-0 bg-black/50"
                  onClick={() => setSelectedPlatformAudit(null)}
                />
                <dialog
                  open
                  aria-modal="true"
                  className="relative z-10 max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-xl space-y-4 text-sm m-0"
                >
                  <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
                    <div>
                      <h3 className="text-base font-semibold">
                        {selectedPlatformAudit.action} · {selectedPlatformAudit.outcome}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Seq #{selectedPlatformAudit.auditSeq} ·{" "}
                        {new Date(selectedPlatformAudit.occurredAt).toLocaleString()}
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setSelectedPlatformAudit(null)}>
                      Close
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-muted-foreground block">Actor</span>
                      <span className="font-medium">
                        {selectedPlatformAudit.actorEmail || selectedPlatformAudit.actorType}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Target</span>
                      <span className="font-medium">
                        {selectedPlatformAudit.targetLabel || selectedPlatformAudit.targetType || "—"}
                      </span>
                    </div>
                    {selectedPlatformAudit.reason && (
                      <div className="col-span-2">
                        <span className="text-muted-foreground block">Reason</span>
                        <span>{selectedPlatformAudit.reason}</span>
                      </div>
                    )}
                    <div>
                      <span className="text-muted-foreground block">IP / Request ID</span>
                      <span className="font-mono">
                        {selectedPlatformAudit.ip || "—"} / {selectedPlatformAudit.requestId || "—"}
                      </span>
                    </div>
                  </div>

                  {selectedPlatformAudit.properties.length > 0 && (
                    <div className="overflow-x-auto rounded border border-border">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-muted/50 border-b border-border">
                          <tr>
                            <th className="p-2 font-medium">Property</th>
                            <th className="p-2 font-medium">Before</th>
                            <th className="p-2 font-medium">After</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {selectedPlatformAudit.properties.map((p) => (
                            <tr key={p.name}>
                              <td className="p-2 font-medium">{p.name}</td>
                              <td className="p-2 font-mono">{JSON.stringify(p.before)}</td>
                              <td className="p-2 font-mono">{JSON.stringify(p.after)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {selectedPlatformAudit.details &&
                    Object.keys(selectedPlatformAudit.details).length > 0 && (
                      <pre className="rounded bg-muted/40 p-3 text-xs font-mono overflow-x-auto">
                        {JSON.stringify(selectedPlatformAudit.details, null, 2)}
                      </pre>
                    )}
                </dialog>
              </div>
            )}
          </div>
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
        <FormField
          label="Organization Name"
          htmlFor="reg-org-name"
          required
          error={registerFieldErrors.tenantName}
        >
          <Input
            id="reg-org-name"
            type="text"
            maxLength={200}
            required
            value={tenantForm.tenantName}
            onChange={(e) => {
              const name = e.target.value;
              setRegisterFieldErrors((p) => ({
                ...p,
                tenantName: "",
                ...(!slugManuallyEdited ? { tenantSlug: "" } : {}),
              }));
              setTenantForm((prev) => ({
                ...prev,
                tenantName: name,
                tenantSlug: slugManuallyEdited ? prev.tenantSlug : deriveSlug(name),
              }));
            }}
            placeholder="Apex Precision Systems"
          />
        </FormField>

        <div className="grid grid-cols-3 gap-2">
          <FormField
            label="Tenant Slug"
            htmlFor="reg-slug"
            required
            className="col-span-2"
            error={registerFieldErrors.tenantSlug}
          >
            <Input
              id="reg-slug"
              type="text"
              maxLength={63}
              required
              value={tenantForm.tenantSlug}
              onChange={(e) => {
                setSlugManuallyEdited(true);
                setRegisterFieldErrors((p) => ({ ...p, tenantSlug: "" }));
                setTenantForm({ ...tenantForm, tenantSlug: e.target.value.toLowerCase() });
              }}
              placeholder="apex-precision"
              className="font-mono"
            />
          </FormField>
          <FormField label="Currency" error={registerFieldErrors.baseCurrency}>
            <CurrencySelect
              compact
              value={tenantForm.baseCurrency}
              onValueChange={(val) => setTenantForm({ ...tenantForm, baseCurrency: val })}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <FormField label="Business Type" error={registerFieldErrors.businessVertical}>
            <Select
              value={tenantForm.businessVertical}
              onValueChange={(val) => setTenantForm({ ...tenantForm, businessVertical: val })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="TRADE_SPAREPARTS">Spare Parts &amp; Trade</SelectItem>
                <SelectItem value="SALON">Salon &amp; Wellness</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Timezone" required error={registerFieldErrors.timezone}>
            <Combobox
              value={tenantForm.timezone}
              onValueChange={(val) => {
                setRegisterFieldErrors((p) => ({ ...p, timezone: "" }));
                setTenantForm({ ...tenantForm, timezone: val });
              }}
              placeholder="Select timezone…"
              searchPlaceholder="Search IANA timezones…"
              options={timezoneOptions}
            />
          </FormField>
        </div>

        <FormField
          label="Address"
          htmlFor="reg-address"
          required
          hint="Printed on customer bills"
          error={registerFieldErrors.address}
        >
          <Textarea
            id="reg-address"
            rows={2}
            maxLength={500}
            required
            value={tenantForm.address}
            onChange={(e) => {
              setRegisterFieldErrors((p) => ({ ...p, address: "" }));
              setTenantForm({ ...tenantForm, address: e.target.value });
            }}
          />
        </FormField>

        <FormField
          label="Phone Number"
          htmlFor="reg-phone"
          required
          hint="Printed on customer bills"
          error={registerFieldErrors.phone}
        >
          <Input
            id="reg-phone"
            type="text"
            maxLength={80}
            required
            value={tenantForm.phone}
            onChange={(e) => {
              setRegisterFieldErrors((p) => ({ ...p, phone: "" }));
              setTenantForm({ ...tenantForm, phone: e.target.value });
            }}
          />
        </FormField>

        <FormField
          label="Administrator Name"
          htmlFor="reg-admin-name"
          required
          error={registerFieldErrors.adminFullName}
        >
          <Input
            id="reg-admin-name"
            type="text"
            maxLength={200}
            required
            value={tenantForm.adminFullName}
            onChange={(e) => {
              setRegisterFieldErrors((p) => ({ ...p, adminFullName: "" }));
              setTenantForm({ ...tenantForm, adminFullName: e.target.value });
            }}
            placeholder="Jordan Chen"
          />
        </FormField>

        <FormField
          label="Administrator Email"
          htmlFor="reg-admin-email"
          required
          error={registerFieldErrors.adminEmail}
        >
          <Input
            id="reg-admin-email"
            type="email"
            maxLength={255}
            required
            value={tenantForm.adminEmail}
            onChange={(e) => {
              setRegisterFieldErrors((p) => ({ ...p, adminEmail: "" }));
              setTenantForm({ ...tenantForm, adminEmail: e.target.value });
            }}
            placeholder="jordan@apex-precision.com"
          />
        </FormField>

        <div className="grid grid-cols-2 gap-2">
          <FormField
            label="Password"
            htmlFor="reg-admin-password"
            required
            hint="8–72 chars"
            error={registerFieldErrors.adminPassword}
          >
            <Input
              id="reg-admin-password"
              type="password"
              minLength={8}
              maxLength={72}
              required
              value={tenantForm.adminPassword}
              onChange={(e) => {
                setRegisterFieldErrors((p) => ({ ...p, adminPassword: "" }));
                setTenantForm({ ...tenantForm, adminPassword: e.target.value });
              }}
            />
          </FormField>
          <FormField
            label="Confirm Password"
            htmlFor="reg-admin-confirm"
            required
            error={registerFieldErrors.confirmPassword}
          >
            <Input
              id="reg-admin-confirm"
              type="password"
              minLength={8}
              maxLength={72}
              required
              value={tenantForm.confirmPassword}
              onChange={(e) => {
                setRegisterFieldErrors((p) => ({ ...p, confirmPassword: "" }));
                setTenantForm({ ...tenantForm, confirmPassword: e.target.value });
              }}
            />
          </FormField>
        </div>
      </FormModal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => !open && setStatusTarget(null)}
        title={`${statusTarget?.nextStatus === "SUSPENDED" ? "Suspend" : "Activate"} tenant ${statusTarget?.tenant.slug ?? ""}?`}
        description={
          statusTarget?.nextStatus === "SUSPENDED"
            ? "Users in this tenant will immediately lose access until reactivated."
            : "Users in this tenant will regain access to their workspace."
        }
        variant={statusTarget?.nextStatus === "SUSPENDED" ? "destructive" : "default"}
        confirmLabel={statusTarget?.nextStatus === "SUSPENDED" ? "Suspend Tenant" : "Activate Tenant"}
        onConfirm={async () => {
          if (!statusTarget) return;
          const { tenant, nextStatus } = statusTarget;
          setBusyKey(`status-${tenant.id}`);
          try {
            const res = await fetch(`${PLATFORM_API_BASE}/tenants/${tenant.id}/status`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: nextStatus }),
            });
            if (!res.ok) {
              toast.error("Failed to update tenant status");
              return;
            }
            toast.success(`Tenant ${tenant.slug} is now ${nextStatus}`);
            await loadAll();
          } catch {
            toast.error("Failed to update tenant status");
          } finally {
            setBusyKey(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(planTarget)}
        onOpenChange={(open) => !open && setPlanTarget(null)}
        title={`Change plan for ${planTarget?.tenant.slug ?? ""} to ${planTarget?.planCode ?? ""}?`}
        description="Feature entitlements and usage quotas will be updated immediately."
        variant="default"
        confirmLabel="Update Plan"
        onConfirm={async () => {
          if (!planTarget) return;
          const { tenant, planCode } = planTarget;
          setBusyKey(`plan-${tenant.id}`);
          try {
            const res = await fetch(`${PLATFORM_API_BASE}/tenants/${tenant.id}/plan`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ planCode }),
            });
            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              toast.error("Failed to update plan", { description: err.message });
              return;
            }
            setMessage(`Updated ${tenant.slug} plan to ${planCode}`);
            toast.success(`Updated ${tenant.slug} plan to ${planCode}`);
            await loadAll();
          } catch {
            toast.error("Failed to update plan");
          } finally {
            setBusyKey(null);
          }
        }}
      />

      <FormModal
        open={Boolean(supportTarget)}
        onOpenChange={(open) => !open && setSupportTarget(null)}
        title={`Start Support Session · ${supportTarget?.slug ?? ""}`}
        description="Provide an audited support reason before impersonating this tenant."
        maxWidthClass="sm:max-w-md"
        error={supportError}
        submitLabel="Start Session"
        onSubmit={handleStartSupportSession}
      >
        <FormField
          label="Audit Reason"
          htmlFor="support-reason"
          required
          error={supportFieldErrors.reason}
        >
          <Textarea
            id="support-reason"
            rows={3}
            maxLength={500}
            required
            value={supportReason}
            onChange={(e) => {
              setSupportReason(e.target.value);
              setSupportError(null);
              setSupportFieldErrors({});
            }}
            placeholder="e.g. Investigating ticket #1428 stock sync discrepancy"
          />
        </FormField>
      </FormModal>

      <TenantFeaturesSheet
        apiBase={PLATFORM_API_BASE}
        tenant={featuresTarget}
        open={Boolean(featuresTarget)}
        onOpenChange={(open) => !open && setFeaturesTarget(null)}
      />
    </div>
  );
}
