"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, AuditEntryDetailDto } from "@ims/api-client";
import {
  Badge,
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@ims/ui";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ACTOR_TYPE_LABELS,
  AUDIT_CATEGORY_LABELS,
  AUDIT_ENTITY_LABELS,
  AUDIT_OUTCOME_LABELS,
  AUDIT_SOURCE_LABELS,
  formatAuditLabel,
  formatPropertyName,
} from "../lib/constants/audit-labels";

interface AuditEntryDetailDrawerProps {
  auditId: string | null;
  onClose: () => void;
  onFilterByCorrelation?: (correlationId: string) => void;
}

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "boolean") return val ? "true" : "false";
  if (typeof val === "object") {
    try {
      return JSON.stringify(val, null, 2);
    } catch {
      return String(val);
    }
  }
  return String(val);
}

function outcomeVariant(outcome: string): "success" | "warning" | "destructive" | "secondary" {
  if (outcome === "SUCCESS") return "success";
  if (outcome === "REJECTED") return "warning";
  if (outcome === "FAILED") return "destructive";
  return "secondary";
}

export function AuditEntryDetailDrawer({
  auditId,
  onClose,
  onFilterByCorrelation,
}: AuditEntryDetailDrawerProps) {
  const [showChangedOnly, setShowChangedOnly] = useState(false);

  const { data: detail, isLoading } = useQuery({
    queryKey: ["audit-event-detail", auditId],
    queryFn: () => apiFetch<AuditEntryDetailDto>(`/api/v1/settings/audit-events/${auditId}`),
    enabled: Boolean(auditId),
  });

  const visibleProperties = (detail?.properties ?? []).filter((p) =>
    showChangedOnly ? p.changed : true
  );

  return (
    <Sheet open={Boolean(auditId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader className="border-b border-border pb-4 mb-4">
          <SheetTitle>
            {detail
              ? `${formatAuditLabel(AUDIT_ACTION_LABELS, detail.action)} · ${formatAuditLabel(
                  AUDIT_ENTITY_LABELS,
                  detail.entityType
                )}`
              : "Audit Entry Details"}
          </SheetTitle>
          {detail && (
            <SheetDescription>
              Seq #{detail.auditSeq} · {new Date(detail.occurredAt).toLocaleString()}
            </SheetDescription>
          )}
        </SheetHeader>
      {isLoading || !detail ? (
        <p className="text-sm text-muted-foreground py-8 text-center">Loading audit entry…</p>
      ) : (
        <div className="space-y-6 text-sm">
          {/* Summary Badges & Metadata */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted p-4">
            <div>
              <span className="text-xs font-medium text-muted-foreground block">Category</span>
              <span className="font-medium text-foreground">
                {formatAuditLabel(AUDIT_CATEGORY_LABELS, detail.category)}
              </span>
            </div>
            <div>
              <span className="text-xs font-medium text-muted-foreground block">Outcome</span>
              <Badge variant={outcomeVariant(detail.outcome)}>
                {formatAuditLabel(AUDIT_OUTCOME_LABELS, detail.outcome)}
              </Badge>
            </div>
            <div>
              <span className="text-xs font-medium text-muted-foreground block">Entity</span>
              <span className="font-medium text-foreground">
                {detail.instanceId || formatAuditLabel(AUDIT_ENTITY_LABELS, detail.entityType)}
              </span>
              {detail.entityId && (
                <span className="block font-mono text-[11px] text-muted-foreground break-all">
                  {detail.entityId}
                </span>
              )}
            </div>
            <div>
              <span className="text-xs font-medium text-muted-foreground block">Actor</span>
              <span className="font-medium text-foreground">
                {detail.actorName || formatAuditLabel(AUDIT_ACTOR_TYPE_LABELS, detail.actorType)}
              </span>
              <span className="block text-xs text-muted-foreground">
                {formatAuditLabel(AUDIT_ACTOR_TYPE_LABELS, detail.actorType)} ·{" "}
                {formatAuditLabel(AUDIT_SOURCE_LABELS, detail.source)}
              </span>
            </div>
            {detail.reason && (
              <div className="col-span-2">
                <span className="text-xs font-medium text-muted-foreground block">Reason / Note</span>
                <span className="text-foreground">{detail.reason}</span>
              </div>
            )}
            {detail.supportSessionId && (
              <div className="col-span-2">
                <span className="text-xs font-medium text-muted-foreground block">Support Session</span>
                <span className="font-mono text-xs text-[var(--status-warning-fg)]">{detail.supportSessionId}</span>
              </div>
            )}
            {detail.correlationId && (
              <div className="col-span-2 flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-medium text-muted-foreground block">Correlation ID</span>
                  <span className="font-mono text-xs text-foreground">{detail.correlationId}</span>
                </div>
                {onFilterByCorrelation && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      onFilterByCorrelation(detail.correlationId!);
                      onClose();
                    }}
                  >
                    Filter by Correlation
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Properties / Before vs After Diff */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                State & Field Changes ({detail.changedFields.length} changed)
              </h4>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={showChangedOnly}
                  onChange={(e) => setShowChangedOnly(e.target.checked)}
                  className="rounded border-input"
                />
                Changed only
              </label>
            </div>

            {visibleProperties.length === 0 ? (
              <p className="text-xs text-muted-foreground rounded border border-dashed border-border p-4 text-center">
                No field-level properties recorded for this event.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-muted border-b border-border text-muted-foreground">
                      <th className="py-2 px-3 font-medium">Field</th>
                      <th className="py-2 px-3 font-medium">Before</th>
                      <th className="py-2 px-3 font-medium">After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visibleProperties.map((prop) => (
                      <tr
                        key={prop.name}
                        className={prop.changed ? "bg-[var(--status-warning-bg)]/40" : undefined}
                      >
                        <td className="py-2 px-3 font-medium text-foreground whitespace-nowrap">
                          {formatPropertyName(prop.name)}
                          {prop.changed && (
                            <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[var(--status-warning-fg)]" />
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-muted-foreground whitespace-pre-wrap break-all">
                          {formatValue(prop.before)}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-foreground whitespace-pre-wrap break-all">
                          {formatValue(prop.after)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Extra Details */}
          {detail.details && Object.keys(detail.details).length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                Additional Context
              </h4>
              <pre className="rounded-lg border border-border bg-muted p-3 text-xs font-mono text-foreground overflow-x-auto">
                {JSON.stringify(detail.details, null, 2)}
              </pre>
            </div>
          )}

          {/* Technical Request Metadata */}
          <div className="rounded-lg border border-border p-3 text-xs text-muted-foreground space-y-1">
            <div>
              <span className="font-medium text-foreground">Request ID:</span>{" "}
              <span className="font-mono">{detail.requestId || "—"}</span>
            </div>
            <div>
              <span className="font-medium text-foreground">IP Address:</span>{" "}
              <span className="font-mono">{detail.ip || "—"}</span>
            </div>
            <div>
              <span className="font-medium text-foreground">User-Agent:</span>{" "}
              <span className="break-all">{detail.userAgent || "—"}</span>
            </div>
          </div>
        </div>
      )}
      </SheetContent>
    </Sheet>
  );
}
