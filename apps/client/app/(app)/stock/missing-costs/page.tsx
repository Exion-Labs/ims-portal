"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, type EnterMissingCostsResult, type MissingCostPartView } from "@ims/api-client";
import {
  Button,
  Checkbox,
  EmptyState,
  ErrorState,
  FormField,
  FormModal,
  Input,
  PageSkeleton,
  ResponsiveSubTable,
  Tabs,
  TabsList,
  TabsTrigger,
  formatMoney,
  toast,
  trimmedRequired,
  validateWithZod,
} from "@ims/ui";
import { BackToListLink } from "@/components/back-to-list-link";
import { RecordLink } from "@/components/record-link";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import {
  MISSING_COSTS_KEY,
  MISSING_COSTS_URL,
  countOf,
  missingCostRow,
  missingCostTotals,
  type MissingCostEdit,
  type MissingCostGroup,
  type MissingCostRow,
} from "@/lib/missing-costs";
import { useRecordTitle } from "@/lib/record-title";

const PAGE_SIZE = 25;

const GROUPS: { id: MissingCostGroup; label: string; help: string }[] = [
  {
    id: "ready",
    label: "Ready",
    help: "These costs come from the Cost Price on each part page. Check them, change any that are wrong, and clear the selection of any that you want to leave for later.",
  },
  {
    id: "check",
    label: "Check First",
    help: "These items may have a wrong cost, so they are not selected. Correct the cost, or select the item to confirm it.",
  },
  {
    id: "none",
    label: "No Cost Price",
    help: "These parts have no Cost Price. Enter what you paid for one unit. The item is selected when you enter a cost.",
  },
];

export default function MissingCostsPage() {
  const { hasPermission } = useEntitlements();
  useRecordTitle("Enter Missing Costs");
  return (
    <FeatureGate feature="STOCK" fallback="not-in-plan">
      {hasPermission("STOCK:COST") ? (
        <MissingCosts />
      ) : (
        <ErrorState message="You need the STOCK:COST permission to open this page." />
      )}
    </FeatureGate>
  );
}

function MissingCosts() {
  const { me, hasPermission } = useEntitlements();
  const currency = me?.baseCurrency ?? "";
  // A refetch while the user is typing could change the rows, so the list is loaded only when the page opens.
  const { data, error, refetch, isFetchedAfterMount } = useQuery({
    queryKey: MISSING_COSTS_KEY,
    queryFn: () => apiFetch<MissingCostPartView[]>(MISSING_COSTS_URL),
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const [edits, setEdits] = useState<Record<string, MissingCostEdit>>({});
  const [openGroup, setOpenGroup] = useState<MissingCostGroup | null>(null);
  const [search, setSearch] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [confirming, setConfirming] = useState(false);

  const rows = useMemo(
    () => (data ?? []).map((part) => missingCostRow(part, edits[part.partId] ?? {}, currency)),
    [data, edits, currency]
  );

  if (error) return <ErrorState message={error.message} onRetry={() => void refetch()} />;
  if (!data || !isFetchedAfterMount) return <PageSkeleton variant="table" />;
  if (rows.length === 0) {
    return (
      <div className="space-y-4">
        <BackToListLink href="/stock">Back to Stock &amp; Locations</BackToListLink>
        <EmptyState title="Every stock item has a cost" description="There is nothing to enter." />
      </div>
    );
  }

  const count = (id: MissingCostGroup) => rows.filter((r) => r.group === id).length;
  const group = openGroup ?? GROUPS.find((g) => count(g.id) > 0)?.id ?? "ready";
  const term = search.trim().toLowerCase();
  const visible = rows.filter(
    (r) => r.group === group && `${r.part.partIpn} ${r.part.partName}`.toLowerCase().includes(term)
  );
  const pageRows = visible.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE);
  const selectable = visible.filter((r) => r.value !== null);
  const selectedCount = selectable.filter((r) => r.selected).length;
  const chosen = rows.filter((r) => r.selected);
  const invalid = rows.filter((r) => r.error).length;
  const totals = missingCostTotals(chosen);
  const remaining = rows.length - chosen.length;

  function edit(targets: MissingCostRow[], change: MissingCostEdit) {
    setEdits((previous) => {
      const next = { ...previous };
      for (const { part } of targets) next[part.partId] = { ...next[part.partId], ...change };
      return next;
    });
  }

  const checkbox = (row: MissingCostRow) => (
    <Checkbox
      checked={row.selected}
      disabled={row.value === null}
      onCheckedChange={(checked) => edit([row], { selected: checked === true })}
      aria-label={`Select ${row.part.partIpn}`}
    />
  );
  const partCell = (row: MissingCostRow) => (
    <div className="min-w-0 whitespace-normal">
      <RecordLink
        href={`/parts/${row.part.partId}`}
        target="_blank"
        className="font-mono font-medium text-primary hover:underline"
      >
        {row.part.partIpn}
      </RecordLink>
      <div>{row.part.partName}</div>
      {row.warning && <div className="max-w-[46ch] text-[12px] text-[var(--status-warning-fg)]">{row.warning}</div>}
    </div>
  );
  const units = (row: MissingCostRow, quantity: number) => (quantity === 0 ? "0" : `${quantity} ${row.part.partUnit}`);
  const inStock = (row: MissingCostRow) => units(row, row.part.unitsInStock);
  const sold = (row: MissingCostRow) => units(row, row.part.unitsSold);
  const stockLots = (row: MissingCostRow) => row.part.stockItemIds.length;
  const sellingPrice = (row: MissingCostRow) =>
    row.part.sellingPrice == null
      ? "Not set"
      : `${row.part.priceCurrency === currency ? "" : `${row.part.priceCurrency} `}${formatMoney(row.part.sellingPrice)}`;
  const costInput = (row: MissingCostRow) => (
    <div className="ml-auto w-[140px]">
      <Input
        inputMode="decimal"
        value={row.cost}
        onChange={(e) => edit([row], { cost: e.target.value, selected: true })}
        placeholder="Enter cost"
        aria-label={`Cost per unit of ${row.part.partIpn}`}
        aria-invalid={row.error ? true : undefined}
        className="text-right font-mono"
      />
      {row.error && (
        <p role="alert" className="mt-1 whitespace-normal text-[11px] leading-4 text-[var(--status-danger-fg)]">
          {row.error}
        </p>
      )}
    </div>
  );
  const totalValue = (row: MissingCostRow) =>
    row.value === null ? "Not set" : formatMoney(row.part.unitsInStock * row.value);

  return (
    <div className="flex flex-col gap-4">
      <BackToListLink href="/stock">Back to Stock &amp; Locations</BackToListLink>
      <Tabs
        value={group}
        onValueChange={(value) => {
          setOpenGroup(value as MissingCostGroup);
          setPageIndex(0);
        }}
      >
        <TabsList className="no-scrollbar w-full justify-start overflow-x-auto">
          {GROUPS.map((g) => (
            <TabsTrigger key={g.id} value={g.id}>
              {g.label} ({count(g.id)})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <p className="max-w-[78ch] text-[13px] text-muted-foreground">
        {GROUPS.find((g) => g.id === group)?.help}
        {group === "none" && hasPermission("PART:UPDATE") && " The cost is also saved as the Cost Price of the part."}
      </p>
      {rows.some((r) => r.part.unitsSold > 0) && (
        <p className="max-w-[78ch] text-[13px] text-muted-foreground">
          Sold stock is listed because the profit on those sales depends on its cost. It is not part of the stock value.
        </p>
      )}
      <Input
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPageIndex(0);
        }}
        placeholder="Search part code or name…"
        aria-label="Search parts"
      />
      <ResponsiveSubTable
        data={pageRows}
        getRowKey={(row) => row.part.partId}
        className="rounded-[8px] bg-card"
        scrollable={false}
        emptyTitle={term ? "No parts match the search" : "No parts in this group"}
        pageIndex={pageIndex}
        pageSize={PAGE_SIZE}
        totalCount={visible.length}
        onPageChange={setPageIndex}
        columns={[
          {
            key: "select",
            header: (
              <Checkbox
                checked={selectedCount === 0 ? false : selectedCount === selectable.length ? true : "indeterminate"}
                disabled={selectable.length === 0}
                onCheckedChange={(checked) => edit(selectable, { selected: checked === true })}
                aria-label={"Select all parts with a cost in this group"}
              />
            ),
            cell: checkbox,
          },
          { key: "part", header: "Part", cell: partCell },
          { key: "inStock", header: "In Stock", align: "right", cell: inStock, cellClassName: "font-mono tabular-nums" },
          { key: "sold", header: "Sold", align: "right", cell: sold, cellClassName: "font-mono tabular-nums" },
          { key: "lots", header: "Stock Lots", align: "right", cell: stockLots, cellClassName: "font-mono tabular-nums" },
          { key: "selling", header: "Selling Price", align: "right", cell: sellingPrice, cellClassName: "font-mono text-muted-foreground" },
          { key: "cost", header: `Cost per Unit (${currency})`, align: "right", cell: costInput },
          { key: "value", header: "Total Value", align: "right", cell: totalValue, cellClassName: "font-mono tabular-nums" },
        ]}
        renderMobileCard={(row) => (
          <div className="space-y-2">
            <div className="flex items-start gap-3">
              {checkbox(row)}
              {partCell(row)}
            </div>
            {[
              ["In Stock", inStock(row)],
              ["Sold", sold(row)],
              ["Stock Lots", stockLots(row)],
              ["Selling Price", sellingPrice(row)],
              [`Cost per Unit (${currency})`, costInput(row)],
              ["Total Value", totalValue(row)],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-mono">{value}</span>
              </div>
            ))}
          </div>
        )}
      />
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-between gap-3 rounded-[12px] lg:-bottom-5 lg:rounded-b-none border border-border bg-card p-3.5 text-[13px]">
        <div>
          <div>
            <span className="font-semibold">{countOf(totals.parts, "part")} selected</span>{" "}
            <span className="text-muted-foreground">({countOf(totals.stockLots, "stock lot")})</span>
          </div>
          <div className="text-muted-foreground">
            {remaining === 0 ? "Every part has a cost" : `${countOf(remaining, "part")} will stay without a cost`}
            {invalid > 0 && `, ${invalid} with an invalid cost`}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="text-right">
            <div className="text-[12px] text-muted-foreground">Total stock value</div>
            <div className="font-mono text-[15px] font-semibold">
              {currency} {formatMoney(totals.value)}
            </div>
          </div>
          <Button type="button" disabled={chosen.length === 0} onClick={() => setConfirming(true)}>
            Save Costs
          </Button>
        </div>
      </div>
      {confirming && (
        <ConfirmDialog
          chosen={chosen}
          left={rows.filter((r) => !r.selected)}
          currency={currency}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  );
}

function ConfirmDialog({
  chosen,
  left,
  currency,
  onClose,
}: {
  chosen: MissingCostRow[];
  left: MissingCostRow[];
  currency: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("Starting stock: cost price from the part page");
  const [error, setError] = useState<string | null>(null);
  const totals = missingCostTotals(chosen);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = validateWithZod(trimmedRequired("Reason", 500), reason);
    if (!parsed.ok) {
      setError(parsed.firstError);
      return;
    }
    setError(null);
    try {
      const result = await apiFetch<EnterMissingCostsResult>(MISSING_COSTS_URL, {
        method: "POST",
        body: JSON.stringify({
          reason: parsed.data,
          costs: chosen.map((r) => ({ partId: r.part.partId, unitCost: r.value, stockItemIds: r.part.stockItemIds })),
        }),
      });
      toast.success(`Cost saved for ${countOf(result.saved, "stock lot")}`, {
        description:
          result.skipped > 0
            ? `${result.skipped} skipped because they changed after you opened the list.`
            : undefined,
      });
      // The cost affects the stock value, the finance reports, and the part pages. They reload when they are opened next;
      // reloading now would empty this list while the dialog is still open.
      void queryClient.invalidateQueries({ refetchType: "none" });
      router.push("/stock");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save the costs");
    }
  }

  return (
    <FormModal
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Save the cost of ${countOf(totals.stockLots, "stock lot")}?`}
      size="md"
      error={error}
      cancelLabel="Go Back"
      submitLabel="Save Costs"
      onSubmit={save}
    >
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[13px]">
        {[
          ["Parts", totals.parts],
          ["Stock lots", totals.stockLots],
          ["Total stock value", `${currency} ${formatMoney(totals.value)}`],
          ["Left without a cost", countOf(missingCostTotals(left).stockLots, "stock lot")],
        ].map(([label, value]) => (
          <React.Fragment key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </React.Fragment>
        ))}
      </dl>
      <FormField label="Reason" required>
        <Input required maxLength={500} aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      <p className="text-[12px] text-muted-foreground">
        Only stock lots without a cost are changed. Each change is recorded in the audit log. To correct a cost later, use
        Correct Cost on the stock lot.
      </p>
    </FormModal>
  );
}
