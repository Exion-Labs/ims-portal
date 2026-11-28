import React from "react";
import { Alert, AlertDescription } from "./components/ui/alert";
import { Card } from "./components/ui/card";

export function AuthCardLayout({
  icon,
  title,
  subtitle,
  error,
  successMessage,
  footer,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  error?: string | null;
  successMessage?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-6 sm:py-10">
      <Card className="w-full max-w-md p-5 shadow-xs sm:p-8">
        <div className={icon ? "flex items-center gap-2.5" : undefined}>
          {icon && (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-primary text-primary-foreground">
              {icon}
            </div>
          )}
          <div>
            <h1 className="text-[18px] font-semibold text-foreground">{title}</h1>
            {subtitle && <p className="text-[12px] text-muted-foreground">{subtitle}</p>}
          </div>
        </div>

        {error && (
          <Alert variant="destructive" className="mt-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {successMessage && (
          <Alert variant="success" className="mt-4">
            <AlertDescription>{successMessage}</AlertDescription>
          </Alert>
        )}

        <div className="mt-5">{children}</div>

        {footer && <div className="mt-4 text-center text-[13px]">{footer}</div>}
      </Card>
    </div>
  );
}
