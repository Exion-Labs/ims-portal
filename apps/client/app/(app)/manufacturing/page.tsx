"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  BuildOrderView,
  PageResponse,
} from "@ims/api-client";
import {
  AsyncCombobox,
  Button,
  Checkbox,
  DataTable,
  ErrorState,
  FormField,
  FormModal,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
  toastApiError,
  todayIsoDate,
  validateWithZod,
  z,
} from "@ims/ui";
import {
  fetchLocationOptions,
  fetchPartOptions,
  resolveLocationOption,
  resolvePartOption,
} from "@/lib/async-pickers";
import { oneOf, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { ListToolbar } from "@/components/list-toolbar";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { StockSummaryPopover } from "@/components/stock-summary-popover";

function ManufacturingPageContent() {
  const router = useRouter();
  const { hasPermission } = useEntitlements();

  const [buildPage, setBuildPage] = useState<PageResponse<BuildOrderView> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const {
    searchQuery,
    pageIndex,
    pageSize,
    sorting,
    filters,
    setSearchQuery,
    setPageIndex,
    setPageSize,
    setSorting,
    setFilters,
    clampPage,
  } = useListUrlState({
    path: "/manufacturing",
    sortable: ["reference", "title", "status", "destinationLocationPath", "targetDate"],
    filters: {
      status: oneOf(["PENDING", "PRODUCTION", "COMPLETE", "CANCELLED"]),
    },
    ready: !loading && buildPage !== null,
  });
  const statusFilter = filters.status;
  const startRequest = useLatestRequest();

  const fetchAssemblyParts = useMemo(() => fetchPartOptions({ assembly: true }), []);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    partId: "",
    title: "",
    quantity: "",
    sourceLocationId: "",
    destinationLocationId: "",
    targetDate: "",
    notes: "",
    createChildBuilds: false,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [creatingBuild, setCreatingBuild] = useState(false);

  const loadData = useCallback(async () => {
    const isCurrent = startRequest();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(pageIndex));
      params.set("size", String(pageSize));
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (sorting.length > 0) {
        params.set("sort", `${sorting[0].id},${sorting[0].desc ? "desc" : "asc"}`);
      }

      const builds = await apiFetch<PageResponse<BuildOrderView>>(
        `/api/v1/builds?${params.toString()}`
      );
      if (!isCurrent() || clampPage(builds.totalElements)) return;
      setBuildPage(builds);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to load build orders");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [pageIndex, pageSize, sorting, searchQuery, statusFilter, clampPage, startRequest]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateBuild(e: React.FormEvent) {
    e.preventDefault();
    const today = todayIsoDate();
    const schema = z.object({
      partId: z.string().min(1, "Assembly part is required"),
      title: z.string().trim().max(250).transform((v) => v || null),
      quantity: z
        .string()
        .trim()
        .refine((v) => Number.isFinite(Number(v)) && Number(v) > 0, "Quantity must be > 0")
        .transform((v) => Number(v)),
      sourceLocationId: z.string().transform((v) => v || null),
      destinationLocationId: z.string().transform((v) => v || null),
      targetDate: z
        .string()
        .refine((v) => v === "" || v >= today, "Target date cannot be in the past")
        .transform((v) => v || null),
      notes: z.string().trim().max(2000).transform((v) => v || null),
      createChildBuilds: z.boolean(),
    });
    const parsed = validateWithZod(schema, {
      ...form,
      quantity: form.quantity.trim() || "1",
    });
    if (!parsed.ok) {
      setFormError(parsed.firstError);
      return;
    }

    setFormError(null);
    setCreatingBuild(true);
    try {
      const created = await apiFetch<BuildOrderView>("/api/v1/builds", {
        method: "POST",
        body: JSON.stringify(parsed.data),
      });
      setShowCreate(false);
      toast.success("Build order created", { description: created.reference });
      router.push(`/manufacturing/${created.id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create build order");
      toastApiError(err, "Failed to create build order");
    } finally {
      setCreatingBuild(false);
    }
  }

  const columns = useMemo<ColumnDef<BuildOrderView, unknown>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "Reference",
        cell: ({ row }) => (
          <Link
            href={`/manufacturing/${row.original.id}`}
            className="font-mono font-semibold text-primary hover:underline"
          >
            {row.original.reference}
          </Link>
        ),
      },
      {
        accessorKey: "title",
        header: "Title",
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{row.original.title}</div>
            <div className="text-xs text-muted-foreground">
              {row.original.partIpn ? `${row.original.partIpn} · ` : ""}
              {row.original.partName}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
      },
      {
        id: "progress",
        header: "Completed",
        cell: ({ row }) => (
          <span className="font-mono text-sm">
            {row.original.completed} / {row.original.quantity} {row.original.partUnit ?? ""}
          </span>
        ),
      },
      {
        accessorKey: "destinationLocationPath",
        header: "Destination",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.destinationLocationPath ?? "—"}
          </span>
        ),
      },
      {
        accessorKey: "targetDate",
        header: "Target Date",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">{row.original.targetDate ?? "—"}</span>
        ),
      },
    ],
    []
  );

  const items = buildPage?.content ?? [];
  const pendingCount = items.filter((b) => b.status === "PENDING").length;
  const inProdCount = items.filter((b) => b.status === "PRODUCTION").length;

  return (
    <FeatureGate feature="MANUFACTURING" fallback="not-in-plan">
      <div className="flex flex-col gap-6 lg:h-full lg:min-h-0">
        <ListToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search BO reference, title, or assembly..."
          hideActionsOnMobile
          filters={
            <Select
              value={statusFilter || "__all__"}
              onValueChange={(val) => {
                setFilters({ status: val === "__all__" ? "" : val });
              }}
            >
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Statuses</SelectItem>
                <SelectItem value="PENDING">PENDING</SelectItem>
                <SelectItem value="PRODUCTION">PRODUCTION</SelectItem>
                <SelectItem value="COMPLETE">COMPLETE</SelectItem>
                <SelectItem value="CANCELLED">CANCELLED</SelectItem>
              </SelectContent>
            </Select>
          }
          primaryAction={
            hasPermission("BUILD:CREATE")
              ? {
                  label: "New Build Order",
                  onClick: () => setShowCreate(true),
                }
              : undefined
          }
        />

        {error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : (
          <DataTable
            showRowNumbers
            fillHeight
            headerStats={[
              { label: "Total", value: buildPage?.totalElements ?? 0 },
              { label: "Pending", value: pendingCount },
              { label: "In Production", value: inProdCount },
            ]}
            columns={columns}
            data={items}
            isLoading={loading}
            emptyTitle="No build orders found"
            emptyDescription="Create a build order for any assembly part with a Bill of Materials."
            emptyAction={
              hasPermission("BUILD:CREATE") ? (
                <Button type="button" variant="outline" onClick={() => setShowCreate(true)}>
                  Create Build Order
                </Button>
              ) : undefined
            }
            pageIndex={pageIndex}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            totalCount={buildPage?.totalElements ?? items.length}
            onPageChange={setPageIndex}
            sorting={sorting}
            onSortingChange={setSorting}
            renderMobileCard={(b) => (
              <Link href={`/manufacturing/${b.id}`} className="block space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-primary">
                      {b.reference}
                    </span>
                    <div className="truncate text-[14px] font-semibold">{b.title || b.partName}</div>
                    <div className="truncate text-[12px] text-muted-foreground">
                      {b.partIpn ? `${b.partIpn} · ` : ""}
                      {b.partName}
                    </div>
                  </div>
                  <OrderStatusBadge status={b.status} />
                </div>
                <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                  <span className="truncate">{b.destinationLocationPath ?? "No destination"}</span>
                  <span className="shrink-0 font-mono font-semibold text-foreground">
                    {b.completed} / {b.quantity} {b.partUnit ?? ""}
                  </span>
                </div>
              </Link>
            )}
          />
        )}

        <FormModal
          open={showCreate}
          onOpenChange={setShowCreate}
          title="Create Build Order"
          error={formError}
          busy={creatingBuild}
          submitDisabled={!form.partId}
          submitLabel={creatingBuild ? "Creating…" : "Create Build Order"}
          onSubmit={handleCreateBuild}
        >
          <FormField label="Assembly Part" required>
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1">
                <AsyncCombobox
                  title="Select Assembly Part"
                  value={form.partId}
                  fetchOptions={fetchAssemblyParts}
                  resolveSelected={resolvePartOption}
                  onValueChange={(val) => setForm({ ...form, partId: val })}
                  placeholder="Select assembly part…"
                  searchPlaceholder="Search assemblies…"
                />
              </div>
              {form.partId && (
                <StockSummaryPopover partId={form.partId} context="stock" />
              )}
            </div>
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Quantity" required>
              <Input
                type="number"
                step="any"
                min="0.0001"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                placeholder="1"
              />
            </FormField>
            <FormField label="Target Date">
              <Input
                type="date"
                min={todayIsoDate()}
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
              />
            </FormField>
          </div>
          <FormField label="Title">
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Optional build batch title"
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Source Location">
              <AsyncCombobox
                title="Select Source Location"
                value={form.sourceLocationId}
                fetchOptions={fetchLocationOptions}
                resolveSelected={resolveLocationOption}
                onValueChange={(val) => setForm({ ...form, sourceLocationId: val })}
                placeholder="Any location"
                searchPlaceholder="Search locations…"
              />
            </FormField>
            <FormField label="Destination Location">
              <AsyncCombobox
                title="Select Destination Location"
                value={form.destinationLocationId}
                fetchOptions={fetchLocationOptions}
                resolveSelected={resolveLocationOption}
                onValueChange={(val) => setForm({ ...form, destinationLocationId: val })}
                placeholder="Select destination…"
                searchPlaceholder="Search locations…"
              />
            </FormField>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[13px]">
            <Checkbox
              checked={form.createChildBuilds}
              onCheckedChange={(v) =>
                setForm({ ...form, createChildBuilds: Boolean(v) })
              }
            />
            <span>Automatically create child build orders for sub-assemblies</span>
          </label>
        </FormModal>
      </div>
    </FeatureGate>
  );
}

export default function ManufacturingPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading build orders...</div>}>
      <ManufacturingPageContent />
    </React.Suspense>
  );
}
