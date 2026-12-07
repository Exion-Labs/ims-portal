"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, AuditEntryDto, CursorPage } from "@ims/api-client";
import { Badge, Button, ColumnDef, DataTable } from "@ims/ui";
import { AuditEntryDetailDrawer } from "../../../../components/audit-entry-detail-drawer";
import { useEntitlements } from "@/lib/entitlements";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTOR_TYPE_LABELS,
  AUDIT_CATEGORY_LABELS,
  AUDIT_ENTITY_LABELS,
  AUDIT_OUTCOME_LABELS,
  formatAuditLabel,
} from "../../../../lib/constants/audit-labels";

function outcomeVariant(outcome: string): "success" | "warning" | "destructive" | "secondary" {
  if (outcome === "SUCCESS") return "success";
  if (outcome === "REJECTED") return "warning";
  if (outcome === "FAILED") return "destructive";
  return "secondary";
}

export default function AuditLogPage() {
  const { hasFeature } = useEntitlements();
  const manufacturingEnabled = hasFeature("MANUFACTURING");
  const [cursorStack, setCursorStack] = useState<(string | null)[]>([null]);
  const currentCursor = cursorStack[cursorStack.length - 1];

  const [category, setCategory] = useState("");
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [outcome, setOutcome] = useState("");
  const [correlationId, setCorrelationId] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selectedAuditId, setSelectedAuditId] = useState<string | null>(null);

  useEffect(() => {
    if (manufacturingEnabled) return;
    let changed = false;
    if (category === "MANUFACTURING") {
      setCategory("");
      changed = true;
    }
    if (entityType === "BUILD_ORDER" || entityType === "BOM_ITEM") {
      setEntityType("");
      changed = true;
    }
    if (changed) {
      setCursorStack([null]);
    }
  }, [manufacturingEnabled, category, entityType]);

  const pageSize = 25;

  const queryBody = {
    cursor: currentCursor,
    size: pageSize,
    category: category || null,
    entityType: entityType || null,
    action: action || null,
    outcome: outcome || null,
    correlationId: correlationId.trim() || null,
    search: search.trim() || null,
    from: from ? new Date(`${from}T00:00:00Z`).toISOString() : null,
    to: to ? new Date(`${to}T23:59:59Z`).toISOString() : null,
  };

  const { data, isLoading } = useQuery({
    queryKey: ["audit-events", queryBody],
    queryFn: () =>
      apiFetch<CursorPage<AuditEntryDto>>("/api/v1/settings/audit-events/query", {
        method: "POST",
        body: JSON.stringify(queryBody),
      }),
  });

  function resetPagination() {
    setCursorStack([null]);
  }

  function handleExportCsv() {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (entityType) params.set("entityType", entityType);
    if (action) params.set("action", action);
    if (outcome) params.set("outcome", outcome);
    if (correlationId.trim()) params.set("correlationId", correlationId.trim());
    if (search.trim()) params.set("search", search.trim());
    if (from) params.set("from", new Date(`${from}T00:00:00Z`).toISOString());
    if (to) params.set("to", new Date(`${to}T23:59:59Z`).toISOString());
    window.location.href = `/api/v1/settings/audit-events/export?${params.toString()}`;
  }

  const columns: ColumnDef<AuditEntryDto>[] = [
    {
      accessorKey: "occurredAt",
      header: "Timestamp",
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-xs text-slate-600">
          {new Date(row.original.occurredAt).toLocaleString()}
        </span>
      ),
    },
    {
      accessorKey: "category",
      header: "Category",
      cell: ({ row }) => (
        <span className="text-xs font-medium text-slate-700">
          {formatAuditLabel(AUDIT_CATEGORY_LABELS, row.original.category)}
        </span>
      ),
    },
    {
      accessorKey: "action",
      header: "Action",
      cell: ({ row }) => (
        <span className="text-xs font-semibold text-slate-900">
          {formatAuditLabel(AUDIT_ACTION_LABELS, row.original.action)}
        </span>
      ),
    },
    {
      accessorKey: "outcome",
      header: "Outcome",
      cell: ({ row }) => (
        <Badge variant={outcomeVariant(row.original.outcome)}>
          {formatAuditLabel(AUDIT_OUTCOME_LABELS, row.original.outcome)}
        </Badge>
      ),
    },
    {
      accessorKey: "entityType",
      header: "Entity",
      cell: ({ row }) => (
        <div>
          <span className="text-xs font-medium text-slate-900 block">
            {row.original.instanceId || formatAuditLabel(AUDIT_ENTITY_LABELS, row.original.entityType)}
          </span>
          <span className="text-[11px] text-slate-500">
            {formatAuditLabel(AUDIT_ENTITY_LABELS, row.original.entityType)}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "actorName",
      header: "Actor",
      cell: ({ row }) => (
        <div>
          <span className="text-xs font-medium text-slate-900 block">
            {row.original.actorName || formatAuditLabel(AUDIT_ACTOR_TYPE_LABELS, row.original.actorType)}
          </span>
          {row.original.supportSessionId && (
            <span className="text-[11px] text-amber-700 font-medium">Support Session</span>
          )}
        </div>
      ),
    },
    {
      accessorKey: "changedFields",
      header: "Changes",
      cell: ({ row }) => {
        const fields = row.original.changedFields ?? [];
        if (fields.length === 0) {
          return (
            <span className="text-xs text-slate-500">
              {row.original.reason || "—"}
            </span>
          );
        }
        return (
          <div className="flex flex-wrap gap-1 max-w-xs">
            {fields.slice(0, 3).map((f) => (
              <span
                key={f}
                className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-mono text-slate-700"
              >
                {f}
              </span>
            ))}
            {fields.length > 3 && (
              <span className="text-[11px] text-slate-500">+{fields.length - 3} more</span>
            )}
          </div>
        );
      },
    },
    {
      id: "inspect",
      header: "",
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedAuditId(row.original.id);
          }}
        >
          Details
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6 lg:h-full lg:min-h-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Audit Trail</h1>
          <p className="text-sm text-slate-600">
            Immutable compliance log of user actions, security events, and system operations.
          </p>
        </div>
        <Button variant="secondary" onClick={handleExportCsv}>
          Export CSV
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div>
          <label htmlFor="audit-search" className="block text-xs font-medium text-slate-600 mb-1">Search</label>
          <input
            id="audit-search"
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              resetPagination();
            }}
            placeholder="Search actor or entity..."
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </div>

        <div>
          <label htmlFor="audit-category" className="block text-xs font-medium text-slate-600 mb-1">Category</label>
          <select
            id="audit-category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              resetPagination();
            }}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm bg-white"
          >
            <option value="">All Categories</option>
            {Object.entries(AUDIT_CATEGORY_LABELS)
              .filter(([k]) => manufacturingEnabled || k !== "MANUFACTURING")
              .map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label htmlFor="audit-entity-type" className="block text-xs font-medium text-slate-600 mb-1">Entity Type</label>
          <select
            id="audit-entity-type"
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              resetPagination();
            }}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm bg-white"
          >
            <option value="">All Entities</option>
            {Object.entries(AUDIT_ENTITY_LABELS)
              .filter(([k]) => manufacturingEnabled || (k !== "BUILD_ORDER" && k !== "BOM_ITEM"))
              .map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label htmlFor="audit-action" className="block text-xs font-medium text-slate-600 mb-1">Action</label>
          <select
            id="audit-action"
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              resetPagination();
            }}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm bg-white"
          >
            <option value="">All Actions</option>
            {Object.entries(AUDIT_ACTION_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="audit-outcome" className="block text-xs font-medium text-slate-600 mb-1">Outcome</label>
          <select
            id="audit-outcome"
            value={outcome}
            onChange={(e) => {
              setOutcome(e.target.value);
              resetPagination();
            }}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm bg-white"
          >
            <option value="">All Outcomes</option>
            {Object.entries(AUDIT_OUTCOME_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="audit-from-date" className="block text-xs font-medium text-slate-600 mb-1">From Date</label>
          <input
            id="audit-from-date"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              resetPagination();
            }}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </div>

        <div>
          <label htmlFor="audit-to-date" className="block text-xs font-medium text-slate-600 mb-1">To Date</label>
          <input
            id="audit-to-date"
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              resetPagination();
            }}
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </div>

        <div>
          <label htmlFor="audit-correlation-id" className="block text-xs font-medium text-slate-600 mb-1">Correlation ID</label>
          <div className="flex gap-1.5">
            <input
              id="audit-correlation-id"
              type="text"
              value={correlationId}
              onChange={(e) => {
                setCorrelationId(e.target.value);
                resetPagination();
              }}
              placeholder="e.g. req-..."
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
            />
            {(category || entityType || action || outcome || correlationId || search || from || to) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCategory("");
                  setEntityType("");
                  setAction("");
                  setOutcome("");
                  setCorrelationId("");
                  setSearch("");
                  setFrom("");
                  setTo("");
                  resetPagination();
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Results Table */}
      <DataTable
        fillHeight
        columns={columns}
        data={data?.content ?? []}
        isLoading={isLoading}
      />

      {/* Cursor Pagination Controls */}
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>Page {cursorStack.length}</span>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={cursorStack.length <= 1}
            onClick={() => setCursorStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev))}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!data?.hasMore || !data?.nextCursor}
            onClick={() => {
              if (data?.nextCursor) {
                setCursorStack((prev) => [...prev, data.nextCursor]);
              }
            }}
          >
            Next
          </Button>
        </div>
      </div>

      <AuditEntryDetailDrawer
        auditId={selectedAuditId}
        onClose={() => setSelectedAuditId(null)}
        onFilterByCorrelation={(cid) => {
          setCorrelationId(cid);
          resetPagination();
        }}
      />
    </div>
  );
}
