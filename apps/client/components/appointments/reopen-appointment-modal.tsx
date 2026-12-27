"use client";

import React, { useEffect, useState } from "react";
import { apiFetch, AppointmentView } from "@ims/api-client";
import { FormField, FormModal, Textarea, toast, toastApiError } from "@ims/ui";

interface ReopenAppointmentModalProps {
  appointment: AppointmentView | null;
  onOpenChange: (open: boolean) => void;
  onReopened: (updated: AppointmentView) => void;
}

export function ReopenAppointmentModal({
  appointment,
  onOpenChange,
  onReopened,
}: ReopenAppointmentModalProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (appointment) {
      setReason("");
      setError(null);
    }
  }, [appointment]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!appointment) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setError("A reason is required to reopen a locked appointment.");
      return;
    }

    setError(null);
    setBusy(true);
    try {
      const updated = await apiFetch<AppointmentView>(
        `/api/v1/appointments/${appointment.id}/reopen`,
        {
          method: "POST",
          body: JSON.stringify({ reason: trimmed }),
        }
      );
      toast.success("Appointment reopened", { description: updated.reference });
      onReopened(updated);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reopen appointment");
      toastApiError(err, "Failed to reopen appointment");
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormModal
      open={Boolean(appointment)}
      onOpenChange={onOpenChange}
      title={appointment ? `Reopen ${appointment.reference}` : "Reopen Appointment"}
      error={error}
      busy={busy}
      submitDisabled={!reason.trim()}
      submitLabel={busy ? "Reopening…" : "Reopen Appointment"}
      onSubmit={handleSubmit}
    >
      <p className="text-xs text-muted-foreground">
        This will move the appointment back to <strong>SCHEDULED</strong> and record your reason
        in the immutable audit log.
      </p>
      <FormField label="Reason for reopening" required>
        <Textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Marked completed on the wrong customer record…"
          maxLength={500}
        />
      </FormField>
    </FormModal>
  );
}
