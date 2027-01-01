"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  PageResponse,
  RoleView,
  UserWithRolesView,
} from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  Checkbox,
  DataTable,
  FormField,
  FormModal,
  getApiFieldErrors,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  strictEmailSchema,
  toast,
  toastApiError,
  trimmedRequired,
  useDebouncedValue,
  validateWithZod,
  z,
} from "@ims/ui";
import { UserPlus } from "lucide-react";
import { useEntitlements } from "@/lib/entitlements";

const inviteSchema = z.object({
  fullName: trimmedRequired("Full Name", 200),
  email: strictEmailSchema,
  roleId: z.string().min(1, "Select a role"),
});

export default function UsersSettingsPage() {
  const { me, hasPermission } = useEntitlements();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [inviting, setInviting] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roleUser, setRoleUser] = useState<UserWithRolesView | null>(null);
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [savingRoles, setSavingRoles] = useState(false);
  const [rolesError, setRolesError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedQuery = useDebouncedValue(searchQuery, 250);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(25);

  const { data: usersPage, isLoading, refetch } = useQuery({
    queryKey: ["settings-users", debouncedQuery, pageIndex, pageSize],
    queryFn: () => {
      const params = new URLSearchParams();
      params.set("page", String(pageIndex));
      params.set("size", String(pageSize));
      if (debouncedQuery.trim()) params.set("q", debouncedQuery.trim());
      return apiFetch<PageResponse<UserWithRolesView>>(`/api/v1/settings/users?${params.toString()}`);
    },
  });

  const { data: roles } = useQuery({
    queryKey: ["settings-roles"],
    queryFn: () => apiFetch<RoleView[]>("/api/v1/settings/roles"),
  });

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(inviteSchema, {
      fullName: inviteName,
      email: inviteEmail,
      roleId: selectedRoleId,
    });
    if (!parsed.ok) {
      setFieldErrors(parsed.fieldErrors);
      setError(parsed.firstError);
      return;
    }

    const duplicate = (usersPage?.content ?? []).some(
      (u) => u.email.toLowerCase() === parsed.data.email.toLowerCase()
    );
    if (duplicate) {
      const msg = "A user with this email already exists in your workspace.";
      setFieldErrors({ email: msg });
      setError(msg);
      return;
    }

    setInviting(true);
    setError(null);
    setFieldErrors({});
    try {
      await apiFetch<{ user: UserWithRolesView }>(
        "/api/v1/settings/users/invite",
        {
          method: "POST",
          body: JSON.stringify({
            email: parsed.data.email,
            fullName: parsed.data.fullName,
            roleIds: [parsed.data.roleId],
          }),
        }
      );
      setInviteEmail("");
      setInviteName("");
      setSelectedRoleId("");
      toast.success("Invitation sent", { description: parsed.data.email });
      refetch();
    } catch (err: any) {
      setFieldErrors(getApiFieldErrors(err));
      setError(err.message ?? "Failed to invite user");
      toastApiError(err, "Failed to invite user");
    } finally {
      setInviting(false);
    }
  }

  async function handleResend(user: UserWithRolesView) {
    setResendingId(user.id);
    try {
      await apiFetch<void>(`/api/v1/settings/users/${user.id}/resend-invite`, { method: "POST" });
      toast.success("Invitation sent again", { description: user.email });
    } catch (err) {
      toastApiError(err, "Failed to resend invitation");
    } finally {
      setResendingId(null);
    }
  }

  function openRoleEditor(user: UserWithRolesView) {
    setRoleUser(user);
    setRoleIds(user.roles.map((r) => r.id));
    setRolesError(null);
  }

  async function handleSaveRoles(e: React.FormEvent) {
    e.preventDefault();
    if (!roleUser || roleIds.length === 0) return;
    setSavingRoles(true);
    setRolesError(null);
    try {
      await apiFetch<UserWithRolesView>(`/api/v1/settings/users/${roleUser.id}/roles`, {
        method: "PUT",
        body: JSON.stringify({ roleIds }),
      });
      toast.success("Roles updated", { description: roleUser.email });
      setRoleUser(null);
      refetch();
    } catch (err: any) {
      setRolesError(err.message ?? "Failed to update roles");
    } finally {
      setSavingRoles(false);
    }
  }

  const rolesUnchanged =
    roleIds.length === roleUser?.roles.length &&
    roleUser.roles.every((r) => roleIds.includes(r.id));

  // The API also rejects changes to your own roles, so an admin cannot lock themselves out.
  const changeRoleButton = (user: UserWithRolesView) => {
    if (!hasPermission("ADMIN:UPDATE")) return null;
    if (user.id === me?.userId) {
      return (
        <span className="text-[12px] text-[var(--text-muted)]">
          You cannot change your own role
        </span>
      );
    }
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={`Change role for ${user.email}`}
        onClick={() => openRoleEditor(user)}
      >
        Change role
      </Button>
    );
  };

  const resendButton = (user: UserWithRolesView) =>
    user.status === "INVITED" ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={resendingId === user.id}
        aria-label={`Resend invitation to ${user.email}`}
        onClick={() => handleResend(user)}
      >
        {resendingId === user.id ? "Sending…" : "Resend invite"}
      </Button>
    ) : null;

  const columns: ColumnDef<UserWithRolesView>[] = [
    {
      accessorKey: "fullName",
      header: "User",
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-[var(--text-primary)]">{row.original.fullName}</div>
          <div className="text-[12px] text-[var(--text-muted)]">{row.original.email}</div>
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const s = row.original.status;
        return (
          <StatusBadge
            label={s}
            tone={s === "ACTIVE" ? "success" : s === "INVITED" ? "warning" : "danger"}
          />
        );
      },
    },
    {
      id: "roles",
      header: "Assigned Roles",
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1.5">
          {row.original.roles.map((r) => (
            <StatusBadge key={r.id} label={r.name} tone="primary" showDot={false} />
          ))}
        </div>
      ),
    },
    {
      accessorKey: "lastLoginAt",
      header: "Last Sign-In",
      cell: ({ row }) => (
        <span className="font-mono text-[12px] text-[var(--text-secondary)]">
          {row.original.lastLoginAt
            ? new Date(row.original.lastLoginAt).toLocaleString()
            : "Never"}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <div className="flex flex-wrap justify-end gap-2">
          {resendButton(row.original)}
          {changeRoleButton(row.original)}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6 lg:h-full lg:min-h-0">
      <Card>
        <form onSubmit={handleInvite} noValidate>
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-primary" />
            <h2 className="text-[15px] font-semibold text-foreground">
              Invite Team Member
            </h2>
          </div>

          {error && (
            <Alert variant="destructive" className="mt-3">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="mt-4 grid items-end gap-3 sm:grid-cols-4">
            <FormField label="Full Name" htmlFor="invite-full-name" required error={fieldErrors.fullName}>
              <Input
                id="invite-full-name"
                type="text"
                maxLength={200}
                required
                value={inviteName}
                onChange={(e) => {
                  setInviteName(e.target.value);
                  setFieldErrors((p) => ({ ...p, fullName: "" }));
                }}
                placeholder="Full Name"
              />
            </FormField>
            <FormField label="Work Email" htmlFor="invite-email" required error={fieldErrors.email}>
              <Input
                id="invite-email"
                type="email"
                maxLength={255}
                required
                value={inviteEmail}
                onChange={(e) => {
                  setInviteEmail(e.target.value);
                  setFieldErrors((p) => ({ ...p, email: "" }));
                }}
                placeholder="name@company.com"
              />
            </FormField>
            <FormField label="Role" required error={fieldErrors.roleId}>
              <Select
                value={selectedRoleId || "__none__"}
                onValueChange={(val) => {
                  setSelectedRoleId(val === "__none__" ? "" : val);
                  setFieldErrors((p) => ({ ...p, roleId: "" }));
                }}
              >
                <SelectTrigger aria-invalid={Boolean(fieldErrors.roleId)}>
                  <SelectValue placeholder="Select Role…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Select Role…</SelectItem>
                  {(roles ?? []).map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <Button type="submit" disabled={inviting}>
              {inviting ? "Sending…" : "Send Invite"}
            </Button>
          </div>
        </form>
      </Card>

      <DataTable
        fillHeight
        columns={columns}
        data={usersPage?.content ?? []}
        isLoading={isLoading}
        emptyTitle="No users found"
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setPageIndex(0);
        }}
        searchPlaceholder="Search users by name or email…"
        pageIndex={pageIndex}
        pageSize={pageSize}
        onPageSizeChange={(next) => {
          setPageSize(next);
          setPageIndex(0);
        }}
        totalCount={usersPage?.totalElements}
        onPageChange={setPageIndex}
        renderMobileCard={(u) => (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                  {u.fullName}
                </div>
                <div className="truncate text-[12px] text-[var(--text-muted)]">{u.email}</div>
              </div>
              <StatusBadge
                label={u.status}
                tone={u.status === "ACTIVE" ? "success" : u.status === "INVITED" ? "warning" : "danger"}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {u.roles.map((r) => (
                  <StatusBadge key={r.id} label={r.name} tone="primary" showDot={false} />
                ))}
              </div>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : "Never signed in"}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {resendButton(u)}
              {changeRoleButton(u)}
            </div>
          </div>
        )}
      />

      <FormModal
        open={Boolean(roleUser)}
        onOpenChange={(open) => !open && setRoleUser(null)}
        title="Change Role"
        description={roleUser ? `Select one or more roles for ${roleUser.fullName}.` : undefined}
        error={rolesError}
        size="md"
        busy={savingRoles}
        submitLabel={savingRoles ? "Saving…" : "Save Roles"}
        submitDisabled={roleIds.length === 0 || rolesUnchanged}
        onSubmit={handleSaveRoles}
      >
        {(roles ?? []).map((r) => (
          <div key={r.id} className="flex items-start gap-2">
            <Checkbox
              id={`user-role-${r.id}`}
              checked={roleIds.includes(r.id)}
              onCheckedChange={(checked) =>
                setRoleIds((prev) =>
                  checked === true ? [...prev, r.id] : prev.filter((id) => id !== r.id)
                )
              }
            />
            <div className="min-w-0">
              <label
                htmlFor={`user-role-${r.id}`}
                className="cursor-pointer text-[13px] font-medium text-foreground"
              >
                {r.name}
              </label>
              {r.description && (
                <p className="text-[12px] text-muted-foreground">{r.description}</p>
              )}
            </div>
          </div>
        ))}
        {roleIds.length === 0 && (
          <p role="alert" className="text-[11px] font-medium text-[var(--status-danger-fg)]">
            Select at least one role.
          </p>
        )}
      </FormModal>
    </div>
  );
}
