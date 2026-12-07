"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, RoleView } from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  ConfirmDialog,
  FilterChipGroup,
  FormField,
  getApiFieldErrors,
  Input,
  optionalTrimmed,
  StatusBadge,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { Plus, Trash2 } from "lucide-react";
import { useEntitlements } from "@/lib/entitlements";

const roleSchema = z.object({
  name: trimmedRequired("Role Name", 100),
  description: optionalTrimmed(300),
  permissions: z.array(z.string()).min(1, "Select at least one permission"),
});

export default function RolesSettingsPage() {
  const { hasFeature } = useEntitlements();
  const manufacturingEnabled = hasFeature("MANUFACTURING");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPerms, setSelectedPerms] = useState<Set<string>>(new Set(["PART:VIEW", "STOCK:VIEW"]));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<RoleView | null>(null);

  const { data: roles, refetch } = useQuery({
    queryKey: ["settings-roles"],
    queryFn: () => apiFetch<RoleView[]>("/api/v1/settings/roles"),
  });

  const { data: availablePerms } = useQuery({
    queryKey: ["settings-permissions"],
    queryFn: () => apiFetch<string[]>("/api/v1/settings/permissions"),
  });

  function togglePerm(code: string) {
    setFieldErrors((p) => ({ ...p, permissions: "" }));
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    const filteredSelected = Array.from(selectedPerms).filter(
      (p) => manufacturingEnabled || !p.startsWith("BUILD:")
    );
    const allowedPerms = availablePerms
      ? filteredSelected.filter((p) => availablePerms.includes(p))
      : filteredSelected;

    const parsed = validateWithZod(roleSchema, {
      name,
      description,
      permissions: allowedPerms,
    });
    if (!parsed.ok) {
      setFieldErrors(parsed.fieldErrors);
      setError(parsed.firstError);
      return;
    }

    const duplicate = (roles ?? []).some(
      (r) => r.name.toLowerCase() === parsed.data.name.toLowerCase()
    );
    if (duplicate) {
      const msg = "A role with this name already exists.";
      setFieldErrors({ name: msg });
      setError(msg);
      return;
    }

    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      await apiFetch("/api/v1/settings/roles", {
        method: "POST",
        body: JSON.stringify({
          name: parsed.data.name,
          description: parsed.data.description ?? "",
          permissions: parsed.data.permissions,
        }),
      });
      setName("");
      setDescription("");
      setSelectedPerms(new Set(["PART:VIEW", "STOCK:VIEW"]));
      toast.success("Role created", { description: parsed.data.name });
      refetch();
    } catch (err: any) {
      setFieldErrors(getApiFieldErrors(err));
      setError(err.message ?? "Failed to create role");
      toastApiError(err, "Failed to create role");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRole(id: string) {
    try {
      await apiFetch(`/api/v1/settings/roles/${id}`, { method: "DELETE" });
      toast.success("Role deleted");
      refetch();
    } catch (err) {
      toastApiError(err, "Failed to delete role");
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <form onSubmit={handleCreateRole} noValidate>
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-primary" />
            <h2 className="text-[15px] font-semibold text-foreground">
              Create Custom Role
            </h2>
          </div>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            Only permissions for features enabled on your tenant plan are offered below.
          </p>

          {error && (
            <Alert variant="destructive" className="mt-3">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <FormField label="Role Name" htmlFor="role-name" required error={fieldErrors.name}>
              <Input
                id="role-name"
                type="text"
                maxLength={100}
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setFieldErrors((p) => ({ ...p, name: "" }));
                }}
                placeholder="Role Name (e.g. Quality Inspector)"
              />
            </FormField>
            <FormField label="Description" htmlFor="role-desc" error={fieldErrors.description}>
              <Input
                id="role-desc"
                type="text"
                maxLength={300}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setFieldErrors((p) => ({ ...p, description: "" }));
                }}
                placeholder="Description"
              />
            </FormField>
          </div>

          <FilterChipGroup
            className="mt-4"
            mono
            size="compact"
            options={(availablePerms ?? [])
              .filter((p) => manufacturingEnabled || !p.startsWith("BUILD:"))
              .map((p) => ({ id: p, label: p }))}
            isSelected={(p) => selectedPerms.has(p)}
            onToggle={togglePerm}
          />
          {fieldErrors.permissions && (
            <p role="alert" className="mt-1.5 text-[11px] font-medium text-[var(--status-danger-fg)]">
              {fieldErrors.permissions}
            </p>
          )}

          <div className="mt-4 flex justify-end">
            <Button type="submit" disabled={saving} className="w-full sm:w-auto">
              {saving ? "Saving…" : "Save Role"}
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-3">
        {(roles ?? []).map((role) => (
          <Card key={role.id} className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-semibold text-foreground">
                  {role.name}
                </span>
                {role.systemRole && (
                  <StatusBadge label="System" tone="neutral" showDot={false} />
                )}
              </div>
              {!role.systemRole && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setDeleteRoleTarget(role)}
                  aria-label={`Delete role ${role.name}`}
                  className="text-muted-foreground hover:bg-[var(--status-danger-bg)]/50 hover:text-[var(--status-danger-fg)]"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            {role.description && (
              <p className="mt-1 text-[13px] text-muted-foreground">{role.description}</p>
            )}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {role.permissions.map((p) => (
                <span
                  key={p}
                  className="rounded border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                >
                  {p}
                </span>
              ))}
            </div>
          </Card>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(deleteRoleTarget)}
        onOpenChange={(open) => !open && setDeleteRoleTarget(null)}
        title={`Delete role ${deleteRoleTarget?.name ?? ""}?`}
        description="Users assigned to this role will lose its permissions immediately."
        confirmLabel="Delete Role"
        onConfirm={async () => {
          if (deleteRoleTarget) {
            await handleDeleteRole(deleteRoleTarget.id);
          }
        }}
      />
    </div>
  );
}
