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
  Input,
  StatusBadge,
  toast,
  toastApiError,
} from "@ims/ui";
import { Plus, Trash2 } from "lucide-react";

export default function RolesSettingsPage() {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPerms, setSelectedPerms] = useState<Set<string>>(new Set(["PART:VIEW", "STOCK:VIEW"]));
  const [error, setError] = useState<string | null>(null);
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
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/api/v1/settings/roles", {
        method: "POST",
        body: JSON.stringify({
          name,
          description,
          permissions: Array.from(selectedPerms),
        }),
      });
      const createdName = name;
      setName("");
      setDescription("");
      toast.success("Role created", { description: createdName });
      refetch();
    } catch (err: any) {
      setError(err.message ?? "Failed to create role");
      toastApiError(err, "Failed to create role");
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
        <form onSubmit={handleCreateRole}>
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
            <Input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Role Name (e.g. Quality Inspector)"
            />
            <Input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description"
            />
          </div>

          <FilterChipGroup
            className="mt-4"
            mono
            options={(availablePerms ?? []).map((p) => ({ id: p, label: p }))}
            isSelected={(p) => selectedPerms.has(p)}
            onToggle={togglePerm}
          />

          <div className="mt-4 flex justify-end">
            <Button type="submit" className="w-full sm:w-auto">
              Save Role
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
        onConfirm={() => {
          if (deleteRoleTarget) {
            handleDeleteRole(deleteRoleTarget.id);
            setDeleteRoleTarget(null);
          }
        }}
      />
    </div>
  );
}
