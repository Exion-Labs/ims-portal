"use client";

import React, { useMemo } from "react";
import type { AppointmentServiceView } from "@ims/api-client";
import { AsyncCombobox, Button, FormField, formatMoney } from "@ims/ui";
import { X } from "lucide-react";
import { fetchPartOptions, type PartOptionMeta } from "@/lib/async-pickers";

export type BookedService = Pick<
  AppointmentServiceView,
  "partId" | "serviceName" | "durationMins" | "bufferMins" | "unitPrice"
>;

const DEFAULT_SERVICE_MINS = 60;

export function getServicesMinutes(services: BookedService[]): number {
  return services.reduce((sum, s) => sum + s.durationMins + s.bufferMins, 0);
}

export function formatServicePrice(price: number | null, currency: string): string {
  return price == null ? "Price at checkout" : `${currency} ${formatMoney(price)}`;
}

/** "LKR 9,500.00", noting any services whose price is decided at checkout. */
export function formatServicesTotal(services: BookedService[], currency: string): string {
  const priced = services.filter((s) => s.unitPrice != null);
  const unpriced = services.length - priced.length;
  if (priced.length === 0) return "Price at checkout";
  const total = `${currency} ${formatMoney(priced.reduce((sum, s) => sum + Number(s.unitPrice), 0))}`;
  return unpriced > 0 ? `${total} + ${unpriced} priced at checkout` : total;
}

export function BookedServicesList({
  services,
  currency,
  onRemove,
}: {
  services: BookedService[];
  currency: string;
  onRemove?: (index: number) => void;
}) {
  if (services.length === 0) return null;
  return (
    <div className="rounded-[8px] border border-border text-[13px]">
      <ul className="divide-y divide-border">
        {services.map((s, index) => (
          <li key={`${s.partId}-${index}`} className="flex items-center gap-3 px-3 py-2">
            <span className="min-w-0 flex-1 truncate font-medium text-foreground" title={s.serviceName}>
              {s.serviceName}
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {s.durationMins} min{s.bufferMins > 0 ? ` + ${s.bufferMins} buffer` : ""}
            </span>
            <span className="shrink-0 tabular-nums text-foreground">
              {formatServicePrice(s.unitPrice, currency)}
            </span>
            {onRemove && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Remove ${s.serviceName}`}
                onClick={() => onRemove(index)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      <div className="flex justify-between border-t border-border bg-muted/40 px-3 py-2 font-medium">
        <span>Estimated total</span>
        <span className="tabular-nums">{formatServicesTotal(services, currency)}</span>
      </div>
    </div>
  );
}

export function BookedServicesField({
  services,
  onChange,
  currency,
  required,
}: {
  services: BookedService[];
  onChange: (next: BookedService[]) => void;
  currency: string;
  required: boolean;
}) {
  const fetchServices = useMemo(
    () =>
      fetchPartOptions({
        itemType: "SERVICE",
        salable: true,
        active: true,
        baseCurrency: currency,
      }),
    [currency]
  );

  return (
    <FormField label={required ? "Services" : "Services (Optional)"} required={required}>
      <div className="space-y-2">
        <BookedServicesList
          services={services}
          currency={currency}
          onRemove={(index) => onChange(services.filter((_, i) => i !== index))}
        />
        <AsyncCombobox
          title="Add Service"
          value=""
          fetchOptions={fetchServices}
          onValueChange={(_, option) => {
            const meta = option?.meta as PartOptionMeta | undefined;
            if (!meta) return;
            const priceCurrency = meta.part.metadata?.currency;
            const samePriceCurrency = !priceCurrency || priceCurrency === currency;
            onChange([
              ...services,
              {
                partId: meta.part.id,
                serviceName: meta.part.name,
                durationMins: meta.part.serviceDurationMins ?? DEFAULT_SERVICE_MINS,
                bufferMins: meta.part.serviceBufferMins ?? 0,
                unitPrice: samePriceCurrency ? meta.sellingPrice : null,
              },
            ]);
          }}
          placeholder={services.length > 0 ? "Add another service…" : "Select a service…"}
          searchPlaceholder="Search services…"
          emptyText="No services found. Add them in the catalog first."
          disabled={services.length >= 20}
        />
      </div>
    </FormField>
  );
}
