"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  ConfirmDialog,
  FormField,
  getApiFieldErrors,
  httpUrlSchema,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { FileText, Plus, Radio, Trash2, Webhook } from "lucide-react";

interface ReportTemplateView {
  id: string;
  name: string;
  entityType: string;
  templateHtml: string;
  pageSize: string;
  enabled: boolean;
}

interface WebhookSubscriptionView {
  id: string;
  name: string;
  targetUrl: string;
  eventTypes: string[];
  enabled: boolean;
  lastStatusCode: number | null;
  failureCount: number;
}

const DEFAULT_TPL_HTML = "<h1>{{name}}</h1><p>IPN: {{ipn}}</p>";

const templateSchema = z.object({
  name: trimmedRequired("Template Name", 150),
  entityType: z.enum(["PART", "PURCHASE_ORDER", "BUILD_ORDER", "SALES_ORDER"]),
  templateHtml: trimmedRequired("Handlebars XHTML", 50000).superRefine((html, ctx) => {
    if (typeof DOMParser === "undefined") return;
    const doc = new DOMParser().parseFromString(`<root>${html}</root>`, "application/xhtml+xml");
    if (doc.querySelector("parsererror")) {
      ctx.addIssue({
        code: "custom",
        message: "Template must be well-formed XHTML (check unclosed tags or entities)",
      });
    }
  }),
});

const webhookSchema = z.object({
  name: trimmedRequired("Webhook Name", 150),
  targetUrl: httpUrlSchema({ required: true, disallowLocal: true, max: 1024 }),
});

export default function IntegrationsSettingsPage() {
  const { hasFeature, hasPermission } = useEntitlements();

  const [templates, setTemplates] = useState<ReportTemplateView[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookSubscriptionView[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [tplName, setTplName] = useState("");
  const [tplEntity, setTplEntity] = useState("PART");
  const [tplHtml, setTplHtml] = useState(DEFAULT_TPL_HTML);
  const [savingTpl, setSavingTpl] = useState(false);
  const [tplErrors, setTplErrors] = useState<Record<string, string>>({});

  const [hookName, setHookName] = useState("");
  const [hookUrl, setHookUrl] = useState("");
  const [savingHook, setSavingHook] = useState(false);
  const [hookErrors, setHookErrors] = useState<Record<string, string>>({});

  const [sseStatus, setSseStatus] = useState<string>("Disconnected");
  const [sseEvents, setSseEvents] = useState<string[]>([]);
  const esRef = useRef<EventSource | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    null | { type: "template" | "webhook"; id: string; name: string }
  >(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [tpls, hooks] = await Promise.all([
        hasFeature("CUSTOM_REPORTS") ? apiFetch<ReportTemplateView[]>("/api/v1/reports/templates") : Promise.resolve([]),
        hasFeature("WEBHOOKS") ? apiFetch<WebhookSubscriptionView[]>("/api/v1/webhooks") : Promise.resolve([]),
      ]);
      setTemplates(tpls);
      setWebhooks(hooks);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load integration settings");
    }
  }, [hasFeature]);

  useEffect(() => {
    loadData();
    return () => {
      esRef.current?.close();
    };
  }, [loadData]);

  async function handleConnectSse() {
    if (sseStatus === "Connecting...") return;
    esRef.current?.close();
    setSseStatus("Connecting...");
    try {
      const { ticket } = await apiFetch<{ ticket: string }>("/api/v1/events/ticket", { method: "POST" });
      const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8080";
      const es = new EventSource(`${baseUrl}/api/v1/events?ticket=${encodeURIComponent(ticket)}`);
      esRef.current = es;
      es.addEventListener("connected", (e) => {
        setSseStatus("Connected");
        setSseEvents((prev) => [`connected: ${(e as MessageEvent).data}`, ...prev.slice(0, 9)]);
        toast.success("Connected to live event stream");
      });
      es.onerror = () => {
        setSseStatus("Error / Closed");
        toast.error("Live event stream disconnected");
        es.close();
        if (esRef.current === es) {
          esRef.current = null;
        }
      };
    } catch (err) {
      setSseStatus("Disconnected");
      toastApiError(err, "Failed to connect live stream");
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reports, Webhooks &amp; Real-Time Events</h1>
        <p className="text-sm text-muted-foreground">
          Manage custom PDF report templates, HMAC-signed webhooks, and live SSE event streams.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <FeatureGate feature="CUSTOM_REPORTS">
        <Card className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <FileText className="h-4 w-4 text-primary" /> Custom PDF Report Templates ({templates.length})
          </h2>
          {hasPermission("ADMIN:CREATE") && (
            <form
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                const parsed = validateWithZod(templateSchema, {
                  name: tplName,
                  entityType: tplEntity,
                  templateHtml: tplHtml,
                });
                if (!parsed.ok) {
                  setTplErrors(parsed.fieldErrors);
                  return;
                }
                setSavingTpl(true);
                setTplErrors({});
                try {
                  await apiFetch("/api/v1/reports/templates", {
                    method: "POST",
                    body: JSON.stringify({ ...parsed.data, pageSize: "A4" }),
                  });
                  setTplName("");
                  setTplHtml(DEFAULT_TPL_HTML);
                  toast.success("Report template created", { description: parsed.data.name });
                  await loadData();
                } catch (err) {
                  setTplErrors(getApiFieldErrors(err));
                  toastApiError(err, "Failed to create report template");
                } finally {
                  setSavingTpl(false);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <FormField label="Template Name" htmlFor="tpl-name" required error={tplErrors.name}>
                  <Input
                    id="tpl-name"
                    maxLength={150}
                    required
                    value={tplName}
                    onChange={(e) => {
                      setTplName(e.target.value);
                      setTplErrors((p) => ({ ...p, name: "" }));
                    }}
                    placeholder="Template name"
                  />
                </FormField>
                <FormField label="Entity Type" required error={tplErrors.entityType}>
                  <Select value={tplEntity} onValueChange={setTplEntity}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PART">PART</SelectItem>
                      <SelectItem value="PURCHASE_ORDER">PURCHASE_ORDER</SelectItem>
                      <SelectItem value="BUILD_ORDER">BUILD_ORDER</SelectItem>
                      <SelectItem value="SALES_ORDER">SALES_ORDER</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>
              <FormField
                label="Handlebars XHTML"
                htmlFor="tpl-html"
                required
                error={tplErrors.templateHtml}
              >
                <Textarea
                  id="tpl-html"
                  rows={2}
                  required
                  value={tplHtml}
                  onChange={(e) => {
                    setTplHtml(e.target.value);
                    setTplErrors((p) => ({ ...p, templateHtml: "" }));
                  }}
                  placeholder="Handlebars XHTML"
                  className="font-mono text-[12px]"
                />
              </FormField>
              <div className="flex justify-end">
                <Button type="submit" disabled={savingTpl}>
                  <Plus className="h-4 w-4" /> {savingTpl ? "Adding…" : "Add Template"}
                </Button>
              </div>
            </form>
          )}
          <div className="divide-y">
            {templates.map((t) => (
              <div key={t.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="text-sm font-medium">{t.name}</div>
                  <div className="font-mono text-xs text-muted-foreground">
                    {t.entityType} · {t.pageSize}
                  </div>
                </div>
                {hasPermission("ADMIN:DELETE") && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setDeleteTarget({ type: "template", id: t.id, name: t.name })}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      </FeatureGate>

      <FeatureGate feature="WEBHOOKS">
        <Card className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Webhook className="h-4 w-4 text-primary" /> Outbound Webhooks ({webhooks.length})
          </h2>
          {hasPermission("ADMIN:CREATE") && (
            <form
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                const parsed = validateWithZod(webhookSchema, {
                  name: hookName,
                  targetUrl: hookUrl,
                });
                if (!parsed.ok) {
                  setHookErrors(parsed.fieldErrors);
                  return;
                }
                setSavingHook(true);
                setError(null);
                setHookErrors({});
                try {
                  await apiFetch("/api/v1/webhooks", {
                    method: "POST",
                    body: JSON.stringify({
                      name: parsed.data.name,
                      targetUrl: parsed.data.targetUrl,
                      eventTypes: ["*"],
                    }),
                  });
                  setHookName("");
                  setHookUrl("");
                  toast.success("Webhook subscribed", { description: parsed.data.name });
                  await loadData();
                } catch (err) {
                  setHookErrors(getApiFieldErrors(err));
                  setError(err instanceof Error ? err.message : "Failed to create webhook");
                  toastApiError(err, "Failed to create webhook");
                } finally {
                  setSavingHook(false);
                }
              }}
              className="grid grid-cols-1 items-end gap-3 md:grid-cols-3"
            >
              <FormField label="Webhook Name" htmlFor="hook-name" required error={hookErrors.name}>
                <Input
                  id="hook-name"
                  maxLength={150}
                  required
                  value={hookName}
                  onChange={(e) => {
                    setHookName(e.target.value);
                    setHookErrors((p) => ({ ...p, name: "" }));
                  }}
                  placeholder="Webhook name"
                />
              </FormField>
              <FormField label="Target URL" htmlFor="hook-url" required error={hookErrors.targetUrl}>
                <Input
                  id="hook-url"
                  type="url"
                  maxLength={1024}
                  required
                  value={hookUrl}
                  onChange={(e) => {
                    setHookUrl(e.target.value);
                    setHookErrors((p) => ({ ...p, targetUrl: "" }));
                  }}
                  placeholder="https://hooks.example.com/ims"
                  className="font-mono"
                />
              </FormField>
              <Button type="submit" disabled={savingHook}>
                <Plus className="h-4 w-4" /> {savingHook ? "Subscribing…" : "Subscribe"}
              </Button>
            </form>
          )}
          <div className="divide-y">
            {webhooks.map((w) => (
              <div key={w.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium">{w.name}</div>
                  <div className="break-all font-mono text-xs text-muted-foreground">
                    {w.targetUrl} · Failures: {w.failureCount}
                  </div>
                </div>
                {hasPermission("ADMIN:DELETE") && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setDeleteTarget({ type: "webhook", id: w.id, name: w.name })}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      </FeatureGate>

      <FeatureGate feature="REALTIME">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Radio className="h-4 w-4 text-emerald-500" /> Real-Time SSE Stream ({sseStatus})
            </h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={sseStatus === "Connecting..."}
              onClick={handleConnectSse}
            >
              {sseStatus === "Connecting..." ? "Connecting…" : "Connect Live Stream"}
            </Button>
          </div>
          {sseEvents.length > 0 && (
            <div className="space-y-1 rounded-lg bg-muted/40 p-3 font-mono text-xs">
              {sseEvents.map((ev, idx) => (
                <div key={idx}>{ev}</div>
              ))}
            </div>
          )}
        </Card>
      </FeatureGate>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.type === "template" ? "report template" : "webhook"} ${deleteTarget?.name ?? ""}?`}
        description="This action cannot be undone."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          try {
            if (target.type === "template") {
              await apiFetch(`/api/v1/reports/templates/${target.id}`, { method: "DELETE" });
              toast.success("Report template deleted", { description: target.name });
            } else {
              await apiFetch(`/api/v1/webhooks/${target.id}`, { method: "DELETE" });
              toast.success("Webhook deleted", { description: target.name });
            }
            await loadData();
          } catch (err) {
            toastApiError(err, "Delete failed");
          }
        }}
      />
    </div>
  );
}
