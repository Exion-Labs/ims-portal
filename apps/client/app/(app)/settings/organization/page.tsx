"use client";

import React, { useEffect, useMemo, useState } from "react";
import { apiFetch, TenantSettingView } from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  Checkbox,
  Combobox,
  FormField,
  getApiFieldErrors,
  ianaTimezoneSchema,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { useEntitlements } from "@/lib/entitlements";
import { useQuery } from "@tanstack/react-query";

const orgSchema = z.object({
  name: trimmedRequired("Organization Name", 200),
  timezone: ianaTimezoneSchema,
});

export default function OrganizationSettingsPage() {
  const { me, refetch } = useEntitlements();
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [businessVertical, setBusinessVertical] = useState("TRADE_SPAREPARTS");
  const [applyDashboardPreset, setApplyDashboardPreset] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const timezoneOptions = useMemo(() => {
    try {
      const supported = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
      const list = supported.includes("UTC") ? supported : ["UTC", ...supported];
      if (timezone && !list.includes(timezone)) {
        list.unshift(timezone);
      }
      return list.map((tz) => ({ value: tz, label: tz }));
    } catch {
      return [{ value: "UTC", label: "UTC" }];
    }
  }, [timezone]);

  const { data: kvSettings, refetch: refetchKv } = useQuery({
    queryKey: ["settings-kv"],
    queryFn: () => apiFetch<TenantSettingView[]>("/api/v1/settings/kv"),
  });

  useEffect(() => {
    if (me) {
      setName(me.tenantName);
      setTimezone(me.timezone);
      setBusinessVertical(me.businessVertical ?? "TRADE_SPAREPARTS");
      setApplyDashboardPreset(false);
    }
  }, [me]);

  const verticalChanged =
    Boolean(me) && businessVertical !== (me?.businessVertical ?? "TRADE_SPAREPARTS");

  const isDirty =
    Boolean(me) &&
    (name.trim() !== me!.tenantName ||
      timezone !== me!.timezone ||
      verticalChanged ||
      applyDashboardPreset);

  async function handleSaveOrg(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(orgSchema, { name, timezone });
    if (!parsed.ok) {
      setFieldErrors(parsed.fieldErrors);
      return;
    }

    setSaving(true);
    setSavedBanner(false);
    setFieldErrors({});
    try {
      await apiFetch("/api/v1/settings/organization", {
        method: "PATCH",
        body: JSON.stringify({
          ...parsed.data,
          businessVertical,
          applyDashboardPreset,
        }),
      });
      refetch();
      refetchKv();
      setSavedBanner(true);
      toast.success("Organization profile saved");
    } catch (err) {
      setFieldErrors(getApiFieldErrors(err));
      toastApiError(err, "Failed to save organization");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-6">
        <form onSubmit={handleSaveOrg} noValidate>
          <h2 className="text-[15px] font-semibold text-foreground">
            Organization Profile
          </h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Updates to organization details are recorded in your tenant&apos;s immutable Audit Log.
          </p>

          {savedBanner && (
            <Alert variant="success" className="mt-4">
              <AlertDescription>Organization profile saved.</AlertDescription>
            </Alert>
          )}

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <FormField label="Organization Name" htmlFor="org-name" required error={fieldErrors.name}>
              <Input
                id="org-name"
                type="text"
                maxLength={200}
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setSavedBanner(false);
                  setFieldErrors((p) => ({ ...p, name: "" }));
                }}
              />
            </FormField>

            <FormField label="Tenant Slug (Read-only)" htmlFor="org-slug">
              <Input
                id="org-slug"
                type="text"
                disabled
                value={me?.tenantSlug ?? ""}
                className="bg-background font-mono text-muted-foreground"
              />
            </FormField>

            <FormField
              label="Base Currency (Read-only)"
              htmlFor="org-base-currency"
              hint="Locked to the currency chosen when provisioning this tenant."
            >
              <Input
                id="org-base-currency"
                type="text"
                disabled
                value={me?.baseCurrency ?? "LKR"}
                className="bg-background font-mono text-muted-foreground"
              />
            </FormField>

            <FormField label="Default Timezone" required error={fieldErrors.timezone}>
              <Combobox
                value={timezone}
                onValueChange={(val) => {
                  setTimezone(val);
                  setSavedBanner(false);
                  setFieldErrors((p) => ({ ...p, timezone: "" }));
                }}
                placeholder="Select timezone…"
                searchPlaceholder="Search IANA timezones…"
                options={timezoneOptions}
              />
            </FormField>

            <FormField
              label="Business Type"
              hint="Controls default dashboard preset and terminology."
            >
              <Select
                value={businessVertical}
                onValueChange={(val) => {
                  setBusinessVertical(val);
                  setSavedBanner(false);
                }}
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

            <div className="flex items-center gap-2 pt-6">
              <Checkbox
                id="apply-dashboard-preset"
                checked={applyDashboardPreset}
                onCheckedChange={(checked) => setApplyDashboardPreset(checked === true)}
              />
              <label
                htmlFor="apply-dashboard-preset"
                className="cursor-pointer text-[13px] text-foreground"
              >
                Also reset organization dashboard to this business type&apos;s preset
              </label>
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <Button type="submit" disabled={!me || saving || !isDirty} className="w-full sm:w-auto">
              {saving ? "Saving…" : "Save Changes"}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-4 sm:p-6">
        <h3 className="text-[15px] font-semibold text-foreground">
          Organization Preferences
        </h3>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Key-value preferences scoped to your organization and tracked in the audit log.
        </p>

        <div className="mt-4 divide-y divide-border rounded-[8px] border border-border">
          {(kvSettings ?? []).map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-1 px-4 py-2.5 text-[13px] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="break-all font-mono font-medium text-foreground">
                  {item.settingKey}
                </span>
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                  {item.valueType}
                </span>
              </div>
              <span className="break-all font-mono text-muted-foreground">{item.settingValue}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
