"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Button,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  StatusBadge,
  Switch,
  toast,
} from "@ims/ui";

interface EffectiveFeatureDto {
  featureKey: string;
  type: "BOOLEAN" | "LIMIT";
  enabled: boolean;
  limitValue: number | null;
  source: "CORE" | "PLAN" | "OVERRIDE" | "OVERRIDE_TRIAL";
  overrideReason: string | null;
  overrideExpiresAt: string | null;
  description: string;
}

export function TenantFeaturesSheet({
  apiBase,
  tenant,
  open,
  onOpenChange,
}: {
  apiBase: string;
  tenant: { id: string; name: string; slug: string; businessVertical?: string } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [features, setFeatures] = useState<EffectiveFeatureDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeTenantId = useRef<string | null>(null);
  const latestRequest = useRef(0);

  const loadFeatures = useCallback(async () => {
    // An override saved for a previous tenant must not reload that tenant into the sheet.
    if (!tenant || activeTenantId.current !== tenant.id) return;
    const request = ++latestRequest.current;
    const isCurrent = () => latestRequest.current === request;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/tenants/${tenant.id}/features`);
      const data = await res.json().catch(() => null);
      if (!isCurrent()) return;
      if (!res.ok) {
        setError(data?.message ?? "Failed to load tenant features");
        return;
      }
      setFeatures(Array.isArray(data) ? data : []);
    } catch {
      if (isCurrent()) setError("Network error while loading tenant features");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [apiBase, tenant]);

  useEffect(() => {
    if (!open || !tenant) return;
    activeTenantId.current = tenant.id;
    setFeatures([]);
    void loadFeatures();
    return () => {
      activeTenantId.current = null;
      latestRequest.current++;
    };
  }, [open, tenant, loadFeatures]);

  async function updateOverride(
    feature: EffectiveFeatureDto,
    enabled: boolean,
    limitValue: number | null
  ) {
    if (!tenant) return;
    setBusyKey(feature.featureKey);
    try {
      const res = await fetch(
        `${apiBase}/tenants/${tenant.id}/features/${feature.featureKey}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            enabled,
            limitValue,
            reason: "Updated from Platform Console",
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error("Failed to update feature", {
          description: err.message ?? "The server did not give a reason. Reload to check the current setting.",
        });
        return;
      }
      toast.success(`${tenant.slug} · ${feature.featureKey}`, {
        description:
          feature.type === "LIMIT"
            ? `Limit updated to ${limitValue}`
            : enabled
              ? "Enabled for this tenant"
              : "Disabled for this tenant",
      });
      await loadFeatures();
    } catch {
      toast.error("Network error while updating feature");
    } finally {
      setBusyKey(null);
    }
  }

  const booleanFeatures = features.filter((f) => f.type === "BOOLEAN");
  const limitFeatures = features.filter((f) => f.type === "LIMIT");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full max-w-[500px] flex-col gap-0 p-0">
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle>Tenant Feature Overrides</SheetTitle>
          <SheetDescription>
            {tenant ? (
              <>
                Customize modules and limits for{" "}
                <span className="font-mono font-medium text-foreground">{tenant.slug}</span>{" "}
                without affecting any other tenant.
              </>
            ) : null}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="py-10 text-center text-[13px] text-muted-foreground">
              Loading feature entitlements…
            </div>
          ) : error ? (
            <div className="rounded-[10px] border border-destructive/30 bg-destructive/5 p-4 text-[13px] text-destructive">
              <div>{error}</div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => void loadFeatures()}
              >
                Retry
              </Button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Modules &amp; Feature Flags
                </h3>
                <div className="divide-y divide-border rounded-[10px] border border-border">
                  {booleanFeatures.map((f) => {
                    const isCore = f.source === "CORE";
                    const isBusy = busyKey === f.featureKey;
                    return (
                      <div
                        key={f.featureKey}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[12px] font-semibold text-foreground">
                              {f.featureKey}
                            </span>
                            <StatusBadge
                              label={f.source}
                              tone={
                                f.source.startsWith("OVERRIDE")
                                  ? "violet"
                                  : f.source === "CORE"
                                    ? "success"
                                    : "neutral"
                              }
                              showDot={false}
                            />
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            {f.description}
                          </p>
                        </div>
                        <Switch
                          checked={f.enabled}
                          disabled={isCore || isBusy}
                          aria-label={`Toggle ${f.featureKey} for ${tenant?.slug ?? "tenant"}`}
                          onCheckedChange={(checked) =>
                            void updateOverride(f, checked, null)
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {limitFeatures.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Quotas &amp; Limits
                  </h3>
                  <div className="divide-y divide-border rounded-[10px] border border-border">
                    {limitFeatures.map((f) => {
                      const isBusy = busyKey === f.featureKey;
                      return (
                        <div
                          key={f.featureKey}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[12px] font-semibold text-foreground">
                                {f.featureKey}
                              </span>
                              <StatusBadge
                                label={f.source}
                                tone={f.source.startsWith("OVERRIDE") ? "violet" : "neutral"}
                                showDot={false}
                              />
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                              {f.description}
                            </p>
                          </div>
                          <Input
                            type="number"
                            min={0}
                            step={1}
                            disabled={isBusy}
                            defaultValue={f.limitValue ?? 0}
                            key={`${tenant?.id}-${f.featureKey}-${f.limitValue}`}
                            aria-label={`${f.featureKey} limit for ${tenant?.slug ?? "tenant"}`}
                            className="h-8 w-24 text-right font-mono text-[12px]"
                            onBlur={(e) => {
                              const parsed = Number(e.target.value.trim());
                              if (!Number.isFinite(parsed) || parsed < 0) return;
                              if (parsed === f.limitValue) return;
                              void updateOverride(f, true, Math.floor(parsed));
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex justify-end border-t border-border px-5 py-3">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
