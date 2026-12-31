"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type FinanceSetupView, type SeasonView } from "@ims/api-client";
import {
  Button,
  Card,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ims/ui";
import { FinanceForm } from "@/components/finance/finance-form";
import { FinanceGate, FinancePageHeader, useFinanceSetup } from "@/components/finance/finance-gate";
import { MoneyAccountSelect, usePaymentAccounts } from "@/components/finance/money-account-field";
import { OpeningBalances } from "@/components/finance/opening-balances";
import { ReconciliationNotice } from "@/components/finance/reconciliation-notice";
import { useEntitlements } from "@/lib/entitlements";
import { addDays, formatDate, MONEY_METHODS, todayIn } from "@/lib/finance";

const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Date(Date.UTC(2000, i, 1)).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })
);

export default function FinanceSettingsPage() {
  return (
    <FinanceGate requireStarted={false}>
      <FinanceSettings />
    </FinanceGate>
  );
}

type Dialog =
  | { kind: "begin" | "close" | "year" | "accounts" }
  | { kind: "season"; season: SeasonView | null }
  | { kind: "delete-season"; season: SeasonView };

function FinanceSettings() {
  const { hasPermission } = useEntitlements();
  const canAdmin = hasPermission("FINANCE:ADMIN");
  const { data: setup } = useFinanceSetup();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const { accounts } = usePaymentAccounts();
  const seasons = useQuery({
    queryKey: ["finance", "seasons"],
    queryFn: () => apiFetch<SeasonView[]>("/api/v1/finance/seasons"),
    enabled: setup?.begun ?? false,
  });
  if (!setup) return null;
  const close = () => setDialog(null);
  const edit = (label: string, next: Dialog) =>
    canAdmin && (
      <Button size="sm" variant="outline" onClick={() => setDialog(next)}>
        {label}
      </Button>
    );

  return (
    <div className="space-y-4">
      <FinancePageHeader title="Finance" description="Opening balances, closed periods, and the choices behind your reports." />

      {!setup.begun && (
        <Section title="Set Up the Books" action={edit("Begin Setup", { kind: "begin" })}>
          <p>
            The reports start from what the business has and owes on one day. Setup asks for the balance of each cash and bank account, loans,
            and equipment. Stock, customer balances, and supplier balances come from the records in the system.
          </p>
          {!canAdmin && <p>You need the FINANCE:ADMIN permission to begin.</p>}
        </Section>
      )}

      {setup.begun && !setup.started && <OpeningBalances setup={setup} canAdmin={canAdmin} />}

      {setup.started && (
        <Section title="Books" action={edit("Change Closed Date", { kind: "close" })}>
          <p>
            Started on <strong>{formatDate(setup.booksStartDate!)}</strong>.{" "}
            {setup.closedThroughDate ? (
              <>
                Closed through <strong>{formatDate(setup.closedThroughDate)}</strong>. New entries must have a later date.
              </>
            ) : (
              "No period is closed. After you check the figures of a month, close it so that they cannot change."
            )}
          </p>
          <ReconciliationNotice showResult />
        </Section>
      )}

      {setup.begun && (
        <>
          <Section title="Financial Year" action={edit("Change", { kind: "year" })}>
            <p>
              Starts on {MONTHS[setup.financialYearStartMonth - 1]} 1. It sets the yearly periods in the reports and the current year profit in the
              balance sheet.
            </p>
          </Section>
          <Section title="Usual Accounts" action={edit("Change", { kind: "accounts" })}>
            <p>The account selected first for each payment method. It can be changed on every payment.</p>
            <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {MONEY_METHODS.map((m) => (
                <div key={m.value} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{m.label}</dt>
                  <dd>{accounts.find((a) => a.usualFor.includes(m.value))?.name ?? "Not selected"}</dd>
                </div>
              ))}
            </dl>
          </Section>
          <Section title="Seasons" action={edit("Add Season", { kind: "season", season: null })}>
            <p>Named periods that you can select in the reports, such as a holiday season.</p>
            <ul className="divide-y divide-border">
              {seasons.data?.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  <span>
                    <strong>{s.name}</strong>, {formatDate(s.startDate)} to {formatDate(s.endDate)}
                  </span>
                  {canAdmin && (
                    <span className="flex gap-1">
                      <Button size="xs" variant="ghost" aria-label={`Edit ${s.name}`} onClick={() => setDialog({ kind: "season", season: s })}>
                        Edit
                      </Button>
                      <Button size="xs" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => setDialog({ kind: "delete-season", season: s })}>
                        Delete
                      </Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        </>
      )}

      {dialog?.kind === "begin" && (
        <FinanceForm
          title="Begin Finance Setup"
          description="This prepares the accounts for you to fill in. No figure is recorded until you start the books."
          submitLabel="Begin"
          success="Setup is ready"
          onClose={close}
          request={() => ({ url: "/api/v1/finance/setup" })}
        />
      )}
      {dialog?.kind === "close" && <ClosedDateDialog setup={setup} onClose={close} />}
      {dialog?.kind === "year" && <FinancialYearDialog month={setup.financialYearStartMonth} onClose={close} />}
      {dialog?.kind === "accounts" && <UsualAccountsDialog onClose={close} />}
      {dialog?.kind === "season" && <SeasonDialog season={dialog.season} onClose={close} />}
      {dialog?.kind === "delete-season" && (
        <FinanceForm
          title={`Delete ${dialog.season.name}`}
          description="Only the name and dates are removed. No figure changes."
          submitLabel="Delete"
          destructive
          success="Season deleted"
          onClose={close}
          request={() => ({ url: `/api/v1/finance/seasons/${dialog.season.id}`, method: "DELETE" })}
        />
      )}
    </div>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="gap-2 p-4 text-[13px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

function ClosedDateDialog({ setup, onClose }: { setup: FinanceSetupView; onClose: () => void }) {
  const { me } = useEntitlements();
  const [date, setDate] = useState(setup.closedThroughDate ?? "");
  const [reason, setReason] = useState("");
  const reopens = setup.closedThroughDate !== null && (!date || date < setup.closedThroughDate);
  return (
    <FinanceForm
      title="Change Closed Date"
      description="Entries dated on or before this day are refused. Leave it blank to keep every period open."
      success="Closed date saved"
      onClose={onClose}
      request={() =>
        reopens && !reason.trim()
          ? "Enter the reason for opening a closed period."
          : { url: "/api/v1/finance/closed-through", method: "PUT", body: { closedThrough: date || null, reason: reason.trim() || null } }
      }
    >
      <FormField label="Closed Through">
        <Input
          type="date"
          aria-label="Closed Through"
          min={setup.booksStartDate ?? undefined}
          max={addDays(todayIn(me?.timezone), -1)}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </FormField>
      {reopens && (
        <FormField label="Reason" required>
          <Input aria-label="Reason" maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      )}
    </FinanceForm>
  );
}

function FinancialYearDialog({ month, onClose }: { month: number; onClose: () => void }) {
  const [value, setValue] = useState(String(month));
  return (
    <FinanceForm
      title="Financial Year"
      success="Financial year saved"
      onClose={onClose}
      request={() => ({ url: "/api/v1/finance/financial-year", method: "PUT", body: { startMonth: Number(value) } })}
    >
      <FormField label="First Month" required>
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger aria-label="First Month">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MONTHS.map((name, i) => (
              <SelectItem key={name} value={String(i + 1)}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
    </FinanceForm>
  );
}

function UsualAccountsDialog({ onClose }: { onClose: () => void }) {
  const { usualAccount } = usePaymentAccounts();
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    Object.fromEntries(MONEY_METHODS.map((m) => [m.value, usualAccount(m.value)]))
  );
  return (
    <FinanceForm
      title="Usual Accounts"
      success="Usual accounts saved"
      onClose={onClose}
      request={() => ({
        url: "/api/v1/finance/payment-accounts",
        method: "PUT",
        body: Object.fromEntries(Object.entries(selected).filter(([, id]) => id)),
      })}
    >
      {MONEY_METHODS.map((m) => (
        <FormField key={m.value} label={m.label}>
          <MoneyAccountSelect label={m.label} value={selected[m.value]} onChange={(id) => setSelected({ ...selected, [m.value]: id })} />
        </FormField>
      ))}
    </FinanceForm>
  );
}

function SeasonDialog({ season, onClose }: { season: SeasonView | null; onClose: () => void }) {
  const [name, setName] = useState(season?.name ?? "");
  const [startDate, setStartDate] = useState(season?.startDate ?? "");
  const [endDate, setEndDate] = useState(season?.endDate ?? "");
  return (
    <FinanceForm
      title={season ? "Edit Season" : "Add Season"}
      success="Season saved"
      onClose={onClose}
      request={() => {
        if (!name.trim()) return "Enter the name.";
        if (!startDate || !endDate || endDate < startDate) return "Enter a first day and a last day that is not earlier.";
        const body = { name: name.trim(), startDate, endDate };
        return season
          ? { url: `/api/v1/finance/seasons/${season.id}`, method: "PUT", body }
          : { url: "/api/v1/finance/seasons", body };
      }}
    >
      <FormField label="Name" required>
        <Input aria-label="Name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="First Day" required>
          <Input type="date" aria-label="First Day" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </FormField>
        <FormField label="Last Day" required>
          <Input type="date" aria-label="Last Day" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </FormField>
      </div>
    </FinanceForm>
  );
}
