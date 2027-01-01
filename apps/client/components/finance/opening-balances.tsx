"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, type FinanceSetupView, type OpeningPreview } from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  FormField,
  formatMoney,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ims/ui";
import { ChevronRight } from "lucide-react";
import { AccountDialog } from "./account-dialog";
import { FinanceForm, parseAmount } from "./finance-form";
import { FINANCE_SETUP_KEY } from "./finance-gate";
import { RecordLink } from "@/components/record-link";
import { useEntitlements } from "@/lib/entitlements";
import { documentHref, formatDate } from "@/lib/finance";

// Not under "finance", because the server refuses a preview after the books have started.
const PREVIEW_KEY = ["finance-setup-preview"];

const text = (value: number | null) => (value === null ? "" : String(value));

/** Collects the opening balances. A blank field means "not answered yet", and 0 is an answer. */
export function OpeningBalances({ setup, canAdmin }: { setup: FinanceSetupView; canAdmin: boolean }) {
  const { me, hasPermission } = useEntitlements();
  const queryClient = useQueryClient();
  const currency = me?.baseCurrency ?? "";
  const [vat, setVat] = useState(setup.vatRegistered === null ? "" : setup.vatRegistered ? "yes" : "no");
  // Only the fields that the user changed, so that an account added later also appears.
  const [changed, setChanged] = useState<Record<string, string>>({});
  const [loans, setLoans] = useState(text(setup.openingLoans));
  const [equipment, setEquipment] = useState(text(setup.openingEquipment));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [adding, setAdding] = useState(false);
  const balance = (id: string, saved: number | null) => changed[id] ?? text(saved);

  const edit = (apply: () => void) => {
    apply();
    setReviewing(false);
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const invalid: string[] = [];
    const read = (label: string, value: string, allowNegative = false) => {
      if (!value.trim()) return null;
      const amount = parseAmount(value, { allowZero: true, allowNegative });
      if (amount === null) invalid.push(label);
      return amount;
    };
    const balances: Record<string, number> = {};
    for (const a of setup.moneyAccounts) {
      const amount = read(a.name, balance(a.id, a.openingBalance), true);
      if (amount !== null) balances[a.id] = amount;
    }
    const body = {
      vatRegistered: vat === "" ? null : vat === "yes",
      openingLoans: read("Loans Still Owed", loans),
      openingEquipment: read("Value of Equipment", equipment),
      moneyAccountBalances: balances,
    };
    if (invalid.length > 0) {
      setError(`Enter a number with at most two decimals: ${invalid.join(", ")}.`);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const saved = await apiFetch<FinanceSetupView>("/api/v1/finance/setup", { method: "PUT", body: JSON.stringify(body) });
      queryClient.setQueryData(FINANCE_SETUP_KEY, saved);
      await queryClient.resetQueries({ queryKey: PREVIEW_KEY });
      setReviewing(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card className="gap-3 p-4 text-[13px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold">Opening Balances</h2>
          {canAdmin && hasPermission("FINANCE:POST") && (
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              Add Account
            </Button>
          )}
        </div>
        <p className="text-muted-foreground">
          Enter the amounts as they are on the day you start the books. Leave a field blank until you know the amount. Enter 0 when there is none.
        </p>
        <p>Add an account for each place where the business keeps money, such as the cash drawer and each bank account.</p>
        <form onSubmit={handleSubmit}>
          <fieldset disabled={!canAdmin || busy} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Is the business registered for VAT?" required>
                <Select value={vat} onValueChange={(v) => edit(() => setVat(v))} disabled={!canAdmin}>
                  <SelectTrigger aria-label="Is the business registered for VAT?">
                    <SelectValue placeholder="Select an answer" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no">No</SelectItem>
                    <SelectItem value="yes">Yes</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {setup.moneyAccounts.map((a) => (
                <FormField
                  key={a.id}
                  label={`${a.name} (${currency})`}
                  required
                  hint={
                    a.kind === "CASH"
                      ? "Count the cash."
                      : a.kind === "BANK"
                        ? "Use the balance on the bank statement. Enter an overdraft as a negative amount."
                        : "Customer checks that you hold, or that the bank has not cleared yet."
                  }
                >
                  <Input
                    inputMode="decimal"
                    aria-label={a.name}
                    className="font-mono"
                    value={balance(a.id, a.openingBalance)}
                    onChange={(e) => edit(() => setChanged({ ...changed, [a.id]: e.target.value }))}
                  />
                </FormField>
              ))}
              <FormField label={`Loans Still Owed (${currency})`} required hint="The amount left to repay, without future interest.">
                <Input inputMode="decimal" aria-label="Loans Still Owed" className="font-mono" value={loans} onChange={(e) => edit(() => setLoans(e.target.value))} />
              </FormField>
              <FormField label={`Value of Equipment (${currency})`} required hint="Machines, vehicles, and furniture that you keep and do not sell.">
                <Input inputMode="decimal" aria-label="Value of Equipment" className="font-mono" value={equipment} onChange={(e) => edit(() => setEquipment(e.target.value))} />
              </FormField>
            </div>
            <p>
              Enter bills that you still owe, such as rent, in{" "}
              <Link href="/finance/expenses" className="text-primary hover:underline">
                Expenses
              </Link>
              .
            </p>
            {error && <p role="alert" className="text-destructive">{error}</p>}
            {canAdmin && (
              <Button type="submit" size="sm" disabled={busy}>
                {busy ? "Saving…" : "Save and Review"}
              </Button>
            )}
          </fieldset>
        </form>
      </Card>
      {adding && (
        <AccountDialog
          account={null}
          onClose={(saved) => {
            setAdding(false);
            // The figures under review do not include the new account.
            if (saved) setReviewing(false);
          }}
        />
      )}
      {reviewing && canAdmin && <Review setup={setup} currency={currency} />}
    </>
  );
}

const BLOCKER_LINKS: Record<string, { href: string; label: string }> = {
  DATA_REVIEW_OPEN: { href: "/settings/data-review", label: "Open Data Review" },
};

function Review({ setup, currency }: { setup: FinanceSetupView; currency: string }) {
  const queryClient = useQueryClient();
  // The token of the figures on screen when the dialog opened. A later refetch must not replace it.
  const [reviewed, setReviewed] = useState<string | null>(null);
  const preview = useQuery({
    queryKey: PREVIEW_KEY,
    queryFn: () => apiFetch<OpeningPreview>("/api/v1/finance/setup/preview"),
    staleTime: 0,
  });
  if (preview.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>The figures could not be calculated</AlertTitle>
        <AlertDescription>{preview.error.message}</AlertDescription>
      </Alert>
    );
  }
  if (!preview.data) return <p className="text-[13px] text-muted-foreground">Calculating the figures…</p>;

  const { figures, blockers, openingEquity, startDate, confirmation } = preview.data;
  // The server counts a missing answer as zero. It must not look like an answer here.
  const missing = new Set(blockers.filter((b) => b.code === "BALANCE_NOT_ENTERED").flatMap((b) => b.references));
  if (setup.openingLoans === null) missing.add("Loans");
  if (setup.openingEquipment === null) missing.add("Equipment");

  return (
    <Card className="gap-3 p-4 text-[13px]">
      <h2 className="text-[14px] font-semibold">Review for {formatDate(startDate)}</h2>
      {blockers.length > 0 && (
        <Alert variant="destructive">
          <AlertTitle>Finish these before you start the books</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-5">
              {blockers.map((b) => (
                <li key={b.code}>
                  {b.message}
                  {b.references.length > 0 && ` ${b.references.slice(0, 20).join(", ")}${b.references.length > 20 ? `, and ${b.references.length - 20} more` : ""}.`}{" "}
                  {BLOCKER_LINKS[b.code] && (
                    <Link href={BLOCKER_LINKS[b.code].href} className="underline">
                      {BLOCKER_LINKS[b.code].label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <p className="text-muted-foreground">Compare each amount with your own records. Amounts that the business owes are negative.</p>
      <div className="divide-y divide-border">
        {figures.map((f) => {
          const amount = missing.has(f.account) ? "Not entered" : formatMoney(f.amount);
          return f.items.length === 0 ? (
            <Line key={f.account} label={f.account} amount={amount} />
          ) : (
            <details key={f.account}>
              <summary className="flex cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
                <ChevronRight className="h-3.5 w-3.5 shrink-0 in-open:rotate-90" />
                <Line label={`${f.account} (${f.items.length})`} amount={amount} />
              </summary>
              <ul className="pb-2 pl-5 text-[12px]">
                {f.items.map((i, n) => {
                  const href = documentHref(i.kind, i.documentId);
                  const label = [i.reference, i.partnerName].filter(Boolean).join(", ") || "Entry";
                  return (
                    <li key={n} className="flex justify-between gap-3 py-0.5">
                      {href ? (
                        <RecordLink href={href} className="text-primary hover:underline">
                          {label}
                        </RecordLink>
                      ) : (
                        <span>{label}</span>
                      )}
                      <span className="font-mono">{formatMoney(i.amount)}</span>
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}
        {missing.size === 0 && <Line label={`Owner's share of the business (${currency})`} amount={formatMoney(openingEquity)} strong />}
      </div>
      <div>
        <Button size="sm" disabled={blockers.length > 0} onClick={() => setReviewed(confirmation)}>
          Start the Books
        </Button>
      </div>
      {reviewed !== null && (
        <FinanceForm
          title="Start the Books"
          description={
            <>
              These figures become the opening balances on {formatDate(startDate)}. This cannot be undone. From then on, every payment asks for a cash or
              bank account, and build orders are not available.
            </>
          }
          submitLabel="Start the Books"
          success="The books have started"
          onClose={(saved) => {
            setReviewed(null);
            // The server refuses figures that changed in the meantime, so show the current ones.
            if (!saved) void queryClient.invalidateQueries({ queryKey: PREVIEW_KEY });
          }}
          request={() => ({ url: "/api/v1/finance/setup/activate", body: { confirmation: reviewed } })}
        />
      )}
    </Card>
  );
}

function Line({ label, amount, strong }: { label: string; amount: string; strong?: boolean }) {
  return (
    <span className={`flex grow justify-between gap-3 py-1.5 ${strong ? "font-semibold" : ""}`}>
      <span>{label}</span>
      <span className="font-mono">{amount}</span>
    </span>
  );
}
