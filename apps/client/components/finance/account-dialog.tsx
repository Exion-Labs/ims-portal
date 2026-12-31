"use client";

import React, { useState } from "react";
import type { MoneyAccountKind, MoneyAccountView } from "@ims/api-client";
import { FormField, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ims/ui";
import { FinanceForm } from "./finance-form";

/** Adds a cash or bank account, or edits one. */
export function AccountDialog({ account, onClose }: { account: MoneyAccountView | null; onClose: (saved?: boolean) => void }) {
  const [name, setName] = useState(account?.name ?? "");
  const [kind, setKind] = useState<MoneyAccountKind>("BANK");
  const [active, setActive] = useState(account?.active ?? true);
  return (
    <FinanceForm
      title={account ? "Edit Account" : "Add Account"}
      success="Account saved"
      onClose={onClose}
      request={() => {
        if (!name.trim()) return "Enter the name.";
        return account
          ? { url: `/api/v1/finance/money-accounts/${account.id}`, method: "PUT", body: { name: name.trim(), active } }
          : { url: "/api/v1/finance/money-accounts", body: { name: name.trim(), kind } };
      }}
    >
      <FormField label="Name" required>
        <Input aria-label="Name" maxLength={150} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      {!account && (
        <FormField label="Type" required>
          <Select value={kind} onValueChange={(v) => setKind(v as MoneyAccountKind)}>
            <SelectTrigger aria-label="Type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="BANK">Bank account</SelectItem>
              <SelectItem value="CASH">Cash</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      )}
      {account && account.kind !== "CLEARING" && (
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          In use. The balance must be zero before you switch an account off.
        </label>
      )}
    </FinanceForm>
  );
}
