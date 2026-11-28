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
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={maxWidthClass}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-3">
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
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              {cancelLabel}
            </Button>
            <Button
              type="submit"
              variant={submitVariant}
              disabled={busy || submitDisabled}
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
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1", className)}>
      <Label htmlFor={htmlFor}>
        <span>{label}</span>
        {required && <span className="text-[var(--status-danger-fg)]">*</span>}
      </Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
