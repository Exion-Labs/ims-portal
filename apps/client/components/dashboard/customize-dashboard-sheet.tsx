"use client";

import React, { useEffect, useState } from "react";
import {
  apiFetch,
  CatalogWidgetMeta,
  DashboardWidgetInstance,
  ResolvedDashboardResponse,
} from "@ims/api-client";
import {
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  toast,
  toastApiError,
} from "@ims/ui";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from "lucide-react";

const WIDTH_OPTIONS = [
  { value: "3", label: "Quarter (1/4)" },
  { value: "4", label: "Third (1/3)" },
  { value: "6", label: "Half (1/2)" },
  { value: "12", label: "Full Width" },
];

export function CustomizeDashboardSheet({
  open,
  onOpenChange,
  dashboard,
  onUpdated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dashboard: ResolvedDashboardResponse;
  onUpdated: (next: ResolvedDashboardResponse) => void;
}) {
  const [scope, setScope] = useState<"USER" | "TENANT">("USER");
  const [title, setTitle] = useState(dashboard.title);
  const [draftWidgets, setDraftWidgets] = useState<DashboardWidgetInstance[]>(dashboard.widgets);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(dashboard.title);
      setDraftWidgets(dashboard.widgets.map((w) => ({ ...w, layout: { ...w.layout }, props: { ...w.props } })));
      setScope(dashboard.hasUserOverride ? "USER" : dashboard.canEditTenantDefault ? "USER" : "USER");
    }
  }, [open, dashboard]);

  const activeTypes = new Set(draftWidgets.map((w) => w.type));
  const addable = dashboard.availableWidgets.filter((m) => !activeTypes.has(m.type));

  function move(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= draftWidgets.length) return;
    const next = [...draftWidgets];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setDraftWidgets(next);
  }

  function remove(idx: number) {
    setDraftWidgets((prev) => prev.filter((_, i) => i !== idx));
  }

  function add(meta: CatalogWidgetMeta) {
    setDraftWidgets((prev) => [
      ...prev,
      {
        id: `w-${meta.type.replaceAll(".", "-")}-${Date.now().toString(36)}`,
        type: meta.type,
        layout: { x: 0, y: prev.length, w: meta.defaultW, h: meta.defaultH },
        props: { title: meta.defaultTitle },
      },
    ]);
  }

  function updateWidth(idx: number, w: number) {
    setDraftWidgets((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, layout: { ...item.layout, w } } : item))
    );
  }

  function updateTitle(idx: number, nextTitle: string) {
    setDraftWidgets((prev) =>
      prev.map((item, i) =>
        i === idx ? { ...item, props: { ...item.props, title: nextTitle } } : item
      )
    );
  }

  async function handleSave() {
    setSaving(true);
    try {
      const updated = await apiFetch<ResolvedDashboardResponse>("/api/v1/dashboards/current", {
        method: "PUT",
        body: JSON.stringify({
          scope,
          title: title.trim() || dashboard.title,
          widgets: draftWidgets,
        }),
      });
      onUpdated(updated);
      toast.success(
        scope === "TENANT"
          ? "Organization default dashboard saved"
          : "Personal dashboard saved"
      );
      onOpenChange(false);
    } catch (err) {
      toastApiError(err, "Failed to save dashboard");
    } finally {
      setSaving(false);
    }
  }

  async function handleReset(targetScope: "USER" | "TENANT", presetCode?: string) {
    setSaving(true);
    try {
      const updated = await apiFetch<ResolvedDashboardResponse>("/api/v1/dashboards/reset", {
        method: "POST",
        body: JSON.stringify({ scope: targetScope, presetCode }),
      });
      onUpdated(updated);
      toast.success(
        targetScope === "TENANT"
          ? "Organization dashboard reset to preset"
          : "Reset to organization default"
      );
      onOpenChange(false);
    } catch (err) {
      toastApiError(err, "Failed to reset dashboard");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full max-w-[460px] flex-col gap-0 p-0">
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle>Customize Dashboard</SheetTitle>
          <SheetDescription>
            Reorder, resize, rename, or toggle widgets available for your role.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {dashboard.canEditTenantDefault && (
            <div className="space-y-1.5">
              <Label>Save Scope</Label>
              <Select value={scope} onValueChange={(v) => setScope(v as "USER" | "TENANT")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="USER">My Personal View</SelectItem>
                  <SelectItem value="TENANT">Organization Default Dashboard</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="dash-title">Dashboard Title</Label>
            <Input
              id="dash-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={150}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Active Widgets ({draftWidgets.length})</Label>
              {dashboard.hasUserOverride && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleReset("USER")}
                  disabled={saving}
                  className="h-7 text-[12px]"
                >
                  <RotateCcw className="mr-1 h-3.5 w-3.5" />
                  Reset to Default
                </Button>
              )}
            </div>
            <div className="space-y-2">
              {draftWidgets.map((w, idx) => {
                const meta = dashboard.availableWidgets.find((m) => m.type === w.type);
                const wTitle =
                  typeof w.props?.title === "string"
                    ? w.props.title
                    : meta?.defaultTitle ?? w.type;
                return (
                  <div
                    key={w.id}
                    className="space-y-2 rounded-[10px] border border-border bg-card p-3"
                  >
                    <div className="flex items-center gap-2">
                      <Input
                        value={wTitle}
                        onChange={(e) => updateTitle(idx, e.target.value)}
                        className="h-8 text-[13px]"
                        aria-label={`Title for ${meta?.defaultTitle ?? w.type}`}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        disabled={idx === 0}
                        onClick={() => move(idx, -1)}
                        aria-label="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        disabled={idx === draftWidgets.length - 1}
                        onClick={() => move(idx, 1)}
                        aria-label="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0 text-destructive"
                        onClick={() => remove(idx)}
                        aria-label="Remove widget"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>{meta?.category ?? w.type}</span>
                      <Select
                        value={String(w.layout.w)}
                        onValueChange={(v) => updateWidth(idx, Number(v))}
                      >
                        <SelectTrigger className="h-7 w-[132px] text-[12px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {WIDTH_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {addable.length > 0 && (
            <div className="space-y-2">
              <Label>Add Widgets</Label>
              <div className="space-y-2">
                {addable.map((meta) => (
                  <div
                    key={meta.type}
                    className="flex items-center justify-between gap-3 rounded-[10px] border border-dashed border-border p-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-foreground">
                        {meta.defaultTitle}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {meta.description}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => add(meta)}
                      className="shrink-0"
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      Add
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {dashboard.canEditTenantDefault && scope === "TENANT" && (
            <div className="space-y-2 border-t border-border pt-4">
              <Label>Apply Vertical Preset</Label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleReset("TENANT", "TRADE_SPAREPARTS")}
                >
                  Spare Parts Preset
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleReset("TENANT", "SALON")}
                >
                  Salon Preset
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-row justify-end gap-2 border-t border-border px-5 py-3.5">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={saving}>
            {saving ? "Saving…" : "Save Dashboard"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
