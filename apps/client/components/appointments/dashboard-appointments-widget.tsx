"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiFetch,
  AppointmentCalendarDotsResponse,
  AppointmentStatus,
  AppointmentView,
  PageResponse,
} from "@ims/api-client";
import { Button, ConfirmDialog, Switch, toast, toastApiError } from "@ims/ui";
import { RecordLink } from "@/components/record-link";
import { useEntitlements } from "@/lib/entitlements";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  Receipt,
  RotateCcw,
  UserCheck,
  X,
} from "lucide-react";
import { AppointmentFormModal } from "./appointment-form-modal";
import { BookedServicesList } from "./booked-services";
import { AppointmentCheckoutDialog } from "./checkout-dialog";
import { useCheckoutAccess } from "./checkout-helpers";
import { ReopenAppointmentModal } from "./reopen-appointment-modal";
import {
  formatAppointmentDate,
  formatAppointmentTime,
  formatShortDateISO,
  getAppointmentStatusDisplay,
  getAppointmentTone,
  getAppointmentToneClass,
  getLocalDayBoundsISO,
  getLocalMonthBoundsISO,
  getLocalWeekBoundsISO,
  getTodayLocalISO,
} from "./appointment-helpers";

const PAGE_SIZE = 30;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

type FilterMode = "today" | "weekly" | "date";

export function DashboardAppointmentsWidget() {
  const queryClient = useQueryClient();
  const { me, hasPermission } = useEntitlements();
  const canCreate = hasPermission("ORDER:CREATE");
  const canUpdate = hasPermission("ORDER:UPDATE");
  const canReopen = hasPermission("ADMIN:UPDATE");
  const canCheckout = useCheckoutAccess();

  const todayISO = useMemo(() => getTodayLocalISO(), []);
  const [filterMode, setFilterMode] = useState<FilterMode>("today");
  const [selectedDateISO, setSelectedDateISO] = useState<string>(todayISO);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [hideDone, setHideDone] = useState(false);
  const [calOpen, setCalOpen] = useState(false);

  const initialDate = useMemo(() => new Date(), []);
  const [calYear, setCalYear] = useState(initialDate.getFullYear());
  const [calMonth, setCalMonth] = useState(initialDate.getMonth());
  const [activeApt, setActiveApt] = useState<AppointmentView | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [confirmCompleteApt, setConfirmCompleteApt] = useState<AppointmentView | null>(null);
  const [confirmCancelApt, setConfirmCancelApt] = useState<AppointmentView | null>(null);
  const [checkoutApt, setCheckoutApt] = useState<AppointmentView | null>(null);
  const [reopenApt, setReopenApt] = useState<AppointmentView | null>(null);

  const calWrapRef = useRef<HTMLDivElement>(null);

  const rangeBounds = useMemo(() => {
    if (filterMode === "today") return getLocalDayBoundsISO(todayISO);
    if (filterMode === "weekly") return getLocalWeekBoundsISO();
    return getLocalDayBoundsISO(selectedDateISO);
  }, [filterMode, selectedDateISO, todayISO]);

  const monthBounds = useMemo(
    () => getLocalMonthBoundsISO(calYear, calMonth),
    [calYear, calMonth]
  );

  const {
    data: aptPage,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["dashboard", "appointments", filterMode, rangeBounds.from, rangeBounds.to],
    queryFn: async () => {
      const params = new URLSearchParams({
        from: rangeBounds.from,
        to: rangeBounds.to,
        page: "0",
        size: "200",
        sort: "scheduledAt,asc",
      });
      return apiFetch<PageResponse<AppointmentView>>(`/api/v1/appointments?${params.toString()}`);
    },
  });

  const { data: calDots } = useQuery({
    queryKey: ["dashboard", "appointments-dots", calYear, calMonth],
    queryFn: async () => {
      const tz =
        typeof Intl !== "undefined"
          ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
          : "UTC";
      const params = new URLSearchParams({
        from: monthBounds.from,
        to: monthBounds.to,
        tz,
      });
      return apiFetch<AppointmentCalendarDotsResponse>(
        `/api/v1/appointments/calendar-dots?${params.toString()}`
      );
    },
    enabled: calOpen,
  });

  const statusMutation = useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string;
      status: AppointmentStatus;
      previousStatus: AppointmentStatus;
      reference: string;
      silent?: boolean;
    }) =>
      apiFetch<AppointmentView>(`/api/v1/appointments/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ["dashboard", "appointments"] });
      const previousQueries = queryClient.getQueriesData<PageResponse<AppointmentView>>({
        queryKey: ["dashboard", "appointments"],
      });

      queryClient.setQueriesData<PageResponse<AppointmentView>>(
        { queryKey: ["dashboard", "appointments"] },
        (old) => {
          if (!old?.content) return old;
          return {
            ...old,
            content: old.content
              .map((item) => (item.id === id ? { ...item, status } : item))
              .filter((item) => item.status !== "CANCELLED"),
          };
        }
      );

      setActiveApt((prev) => {
        if (!prev || prev.id !== id) return prev;
        return status === "CANCELLED" ? null : { ...prev, status };
      });
      return { previousQueries };
    },
    onSuccess: (updated, variables) => {
      // Update in-place in cache so cards never jump or reorder on click
      queryClient.setQueriesData<PageResponse<AppointmentView>>(
        { queryKey: ["dashboard", "appointments"] },
        (old) => {
          if (!old?.content) return old;
          return {
            ...old,
            content: old.content
              .map((item) => (item.id === updated.id ? updated : item))
              .filter((item) => item.status !== "CANCELLED"),
          };
        }
      );
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      setActiveApt((prev) => {
        if (!prev || prev.id !== updated.id) return prev;
        return updated.status === "CANCELLED" ? null : updated;
      });

      if (!variables.silent) {
        const label =
          updated.status === "COMPLETED"
            ? "Marked completed & locked"
            : updated.status === "ARRIVED"
              ? "Marked client attended"
              : "Status updated";
        toast.success(label, { description: updated.reference });
      }
    },
    onError: (err, _variables, context) => {
      if (context?.previousQueries) {
        for (const [key, data] of context.previousQueries) {
          queryClient.setQueryData(key, data);
        }
      }
      toastApiError(err, "Failed to update appointment status");
    },
  });

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (calWrapRef.current && !calWrapRef.current.contains(e.target as Node)) {
        setCalOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setCalOpen(false);
        setActiveApt(null);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const appointments = aptPage?.content ?? [];
  const displayedAppointments = useMemo(
    () => (hideDone ? appointments.filter((a) => a.status !== "COMPLETED") : appointments),
    [appointments, hideDone]
  );
  const openCount = useMemo(
    () => appointments.filter((a) => a.status !== "COMPLETED" && a.status !== "CANCELLED").length,
    [appointments]
  );

  const countBadgeText = useMemo(() => {
    if (filterMode === "today") {
      return `${appointments.length} Today · ${openCount} Open`;
    }
    if (filterMode === "weekly") {
      return `${appointments.length} This Week · ${openCount} Open`;
    }
    return `${appointments.length} on ${formatShortDateISO(selectedDateISO)} · ${openCount} Open`;
  }, [appointments.length, filterMode, openCount, selectedDateISO]);

  const visibleSlice = displayedAppointments.slice(0, visibleCount);
  const remaining = Math.max(0, displayedAppointments.length - visibleSlice.length);
  const nextBatch = Math.min(PAGE_SIZE, remaining);

  const dotDates = useMemo(() => new Set(calDots?.dates ?? []), [calDots?.dates]);
  const firstDayOfMonth = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

  function handleSelectFilter(mode: "today" | "weekly") {
    setFilterMode(mode);
    setVisibleCount(PAGE_SIZE);
    setCalOpen(false);
  }

  function handleChangeMonth(delta: number) {
    let nextMonth = calMonth + delta;
    let nextYear = calYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setCalMonth(nextMonth);
    setCalYear(nextYear);
  }

  function handleSelectDate(iso: string) {
    setSelectedDateISO(iso);
    setFilterMode("date");
    setVisibleCount(PAGE_SIZE);
    setCalOpen(false);
  }

  function handleMarkArrived(apt: AppointmentView, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    if (!canUpdate || statusMutation.isPending || apt.status !== "SCHEDULED") return;
    statusMutation.mutate({
      id: apt.id,
      status: "ARRIVED",
      previousStatus: apt.status,
      reference: apt.reference,
    });
  }

  function handleRequestComplete(apt: AppointmentView, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    if (!canUpdate || statusMutation.isPending) return;
    if (canCheckout(apt)) {
      setCheckoutApt(apt);
      return;
    }
    if (apt.status === "COMPLETED" || apt.status === "CANCELLED") return;
    setConfirmCompleteApt(apt);
  }

  function handleConfirmComplete() {
    if (!confirmCompleteApt) return;
    statusMutation.mutate({
      id: confirmCompleteApt.id,
      status: "COMPLETED",
      previousStatus: confirmCompleteApt.status,
      reference: confirmCompleteApt.reference,
      silent: true,
    });
    toast.success("Appointment completed & locked", {
      description: confirmCompleteApt.reference,
    });
    setConfirmCompleteApt(null);
  }

  function handleConfirmCancel() {
    if (!confirmCancelApt) return;
    statusMutation.mutate({
      id: confirmCancelApt.id,
      status: "CANCELLED",
      previousStatus: confirmCancelApt.status,
      reference: confirmCancelApt.reference,
      silent: true,
    });
    toast.success("Appointment cancelled & locked", {
      description: confirmCancelApt.reference,
    });
    setConfirmCancelApt(null);
  }

  function handleReopened(updated: AppointmentView) {
    queryClient.setQueriesData<PageResponse<AppointmentView>>(
      { queryKey: ["dashboard", "appointments"] },
      (old) => {
        if (!old?.content) return old;
        return {
          ...old,
          content: old.content.map((item) => (item.id === updated.id ? updated : item)),
        };
      }
    );
    queryClient.invalidateQueries({ queryKey: ["appointments"] });
    setActiveApt((prev) => (prev && prev.id === updated.id ? updated : prev));
  }

  const activeTone = activeApt ? getAppointmentTone(activeApt) : null;
  const activeStatusBadgeStyle = useMemo<React.CSSProperties>(() => {
    if (!activeTone) return {};
    switch (activeTone) {
      case "completed":
        return {
          backgroundColor: "rgba(34, 197, 94, 0.14)",
          color: "#15803D",
          borderColor: "rgba(34, 197, 94, 0.3)",
        };
      case "arrived":
        return {
          backgroundColor: "rgba(113, 113, 122, 0.14)",
          color: "#3F3F46",
          borderColor: "rgba(113, 113, 122, 0.34)",
        };
      case "urgent":
        return {
          backgroundColor: "rgba(239, 68, 68, 0.12)",
          color: "#B91C1C",
          borderColor: "rgba(239, 68, 68, 0.3)",
        };
      case "today":
        return {
          backgroundColor: "rgba(249, 115, 22, 0.12)",
          color: "#C2410C",
          borderColor: "rgba(249, 115, 22, 0.3)",
        };
      default:
        return {
          backgroundColor: "rgba(234, 179, 8, 0.14)",
          color: "#A16207",
          borderColor: "rgba(234, 179, 8, 0.32)",
        };
    }
  }, [activeTone]);

  return (
    <section
      className="min-w-0 rounded-[12px] border border-border bg-card shadow-xs"
      aria-label="Appointments"
    >
      <div className="flex flex-col gap-3 border-b border-border px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[15px] font-semibold text-foreground">Appointments</h2>
            <span className="apt-count-pill">
              {isLoading ? "Loading…" : countBadgeText}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-[12px] text-muted-foreground" aria-label="Appointment status colors">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: "rgba(239,68,68,0.85)" }} />
              Next 5h
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: "rgba(249,115,22,0.85)" }} />
              Today
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: "rgba(234,179,8,0.9)" }} />
              Upcoming
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: "rgba(113,113,122,0.8)" }} />
              Attended
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: "rgba(34,197,94,0.85)" }} />
              Done
            </span>
            <div className="ml-1 inline-flex items-center gap-1.5 select-none text-[12px] text-muted-foreground">
              <Switch
                id="hide-done-appointments"
                checked={hideDone}
                onCheckedChange={(checked) => {
                  setHideDone(checked);
                  setVisibleCount(PAGE_SIZE);
                }}
              />
              <label
                htmlFor="hide-done-appointments"
                className="cursor-pointer hover:text-foreground"
              >
                Hide Done
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="apt-filter-wrap" ref={calWrapRef}>
            <div className="apt-filter-group" role="tablist" aria-label="Filter appointments">
              <button
                type="button"
                className={`apt-filter-btn ${filterMode === "today" ? "is-active" : ""}`}
                role="tab"
                aria-selected={filterMode === "today"}
                onClick={() => handleSelectFilter("today")}
              >
                Today
              </button>
              <button
                type="button"
                className={`apt-filter-btn ${filterMode === "weekly" ? "is-active" : ""}`}
                role="tab"
                aria-selected={filterMode === "weekly"}
                onClick={() => handleSelectFilter("weekly")}
              >
                Weekly
              </button>
              <button
                type="button"
                className={`apt-filter-btn apt-filter-btn-cal ${
                  filterMode === "date" ? "is-active" : ""
                }`}
                role="tab"
                aria-selected={filterMode === "date"}
                onClick={() => setCalOpen((prev) => !prev)}
              >
                <Calendar />
                <span>{filterMode === "date" ? formatShortDateISO(selectedDateISO) : "Calendar"}</span>
              </button>
            </div>

            {calOpen && (
              <div className="apt-cal-popover is-open" role="dialog" aria-label="Select appointment date">
                <div className="apt-cal-nav">
                  <button
                    type="button"
                    className="apt-cal-nav-btn"
                    aria-label="Previous month"
                    onClick={() => handleChangeMonth(-1)}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="apt-cal-month">
                    {MONTH_NAMES[calMonth]} {calYear}
                  </span>
                  <button
                    type="button"
                    className="apt-cal-nav-btn"
                    aria-label="Next month"
                    onClick={() => handleChangeMonth(1)}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="apt-cal-weekdays">
                  <span>Su</span>
                  <span>Mo</span>
                  <span>Tu</span>
                  <span>We</span>
                  <span>Th</span>
                  <span>Fr</span>
                  <span>Sa</span>
                </div>
                <div className="apt-cal-days">
                  {Array.from({ length: firstDayOfMonth }).map((_, idx) => (
                    <span key={`empty-${idx}`} className="apt-cal-day is-empty" />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, idx) => {
                    const day = idx + 1;
                    const mm = String(calMonth + 1).padStart(2, "0");
                    const dd = String(day).padStart(2, "0");
                    const iso = `${calYear}-${mm}-${dd}`;
                    const hasApts = dotDates.has(iso);
                    const isToday = iso === todayISO;
                    const isSelected = filterMode === "date" && iso === selectedDateISO;
                    const cls = [
                      "apt-cal-day",
                      hasApts ? "has-apts" : "",
                      isToday ? "is-today" : "",
                      isSelected ? "is-selected" : "",
                    ]
                      .filter(Boolean)
                      .join(" ");
                    return (
                      <button
                        key={iso}
                        type="button"
                        className={cls}
                        onClick={() => handleSelectDate(iso)}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
                <div className="apt-cal-footer">
                  <span>
                    <span className="apt-cal-legend-ring" />
                    Has appointments
                  </span>
                  <span>{calDots?.monthTotal ?? 0} this month</span>
                </div>
              </div>
            )}
          </div>
          {canCreate && (
            <Button
              type="button"
              size="sm"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Appointment</span>
            </Button>
          )}
          <Link
            href="/sales/appointments"
            className="text-[12px] font-medium text-link hover:underline"
          >
            View all
          </Link>
        </div>
      </div>

      <div className="p-5">
        {isError ? (
          <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
            <div>Unable to load appointments.</div>
            <button
              type="button"
              onClick={() => void refetch()}
              className="mt-2 text-[12px] font-medium text-link hover:underline"
            >
              Retry
            </button>
          </div>
        ) : isLoading ? (
          <div className="apt-grid">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-[128px] animate-pulse rounded-[12px] border border-border bg-muted/40"
              />
            ))}
          </div>
        ) : visibleSlice.length === 0 ? (
          <div className="px-5 py-8 text-center text-[13px] text-muted-foreground">
            <div>
              No appointments scheduled for{" "}
              {filterMode === "today"
                ? "today"
                : filterMode === "weekly"
                  ? "the next 7 days"
                  : formatShortDateISO(selectedDateISO)}
              .
            </div>
            <Link
              href="/sales/appointments"
              className="mt-2 inline-block text-[12px] font-medium text-link hover:underline"
            >
              Schedule an appointment →
            </Link>
          </div>
        ) : (
          <div className="apt-grid">
            {visibleSlice.map((apt) => {
              const tone = getAppointmentTone(apt);
              const isArrived = apt.status === "ARRIVED" || apt.status === "COMPLETED";
              const isCompleted = apt.status === "COMPLETED";

              return (
                <div
                  key={apt.id}
                  className={`apt-card ${getAppointmentToneClass(tone)}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveApt(apt)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveApt(apt);
                    }
                  }}
                >
                  <div className="apt-card-top">
                    <span className="apt-no shrink-0">{apt.reference}</span>
                    <div className="shrink-0 text-right text-[11px] leading-tight tabular-nums">
                      <div className="font-semibold text-foreground">
                        {formatAppointmentDate(apt.scheduledAt)}
                      </div>
                      <div className="mt-0.5 font-medium text-muted-foreground">
                        {formatAppointmentTime(apt.scheduledAt)}
                      </div>
                    </div>
                  </div>

                  <div className="apt-card-body">
                    <div className="apt-customer">
                      {apt.customerName ?? apt.guestName ?? "Walk-in"}
                    </div>
                    <div className="apt-service">{apt.serviceTitle}</div>
                  </div>

                  {canUpdate && (
                    <div className="apt-card-footer">
                      <button
                        type="button"
                        className={`apt-action-btn ${isArrived ? "is-arrived" : ""}`}
                        disabled={apt.status !== "SCHEDULED" || statusMutation.isPending}
                        aria-label={isArrived ? "Client attended" : "Mark client attended"}
                        onClick={(e) => handleMarkArrived(apt, e)}
                      >
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>{isArrived ? "Attended" : "Attend"}</span>
                      </button>
                      <button
                        type="button"
                        className={`apt-action-btn ${isCompleted ? "is-completed" : ""}`}
                        disabled={
                          (isCompleted && !canCheckout(apt)) ||
                          apt.status === "CANCELLED" ||
                          statusMutation.isPending
                        }
                        aria-label={
                          canCheckout(apt)
                            ? "Checkout"
                            : isCompleted
                              ? "Completed (locked)"
                              : "Mark completed"
                        }
                        onClick={(e) => handleRequestComplete(apt, e)}
                      >
                        {canCheckout(apt) ? (
                          <Receipt className="h-3.5 w-3.5 shrink-0" />
                        ) : isCompleted ? (
                          <Lock className="h-3 w-3 shrink-0" />
                        ) : (
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>{canCheckout(apt) ? "Checkout" : isCompleted ? "Done" : "Complete"}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {remaining > 0 && (
          <div className="apt-show-more-wrap mt-4">
            <button
              type="button"
              className="apt-show-more-btn"
              onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            >
              <span>Show Next {nextBatch} Appointments</span>
              <ChevronDown className="h-4 w-4" />
            </button>
            <span className="apt-show-more-meta">
              Showing {visibleSlice.length} of {displayedAppointments.length} appointments
            </span>
          </div>
        )}
      </div>

      {activeApt && (
        <div
          className="apt-modal-backdrop is-open"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apt-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveApt(null);
          }}
        >
          <div className="apt-modal">
            <div className="apt-modal-header">
              <div className="flex items-center gap-2">
                <span className="apt-no">{activeApt.reference}</span>
                <span className="apt-count-pill" style={activeStatusBadgeStyle}>
                  {getAppointmentStatusDisplay(activeApt)}
                </span>
              </div>
              <button
                type="button"
                className="apt-modal-close"
                aria-label="Close appointment details"
                onClick={() => setActiveApt(null)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="apt-modal-body">
              <div>
                <div id="apt-modal-title" className="text-[18px] font-semibold text-foreground">
                  {activeApt.customerName ?? activeApt.guestName ?? "Walk-in"}
                  {!activeApt.customerId && (
                    <span className="ml-2 inline-flex items-center rounded-full border border-border bg-muted px-2 py-0.5 align-middle text-[11px] font-medium text-muted-foreground">
                      Walk-in{activeApt.guestPhone ? ` · ${activeApt.guestPhone}` : ""}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-[13px] text-muted-foreground">
                  {activeApt.serviceTitle}
                </div>
              </div>

              <div className="apt-detail-grid">
                <div>
                  <div className="apt-detail-label">Date</div>
                  <div className="apt-detail-val">
                    {formatAppointmentDate(activeApt.scheduledAt)}
                  </div>
                </div>
                <div>
                  <div className="apt-detail-label">Time</div>
                  <div className="apt-detail-val">
                    {formatAppointmentTime(activeApt.scheduledAt)}
                  </div>
                </div>
                <div>
                  <div className="apt-detail-label">Assigned Lead</div>
                  <div className="apt-detail-val">{activeApt.assignedLead ?? "—"}</div>
                </div>
                <div>
                  <div className="apt-detail-label">Location</div>
                  <div className="apt-detail-val">{activeApt.location ?? "—"}</div>
                </div>
              </div>

              <BookedServicesList
                services={activeApt.services}
                currency={me?.baseCurrency ?? "LKR"}
              />

              <div>
                <div className="apt-detail-label">Notes</div>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  {activeApt.notes ?? "No notes recorded."}
                </p>
              </div>
            </div>

            <div className="apt-modal-footer">
              <Link
                href="/sales/appointments"
                className="mr-auto whitespace-nowrap text-[12px] font-medium text-primary hover:underline"
              >
                Manage in Sales
              </Link>
              {activeApt.status === "COMPLETED" || activeApt.status === "CANCELLED" ? (
                <div className="flex shrink-0 items-center gap-2">
                  {activeApt.billed && activeApt.salesOrderId && (
                    <RecordLink
                      href={`/sales/${activeApt.salesOrderId}`}
                      className="font-mono text-[12px] font-medium text-primary hover:underline"
                    >
                      Bill {activeApt.salesOrderReference}
                    </RecordLink>
                  )}
                  {canReopen && !activeApt.billed && (
                    <button
                      type="button"
                      className="apt-btn-secondary inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap"
                      onClick={() => setReopenApt(activeApt)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reopen</span>
                    </button>
                  )}
                  {canCheckout(activeApt) && (
                    <button
                      type="button"
                      className="apt-btn-primary whitespace-nowrap"
                      onClick={() => handleRequestComplete(activeApt)}
                    >
                      <Receipt className="h-3.5 w-3.5 shrink-0" />
                      <span>Checkout</span>
                    </button>
                  )}
                </div>
              ) : (
                canUpdate && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {canCheckout(activeApt) && (
                      <button
                        type="button"
                        className="apt-btn-secondary whitespace-nowrap"
                        disabled={statusMutation.isPending}
                        onClick={() => setConfirmCompleteApt(activeApt)}
                      >
                        <span>Complete without bill</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="apt-btn-secondary whitespace-nowrap text-destructive hover:bg-destructive/10"
                      disabled={statusMutation.isPending}
                      onClick={() => setConfirmCancelApt(activeApt)}
                    >
                      <span>Cancel</span>
                    </button>
                    <button
                      type="button"
                      className={`apt-btn-arrived whitespace-nowrap ${
                        activeApt.status === "ARRIVED" ? "is-arrived" : ""
                      }`}
                      disabled={activeApt.status !== "SCHEDULED" || statusMutation.isPending}
                      onClick={() => handleMarkArrived(activeApt)}
                    >
                      <UserCheck className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {activeApt.status === "ARRIVED" ? "Attended" : "Attend"}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="apt-btn-primary whitespace-nowrap"
                      disabled={statusMutation.isPending}
                      onClick={() => handleRequestComplete(activeApt)}
                    >
                      {canCheckout(activeApt) ? (
                        <Receipt className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Check className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{canCheckout(activeApt) ? "Checkout" : "Complete"}</span>
                    </button>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmCompleteApt)}
        onOpenChange={(open) => {
          if (!open) setConfirmCompleteApt(null);
        }}
        title={
          confirmCompleteApt
            ? `Complete ${confirmCompleteApt.reference}?`
            : "Complete appointment?"
        }
        description="Marking an appointment as Completed locks it. Only an administrator can reopen it later with a reason."
        confirmLabel="Complete & Lock"
        onConfirm={handleConfirmComplete}
      />

      <ConfirmDialog
        open={Boolean(confirmCancelApt)}
        onOpenChange={(open) => {
          if (!open) setConfirmCancelApt(null);
        }}
        title={
          confirmCancelApt
            ? `Cancel ${confirmCancelApt.reference}?`
            : "Cancel appointment?"
        }
        description="Cancelling this appointment removes it from the active board and locks it. Only an administrator can reopen it later with a reason."
        confirmLabel="Cancel Appointment"
        variant="destructive"
        onConfirm={handleConfirmCancel}
      />

      <AppointmentCheckoutDialog
        appointment={checkoutApt}
        onOpenChange={(open) => {
          if (!open) setCheckoutApt(null);
        }}
        onCheckedOut={(updated) => {
          setActiveApt((prev) => (prev?.id === updated.id ? updated : prev));
          queryClient.invalidateQueries({ queryKey: ["dashboard"] });
          queryClient.invalidateQueries({ queryKey: ["appointments"] });
        }}
      />

      <ReopenAppointmentModal
        appointment={reopenApt}
        onOpenChange={(open) => {
          if (!open) setReopenApt(null);
        }}
        onReopened={handleReopened}
      />

      <AppointmentFormModal
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
        onSaved={() => {
          queryClient.invalidateQueries({ queryKey: ["dashboard", "appointments"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard", "appointments-dots"] });
          queryClient.invalidateQueries({ queryKey: ["appointments"] });
        }}
      />
    </section>
  );
}
