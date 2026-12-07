import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ColumnDef } from "@tanstack/react-table";
import {
  BulkActionBar,
  EmptyState,
  ErrorState,
  NotInPlan,
  PageSkeleton,
  StatGrid,
  StatusBadge,
} from "../primitives";
import { BoxesLoader, LoadingScreen } from "../boxes-loader";
import { FormModal } from "../form-modal";
import { DataTable } from "../data-table";

interface Row {
  id: string;
  name: string;
}

const columns: ColumnDef<Row, any>[] = [
  { accessorKey: "name", header: "Name" },
];

describe("@ims/ui primitives, FormModal, and DataTable", () => {
  it("renders primitives (StatusBadge, StatGrid, EmptyState, ErrorState, NotInPlan, BulkActionBar, PageSkeleton)", () => {
    const onRetry = vi.fn();
    const onClear = vi.fn();
    render(
      <div>
        <StatusBadge label="Active" tone="success" />
        <StatGrid
          columns={3}
          items={[
            { label: "Total", value: 42, tone: "default" },
            { label: "Alerts", value: 3, tone: "danger" },
            { label: "Warn", value: 1, tone: "warning" },
            { label: "Good", value: 5, tone: "success", mono: true },
          ]}
        />
        <EmptyState title="Empty" description="Nothing here" action={<button type="button">Add</button>} />
        <ErrorState message="Network error" onRetry={onRetry} />
        <NotInPlan featureKey="WEBHOOKS" planName="Starter" />
        <BulkActionBar selectedCount={2} onClear={onClear}>
          <button type="button">Archive</button>
        </BulkActionBar>
        <PageSkeleton variant="table" />
        <PageSkeleton variant="cards" />
        <PageSkeleton variant="detail" />
      </div>
    );
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Not included in your current plan/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("FormModal shows error alert and submits form", async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => {
      e.preventDefault();
    });
    const onOpenChange = vi.fn();
    render(
      <FormModal
        open
        onOpenChange={onOpenChange}
        title="Create Item"
        description="Fill details"
        error="Validation failed"
        submitLabel="Create"
        onSubmit={onSubmit}
      >
        <input aria-label="Item name" />
      </FormModal>
    );
    expect(screen.getByText("Validation failed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it("DataTable renders loading, empty, and populated states with search and export", () => {
    const { container, rerender } = render(<DataTable columns={columns} data={[]} isLoading />);
    expect(screen.queryByText("No records found")).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading records…" })).toBeInTheDocument();

    rerender(<DataTable columns={columns} data={[]} emptyTitle="No parts" />);
    expect(screen.getByText("No parts")).toBeInTheDocument();

    const onSearchChange = vi.fn();
    const onExportCsv = vi.fn();
    const onSelectedRowsChange = vi.fn();
    rerender(
      <DataTable
        columns={columns}
        data={[{ id: "1", name: "Resistor 10k" }]}
        enableRowSelection
        getRowId={(r) => r.id}
        onSelectedRowsChange={onSelectedRowsChange}
        searchValue=""
        onSearchChange={onSearchChange}
        onExportCsv={onExportCsv}
        totalCount={1}
        pageIndex={0}
        pageSize={25}
      />
    );
    expect(screen.getByText("Resistor 10k")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("min-w-0", "max-w-full", "overflow-hidden");
    const tableContainer = container.querySelector('[data-slot="table-container"]');
    expect(tableContainer).toHaveClass("overflow-x-auto", "md:overflow-y-auto");
    fireEvent.change(screen.getByPlaceholderText("Filter rows…"), { target: { value: "Res" } });
    expect(onSearchChange).toHaveBeenCalledWith("Res");
    fireEvent.click(screen.getByRole("button", { name: /Export/i }));
    expect(onExportCsv).toHaveBeenCalledTimes(1);
  });

  it("BoxesLoader and LoadingScreen render animated 3-box status indicator", () => {
    render(
      <div>
        <BoxesLoader size="sm" variant="outline" label="Syncing" />
        <LoadingScreen title="IMS Console" description="Preparing workspace…" fullScreen />
      </div>
    );
    expect(screen.getByRole("status", { name: "Syncing" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "IMS Console" })).toBeInTheDocument();
    expect(screen.getByText("Preparing workspace…")).toBeInTheDocument();
  });
});
