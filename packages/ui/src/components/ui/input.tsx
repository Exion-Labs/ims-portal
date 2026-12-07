import * as React from "react";
import { cn } from "../../utils";

function Input({
  className,
  type,
  selectOnFocus,
  onFocus,
  ...props
}: React.ComponentProps<"input"> & {
  selectOnFocus?: boolean;
}) {
  const shouldSelectOnFocus = selectOnFocus ?? type === "number";

  function handleFocus(e: React.FocusEvent<HTMLInputElement>) {
    if (shouldSelectOnFocus && !props.readOnly && !props.disabled) {
      try {
        e.currentTarget.select();
      } catch {
        // ignore selection errors on unsupported input types
      }
    }
    onFocus?.(e);
  }

  return (
    <input
      type={type}
      data-slot="input"
      onFocus={handleFocus}
      className={cn(
        "flex h-10 w-full min-w-0 rounded-[8px] border border-input bg-card px-3 py-1 text-base text-foreground shadow-2xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 aria-invalid:border-[var(--status-danger-fg)] aria-invalid:ring-2 aria-invalid:ring-[var(--status-danger-fg)]/20 sm:h-9 sm:text-[13px]",
        className
      )}
      {...props}
    />
  );
}

export { Input };
