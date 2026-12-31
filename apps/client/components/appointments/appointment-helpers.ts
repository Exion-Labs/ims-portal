import type { AppointmentStatus, AppointmentView } from "@ims/api-client";

export type AppointmentTone = "completed" | "arrived" | "urgent" | "today" | "upcoming";

export function toLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getTodayLocalISO(): string {
  return toLocalDateISO(new Date());
}

export function getLocalDayBoundsISO(dateISO: string): { from: string; to: string } {
  const [y, m, d] = dateISO.split("-").map(Number);
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const end = new Date(y, m - 1, d + 1, 0, 0, 0, 0);
  return { from: start.toISOString(), to: end.toISOString() };
}

export function getLocalWeekBoundsISO(now = new Date()): { from: string; to: string } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 0, 0, 0, 0);
  return { from: start.toISOString(), to: end.toISOString() };
}

export function getLocalMonthBoundsISO(year: number, monthIndex: number): { from: string; to: string } {
  const start = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const end = new Date(year, monthIndex + 1, 1, 0, 0, 0, 0);
  return { from: start.toISOString(), to: end.toISOString() };
}

export function formatShortDateISO(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  if (!y || !m || !d) return iso;
  return `${months[m - 1]} ${d}, ${y}`;
}

export function formatAppointmentDate(isoDateTime: string): string {
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) return isoDateTime;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatAppointmentTime(isoDateTime: string): string {
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function toLocalTimeInputValue(isoDateTime: string): string {
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) return "09:00";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function combineLocalDateAndTime(dateISO: string, timeHHMM: string): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  const [hh, mm] = (timeHHMM || "09:00").split(":").map(Number);
  const dt = new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0);
  return dt.toISOString();
}

export function getAppointmentTone(
  apt: Pick<AppointmentView, "status" | "scheduledAt">,
  now = new Date()
): AppointmentTone {
  if (apt.status === "COMPLETED") return "completed";
  if (apt.status === "ARRIVED") return "arrived";

  const aptDate = new Date(apt.scheduledAt);
  const todayISO = toLocalDateISO(now);
  const aptISO = toLocalDateISO(aptDate);

  if (aptISO === todayISO) {
    const diffMs = aptDate.getTime() - now.getTime();
    const fiveHoursMs = 5 * 60 * 60 * 1000;
    if (diffMs <= fiveHoursMs) {
      return "urgent";
    }
    return "today";
  }

  return "upcoming";
}

export function getAppointmentToneClass(tone: AppointmentTone): string {
  switch (tone) {
    case "completed":
      return "is-completed";
    case "arrived":
      return "is-arrived";
    case "urgent":
      return "tone-red";
    case "today":
      return "tone-orange";
    default:
      return "tone-yellow";
  }
}

export function getAppointmentStatusDisplay(
  apt: Pick<AppointmentView, "status" | "scheduledAt">,
  now = new Date()
): string {
  if (apt.status === "CANCELLED") return "Cancelled";
  const tone = getAppointmentTone(apt, now);
  switch (tone) {
    case "completed":
      return "Completed";
    case "arrived":
      return "Client Attended";
    case "urgent":
      return "Next 5 Hours";
    case "today":
      return "Today";
    default:
      return "Upcoming";
  }
}

export function getAppointmentTableBadge(
  status: AppointmentStatus
): { label: string; tone: "neutral" | "success" | "warning" | "danger" | "primary" } {
  switch (status) {
    case "COMPLETED":
      return { label: "Completed", tone: "success" };
    case "ARRIVED":
      return { label: "Client Attended", tone: "neutral" };
    case "CANCELLED":
      return { label: "Cancelled", tone: "danger" };
    case "SCHEDULED":
    default:
      return { label: "Scheduled", tone: "primary" };
  }
}
