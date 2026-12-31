"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { apiFetch, type ExpenseCategoryView, type ExpenseView, type PageResponse } from "@ims/api-client";
import {
  Button,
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
import { FinanceForm, parseAmount } from "@/components/finance/finance-form";
import { FinanceGate, FinancePageHeader, useFinanceSetup } from "@/components/finance/finance-gate";
import { MoneyAccountSelect } from "@/components/finance/money-account-field";
import { useEntitlements } from "@/lib/entitlements";
import { formatDate, todayIn } from "@/lib/finance";

const ALL = "all";

type Dialog = { kind: "record" } | { kind: "categories" } | { kind: "pay" | "void"; expense: ExpenseView };

/** It also opens before the books start, because unpaid expenses are part of the opening balances. */
export default function ExpensesPage() {
  return (
    <FinanceGate requireStarted={false}>
      <Expenses />
    </FinanceGate>
  );
}

function Expenses() {
  const { me, hasPermission } = useEntitlements();
  const canPost = hasPermission("FINANCE:POST");
  const currency = me?.baseCurrency ?? "";
  const today = todayIn(me?.timezone);
  const setup = useFinanceSetup();
  const started = setup.data?.started ?? false;
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [category, setCategory] = useState(ALL);
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);

  const query = new URLSearchParams({ page: String(page), size: "25" });
  if (category !== ALL) query.set("categoryId", category);
  if (unpaidOnly) query.set("unpaidOnly", "true");
  if (from) query.set("from", from);
  if (to) query.set("to", to);

  const categories = useQuery({
    queryKey: ["finance", "expense-categories"],
    queryFn: () => apiFetch<ExpenseCategoryView[]>("/api/v1/finance/expense-categories"),
  });
  const expenses = useQuery({
    queryKey: ["finance", "expenses", query.toString()],
    queryFn: () => apiFetch<PageResponse<ExpenseView>>(`/api/v1/finance/expenses?${query.toString()}`),
  });

  const columns = useMemo<ColumnDef<ExpenseView, unknown>[]>(
    () => [
      { accessorKey: "expenseDate", header: "Date", cell: ({ row }) => formatDate(row.original.expenseDate) },
      {
        accessorKey: "categoryName",
        header: "Category",
        cell: ({ row }) => (
          <div>
            <span className={row.original.voided ? "text-muted-foreground line-through" : "font-medium"}>{row.original.categoryName}</span>
            {row.original.description && <div className="text-[12px] text-muted-foreground">{row.original.description}</div>}
          </div>
        ),
      },
      { accessorKey: "payee", header: "Paid To", cell: ({ row }) => row.original.payee ?? "—" },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) =>
          row.original.voided ? (
            <StatusBadge label="Voided" tone="danger" showDot={false} />
          ) : row.original.paidOn ? (
            <StatusBadge label={`Paid ${formatDate(row.original.paidOn)}`} tone="success" showDot={false} />
          ) : (
            <StatusBadge label="Not Paid" tone="warning" showDot={false} />
          ),
      },
      {
        accessorKey: "amount",
        header: "Amount",
        meta: { align: "right" },
        cell: ({ row }) => <span className="font-mono">{formatMoney(row.original.amount)}</span>,
      },
      {
        id: "actions",
        header: "",
        meta: { align: "right" },
        cell: ({ row }) =>
          canPost && !row.original.voided ? (
            <div className="flex justify-end gap-1.5">
              {!row.original.paidOn && started && (
                <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "pay", expense: row.original })}>
                  Pay
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "void", expense: row.original })}>
                Void
              </Button>
            </div>
          ) : null,
      },
    ],
    [canPost, started]
  );

  const filter = (change: () => void) => {
    change();
    setPage(0);
  };
  const failed = expenses.error ?? categories.error;
  const begun = setup.data?.begun ?? false;

  return (
    <div className="space-y-4">
      <FinancePageHeader
        title="Expenses"
        description={`Rent, salaries, transport, equipment, and other costs in ${currency}. Goods for sale are entered as purchase orders.`}
        actions={
          canPost &&
          begun && (
            <>
              <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "categories" })}>
                Categories
              </Button>
              <Button size="sm" onClick={() => setDialog({ kind: "record" })}>
                <Plus className="h-3.5 w-3.5" /> Record Expense
              </Button>
            </>
          )
        }
      />
      {!started && (
        <p className="rounded-[8px] border border-border bg-muted/40 px-3 py-2 text-[13px]">
          The books have not started. {begun ? "Enter only the expenses that you still owe. They become part of the opening balances. " : ""}
          <Link href="/settings/finance" className="text-primary hover:underline">
            Open Finance Settings
          </Link>
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <FormField label="Category">
          <Select value={category} onValueChange={(v) => filter(() => setCategory(v))}>
            <SelectTrigger aria-label="Filter by category" className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All Categories</SelectItem>
              {categories.data?.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="From">
          <Input type="date" aria-label="From" value={from} onChange={(e) => filter(() => setFrom(e.target.value))} />
        </FormField>
        <FormField label="To">
          <Input type="date" aria-label="To" value={to} onChange={(e) => filter(() => setTo(e.target.value))} />
        </FormField>
        <label className="flex h-9 items-center gap-1.5 text-[13px]">
          <input type="checkbox" checked={unpaidOnly} onChange={(e) => filter(() => setUnpaidOnly(e.target.checked))} />
          Not paid only
        </label>
      </div>
      {failed ? (
        <ErrorState message={failed.message} onRetry={() => void expenses.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={expenses.data?.content ?? []}
          isLoading={expenses.isLoading}
          pageIndex={page}
          pageSize={25}
          pageSizeOptions={[25]}
          totalCount={expenses.data?.totalElements}
          onPageChange={setPage}
          emptyTitle="No expenses found"
          emptyDescription="Expenses that match your selection appear here."
        />
      )}
      {dialog?.kind === "record" && (
        <RecordDialog categories={categories.data ?? []} today={today} currency={currency} started={started} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "categories" && <CategoriesDialog categories={categories.data ?? []} onClose={() => setDialog(null)} />}
      {dialog?.kind === "pay" && <PayDialog expense={dialog.expense} today={today} currency={currency} onClose={() => setDialog(null)} />}
      {dialog?.kind === "void" && <VoidDialog expense={dialog.expense} onClose={() => setDialog(null)} />}
    </div>
  );
}

function RecordDialog({
  categories,
  today,
  currency,
  started,
  onClose,
}: {
  categories: ExpenseCategoryView[];
  today: string;
  currency: string;
  started: boolean;
  onClose: () => void;
}) {
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");
  const [payee, setPayee] = useState("");
  const [description, setDescription] = useState("");
  const [paidNow, setPaidNow] = useState(started);
  const [accountId, setAccountId] = useState("");
  const asset = categories.find((c) => c.id === categoryId)?.asset;

  return (
    <FinanceForm
      title="Record Expense"
      success="Expense recorded"
      onClose={onClose}
      request={() => {
        const value = parseAmount(amount);
        if (!categoryId) return "Select a category.";
        if (value === null) return "Enter an amount greater than 0, with at most two decimals.";
        if (!date) return "Enter the date.";
        if (paidNow && !accountId) return "Select the account that paid it.";
        return {
          url: "/api/v1/finance/expenses",
          body: {
            categoryId,
            expenseDate: date,
            amount: value,
            payee: payee.trim() || null,
            description: description.trim() || null,
            moneyAccountId: paidNow ? accountId : null,
          },
        };
      }}
    >
      <FormField
        label="Category"
        required
        hint={asset ? "Equipment is shown on the balance sheet. It does not reduce the profit." : undefined}
      >
        <Select value={categoryId} onValueChange={setCategoryId}>
          <SelectTrigger aria-label="Category">
            <SelectValue placeholder="Select a category" />
          </SelectTrigger>
          <SelectContent>
            {categories
              .filter((c) => c.active)
              .map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField label={`Amount (${currency})`} required>
          <Input inputMode="decimal" aria-label="Amount" className="font-mono" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </FormField>
        <FormField label="Date" required>
          <Input type="date" aria-label="Date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
      </div>
      <FormField label="Paid To">
        <Input aria-label="Paid To" maxLength={150} value={payee} onChange={(e) => setPayee(e.target.value)} />
      </FormField>
      <FormField label="Note">
        <Input aria-label="Note" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormField>
      {started && (
        <fieldset className="flex gap-4 text-[13px]">
          <legend className="mb-1 text-[12px] font-medium">Payment</legend>
          <label className="flex items-center gap-1.5">
            <input type="radio" name="paid" checked={paidNow} onChange={() => setPaidNow(true)} /> Paid
          </label>
          <label className="flex items-center gap-1.5">
            <input type="radio" name="paid" checked={!paidNow} onChange={() => setPaidNow(false)} /> Pay later
          </label>
        </fieldset>
      )}
      {paidNow && (
        <FormField label="Paid From" required>
          <MoneyAccountSelect label="Paid From" value={accountId} onChange={setAccountId} />
        </FormField>
      )}
    </FinanceForm>
  );
}

function PayDialog({ expense, today, currency, onClose }: { expense: ExpenseView; today: string; currency: string; onClose: () => void }) {
  const [accountId, setAccountId] = useState("");
  const [paidOn, setPaidOn] = useState(today);
  return (
    <FinanceForm
      title="Pay Expense"
      description={`${expense.categoryName}${expense.payee ? `, ${expense.payee}` : ""}: ${currency} ${formatMoney(expense.amount)}`}
      submitLabel="Record Payment"
      success="Payment recorded"
      onClose={onClose}
      request={() =>
        accountId ? { url: `/api/v1/finance/expenses/${expense.id}/pay`, body: { moneyAccountId: accountId, paidOn } } : "Select the account that paid it."
      }
    >
      <FormField label="Paid From" required>
        <MoneyAccountSelect label="Paid From" value={accountId} onChange={setAccountId} />
      </FormField>
      <FormField label="Date" required>
        <Input type="date" required aria-label="Date" min={expense.expenseDate} max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
      </FormField>
    </FinanceForm>
  );
}

function VoidDialog({ expense, onClose }: { expense: ExpenseView; onClose: () => void }) {
  const [reason, setReason] = useState("");
  return (
    <FinanceForm
      title="Void Expense"
      description={
        expense.paidOn
          ? "The payment is voided too. The money returns to the account it was paid from."
          : "The expense stays in the list, marked as voided."
      }
      submitLabel="Void"
      destructive
      success="Expense voided"
      onClose={onClose}
      request={() => (reason.trim() ? { url: `/api/v1/finance/expenses/${expense.id}/void`, body: { reason: reason.trim() } } : "Enter the reason.")}
    >
      <FormField label="Reason" required>
        <Input aria-label="Reason" maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </FinanceForm>
  );
}

function CategoriesDialog({ categories, onClose }: { categories: ExpenseCategoryView[]; onClose: () => void }) {
  const [selectedId, setSelectedId] = useState("");
  const selected = categories.find((c) => c.id === selectedId);
  const [name, setName] = useState("");
  const [active, setActive] = useState(true);
  const editable = categories.filter((c) => !c.asset);
  return (
    <FinanceForm
      title="Expense Categories"
      description="Add a category, or select one to rename it or switch it off. Earlier expenses keep their category."
      submitLabel={selected ? "Save Category" : "Add Category"}
      success="Category saved"
      onClose={onClose}
      request={() => {
        if (!name.trim()) return "Enter the name.";
        return selected
          ? { url: `/api/v1/finance/expense-categories/${selected.id}`, method: "PUT", body: { name: name.trim(), active } }
          : { url: "/api/v1/finance/expense-categories", body: { name: name.trim() } };
      }}
    >
      <FormField label="Category">
        <Select
          value={selectedId || "new"}
          onValueChange={(id) => {
            const next = categories.find((c) => c.id === id);
            setSelectedId(next?.id ?? "");
            setName(next?.name ?? "");
            setActive(next?.active ?? true);
          }}
        >
          <SelectTrigger aria-label="Category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="new">New Category</SelectItem>
            {editable.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
                {c.active ? "" : " (off)"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="Name" required>
        <Input aria-label="Name" maxLength={150} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      {selected && (
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> In use
        </label>
      )}
    </FinanceForm>
  );
}
