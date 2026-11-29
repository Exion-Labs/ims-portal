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
  DataTable,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  toast,
  toastApiError,
  useDebouncedValue,
} from "@ims/ui";
import { CopySecretBanner } from "@/components/copy-secret-banner";
import { UserPlus } from "lucide-react";

export default function UsersSettingsPage() {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [lastInviteToken, setLastInviteToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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
    setError(null);
    setLastInviteToken(null);
    try {
      const res = await apiFetch<{ user: UserWithRolesView; inviteToken: string }>(
        "/api/v1/settings/users/invite",
        {
          method: "POST",
          body: JSON.stringify({
            email: inviteEmail,
            fullName: inviteName,
            roleIds: selectedRoleId ? [selectedRoleId] : [],
          }),
        }
      );
      const invitedEmail = inviteEmail;
      setInviteEmail("");
      setInviteName("");
      setLastInviteToken(res.inviteToken);
      toast.success("Invitation created", { description: invitedEmail });
      refetch();
    } catch (err: any) {
      setError(err.message ?? "Failed to invite user");
      toastApiError(err, "Failed to invite user");
    }
  }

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
  ];

  return (
    <div className="space-y-6">
      {/* Invite Form */}
      <Card>
        <form onSubmit={handleInvite}>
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

          {lastInviteToken && (
            <CopySecretBanner
              title="Invitation created! Dev acceptance token:"
              secret={lastInviteToken}
              copyToastMessage="Invite token copied to clipboard"
            />
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <Input
              type="text"
              required
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Full Name"
            />
            <Input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
            />
            <Select
              value={selectedRoleId || "__none__"}
              onValueChange={(val) => setSelectedRoleId(val === "__none__" ? "" : val)}
            >
              <SelectTrigger>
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
            <Button type="submit">Send Invite</Button>
          </div>
        </form>
      </Card>

      <DataTable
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
          </div>
        )}
      />
    </div>
  );
}
