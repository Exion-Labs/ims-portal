"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  type MoneyAccountKind,
  type MoneyAccountView,
  type MoneyMovementType,
  type MoneyMovementView,
  type PageResponse,
} from "@ims/api-client";
import {
  Button,
  Card,
  DataTable,
  ErrorState,
  FormField,
  formatMoney,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
} from "@ims/ui";
import { Plus } from "lucide-react";
import { AccountDialog } from "@/components/finance/account-dialog";
import { FinanceForm, parseAmount } from "@/components/finance/finance-form";
import { FinanceGate, FinancePageHeader } from "@/components/finance/finance-gate";
import { MoneyAccountSelect } from "@/components/finance/money-account-field";
import { useEntitlements } from "@/lib/entitlements";
import { addMonths, formatDate, MOVEMENT_TYPES, todayIn } from "@/lib/finance";

const KIND_LABELS: Record<MoneyAccountKind, string> = { CASH: "Cash", BANK: "Bank", CLEARING: "Checks" };

type Dialog =
  | { kind: "account"; account: MoneyAccountView | null }
  | { kind: "entry" }
  | { kind: "void"; entry: MoneyMovementView };

export default function CashAndBankPage() {
  return (
    <FinanceGate>
      <CashAndBank />
    </FinanceGate>
  );
}

function CashAndBank() {
  const { me, hasPermission } = useEntitlements();
  const canPost = hasPermission("FINANCE:POST");
  const currency = me?.baseCurrency ?? "";
  const today = todayIn(me?.timezone);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [page, setPage] = useState(0);

  const accounts = useQuery({
    queryKey: ["finance", "money-accounts"],
    queryFn: () => apiFetch<MoneyAccountView[]>("/api/v1/finance/money-accounts"),
  });
  const entries = useQuery({
    queryKey: ["finance", "money-movements", page],
    queryFn: () => apiFetch<PageResponse<MoneyMovementView>>(`/api/v1/finance/money-movements?page=${page}&size=25`),
  });
  const names = useMemo(() => new Map(accounts.data?.map((a) => [a.id, a.name])), [accounts.data]);
  const visible = (accounts.data ?? []).filter((a) => a.active || a.balance !== 0 || canPost);
  const total = (accounts.data ?? []).reduce((sum, a) => sum + a.balance, 0);

  const columns = useMemo<ColumnDef<MoneyMovementView, unknown>[]>(
    () => [
      { accessorKey: "date", header: "Date", cell: ({ row }) => formatDate(row.original.date) },
      {
        accessorKey: "type",
        header: "Entry",
        cell: ({ row }) => (
          <div>
            <span className={row.original.voided ? "text-muted-foreground line-through" : "font-medium"}>
              {MOVEMENT_TYPES[row.original.type].label}
            </span>
            {row.original.voided && <StatusBadge label="VOIDED" tone="danger" showDot={false} className="ml-1.5" />}
            {row.original.description && <div className="text-[12px] text-muted-foreground">{row.original.description}</div>}
          </div>
        ),
      },
      {
        id: "account",
        header: "Account",
        cell: ({ row }) =>
          [row.original.moneyAccountId, row.original.toAccountId]
            .filter((id): id is string => Boolean(id))
            .map((id) => names.get(id) ?? "—")
            .join(" → "),
      },
      {
        id: "amount",
        header: "Amount",
        meta: { align: "right" },
        cell: ({ row }) => (
          <span className="font-mono">{formatMoney(row.original.amount + row.original.interestAmount)}</span>
        ),
      },
      {
        id: "actions",
        header: "",
        meta: { align: "right" },
        cell: ({ row }) =>
          canPost && !row.original.voided ? (
            <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "void", entry: row.original })}>
              Void
            </Button>
          ) : null,
      },
    ],
    [names, canPost]
  );

  const failed = accounts.error ?? entries.error;
  return (
    <div className="space-y-4">
      <FinancePageHeader
        title="Cash & Bank"
        description="The balance of each account. Payments from orders appear in the movements of the account."
        actions={
          canPost && (
            <>
              <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "account", account: null })}>
                Add Account
              </Button>
              <Button size="sm" onClick={() => setDialog({ kind: "entry" })}>
                <Plus className="h-3.5 w-3.5" /> Record Entry
              </Button>
            </>
          )
        }
      />
      {failed && (
        <ErrorState
          message={failed.message}
          onRetry={() => {
            void accounts.refetch();
            void entries.refetch();
          }}
        />
      )}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {visible.map((a) => (
          <Card key={a.id} className="gap-1 p-3.5">
            <div className="flex items-center justify-between gap-2 text-[12px] text-muted-foreground">
              <span>{KIND_LABELS[a.kind]}</span>
              {!a.active && <StatusBadge label="Off" showDot={false} />}
            </div>
            <div className="truncate text-[14px] font-semibold" title={a.name}>
              {a.name}
            </div>
            <div className={`font-mono text-[15px] font-semibold ${a.balance < 0 ? "text-[var(--status-danger-fg)]" : ""}`}>
              {currency} {formatMoney(a.balance)}
            </div>
            <div className="flex gap-3 text-[12px]">
              <Link
                className="text-primary hover:underline"
                href={`/finance/reports/account?account=${a.ledgerAccountId}&from=${addMonths(today, -1)}&to=${today}`}
              >
                Movements
              </Link>
              {canPost && (
                <button type="button" className="text-primary hover:underline" onClick={() => setDialog({ kind: "account", account: a })}>
                  Edit
                </button>
              )}
            </div>
          </Card>
        ))}
      </div>
      <p className="text-[13px] text-muted-foreground">
        Total: <strong className="font-mono text-foreground">{currency} {formatMoney(total)}</strong>
      </p>
      <DataTable
        columns={columns}
        data={entries.data?.content ?? []}
        isLoading={entries.isLoading}
        pageIndex={page}
        pageSize={25}
        pageSizeOptions={[25]}
        totalCount={entries.data?.totalElements}
        onPageChange={setPage}
        emptyTitle="No entries yet"
        emptyDescription="Transfers, cleared checks, owner money, loans, and other income appear here."
      />

      {dialog?.kind === "account" && <AccountDialog account={dialog.account} onClose={() => setDialog(null)} />}
      {dialog?.kind === "entry" && <EntryDialog today={today} currency={currency} onClose={() => setDialog(null)} />}
      {dialog?.kind === "void" && (
        <VoidEntryDialog
          url={`/api/v1/finance/money-movements/${dialog.entry.id}/void`}
          title={MOVEMENT_TYPES[dialog.entry.type].label}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

function VoidEntryDialog({ url, title, onClose }: { url: string; title: string; onClose: () => void }) {
  const [reason, setReason] = useState("");
  return (
    <FinanceForm
      title={`Void ${title}`}
      description="The entry stays in the list, and today's figures change by the opposite amount."
      submitLabel="Void"
      destructive
      success="Entry voided"
      onClose={onClose}
      request={() => (reason.trim() ? { url, body: { reason: reason.trim() } } : "Enter the reason.")}
    >
      <FormField label="Reason" required>
        <Input aria-label="Reason" maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </FinanceForm>
  );
}

function EntryDialog({ today, currency, onClose }: { today: string; currency: string; onClose: () => void }) {
  const [type, setType] = useState<MoneyMovementType>("TRANSFER");
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");
  const [interest, setInterest] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [description, setDescription] = useState("");
  const twoAccounts = type === "TRANSFER" || type === "CHECK_CLEARED";
  const receives = type === "OWNER_IN" || type === "LOAN_RECEIVED" || type === "OTHER_INCOME";
  const accountLabel = twoAccounts ? "From Account" : receives ? "Received In" : "Paid From";

  return (
    <FinanceForm
      title="Record Entry"
      description={MOVEMENT_TYPES[type].hint}
      success="Entry recorded"
      onClose={onClose}
      request={() => {
        const repaid = type === "LOAN_REPAID";
        const value = parseAmount(amount, { allowZero: repaid });
        const interestValue = repaid && interest.trim() ? parseAmount(interest, { allowZero: true }) : 0;
        if (value === null || interestValue === null || value + interestValue === 0) {
          return "Enter an amount greater than 0, with at most two decimals.";
        }
        if (!from) return `Select the account: ${accountLabel}.`;
        if (twoAccounts && !to) return "Select the account that received the money.";
        if (!date) return "Enter the date.";
        return {
          url: "/api/v1/finance/money-movements",
          body: {
            type,
            date,
            amount: value,
            ...(repaid ? { interestAmount: interestValue } : {}),
            moneyAccountId: from,
            ...(twoAccounts ? { toAccountId: to } : {}),
            description: description.trim() || null,
          },
        };
      }}
    >
      <FormField label="Type" required>
        <Select
          value={type}
          onValueChange={(v) => {
            setType(v as MoneyMovementType);
            setFrom("");
            setTo("");
          }}
        >
          <SelectTrigger aria-label="Type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(MOVEMENT_TYPES).map(([value, t]) => (
              <SelectItem key={value} value={value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="Date" required>
        <Input type="date" aria-label="Date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
      </FormField>
      <FormField label={`${type === "LOAN_REPAID" ? "Loan Amount Repaid" : "Amount"} (${currency})`} required>
        <Input inputMode="decimal" aria-label="Amount" className="font-mono" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </FormField>
      {type === "LOAN_REPAID" && (
        <FormField label={`Interest Paid (${currency})`}>
          <Input inputMode="decimal" aria-label="Interest Paid" className="font-mono" value={interest} onChange={(e) => setInterest(e.target.value)} />
        </FormField>
      )}
      <FormField label={accountLabel} required>
        <MoneyAccountSelect label={accountLabel} value={from} onChange={setFrom} kinds={type === "CHECK_CLEARED" ? ["CLEARING"] : undefined} />
      </FormField>
      {twoAccounts && (
        <FormField label="To Account" required>
          <MoneyAccountSelect label="To Account" value={to} onChange={setTo} exclude={from} kinds={type === "CHECK_CLEARED" ? ["BANK"] : undefined} />
        </FormField>
      )}
      <FormField label="Note">
        <Input aria-label="Note" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormField>
    </FinanceForm>
  );
}
