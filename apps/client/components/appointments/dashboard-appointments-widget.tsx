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
import { toast, toastApiError } from "@ims/ui";
import { useEntitlements } from "@/lib/entitlements";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  UserCheck,
  X,
} from "lucide-react";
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
  const { hasPermission } = useEntitlements();
  const canUpdate = hasPermission("ORDER:UPDATE");

  const todayISO = useMemo(() => getTodayLocalISO(), []);
  const [filterMode, setFilterMode] = useState<FilterMode>("today");
  const [selectedDateISO, setSelectedDateISO] = useState<string>(todayISO);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [calOpen, setCalOpen] = useState(false);

  const initialDate = useMemo(() => new Date(), []);
  const [calYear, setCalYear] = useState(initialDate.getFullYear());
  const [calMonth, setCalMonth] = useState(initialDate.getMonth());
  const [activeApt, setActiveApt] = useState<AppointmentView | null>(null);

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
    mutationFn: async ({ id, status }: { id: string; status: AppointmentStatus }) =>
      apiFetch<AppointmentView>(`/api/v1/appointments/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["dashboard", "appointments"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", "appointments-dots"] });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      setActiveApt((prev) => (prev && prev.id === updated.id ? updated : prev));
      const label =
        updated.status === "COMPLETED"
          ? "Marked completed"
          : updated.status === "ARRIVED"
            ? "Marked client attended"
            : "Reset to scheduled";
      toast.success(label, { description: updated.reference });
    },
    onError: (err) => {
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

  const visibleSlice = appointments.slice(0, visibleCount);
  const remaining = Math.max(0, appointments.length - visibleSlice.length);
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

  function handleToggleArrived(apt: AppointmentView, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    if (!canUpdate || statusMutation.isPending) return;
    const isArrived = apt.status === "ARRIVED" || apt.status === "COMPLETED";
    const nextStatus: AppointmentStatus = isArrived ? "SCHEDULED" : "ARRIVED";
    statusMutation.mutate({ id: apt.id, status: nextStatus });
  }

  function handleToggleComplete(apt: AppointmentView, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    if (!canUpdate || statusMutation.isPending) return;
    const nextStatus: AppointmentStatus = apt.status === "COMPLETED" ? "ARRIVED" : "COMPLETED";
    statusMutation.mutate({ id: apt.id, status: nextStatus });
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
          <Link
            href="/sales/appointments"
            className="text-[12px] font-medium text-[#1D4ED8] hover:underline dark:text-blue-400"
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
              className="mt-2 text-[12px] font-medium text-[#1D4ED8] hover:underline dark:text-blue-400"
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
              className="mt-2 inline-block text-[12px] font-medium text-[#1D4ED8] hover:underline dark:text-blue-400"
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
                    <span className="apt-no">{apt.reference}</span>
                    {canUpdate && (
                      <div className="apt-card-actions">
                        <button
                          type="button"
                          className={`apt-arrived-btn ${isArrived ? "is-checked" : ""}`}
                          aria-label={isArrived ? "Client attended" : "Mark client attended"}
                          title={isArrived ? "Client Attended" : "Mark Client Attended"}
                          onClick={(e) => handleToggleArrived(apt, e)}
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className={`apt-tick-btn ${isCompleted ? "is-checked" : ""}`}
                          aria-label={isCompleted ? "Mark incomplete" : "Mark completed"}
                          title={isCompleted ? "Completed" : "Mark as Completed"}
                          onClick={(e) => handleToggleComplete(apt, e)}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="apt-card-body">
                    <div className="apt-customer">{apt.customerName ?? "Customer"}</div>
                    <div className="apt-service">{apt.serviceTitle}</div>
                  </div>

                  <div className="apt-card-footer">
                    <div className="apt-datetime-row">
                      <Calendar />
                      <span>{formatAppointmentDate(apt.scheduledAt)}</span>
                    </div>
                    <div className="apt-datetime-row">
                      <Clock />
                      <span>{formatAppointmentTime(apt.scheduledAt)}</span>
                    </div>
                  </div>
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
              Showing {visibleSlice.length} of {appointments.length} appointments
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
                  {activeApt.customerName ?? "Customer"}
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

              <div>
                <div className="apt-detail-label">Notes</div>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  {activeApt.notes ?? "No notes recorded."}
                </p>
              </div>
            </div>

            <div className="apt-modal-footer flex-wrap">
              <Link
                href="/sales/appointments"
                className="mr-auto text-[12px] font-medium text-primary hover:underline"
              >
                Manage in Sales
              </Link>
              <button
                type="button"
                className="apt-btn-secondary"
                onClick={() => setActiveApt(null)}
              >
                Close
              </button>
              {canUpdate && (
                <>
                  <button
                    type="button"
                    className={`apt-btn-arrived ${
                      activeApt.status === "ARRIVED" || activeApt.status === "COMPLETED"
                        ? "is-arrived"
                        : ""
                    }`}
                    disabled={statusMutation.isPending}
                    onClick={() => handleToggleArrived(activeApt)}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>
                      {activeApt.status === "ARRIVED" || activeApt.status === "COMPLETED"
                        ? "Arrived"
                        : "Client Attended"}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`apt-btn-primary ${
                      activeApt.status === "COMPLETED" ? "is-completed" : ""
                    }`}
                    disabled={statusMutation.isPending}
                    onClick={() => handleToggleComplete(activeApt)}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>
                      {activeApt.status === "COMPLETED" ? "Completed" : "Mark Completed"}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
