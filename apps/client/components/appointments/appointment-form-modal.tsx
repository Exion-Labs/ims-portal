"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch, AppointmentView, CompanyView } from "@ims/api-client";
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
  BookedServicesField,
  getServicesMinutes,
  type BookedService,
} from "./booked-services";
import {
  combineLocalDateAndTime,
  formatAppointmentTime,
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
  const { me, hasFeature } = useEntitlements();
  const isEditing = Boolean(appointment);
  const walkInEnabled = hasFeature("WALK_IN_BOOKINGS");

  const fetchCustomers = useMemo(() => fetchCompanyOptions({ customer: true }), []);
  const currency = me?.baseCurrency ?? "LKR";
  const isSalon = me?.businessVertical === "SALON";
  const fetchRelatedItems = useMemo(
    () =>
      fetchPartOptions({
        salable: true,
        itemType: "GOODS",
        context: "sales",
        baseCurrency: me?.baseCurrency,
      }),
    [me?.baseCurrency]
  );

  const [bookingMode, setBookingMode] = useState<"existing" | "guest">("existing");
  const [form, setForm] = useState({
    customerId: "",
    guestName: "",
    guestPhone: "",
    saveToCustomers: false,
    serviceTitle: "",
    partId: "",
    date: getTodayLocalISO(),
    time: "09:00",
    durationMins: "60",
    assignedLead: "",
    location: "",
    notes: "",
  });
  const [services, setServices] = useState<BookedService[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Customer saved by an earlier submit whose appointment request failed, reused on retry.
  const savedCustomer = useRef<{ id: string; name: string; phone: string | null } | null>(null);

  useEffect(() => {
    if (!open) return;
    savedCustomer.current = null;
    setError(null);
    setServices(appointment?.services ?? []);
    if (appointment) {
      const dt = new Date(appointment.scheduledAt);
      const isGuest = !appointment.customerId && Boolean(appointment.guestName);
      setBookingMode(walkInEnabled && isGuest ? "guest" : "existing");
      setForm({
        customerId: appointment.customerId ?? "",
        guestName: appointment.guestName ?? "",
        guestPhone: appointment.guestPhone ?? "",
        saveToCustomers: false,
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
      setBookingMode("existing");
      setForm({
        customerId: "",
        guestName: "",
        guestPhone: "",
        saveToCustomers: false,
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
  }, [open, appointment, me?.fullName, walkInEnabled]);

  // A salon books from its service list. Older free-text bookings keep their title until services are chosen.
  const servicesRequired = isSalon && (!appointment || appointment.services.length > 0);
  const showTitle = services.length === 0 && !servicesRequired;
  const servicesMinutes = getServicesMinutes(services);
  const durationMins = Number(form.durationMins);

  function handleServicesChange(next: BookedService[]) {
    // Any time that staff added or removed by hand is kept when the list changes.
    const adjustment = services.length > 0 ? durationMins - servicesMinutes : 0;
    const nextMinutes = getServicesMinutes(next) + (Number.isFinite(adjustment) ? adjustment : 0);
    setServices(next);
    if (next.length > 0) {
      setForm((prev) => ({ ...prev, durationMins: String(Math.max(5, nextMinutes)) }));
    }
  }

  function getEndTime(): string | null {
    if (!form.date || !form.time || !Number.isFinite(durationMins) || durationMins <= 0) return null;
    const start = new Date(combineLocalDateAndTime(form.date, form.time));
    if (Number.isNaN(start.getTime())) return null;
    return formatAppointmentTime(new Date(start.getTime() + durationMins * 60_000).toISOString());
  }
  const endTime = getEndTime();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const isGuestMode = walkInEnabled && bookingMode === "guest";

    const schema = z.object({
      customerId: isGuestMode
        ? z.string().transform((v) => v || null)
        : z.string().min(1, "Customer is required"),
      guestName: isGuestMode
        ? z.string().trim().min(1, "Guest name is required").max(150)
        : z.string().trim().max(150).transform((v) => v || null),
      guestPhone: z.string().trim().max(40).transform((v) => v || null),
      serviceTitle: showTitle
        ? z.string().trim().min(1, "Service / purpose is required").max(255)
        : z.string().transform(() => undefined),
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

    if (servicesRequired && services.length === 0) {
      setError("Select at least one service");
      return;
    }

    const servicePayload = services.map((s) => ({
      partId: s.partId,
      durationMins: s.durationMins,
      bufferMins: s.bufferMins,
      unitPrice: s.unitPrice,
    }));
    const servicesChanged = services !== appointment?.services;

    const scheduledAt = combineLocalDateAndTime(parsed.data.date, parsed.data.time);
    setError(null);
    setBusy(true);

    try {
      let resolvedCustomerId: string | null = isGuestMode ? null : parsed.data.customerId;
      let resolvedGuestName: string | null = isGuestMode ? parsed.data.guestName : null;
      let resolvedGuestPhone: string | null = isGuestMode ? parsed.data.guestPhone : null;

      if (isGuestMode && form.saveToCustomers && parsed.data.guestName) {
        const name = parsed.data.guestName;
        const phone = parsed.data.guestPhone;
        // Changed details mean a different person, so only an exact match is reused.
        if (savedCustomer.current?.name !== name || savedCustomer.current.phone !== phone) {
          const createdCustomer = await apiFetch<CompanyView>("/api/v1/companies", {
            method: "POST",
            body: JSON.stringify({
              name,
              phone,
              customer: true,
              defaultCurrency: me?.baseCurrency ?? "LKR",
              active: true,
            }),
          });
          savedCustomer.current = { id: createdCustomer.id, name, phone };
        }
        resolvedCustomerId = savedCustomer.current.id;
        resolvedGuestName = null;
        resolvedGuestPhone = null;
      }

      if (appointment) {
        const updated = await apiFetch<AppointmentView>(`/api/v1/appointments/${appointment.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            customerId: resolvedCustomerId,
            clearCustomer: isGuestMode && !resolvedCustomerId && Boolean(appointment.customerId),
            guestName: resolvedGuestName ?? "",
            guestPhone: resolvedGuestPhone ?? "",
            serviceTitle: parsed.data.serviceTitle,
            services: servicesChanged ? servicePayload : undefined,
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
            customerId: resolvedCustomerId,
            guestName: resolvedGuestName,
            guestPhone: resolvedGuestPhone,
            serviceTitle: parsed.data.serviceTitle,
            services: servicePayload,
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

  const missingClient =
    walkInEnabled && bookingMode === "guest"
      ? !form.guestName.trim()
      : !form.customerId;

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? `Edit Appointment · ${appointment?.reference}` : "New Appointment"}
      error={error}
      busy={busy}
      submitDisabled={
        missingClient || (showTitle ? !form.serviceTitle.trim() : services.length === 0)
      }
      submitLabel={busy ? "Saving…" : isEditing ? "Save Changes" : "Create Appointment"}
      onSubmit={handleSubmit}
    >
      {walkInEnabled && (
        <div className="inline-flex w-full rounded-[8px] border border-border bg-muted/60 p-0.5 text-xs">
          <button
            type="button"
            className={`flex-1 rounded-[6px] px-3 py-1.5 font-medium transition-colors ${
              bookingMode === "existing"
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setBookingMode("existing")}
          >
            Existing Customer
          </button>
          <button
            type="button"
            className={`flex-1 rounded-[6px] px-3 py-1.5 font-medium transition-colors ${
              bookingMode === "guest"
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setBookingMode("guest")}
          >
            New / Walk-in
          </button>
        </div>
      )}

      {walkInEnabled && bookingMode === "guest" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Guest Name" required>
              <Input
                value={form.guestName}
                onChange={(e) => setForm((prev) => ({ ...prev, guestName: e.target.value }))}
                placeholder="e.g. Kasun Perera"
              />
            </FormField>
            <FormField label="Phone">
              <Input
                value={form.guestPhone}
                onChange={(e) => setForm((prev) => ({ ...prev, guestPhone: e.target.value }))}
                placeholder="e.g. 077-123-4567"
              />
            </FormField>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={form.saveToCustomers}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, saveToCustomers: e.target.checked }))
              }
              className="h-3.5 w-3.5 rounded border-border accent-primary"
            />
            <span>Also save as a customer record for future visits</span>
          </label>
        </div>
      ) : (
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
      )}

      <BookedServicesField
        services={services}
        onChange={handleServicesChange}
        currency={currency}
        required={servicesRequired}
      />

      {!isSalon && (
        <FormField label="Related Item (Optional)">
          <AsyncCombobox
            title="Select Related Item"
            value={form.partId}
            fetchOptions={fetchRelatedItems}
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
            placeholder="Optional: the product this visit is about…"
            searchPlaceholder="Search items…"
          />
        </FormField>
      )}

      {showTitle && (
        <FormField label="Service / Purpose" required>
          <Input
            value={form.serviceTitle}
            onChange={(e) => setForm((prev) => ({ ...prev, serviceTitle: e.target.value }))}
            placeholder="e.g. Equipment inspection, consultation, fitting…"
          />
        </FormField>
      )}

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

      <p className="-mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        {endTime && <span>Ends at {endTime}</span>}
        {services.length > 0 && durationMins !== servicesMinutes && (
          <button
            type="button"
            className="font-medium text-primary hover:underline"
            onClick={() => setForm((prev) => ({ ...prev, durationMins: String(servicesMinutes) }))}
          >
            Use the services total ({servicesMinutes} min)
          </button>
        )}
      </p>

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
