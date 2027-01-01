"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  AppointmentStatus,
  AppointmentView,
  PageResponse,
} from "@ims/api-client";
import {
  Button,
  ConfirmDialog,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ErrorState,
  Input,
  LoadingScreen,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  TruncatedText,
  toast,
  toastApiError,
} from "@ims/ui";
import { RecordLink } from "@/components/record-link";
import { dateFilter, oneOf, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { ListToolbar } from "@/components/list-toolbar";
import { AppointmentFormModal } from "@/components/appointments/appointment-form-modal";
import { AppointmentCheckoutDialog } from "@/components/appointments/checkout-dialog";
import { useCheckoutAccess } from "@/components/appointments/checkout-helpers";
import { ReopenAppointmentModal } from "@/components/appointments/reopen-appointment-modal";
import {
  formatAppointmentDate,
  formatAppointmentTime,
  getAppointmentTableBadge,
  getAppointmentTone,
  getLocalDayBoundsISO,
  getLocalWeekBoundsISO,
  getTodayLocalISO,
} from "@/components/appointments/appointment-helpers";
import { Check, MoreVertical, Pencil, Plus, Receipt, RotateCcw, UserCheck, XCircle } from "lucide-react";

type DateWindow = "all" | "today" | "week" | "date";

function AppointmentsPageContent() {
  const queryClient = useQueryClient();
  const { hasPermission } = useEntitlements();
  const canCheckout = useCheckoutAccess();

  const canCreate = hasPermission("ORDER:CREATE");
  const canUpdate = hasPermission("ORDER:UPDATE");
  const canReopen = hasPermission("ADMIN:UPDATE");

  const [aptPage, setAptPage] = useState<PageResponse<AppointmentView> | null>(null);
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
    path: "/sales/appointments",
    sortable: ["reference", "customerName", "serviceTitle", "scheduledAt", "assignedLead", "status"],
    filters: {
      status: oneOf(["SCHEDULED", "ARRIVED", "COMPLETED", "CANCELLED"]),
      when: oneOf(["all", "today", "week", "date"], "all"),
      date: dateFilter(getTodayLocalISO()),
    },
    ready: !loading && aptPage !== null,
  });
  const statusFilter = filters.status;
  const dateWindow = filters.when as DateWindow;
  const customDate = filters.date;
  const startRequest = useLatestRequest();

  const [showModal, setShowModal] = useState(false);
  const [editingApt, setEditingApt] = useState<AppointmentView | null>(null);
  const [confirmTerminal, setConfirmTerminal] = useState<{
    apt: AppointmentView;
    nextStatus: "COMPLETED" | "CANCELLED";
  } | null>(null);
  const [checkoutApt, setCheckoutApt] = useState<AppointmentView | null>(null);
  const [reopenApt, setReopenApt] = useState<AppointmentView | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const isCurrent = startRequest();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(pageIndex));
      params.set("size", String(pageSize));
      params.set("includeCancelled", statusFilter === "" ? "true" : "false");
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (statusFilter) params.set("status", statusFilter);

      if (dateWindow === "today") {
        const bounds = getLocalDayBoundsISO(getTodayLocalISO());
        params.set("from", bounds.from);
        params.set("to", bounds.to);
      } else if (dateWindow === "week") {
        const bounds = getLocalWeekBoundsISO();
        params.set("from", bounds.from);
        params.set("to", bounds.to);
      } else if (dateWindow === "date" && customDate) {
        const bounds = getLocalDayBoundsISO(customDate);
        params.set("from", bounds.from);
        params.set("to", bounds.to);
      }

      if (sorting.length > 0) {
        const s = sorting[0];
        params.set("sort", `${s.id},${s.desc ? "desc" : "asc"}`);
      } else {
        params.set("sort", "scheduledAt,asc");
      }

      const data = await apiFetch<PageResponse<AppointmentView>>(
        `/api/v1/appointments?${params.toString()}`
      );
      if (!isCurrent() || clampPage(data.totalElements)) return;
      setAptPage(data);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to load appointments");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [pageIndex, pageSize, searchQuery, statusFilter, dateWindow, customDate, sorting, clampPage, startRequest]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleStatusChange = useCallback(
    async (apt: AppointmentView, status: AppointmentStatus) => {
      if (!canUpdate || busyId) return;
      setBusyId(apt.id);
      try {
        await apiFetch<AppointmentView>(`/api/v1/appointments/${apt.id}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status }),
        });
        toast.success(`Status updated to ${status}`, { description: apt.reference });
        queryClient.invalidateQueries({ queryKey: ["dashboard", "appointments"] });
        queryClient.invalidateQueries({ queryKey: ["dashboard", "appointments-dots"] });
        await loadData();
      } catch (err) {
        toastApiError(err, "Failed to update appointment status");
      } finally {
        setBusyId(null);
      }
    },
    [busyId, canUpdate, loadData, queryClient]
  );

  function openCreateModal() {
    setEditingApt(null);
    setShowModal(true);
  }

  function openEditModal(apt: AppointmentView) {
    setEditingApt(apt);
    setShowModal(true);
  }

  // Mobile cards have their own Checkout button and edit link, so those two are left out there.
  const renderActions = useCallback(
    (apt: AppointmentView, onCard = false) => {
      const isTerminal = apt.status === "COMPLETED" || apt.status === "CANCELLED";
      const isBusy = busyId === apt.id;
      const showCheckout = canCheckout(apt);
      return (
        <>
          {!isTerminal && canUpdate && apt.status === "SCHEDULED" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => void handleStatusChange(apt, "ARRIVED")}
              title="Mark Client Attended"
            >
              <UserCheck className="h-3.5 w-3.5" /> Attended
            </Button>
          )}
          {showCheckout && !onCard && (
            <Button
              type="button"
              size="sm"
              disabled={isBusy}
              onClick={() => setCheckoutApt(apt)}
              title="Bill and complete this visit"
            >
              <Receipt className="h-3.5 w-3.5" /> Checkout
            </Button>
          )}
          {!isTerminal && canUpdate && !showCheckout && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => setConfirmTerminal({ apt, nextStatus: "COMPLETED" })}
              title="Complete & lock appointment"
            >
              <Check className="h-3.5 w-3.5" /> Done
            </Button>
          )}
          {!isTerminal && canUpdate && !onCard && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isBusy}
              onClick={() => openEditModal(apt)}
              title="Edit appointment"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          )}
          {!isTerminal && canUpdate && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isBusy}
              onClick={() => setConfirmTerminal({ apt, nextStatus: "CANCELLED" })}
              title="Cancel appointment"
              className="text-muted-foreground hover:text-destructive"
            >
              <XCircle className="h-3.5 w-3.5" />
            </Button>
          )}
          {!isTerminal && canUpdate && showCheckout && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" size="sm" variant="ghost" disabled={isBusy} aria-label="More actions">
                  <MoreVertical className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onSelect={() => setConfirmTerminal({ apt, nextStatus: "COMPLETED" })}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Complete without bill</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {isTerminal && canReopen && !apt.billed && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => setReopenApt(apt)}
              title="Reopen locked appointment (Admin)"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reopen
            </Button>
          )}
        </>
      );
    },
    [busyId, canCheckout, canReopen, canUpdate, handleStatusChange]
  );

  const columns = useMemo<ColumnDef<AppointmentView, unknown>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "Reference",
        cell: ({ row }) => {
          const isTerminal =
            row.original.status === "COMPLETED" || row.original.status === "CANCELLED";
          if (isTerminal || !canUpdate) {
            return (
              <span className="font-mono font-semibold text-muted-foreground">
                {row.original.reference}
              </span>
            );
          }
          return (
            <button
              type="button"
              onClick={() => openEditModal(row.original)}
              className="font-mono font-semibold text-primary hover:underline"
            >
              {row.original.reference}
            </button>
          );
        },
      },
      {
        accessorKey: "customerName",
        header: "Customer",
        enableSorting: false,
        cell: ({ row }) =>
          row.original.customerId ? (
            <RecordLink
              href={`/companies/${row.original.customerId}`}
              className="font-medium text-foreground hover:text-primary hover:underline"
            >
              {row.original.customerName ?? "Customer"}
            </RecordLink>
          ) : (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                <span>{row.original.guestName ?? "Walk-in"}</span>
                <StatusBadge label="Walk-in" tone="neutral" showDot={false} />
              </div>
              {row.original.guestPhone && (
                <div className="text-xs text-muted-foreground">{row.original.guestPhone}</div>
              )}
            </div>
          ),
      },
      {
        accessorKey: "serviceTitle",
        header: "Service / Purpose",
        cell: ({ row }) => (
          <div className="min-w-0">
            <TruncatedText
              text={row.original.serviceTitle}
              label="Service / Purpose"
              maxWidthClass="max-w-xs"
              className="text-sm font-medium text-foreground"
            />
            {row.original.notes && (
              <TruncatedText
                text={row.original.notes}
                label="Notes"
                maxWidthClass="max-w-xs"
                className="text-xs text-muted-foreground"
              />
            )}
          </div>
        ),
      },
      {
        accessorKey: "scheduledAt",
        header: "Scheduled Date & Time",
        cell: ({ row }) => {
          const isUrgent =
            row.original.status === "SCHEDULED" &&
            getAppointmentTone(row.original) === "urgent";
          return (
            <div className="text-xs tabular-nums">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <span>{formatAppointmentDate(row.original.scheduledAt)}</span>
                {isUrgent && (
                  <StatusBadge label="Next 5h" tone="danger" showDot={false} />
                )}
              </div>
              <div className="text-muted-foreground">
                {formatAppointmentTime(row.original.scheduledAt)} · {row.original.durationMins} min
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "assignedLead",
        header: "Lead & Location",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium text-foreground">
              {row.original.assignedLead ?? "—"}
            </div>
            <div className="text-muted-foreground">
              {row.original.location ?? "—"}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const badge = getAppointmentTableBadge(row.original.status);
          return (
            <div className="space-y-0.5">
              <StatusBadge label={badge.label} tone={badge.tone} />
              {row.original.billed && row.original.salesOrderId && (
                <RecordLink
                  href={`/sales/${row.original.salesOrderId}`}
                  className="block font-mono text-xs text-primary hover:underline"
                >
                  {row.original.salesOrderReference}
                </RecordLink>
              )}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">{renderActions(row.original)}</div>
        ),
      },
    ],
    [canUpdate, renderActions]
  );

  const items = aptPage?.content ?? [];

  return (
    <FeatureGate feature="APPOINTMENTS" fallback="not-in-plan">
      <div className="flex flex-col gap-6 lg:h-full lg:min-h-0">
        <ListToolbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search APT reference, service, lead, or location…"
          hideActionsOnMobile
          filters={
            <div className="flex flex-wrap gap-2">
              <Select
                value={statusFilter || "__all__"}
                onValueChange={(val) => {
                  setFilters({ status: val === "__all__" ? "" : val });
                }}
              >
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All Statuses</SelectItem>
                  <SelectItem value="SCHEDULED">Scheduled</SelectItem>
                  <SelectItem value="ARRIVED">Client Attended</SelectItem>
                  <SelectItem value="COMPLETED">Completed</SelectItem>
                  <SelectItem value="CANCELLED">Cancelled</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={dateWindow}
                onValueChange={(val) => {
                  setFilters({ when: val });
                }}
              >
                <SelectTrigger className="w-full sm:w-[150px]">
                  <SelectValue placeholder="All Dates" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Dates</SelectItem>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="week">This Week</SelectItem>
                  <SelectItem value="date">Custom Date</SelectItem>
                </SelectContent>
              </Select>

              {dateWindow === "date" && (
                <Input
                  type="date"
                  value={customDate}
                  onChange={(e) => {
                    setFilters({ date: e.target.value });
                  }}
                  className="w-full sm:w-[155px]"
                />
              )}
            </div>
          }
          primaryAction={
            canCreate
              ? {
                  label: "New Appointment",
                  onClick: openCreateModal,
                }
              : undefined
          }
        />

        {error ? (
          <ErrorState message={error} onRetry={() => void loadData()} />
        ) : (
          <DataTable
            showRowNumbers
            fillHeight
            headerStats={[
              { label: "Total", value: aptPage?.totalElements ?? 0 },
              {
                label: "Scheduled",
                value: items.filter((a) => a.status === "SCHEDULED").length,
              },
              {
                label: "Attended",
                value: items.filter((a) => a.status === "ARRIVED").length,
              },
              {
                label: "Completed",
                value: items.filter((a) => a.status === "COMPLETED").length,
              },
            ]}
            columns={columns}
            data={items}
            isLoading={loading}
            emptyTitle="No appointments found"
            emptyDescription="Schedule a customer appointment to track it here and on the dashboard."
            emptyAction={
              canCreate ? (
                <Button type="button" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" />
                  <span>New Appointment</span>
                </Button>
              ) : undefined
            }
            pageIndex={pageIndex}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            totalCount={aptPage?.totalElements ?? items.length}
            onPageChange={setPageIndex}
            sorting={sorting}
            onSortingChange={setSorting}
            renderMobileCard={(apt) => {
              const badge = getAppointmentTableBadge(apt.status);
              return (
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(apt)}
                        className="font-mono text-[12px] font-semibold text-primary hover:underline"
                      >
                        {apt.reference}
                      </button>
                      <div className="truncate text-[14px] font-semibold">
                        {apt.customerName ?? apt.guestName ?? "Walk-in"}
                      </div>
                    </div>
                    <StatusBadge label={badge.label} tone={badge.tone} />
                  </div>
                  <div className="truncate text-[12px] text-muted-foreground">
                    {apt.serviceTitle}
                  </div>
                  <div className="flex items-center justify-between text-[12px] text-muted-foreground tabular-nums">
                    <span>
                      {formatAppointmentDate(apt.scheduledAt)} ·{" "}
                      {formatAppointmentTime(apt.scheduledAt)}
                    </span>
                    <span>{apt.assignedLead ?? apt.location ?? ""}</span>
                  </div>
                  {canCheckout(apt) && (
                    <Button
                      type="button"
                      size="sm"
                      className="w-full"
                      disabled={busyId === apt.id}
                      onClick={() => setCheckoutApt(apt)}
                    >
                      <Receipt className="h-3.5 w-3.5" /> Checkout
                    </Button>
                  )}
                  <div className="flex flex-wrap items-center justify-end gap-1 empty:hidden">
                    {renderActions(apt, true)}
                  </div>
                </div>
              );
            }}
          />
        )}

        <AppointmentFormModal
          open={showModal}
          onOpenChange={setShowModal}
          appointment={editingApt}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ["dashboard", "appointments"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard", "appointments-dots"] });
            void loadData();
          }}
        />

        <ConfirmDialog
          open={Boolean(confirmTerminal)}
          onOpenChange={(open) => {
            if (!open) setConfirmTerminal(null);
          }}
          title={
            confirmTerminal
              ? confirmTerminal.nextStatus === "COMPLETED"
                ? `Complete ${confirmTerminal.apt.reference}?`
                : `Cancel ${confirmTerminal.apt.reference}?`
              : "Confirm action"
          }
          description={
            confirmTerminal?.nextStatus === "COMPLETED"
              ? "Marking this appointment as Completed locks it. Only an administrator can reopen it later with a reason."
              : "Cancelling this appointment locks it. Only an administrator can reopen it later with a reason."
          }
          confirmLabel={
            confirmTerminal?.nextStatus === "COMPLETED" ? "Complete & Lock" : "Cancel Appointment"
          }
          variant={confirmTerminal?.nextStatus === "CANCELLED" ? "destructive" : "default"}
          onConfirm={() => {
            if (!confirmTerminal) return;
            const { apt, nextStatus } = confirmTerminal;
            setConfirmTerminal(null);
            void handleStatusChange(apt, nextStatus);
          }}
        />

        <AppointmentCheckoutDialog
          appointment={checkoutApt}
          onOpenChange={(open) => {
            if (!open) setCheckoutApt(null);
          }}
          onCheckedOut={() => {
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
            void loadData();
          }}
        />

        <ReopenAppointmentModal
          appointment={reopenApt}
          onOpenChange={(open) => {
            if (!open) setReopenApt(null);
          }}
          onReopened={() => {
            queryClient.invalidateQueries({ queryKey: ["dashboard", "appointments"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard", "appointments-dots"] });
            void loadData();
          }}
        />
      </div>
    </FeatureGate>
  );
}

export default function AppointmentsPage() {
  return (
    <React.Suspense fallback={<LoadingScreen description="Loading appointments…" />}>
      <AppointmentsPageContent />
    </React.Suspense>
  );
}
