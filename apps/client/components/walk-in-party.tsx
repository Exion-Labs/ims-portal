"use client";

import React from "react";
import { FormField, Input, StatusBadge } from "@ims/ui";
import { useEntitlements } from "@/lib/entitlements";
import type { WalkInParty } from "@/lib/walk-in";

const TEXT = {
  customer: {
    registered: "Existing Customer",
    name: "Guest Name",
    placeholder: "e.g. Kasun Perera",
    save: "Also save as a customer record for future visits",
  },
  supplier: {
    registered: "Existing Supplier",
    name: "Seller Name",
    placeholder: "e.g. Pettah market stall",
    save: "Also save as a supplier record for future purchases",
  },
};

export function WalkInBadge({ order }: { order: { guestName?: string | null } }) {
  return order.guestName ? <StatusBadge label="Walk-in" tone="neutral" showDot={false} /> : null;
}

/**
 * Lets the user enter a person who has no company record instead of selecting one. The children are the picker for
 * registered companies, which is all that is shown when the tenant does not have the walk-in feature.
 */
export function WalkInPartyFields({
  party,
  value,
  onChange,
  children,
}: {
  party: "customer" | "supplier";
  value: WalkInParty;
  onChange: (value: WalkInParty) => void;
  children: React.ReactNode;
}) {
  const { hasFeature, hasPermission } = useEntitlements();
  if (!hasFeature("WALK_IN")) return <>{children}</>;

  const text = TEXT[party];
  const modes = [
    { walkIn: false, label: text.registered },
    { walkIn: true, label: "New / Walk-in" },
  ];
  return (
    <>
      <div className="inline-flex w-full rounded-[8px] border border-border bg-muted/60 p-0.5 text-xs">
        {modes.map((mode) => (
          <button
            key={mode.label}
            type="button"
            aria-pressed={value.walkIn === mode.walkIn}
            className={`flex-1 rounded-[6px] px-3 py-1.5 font-medium transition-colors ${
              value.walkIn === mode.walkIn
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => onChange({ ...value, walkIn: mode.walkIn })}
          >
            {mode.label}
          </button>
        ))}
      </div>

      {value.walkIn ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label={text.name} required>
              <Input
                aria-label={text.name}
                maxLength={150}
                value={value.guestName}
                onChange={(e) => onChange({ ...value, guestName: e.target.value })}
                placeholder={text.placeholder}
              />
            </FormField>
            <FormField label="Phone">
              <Input
                aria-label="Phone"
                maxLength={40}
                value={value.guestPhone}
                onChange={(e) => onChange({ ...value, guestPhone: e.target.value })}
                placeholder="e.g. 077-123-4567"
              />
            </FormField>
          </div>
          {hasPermission("COMPANY:CREATE") && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={value.saveAsCompany}
                onChange={(e) => onChange({ ...value, saveAsCompany: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-border accent-primary"
              />
              <span>{text.save}</span>
            </label>
          )}
        </div>
      ) : (
        children
      )}
    </>
  );
}
