"use client";

import React from "react";
import { Alert, AlertDescription } from "./components/ui/alert";
import { Button } from "./components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./components/ui/dialog";
import { Label } from "./components/ui/label";
import { cn } from "./utils";

export type FormModalSize = "sm" | "md" | "lg" | "xl" | "2xl";

const FORM_MODAL_SIZE_CLASS: Record<FormModalSize, string> = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-md",
  lg: "sm:max-w-lg",
  xl: "sm:max-w-xl",
  "2xl": "sm:max-w-2xl",
};

export interface FormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  error?: string | null;
  submitLabel?: string;
  cancelLabel?: string;
  submitDisabled?: boolean;
  submitVariant?: "default" | "success" | "destructive";
  busy?: boolean;
  size?: FormModalSize;
  maxWidthClass?: string;
  onSubmit: (e: React.FormEvent) => void | Promise<void>;
  children: React.ReactNode;
}

/**
 * Standard form dialog wrapping Dialog, Alert error banner, form layout, and Cancel/Submit footer.
 */
export function FormModal({
  open,
  onOpenChange,
  title,
  description,
  error,
  submitLabel = "Save",
  cancelLabel = "Cancel",
  submitDisabled = false,
  submitVariant = "default",
  busy = false,
  size = "lg",
  maxWidthClass,
  onSubmit,
  children,
}: FormModalProps) {
  const [internalBusy, setInternalBusy] = React.useState(false);
  const isBusy = busy || internalBusy;

  async function handleFormSubmit(e: React.FormEvent) {
    if (isBusy) {
      e.preventDefault();
      return;
    }
    setInternalBusy(true);
    try {
      await onSubmit(e);
    } finally {
      setInternalBusy(false);
    }
  }

  const widthClass = maxWidthClass ?? FORM_MODAL_SIZE_CLASS[size];

  return (
    <Dialog open={open} onOpenChange={(next) => !isBusy && onOpenChange(next)}>
      <DialogContent
        className={cn(
          "flex max-h-[88dvh] flex-col overflow-hidden sm:max-h-[88vh] sm:w-full",
          widthClass
        )}
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <form onSubmit={handleFormSubmit} className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="min-h-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto pr-1">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {children}
          </div>

          <DialogFooter className="shrink-0">
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => onOpenChange(false)}
            >
              {cancelLabel}
            </Button>
            <Button
              type="submit"
              variant={submitVariant}
              disabled={isBusy || submitDisabled}
            >
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function FormField({
  label,
  htmlFor,
  required,
  hint,
  error,
  reserveFeedbackSpace = false,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  reserveFeedbackSpace?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const control =
    error && React.isValidElement<Record<string, unknown>>(children)
      ? React.cloneElement(children, {
          "aria-invalid": true,
        })
      : children;

  const feedback = error ? (
    <p
      role="alert"
      title={reserveFeedbackSpace ? error : undefined}
      className={cn(
        "text-[11px] leading-4 font-medium text-[var(--status-danger-fg)]",
        reserveFeedbackSpace && "truncate"
      )}
    >
      {error}
    </p>
  ) : hint ? (
    <p
      title={reserveFeedbackSpace ? hint : undefined}
      className={cn(
        "text-[11px] leading-4 text-muted-foreground",
        reserveFeedbackSpace && "truncate"
      )}
    >
      {hint}
    </p>
  ) : null;

  return (
    <div className={cn("min-w-0 space-y-1", className)}>
      <Label htmlFor={htmlFor}>
        <span>{label}</span>
        {required && <span className="text-[var(--status-danger-fg)]">*</span>}
      </Label>
      {control}
      {reserveFeedbackSpace ? <div className="h-4">{feedback}</div> : feedback}
    </div>
  );
}
