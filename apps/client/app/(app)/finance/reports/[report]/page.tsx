"use client";

import React, { Suspense, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type FinancePeriod, type PageResponse, type SeasonView } from "@ims/api-client";
import {
  Button,
  EmptyState,
  ErrorState,
  FilterChipGroup,
  FormField,
  Input,
  PageSkeleton,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ims/ui";
import { ArrowLeft, FileSpreadsheet, Printer } from "lucide-react";
import { FinanceGate, FinancePageHeader, useFinanceSetup } from "@/components/finance/finance-gate";
import { PeriodControls } from "@/components/finance/period-controls";
import { REPORT_PRINT_CSS, ReportView } from "@/components/finance/report-view";
import { useEntitlements } from "@/lib/entitlements";
import { type Comparison, comparisonPeriods, formatDate, periodLabel, periodPresets, todayIn } from "@/lib/finance";
import { FINANCE_REPORTS, type ReportDefinition, type ReportInput } from "@/lib/finance-reports";
import { useRecordTitle } from "@/lib/record-title";
import { printA4HtmlElement } from "@/lib/print-html";
import { downloadCsv, type ReportTable, toCsv } from "@/lib/report-table";

const PAGE_SIZE = 100;
const MAX_PAGES = 50;
const COMPARISONS: { value: Comparison | "seasons"; label: string }[] = [
  { value: "none", label: "Nothing" },
  { value: "previous", label: "Previous Period" },
  { value: "last-year", label: "Same Period Last Year" },
  { value: "months", label: "Month by Month" },
  { value: "seasons", label: "Seasons" },
];

export default function FinanceReportPage() {
  const { report } = useParams<{ report: string }>();
  const definition = FINANCE_REPORTS[report];
  if (!definition) {
    return <EmptyState title="Report not found" description="Select a report from the list." action={<BackLink />} />;
  }
  return (
    <FinanceGate requireStarted={!definition.withoutLedger}>
      <Suspense fallback={<PageSkeleton variant="table" />}>
        <Report id={report} definition={definition} />
      </Suspense>
    </FinanceGate>
  );
}

function BackLink() {
  return (
    <Link href="/finance/reports" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-3.5 w-3.5" /> All Reports
    </Link>
  );
}

async function load(definition: ReportDefinition, input: ReportInput): Promise<{ data: unknown; cutOff: boolean }> {
  const url = definition.url(input);
  if (!definition.paged) {
    return { data: await apiFetch<unknown>(url), cutOff: false };
  }
  const rows: unknown[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const next = await apiFetch<PageResponse<unknown>>(`${url}&page=${page}&size=${PAGE_SIZE}`);
    rows.push(...next.content);
    if (page + 1 >= next.totalPages) {
      return { data: rows, cutOff: false };
    }
  }
  return { data: rows, cutOff: true };
}

function Report({ id, definition }: { id: string; definition: ReportDefinition }) {
  const { me } = useEntitlements();
  const router = useRouter();
  const params = useSearchParams();
  const setup = useFinanceSetup();
  const printRef = useRef<HTMLDivElement>(null);
  const seasons = useQuery({
    queryKey: ["finance", "seasons"],
    queryFn: () => apiFetch<SeasonView[]>("/api/v1/finance/seasons"),
  });

  // The selection is kept in the address, so a report can be bookmarked and the Back button works.
  const today = todayIn(me?.timezone);
  const presets = periodPresets(today, setup.data?.financialYearStartMonth ?? 4);
  const from = params.get("from");
  const to = params.get("to");
  const period: FinancePeriod = from && to ? { from, to } : { from: presets[0].from, to: presets[0].to };
  const comparison = COMPARISONS.find((c) => c.value === params.get("compare"))?.value ?? "none";
  const allSeasons = seasons.data ?? [];
  const chosen = params.get("seasons")?.split(",") ?? allSeasons.slice(0, 4).map((s) => s.id);
  const chosenSeasons = allSeasons.filter((s) => chosen.includes(s.id)).slice(0, 12);
  const bySeason = definition.controls === "compare" && comparison === "seasons";

  const input: ReportInput = {
    period,
    periods: bySeason
      ? chosenSeasons.map((s) => ({ from: s.startDate, to: s.endDate }))
      : comparisonPeriods(period, comparison === "seasons" ? "none" : comparison),
    asOf: params.get("asOf") ?? "",
    accountId: params.get("account") ?? "",
    seasons: allSeasons,
  };
  const ready = bySeason ? chosenSeasons.length > 0 : id !== "account" || input.accountId !== "";
  const query = useQuery({
    queryKey: ["finance", "report", id, definition.url(input)],
    queryFn: () => load(definition, input),
    enabled: ready,
  });

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    router.replace(`/finance/reports/${id}?${next.toString()}`, { scroll: false });
  };

  const table: ReportTable | null = query.data ? definition.table(query.data.data as never, input) : null;
  if (table && query.data?.cutOff) {
    table.warnings = [
      ...(table.warnings ?? []),
      { text: `Only the newest ${(PAGE_SIZE * MAX_PAGES).toLocaleString("en-US")} movements are shown. Select a shorter period to see the rest.` },
    ];
  }
  const accountName = id === "account" ? (query.data?.data as { name?: string } | undefined)?.name : undefined;
  const title = accountName ?? definition.title;
  useRecordTitle(title);
  const when =
    definition.controls === "none"
      ? formatDate(today)
      : definition.controls === "date"
        ? `On ${formatDate(input.asOf || today)}`
        : bySeason
          ? "By season"
          : periodLabel(period, allSeasons);
  const heading = [title, me?.tenantName ?? "", `${when} · Amounts in ${me?.baseCurrency ?? ""}`].filter(Boolean);
  const fileName = `${title} ${definition.controls === "period" || definition.controls === "compare" ? `${period.from} ${period.to}` : today}`;

  return (
    <div className="space-y-4">
      <BackLink />
      <FinancePageHeader
        title={title}
        description={`${definition.description}. Amounts in ${me?.baseCurrency ?? "the base currency"}.`}
        actions={
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!table}
              onClick={() => printA4HtmlElement(printRef.current, fileName, REPORT_PRINT_CSS)}
            >
              <Printer className="h-3.5 w-3.5" /> Print or Save as PDF
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!table}
              onClick={() => table && downloadCsv(toCsv(table, heading), `${fileName}.csv`)}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Download for Excel
            </Button>
          </>
        }
      />

      {definition.controls !== "none" && (
        <div className="flex flex-wrap items-end gap-3">
          {definition.controls === "date" ? (
            <FormField label="Date">
              <Input
                type="date"
                aria-label="Date"
                max={today}
                value={input.asOf || today}
                onChange={(e) => update({ asOf: e.target.value })}
              />
            </FormField>
          ) : (
            !bySeason && (
              <PeriodControls period={period} presets={presets} seasons={allSeasons} onChange={(p) => update({ from: p.from, to: p.to })} />
            )
          )}
          {definition.controls === "compare" && (
            <FormField label="Compare With">
              <Select value={comparison} onValueChange={(v) => update({ compare: v === "none" ? "" : v })}>
                <SelectTrigger aria-label="Compare With" className="w-[200px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COMPARISONS.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}
        </div>
      )}
      {bySeason && allSeasons.length > 0 && (
        <FilterChipGroup
          options={allSeasons.map((s) => ({ id: s.id, label: s.name }))}
          isSelected={(season) => chosenSeasons.some((s) => s.id === season)}
          onToggle={(season) => {
            const ids = chosenSeasons.map((s) => s.id);
            const next = ids.includes(season) ? ids.filter((s) => s !== season) : [...ids, season];
            if (next.length > 0) update({ seasons: next.join(",") });
          }}
        />
      )}
      {bySeason && seasons.isSuccess && allSeasons.length === 0 && (
        <EmptyState
          title="No seasons yet"
          description="Add the dates of your seasons in the finance settings to compare them here."
          action={
            <Button asChild>
              <Link href="/settings/finance">Open Finance Settings</Link>
            </Button>
          }
        />
      )}

      {query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      ) : table ? (
        <ReportView ref={printRef} table={table} heading={heading} />
      ) : ready ? (
        <PageSkeleton variant="table" />
      ) : null}
    </div>
  );
}
