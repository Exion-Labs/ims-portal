"use client";

import React, { useEffect, useMemo, useState } from "react";
import { apiFetch, BillStyle, TenantSettingView } from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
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
  Textarea,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { useEntitlements } from "@/lib/entitlements";
import { getVerticalDisplayName } from "@/lib/vertical-labels";
import { useQuery } from "@tanstack/react-query";

const orgSchema = z.object({
  name: trimmedRequired("Organization Name", 200),
  timezone: ianaTimezoneSchema,
  address: z.string().trim().max(500, "Address must be at most 500 characters"),
  phone: z.string().trim().max(80, "Phone Number must be at most 80 characters"),
  billTerms: z.string().trim().max(2000, "Terms & Conditions must be at most 2000 characters"),
  billStyle: z.enum(["STANDARD", "CASH_CREDIT_MEMO"]),
});

const EMPTY_BILL = { address: "", phone: "", billTerms: "", billStyle: "STANDARD" as BillStyle };

export default function OrganizationSettingsPage() {
  const { me, refetch } = useEntitlements();
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [bill, setBill] = useState(EMPTY_BILL);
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

  const savedBill = useMemo(
    () => ({
      address: me?.tenantAddress ?? "",
      phone: me?.tenantPhone ?? "",
      billTerms: me?.billTerms ?? "",
      billStyle: me?.billStyle ?? "STANDARD",
    }),
    [me?.tenantAddress, me?.tenantPhone, me?.billTerms, me?.billStyle]
  );

  useEffect(() => setBill(savedBill), [savedBill]);

  function editBill(change: Partial<typeof EMPTY_BILL>) {
    setBill((prev) => ({ ...prev, ...change }));
    setSavedBanner(false);
    setFieldErrors((p) => ({ ...p, ...Object.fromEntries(Object.keys(change).map((key) => [key, ""])) }));
  }

  useEffect(() => {
    if (me) {
      setName(me.tenantName);
      setTimezone(me.timezone);
    }
  }, [me]);

  const isDirty =
    Boolean(me) &&
    (name.trim() !== me!.tenantName ||
      timezone !== me!.timezone ||
      bill.address.trim() !== savedBill.address ||
      bill.phone.trim() !== savedBill.phone ||
      bill.billTerms.trim() !== savedBill.billTerms ||
      bill.billStyle !== savedBill.billStyle);

  async function handleSaveOrg(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(orgSchema, { name, timezone, ...bill });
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
        body: JSON.stringify(parsed.data),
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
              label="Business Type (Read-only)"
              htmlFor="org-business-type"
              hint="Set when this tenant was provisioned. Controls default dashboard preset and terminology."
            >
              <Input
                id="org-business-type"
                type="text"
                disabled
                value={me ? getVerticalDisplayName(me.businessVertical) : ""}
                className="bg-background text-muted-foreground"
              />
            </FormField>
          </div>

          <h3 className="mt-6 text-[14px] font-semibold text-foreground">Bill Details</h3>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Printed on customer bills and on the PDF that you share.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <FormField label="Address" htmlFor="org-address" error={fieldErrors.address}>
              <Textarea
                id="org-address"
                rows={3}
                maxLength={500}
                value={bill.address}
                onChange={(e) => editBill({ address: e.target.value })}
              />
            </FormField>

            <div className="space-y-4">
              <FormField label="Phone Number" htmlFor="org-phone" error={fieldErrors.phone}>
                <Input
                  id="org-phone"
                  type="text"
                  maxLength={80}
                  value={bill.phone}
                  onChange={(e) => editBill({ phone: e.target.value })}
                />
              </FormField>
              <FormField label="Bill Style" htmlFor="org-bill-style" error={fieldErrors.billStyle}>
                <Select value={bill.billStyle} onValueChange={(val) => editBill({ billStyle: val as BillStyle })}>
                  <SelectTrigger id="org-bill-style">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="STANDARD">Standard Invoice</SelectItem>
                    <SelectItem value="CASH_CREDIT_MEMO">Cash/Credit Memo</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <FormField
              label="Terms & Conditions"
              htmlFor="org-bill-terms"
              hint="Printed at the bottom of the Cash/Credit Memo. Put each term on its own line."
              className="sm:col-span-2"
              error={fieldErrors.billTerms}
            >
              <Textarea
                id="org-bill-terms"
                rows={5}
                maxLength={2000}
                value={bill.billTerms}
                onChange={(e) => editBill({ billTerms: e.target.value })}
              />
            </FormField>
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
