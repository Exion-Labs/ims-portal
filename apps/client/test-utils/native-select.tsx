import React from "react";

/** Replaces the Radix select in tests, because jsdom lacks the pointer APIs that it needs. */
function labelOf(children: React.ReactNode): string | undefined {
  let label: string | undefined;
  React.Children.forEach(children, (child) => {
    if (React.isValidElement<Record<string, string>>(child)) label ??= child.props["aria-label"];
  });
  return label;
}

export const nativeSelect = {
  Select: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children: React.ReactNode }) => (
    <select aria-label={labelOf(children)} value={value} onChange={(e) => onValueChange(e.target.value)}>
      <option value="" />
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => <option value={value}>{children}</option>,
};
