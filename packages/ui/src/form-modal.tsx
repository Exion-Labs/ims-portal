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
  maxWidthClass = "sm:max-w-lg",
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

  return (
    <Dialog open={open} onOpenChange={(next) => !isBusy && onOpenChange(next)}>
      <DialogContent className={maxWidthClass}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <form onSubmit={handleFormSubmit} className="space-y-3">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {children}

          <DialogFooter>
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
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const control =
    error && React.isValidElement<Record<string, unknown>>(children)
      ? React.cloneElement(children, {
          "aria-invalid": true,
        })
      : children;

  return (
    <div className={cn("space-y-1", className)}>
      <Label htmlFor={htmlFor}>
        <span>{label}</span>
        {required && <span className="text-[var(--status-danger-fg)]">*</span>}
      </Label>
      {control}
      {error && (
        <p role="alert" className="text-[11px] font-medium text-[var(--status-danger-fg)]">
          {error}
        </p>
      )}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
