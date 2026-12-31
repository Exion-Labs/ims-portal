"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  ConfirmDialog,
  Input,
  StatusBadge,
  Textarea,
  toast,
} from "@ims/ui";

const API = "/platform/api/platform/v1";

export interface MaintenanceWindow {
  id: string;
  status: "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELED";
  message: string;
  announceFrom: string;
  plannedStartAt: string;
  plannedEndAt: string;
  startedAt: string | null;
  endedAt: string | null;
  testTenantId: string | null;
  createdByName: string;
  version: number;
}

export interface MaintenanceOverview {
  current: MaintenanceWindow | null;
  writesInProgress: number;
  history: MaintenanceWindow[];
}

/** Loads the overview, and polls quickly while maintenance is active. */
export function useMaintenanceOverview(enabled: boolean) {
  const [overview, setOverview] = useState<MaintenanceOverview | null>(null);
  const [unreachable, setUnreachable] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API}/maintenance`);
      if (!res.ok) {
        setUnreachable(res.status >= 500);
        return;
      }
      const data = await res.json();
      if (data && Array.isArray(data.history)) setOverview(data as MaintenanceOverview);
      setUnreachable(false);
    } catch {
      setUnreachable(true);
    }
  }, []);

  const active = overview?.current?.status === "ACTIVE";

  useEffect(() => {
    if (!enabled) return;
    void load();
    const id = window.setInterval(() => void load(), active ? 3_000 : 30_000);
    return () => window.clearInterval(id);
  }, [enabled, active, load]);

  return { overview, setOverview, unreachable };
}

interface Form {
  date: string;
  start: string;
  end: string;
  noticeHours: string;
  testTenantId: string;
  message: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const meridiem = (value: string) => value.replace("AM", "a.m.").replace("PM", "p.m.");
const time = (iso: string) =>
  meridiem(new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

function emptyForm(): Form {
  const tomorrow = new Date(Date.now() + 24 * 3600_000);
  return {
    date: toDate(tomorrow),
    start: "22:00",
    end: "22:30",
    noticeHours: "24",
    testTenantId: "",
    message: "We are installing an update.",
  };
}

function formFrom(w: MaintenanceWindow): Form {
  const start = new Date(w.plannedStartAt);
  const hours = Math.round((start.getTime() - Date.parse(w.announceFrom)) / 3600_000);
  return {
    date: toDate(start),
    start: toTime(start),
    end: toTime(new Date(w.plannedEndAt)),
    noticeHours: String(hours),
    testTenantId: w.testTenantId ?? "",
    message: w.message,
  };
}

/** Local form values to instants. An end at or before the start belongs to the next day. */
export function toInstants(form: Pick<Form, "date" | "start" | "end" | "noticeHours">) {
  const start = new Date(`${form.date}T${form.start}`);
  const end = new Date(`${form.date}T${form.end}`);
  if (end <= start) end.setDate(end.getDate() + 1);
  return {
    plannedStartAt: start.toISOString(),
    plannedEndAt: end.toISOString(),
    announceFrom: new Date(start.getTime() - Number(form.noticeHours) * 3600_000).toISOString(),
  };
}

const NOTICE_OPTIONS = [
  ["2", "2 hours before"],
  ["24", "24 hours before"],
  ["48", "48 hours before"],
  ["168", "1 week before"],
];

type Pending = "start" | "startNow" | "end" | "cancel" | null;

const SELECT_CLASS = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

export function MaintenanceTab({
  overview,
  onChange,
}: {
  overview: MaintenanceOverview | null;
  onChange: (next: MaintenanceOverview) => void;
}) {
  const [form, setForm] = useState<Form>(emptyForm);
  const [tenants, setTenants] = useState<{ id: string; name: string }[]>([]);
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const current = overview?.current ?? null;
  const active = current?.status === "ACTIVE";
  const scheduled = current?.status === "SCHEDULED";

  useEffect(() => {
    if (current) setForm(formFrom(current));
    // Only a different or changed window replaces what the operator is editing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, current?.version]);

  useEffect(() => {
    fetch(`${API}/tenants?size=100`)
      .then((res) => (res.ok ? res.json() : null))
      .then((page) => setTenants(page?.content ?? []))
      .catch(() => {});
  }, []);

  const set = (key: keyof Form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function send(path: string, method: string, body: unknown, success: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API}/maintenance${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? "The request failed.");
        return;
      }
      onChange(data as MaintenanceOverview);
      toast.success(success);
    } catch {
      setError("The backend cannot be reached.");
    } finally {
      setBusy(false);
    }
  }

  const details = () => ({
    ...toInstants(form),
    message: form.message,
    testTenantId: form.testTenantId || null,
  });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.date || !form.start || !form.end) {
      setError("Enter the date, start, and planned end.");
      return;
    }
    if (current) {
      await send(`/${current.id}`, "PATCH", { ...details(), version: current.version }, "Announcement saved");
    } else {
      await send("", "POST", { ...details(), startNow: false }, "Maintenance announced");
    }
  }

  async function extend() {
    if (!current) return;
    // Extend from now when the planned end has already passed.
    const base = Math.max(Date.parse(current.plannedEndAt), Date.now());
    await send(
      `/${current.id}`,
      "PATCH",
      {
        message: current.message,
        announceFrom: current.announceFrom,
        plannedStartAt: current.plannedStartAt,
        plannedEndAt: new Date(base + 15 * 60_000).toISOString(),
        testTenantId: current.testTenantId,
        version: current.version,
      },
      "Planned end extended"
    );
  }

  async function confirm() {
    if (pending === "startNow") {
      await send(
        "",
        "POST",
        {
          message: form.message,
          plannedEndAt: new Date(Date.now() + 30 * 60_000).toISOString(),
          testTenantId: form.testTenantId || null,
          startNow: true,
        },
        "Maintenance started"
      );
    } else if (pending && current) {
      const done = { start: "Maintenance started", end: "Maintenance ended", cancel: "Window canceled" }[pending];
      await send(`/${current.id}/${pending}`, "POST", { version: current.version }, done);
    }
  }

  if (!overview) return <p className="text-sm text-muted-foreground">Loading maintenance status…</p>;

  const overdue = active && Date.parse(current.plannedEndAt) < Date.now();
  const missed = scheduled && Date.parse(current.plannedEndAt) < Date.now();
  const tenantName = tenants.find((t) => t.id === current?.testTenantId)?.name ?? (current?.testTenantId ? "Selected" : "None");

  return (
    <div className="space-y-5">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <StatusBadge
              label={active ? "Locked" : scheduled ? "Announced" : "Normal"}
              tone={active ? "danger" : scheduled ? "primary" : "success"}
            />
            <h2 className="mt-1.5 text-xl font-semibold">
              {active
                ? "Maintenance is active"
                : scheduled
                  ? `${day(current.plannedStartAt)}, ${time(current.plannedStartAt)} to ${time(current.plannedEndAt)}`
                  : "No maintenance is scheduled"}
            </h2>
            <p className="max-w-[60ch] text-sm text-muted-foreground">
              {active
                ? overdue
                  ? "The planned end has passed. Extend it so that customers see a realistic time."
                  : overview.writesInProgress > 0
                    ? "Some changes are still being saved. Wait for zero before you release."
                    : "No changes are in progress. You can release now."
                : missed
                  ? "The planned time has passed without a start. Change the times or cancel the window."
                  : scheduled
                    ? "Customers see a banner and have full access. Nothing is locked until you start maintenance."
                    : "Customers have full access."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {active && (
              <>
                <Button variant="outline" disabled={busy} onClick={() => void extend()}>
                  Extend by 15 minutes
                </Button>
                <Button disabled={busy} onClick={() => setPending("end")}>
                  End maintenance
                </Button>
              </>
            )}
            {scheduled && (
              <>
                <Button variant="outline" disabled={busy} onClick={() => setPending("cancel")}>
                  Cancel window
                </Button>
                <Button variant="destructive" disabled={busy || missed} onClick={() => setPending("start")}>
                  Start maintenance
                </Button>
              </>
            )}
            {!current && (
              <Button variant="outline" disabled={busy} onClick={() => setPending("startNow")}>
                Start now without notice
              </Button>
            )}
          </div>
        </div>
        {current && (
          <dl className="grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm md:grid-cols-4">
            {[
              ["Writes in progress", String(overview.writesInProgress)],
              ["Planned end", time(current.plannedEndAt)],
              ["Test tenant", tenantName],
              ["Announced by", current.createdByName],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </Card>

      {!active && (
        <div className="grid gap-5 md:grid-cols-2">
          <Card className="p-5">
            <h2 className="mb-4 font-semibold">{scheduled ? "Edit announcement" : "Schedule maintenance"}</h2>
            <form onSubmit={save} className="grid grid-cols-2 gap-3 text-sm">
              <label className="col-span-2 grid gap-1">
                Date
                <Input type="date" value={form.date} onChange={set("date")} />
              </label>
              <label className="grid gap-1">
                Start
                <Input type="time" value={form.start} onChange={set("start")} />
              </label>
              <label className="grid gap-1">
                Planned end
                <Input type="time" value={form.end} onChange={set("end")} />
              </label>
              <label className="grid gap-1">
                Show banner from
                <select className={SELECT_CLASS} value={form.noticeHours} onChange={set("noticeHours")}>
                  {!NOTICE_OPTIONS.some(([v]) => v === form.noticeHours) && (
                    <option value={form.noticeHours}>{form.noticeHours} hours before</option>
                  )}
                  {NOTICE_OPTIONS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1">
                Test tenant
                <select className={SELECT_CLASS} value={form.testTenantId} onChange={set("testTenantId")}>
                  <option value="">None</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="col-span-2 grid gap-1">
                Message to customers
                <Textarea maxLength={500} value={form.message} onChange={set("message")} />
              </label>
              <p className="col-span-2 text-xs text-muted-foreground">
                Times are in {Intl.DateTimeFormat().resolvedOptions().timeZone}. Customers see them in their own
                time zone.
              </p>
              <div className="col-span-2 flex justify-end">
                <Button type="submit" disabled={busy}>
                  {scheduled ? "Save changes" : "Schedule and announce"}
                </Button>
              </div>
            </form>
          </Card>

          <Card className="space-y-2 p-5 text-sm">
            <h2 className="font-semibold">Customer preview</h2>
            <p className="text-xs text-muted-foreground">After scheduling: banner only</p>
            <div className="rounded-md border border-border p-3">
              <b>Scheduled maintenance:</b> {form.date}, {form.start} to {form.end}. The system will be unavailable
              during this time. {form.message}
            </div>
            <p className="pt-2 text-xs text-muted-foreground">After you start maintenance: full page</p>
            <div className="rounded-md border border-border p-5">
              <p className="text-lg font-bold">The system is unavailable during maintenance</p>
              <p className="text-muted-foreground">{form.message}</p>
              <p className="mt-3 border-l-4 border-primary pl-3">Expected to end at {form.end}</p>
            </div>
          </Card>
        </div>
      )}

      <Card className="overflow-x-auto p-5">
        <h2 className="mb-3 font-semibold">History</h2>
        {overview.history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No earlier windows.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                {["Date", "Planned", "Actual", "Operator", "Result"].map((h) => (
                  <th key={h} className="py-2 pr-4 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {overview.history.map((w) => (
                <tr key={w.id} className="border-t border-border whitespace-nowrap">
                  <td className="py-2 pr-4">{day(w.plannedStartAt)}</td>
                  <td className="pr-4">
                    {time(w.plannedStartAt)} to {time(w.plannedEndAt)}
                  </td>
                  <td className="pr-4">
                    {w.startedAt && w.endedAt ? `${time(w.startedAt)} to ${time(w.endedAt)}` : "Not started"}
                  </td>
                  <td className="pr-4">{w.createdByName}</td>
                  <td>{w.status === "COMPLETED" ? "Completed" : "Canceled"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title={
          pending === "end"
            ? "End maintenance?"
            : pending === "cancel"
              ? "Cancel this window?"
              : "Start maintenance now?"
        }
        description={
          pending === "end"
            ? "Customers will regain access, and queued email and events will be processed. Confirm that you have verified the release in the test tenant."
            : pending === "cancel"
              ? "The banner will be removed. Customers will not be locked out."
              : "All customers will lose access immediately, including API clients. Background jobs and email will pause. The system stays locked until you end maintenance."
        }
        confirmLabel={
          pending === "end" ? "Restore access" : pending === "cancel" ? "Cancel window" : "Lock all customers out"
        }
        cancelLabel="Back"
        variant={pending === "end" ? "default" : "destructive"}
        onConfirm={confirm}
      />
    </div>
  );
}
