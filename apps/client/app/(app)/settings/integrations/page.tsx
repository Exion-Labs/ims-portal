"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  toastApiError,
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

export default function IntegrationsSettingsPage() {
  const { hasFeature, hasPermission } = useEntitlements();

  const [templates, setTemplates] = useState<ReportTemplateView[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookSubscriptionView[]>([]);
  const [error, setError] = useState<string | null>(null);

  // New report template
  const [tplName, setTplName] = useState("");
  const [tplEntity, setTplEntity] = useState("PART");
  const [tplHtml, setTplHtml] = useState("<h1>{{name}}</h1><p>IPN: {{ipn}}</p>");

  // New webhook
  const [hookName, setHookName] = useState("");
  const [hookUrl, setHookUrl] = useState("");

  // SSE status
  const [sseStatus, setSseStatus] = useState<string>("Disconnected");
  const [sseEvents, setSseEvents] = useState<string[]>([]);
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
  }, [loadData]);

  async function handleConnectSse() {
    setSseStatus("Connecting...");
    try {
      const { ticket } = await apiFetch<{ ticket: string }>("/api/v1/events/ticket", { method: "POST" });
      const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8080";
      const es = new EventSource(`${baseUrl}/api/v1/events?ticket=${encodeURIComponent(ticket)}`);
      es.addEventListener("connected", (e) => {
        setSseStatus("Connected");
        setSseEvents((prev) => [`connected: ${(e as MessageEvent).data}`, ...prev.slice(0, 9)]);
        toast.success("Connected to live event stream");
      });
      es.onerror = () => {
        setSseStatus("Error / Closed");
        toast.error("Live event stream disconnected");
        es.close();
      };
    } catch (err) {
      setSseStatus(err instanceof Error ? err.message : "Failed to connect");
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
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch("/api/v1/reports/templates", {
                    method: "POST",
                    body: JSON.stringify({ name: tplName, entityType: tplEntity, templateHtml: tplHtml, pageSize: "A4" }),
                  });
                  const createdName = tplName;
                  setTplName("");
                  toast.success("Report template created", { description: createdName });
                  await loadData();
                } catch (err) {
                  toastApiError(err, "Failed to create report template");
                }
              }}
              className="grid grid-cols-1 gap-3 md:grid-cols-4"
            >
              <Input
                required
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Template name"
              />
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
              <Input
                required
                value={tplHtml}
                onChange={(e) => setTplHtml(e.target.value)}
                placeholder="Handlebars XHTML"
                className="font-mono"
              />
              <Button type="submit">
                <Plus className="h-4 w-4" /> Add Template
              </Button>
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
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                try {
                  await apiFetch("/api/v1/webhooks", {
                    method: "POST",
                    body: JSON.stringify({ name: hookName, targetUrl: hookUrl, eventTypes: ["*"] }),
                  });
                  const createdName = hookName;
                  setHookName("");
                  setHookUrl("");
                  toast.success("Webhook subscribed", { description: createdName });
                  await loadData();
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to create webhook");
                  toastApiError(err, "Failed to create webhook");
                }
              }}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <Input
                required
                value={hookName}
                onChange={(e) => setHookName(e.target.value)}
                placeholder="Webhook name"
              />
              <Input
                required
                type="url"
                value={hookUrl}
                onChange={(e) => setHookUrl(e.target.value)}
                placeholder="https://hooks.example.com/ims"
                className="font-mono"
              />
              <Button type="submit">
                <Plus className="h-4 w-4" /> Subscribe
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
            <Button type="button" variant="outline" size="sm" onClick={handleConnectSse}>
              Connect Live Stream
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
          setDeleteTarget(null);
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
