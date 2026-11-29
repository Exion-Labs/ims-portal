"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  ApiTokenView,
  CreatedApiTokenResponse,
  PageResponse,
} from "@ims/api-client";
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Input,
  StatusBadge,
  toast,
  toastApiError,
} from "@ims/ui";
import { FeatureGate } from "@/lib/entitlements";
import { CopySecretBanner } from "@/components/copy-secret-banner";
import { KeyRound, Trash2 } from "lucide-react";

export default function ApiTokensSettingsPage() {
  const [name, setName] = useState("");
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiTokenView | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(25);

  const { data: tokensPage, isLoading, refetch } = useQuery({
    queryKey: ["settings-api-tokens", pageIndex, pageSize],
    queryFn: () =>
      apiFetch<PageResponse<ApiTokenView>>(
        `/api/v1/settings/api-tokens?page=${pageIndex}&size=${pageSize}`
      ),
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<CreatedApiTokenResponse>("/api/v1/settings/api-tokens", {
        method: "POST",
        body: JSON.stringify({ name, scopes: [] }),
      });
      const tokenName = name;
      setName("");
      setCreatedSecret(res.rawToken);
      toast.success("API token generated", { description: tokenName });
      refetch();
    } catch (err) {
      toastApiError(err, "Failed to generate API token");
    }
  }

  async function handleRevoke(id: string) {
    try {
      await apiFetch(`/api/v1/settings/api-tokens/${id}`, { method: "DELETE" });
      toast.success("API token revoked");
      refetch();
    } catch (err) {
      toastApiError(err, "Failed to revoke API token");
    }
  }

  const columns: ColumnDef<ApiTokenView>[] = [
    {
      accessorKey: "name",
      header: "Token Name",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
      accessorKey: "tokenPrefix",
      header: "Prefix",
      cell: ({ row }) => (
        <code className="rounded bg-[var(--bg-muted)] px-2 py-0.5 font-mono text-[12px]">
          {row.original.tokenPrefix}…
        </code>
      ),
    },
    {
      accessorKey: "revoked",
      header: "Status",
      cell: ({ row }) =>
        row.original.revoked ? (
          <StatusBadge label="Revoked" tone="danger" />
        ) : (
          <StatusBadge label="Active" tone="success" />
        ),
    },
    {
      accessorKey: "createdAt",
      header: "Created",
      cell: ({ row }) => (
        <span className="font-mono text-[12px] text-[var(--text-secondary)]">
          {new Date(row.original.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) =>
        !row.original.revoked && (
          <Button
            type="button"
            variant="destructive-outline"
            size="xs"
            onClick={() => setRevokeTarget(row.original)}
            aria-label="Revoke API token"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Revoke</span>
          </Button>
        ),
    },
  ];

  return (
    <FeatureGate feature="API_ACCESS" fallback="not-in-plan">
      <div className="space-y-6">
        <Card>
          <form onSubmit={handleCreate}>
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              <h2 className="text-[15px] font-semibold text-foreground">
                Generate API Token
              </h2>
            </div>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              API tokens authenticate directly against Spring Boot using SHA-256 hash verification and per-token rate limiting.
            </p>

            {createdSecret && (
              <CopySecretBanner
                title="Copy your new API token now — it will never be shown again:"
                secret={createdSecret}
                copyToastMessage="Token copied to clipboard"
              />
            )}

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <Input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Token description (e.g. ERP Sync Worker)"
                className="flex-1"
              />
              <Button type="submit" className="w-full sm:w-auto">Generate Token</Button>
            </div>
          </form>
        </Card>

        <DataTable
          columns={columns}
          data={tokensPage?.content ?? []}
          isLoading={isLoading}
          emptyTitle="No API tokens generated"
          pageIndex={pageIndex}
          pageSize={pageSize}
          onPageSizeChange={(next) => {
            setPageSize(next);
            setPageIndex(0);
          }}
          totalCount={tokensPage?.totalElements}
          onPageChange={setPageIndex}
          renderMobileCard={(t) => (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[14px] font-semibold">{t.name}</span>
                  {t.revoked ? (
                    <StatusBadge label="Revoked" tone="danger" />
                  ) : (
                    <StatusBadge label="Active" tone="success" />
                  )}
                </div>
                <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                    {t.tokenPrefix}…
                  </code>
                  <span>{new Date(t.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
              {!t.revoked && (
                <Button
                  type="button"
                  variant="destructive-outline"
                  size="sm"
                  onClick={() => setRevokeTarget(t)}
                  aria-label="Revoke API token"
                  className="shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Revoke</span>
                </Button>
              )}
            </div>
          )}
        />

        <ConfirmDialog
          open={Boolean(revokeTarget)}
          onOpenChange={(open) => !open && setRevokeTarget(null)}
          title={`Revoke API token ${revokeTarget?.name ?? ""}?`}
          description={
            <>
              Any integrations or scripts using prefix{" "}
              <code className="font-mono">{revokeTarget?.tokenPrefix}…</code> will immediately lose
              access. This cannot be undone.
            </>
          }
          confirmLabel="Revoke Token"
          onConfirm={() => {
            if (revokeTarget) {
              handleRevoke(revokeTarget.id);
              setRevokeTarget(null);
            }
          }}
        />
      </div>
    </FeatureGate>
  );
}
