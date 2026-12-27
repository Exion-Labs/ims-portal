"use client";

import React, { useEffect, useMemo, useState } from "react";
import { apiFetch, AppointmentView } from "@ims/api-client";
import {
  AsyncCombobox,
  FormField,
  FormModal,
  Input,
  Textarea,
  toast,
  toastApiError,
  validateWithZod,
  z,
} from "@ims/ui";
import {
  fetchCompanyOptions,
  fetchPartOptions,
  type PartOptionMeta,
  resolveCompanyOption,
  resolvePartOption,
} from "@/lib/async-pickers";
import { useEntitlements } from "@/lib/entitlements";
import {
  combineLocalDateAndTime,
  getTodayLocalISO,
  toLocalDateISO,
  toLocalTimeInputValue,
} from "./appointment-helpers";

interface AppointmentFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment?: AppointmentView | null;
  onSaved: (saved: AppointmentView) => void;
}

export function AppointmentFormModal({
  open,
  onOpenChange,
  appointment,
  onSaved,
}: AppointmentFormModalProps) {
  const { me } = useEntitlements();
  const isEditing = Boolean(appointment);

  const fetchCustomers = useMemo(() => fetchCompanyOptions({ customer: true }), []);
  const fetchSalableParts = useMemo(
    () =>
      fetchPartOptions({
        salable: true,
        context: "sales",
        baseCurrency: me?.baseCurrency,
      }),
    [me?.baseCurrency]
  );

  const [form, setForm] = useState({
    customerId: "",
    serviceTitle: "",
    partId: "",
    date: getTodayLocalISO(),
    time: "09:00",
    durationMins: "60",
    assignedLead: "",
    location: "",
    notes: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (appointment) {
      const dt = new Date(appointment.scheduledAt);
      setForm({
        customerId: appointment.customerId,
        serviceTitle: appointment.serviceTitle,
        partId: appointment.partId ?? "",
        date: Number.isNaN(dt.getTime()) ? getTodayLocalISO() : toLocalDateISO(dt),
        time: toLocalTimeInputValue(appointment.scheduledAt),
        durationMins: String(appointment.durationMins || 60),
        assignedLead: appointment.assignedLead ?? "",
        location: appointment.location ?? "",
        notes: appointment.notes ?? "",
      });
    } else {
      setForm({
        customerId: "",
        serviceTitle: "",
        partId: "",
        date: getTodayLocalISO(),
        time: "09:00",
        durationMins: "60",
        assignedLead: me?.fullName ?? "",
        location: "",
        notes: "",
      });
    }
  }, [open, appointment, me?.fullName]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const schema = z.object({
      customerId: z.string().min(1, "Customer is required"),
      serviceTitle: z.string().trim().min(1, "Service / purpose is required").max(255),
      partId: z.string().transform((v) => v || null),
      date: z.string().min(1, "Date is required"),
      time: z.string().min(1, "Time is required"),
      durationMins: z.coerce
        .number()
        .int("Duration must be a whole number")
        .min(5, "Duration must be at least 5 minutes")
        .max(1440, "Duration cannot exceed 1440 minutes"),
      assignedLead: z.string().trim().max(150).transform((v) => v || null),
      location: z.string().trim().max(150).transform((v) => v || null),
      notes: z.string().trim().max(2000).transform((v) => v || null),
    });

    const parsed = validateWithZod(schema, form);
    if (!parsed.ok) {
      setError(parsed.firstError);
      return;
    }

    const scheduledAt = combineLocalDateAndTime(parsed.data.date, parsed.data.time);
    setError(null);
    setBusy(true);

    try {
      if (appointment) {
        const updated = await apiFetch<AppointmentView>(`/api/v1/appointments/${appointment.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            customerId: parsed.data.customerId,
            serviceTitle: parsed.data.serviceTitle,
            partId: parsed.data.partId,
            clearPartId: !parsed.data.partId && Boolean(appointment.partId),
            scheduledAt,
            durationMins: parsed.data.durationMins,
            assignedLead: parsed.data.assignedLead ?? "",
            location: parsed.data.location ?? "",
            notes: parsed.data.notes ?? "",
          }),
        });
        toast.success("Appointment updated", { description: updated.reference });
        onSaved(updated);
      } else {
        const created = await apiFetch<AppointmentView>("/api/v1/appointments", {
          method: "POST",
          body: JSON.stringify({
            customerId: parsed.data.customerId,
            serviceTitle: parsed.data.serviceTitle,
            partId: parsed.data.partId,
            scheduledAt,
            durationMins: parsed.data.durationMins,
            assignedLead: parsed.data.assignedLead,
            location: parsed.data.location,
            notes: parsed.data.notes,
          }),
        });
        toast.success("Appointment created", { description: created.reference });
        onSaved(created);
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save appointment");
      toastApiError(err, isEditing ? "Failed to update appointment" : "Failed to create appointment");
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? `Edit Appointment · ${appointment?.reference}` : "New Appointment"}
      error={error}
      busy={busy}
      submitDisabled={!form.customerId || !form.serviceTitle.trim()}
      submitLabel={busy ? "Saving…" : isEditing ? "Save Changes" : "Create Appointment"}
      onSubmit={handleSubmit}
    >
      <FormField label="Customer" required>
        <AsyncCombobox
          title="Select Customer"
          value={form.customerId}
          fetchOptions={fetchCustomers}
          resolveSelected={resolveCompanyOption}
          onValueChange={(val) => setForm((prev) => ({ ...prev, customerId: val }))}
          placeholder="Select customer…"
          searchPlaceholder="Search customers…"
        />
      </FormField>

      <FormField label="Catalog Item / Service (Optional)">
        <AsyncCombobox
          title="Select Service or Item"
          value={form.partId}
          fetchOptions={fetchSalableParts}
          resolveSelected={(id) =>
            resolvePartOption(id, { context: "sales", baseCurrency: me?.baseCurrency })
          }
          onValueChange={(val, opt) => {
            const meta = opt?.meta as PartOptionMeta | undefined;
            setForm((prev) => ({
              ...prev,
              partId: val,
              serviceTitle:
                !prev.serviceTitle.trim() && meta?.part?.name
                  ? meta.part.name
                  : prev.serviceTitle,
            }));
          }}
          placeholder="Optional — prefill from catalog…"
          searchPlaceholder="Search items or services…"
        />
      </FormField>

      <FormField label="Service / Purpose" required>
        <Input
          value={form.serviceTitle}
          onChange={(e) => setForm((prev) => ({ ...prev, serviceTitle: e.target.value }))}
          placeholder="e.g. Equipment inspection, consultation, fitting…"
        />
      </FormField>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <FormField label="Date" required>
          <Input
            type="date"
            value={form.date}
            onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
          />
        </FormField>
        <FormField label="Time" required>
          <Input
            type="time"
            value={form.time}
            onChange={(e) => setForm((prev) => ({ ...prev, time: e.target.value }))}
          />
        </FormField>
        <FormField label="Duration (mins)">
          <Input
            type="number"
            min={5}
            max={1440}
            value={form.durationMins}
            onChange={(e) => setForm((prev) => ({ ...prev, durationMins: e.target.value }))}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField label="Assigned Lead">
          <Input
            value={form.assignedLead}
            onChange={(e) => setForm((prev) => ({ ...prev, assignedLead: e.target.value }))}
            placeholder="Staff / lead name"
          />
        </FormField>
        <FormField label="Location">
          <Input
            value={form.location}
            onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
            placeholder="e.g. Bay 4, Room B, Branch…"
          />
        </FormField>
      </div>

      <FormField label="Notes">
        <Textarea
          rows={3}
          value={form.notes}
          onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
          placeholder="Checklist, special instructions, or client notes…"
        />
      </FormField>
    </FormModal>
  );
}
