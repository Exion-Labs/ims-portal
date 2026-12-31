"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type MoneyAccountKind, type PaymentAccountsView } from "@ims/api-client";
import { FormField, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ims/ui";
import { useEntitlements } from "@/lib/entitlements";
import { movesMoney } from "@/lib/finance";

export function usePaymentAccounts() {
  const { hasFeature, hasPermission } = useEntitlements();
  const { data } = useQuery({
    queryKey: ["finance", "payment-accounts"],
    queryFn: () => apiFetch<PaymentAccountsView>("/api/v1/finance/payment-accounts"),
    enabled: hasFeature("ACCOUNTING") && (hasPermission("ORDER:VIEW") || hasPermission("FINANCE:VIEW")),
    staleTime: 60_000,
  });
  const accounts = data?.accounts ?? [];
  return {
    booksStarted: data?.booksStarted ?? false,
    accounts,
    /** The account that the business normally uses for the payment method, or blank. */
    usualAccount: (method: string) => accounts.find((a) => a.usualFor.includes(method))?.id ?? "",
  };
}

export function MoneyAccountSelect({
  value,
  onChange,
  kinds,
  exclude,
  label = "Cash or Bank Account",
  className,
}: {
  value: string;
  onChange: (id: string) => void;
  kinds?: MoneyAccountKind[];
  exclude?: string;
  label?: string;
  className?: string;
}) {
  const { accounts } = usePaymentAccounts();
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={className}>
        <SelectValue placeholder="Select an account" />
      </SelectTrigger>
      <SelectContent>
        {accounts
          .filter((a) => a.id !== exclude && (!kinds || kinds.includes(a.kind)))
          .map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.name}
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  );
}

/**
 * The cash or bank account of a payment. It applies once the books have started, and only when money moves.
 * The usual account of the payment method is selected first, and the user can change it.
 */
export function useMoneyAccount(method: string, moves = movesMoney(method)) {
  const { booksStarted, usualAccount } = usePaymentAccounts();
  const [selected, setSelected] = useState<Record<string, string>>({});
  const needed = booksStarted && moves;
  const accountId = selected[method] ?? usualAccount(method);
  return {
    /** True while the user still has to select an account. */
    missing: needed && !accountId,
    /** Part of the request body. */
    body: needed ? { moneyAccountId: accountId } : {},
    field: needed ? (
      <FormField label="Cash or Bank Account" required>
        <MoneyAccountSelect value={accountId} onChange={(id) => setSelected({ ...selected, [method]: id })} />
      </FormField>
    ) : null,
    reset: () => setSelected({}),
  };
}
