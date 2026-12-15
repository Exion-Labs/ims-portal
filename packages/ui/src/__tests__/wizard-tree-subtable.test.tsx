import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ImportWizard } from "../import-wizard";
import { TreeExplorerPane } from "../tree-explorer";
import { ResponsiveSubTable } from "../responsive-sub-table";

const mockApiFetch = vi.fn();
vi.mock("@ims/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ims/api-client")>();
  return {
    ...actual,
    apiFetch: (...args: unknown[]) => mockApiFetch(...args),
  };
});

describe("@ims/ui ImportWizard, TreeExplorerPane, and ResponsiveSubTable", () => {
  it("ImportWizard validates files and runs full upload -> map -> dry-run -> commit flow", async () => {
    const onComplete = vi.fn();
    mockApiFetch
      .mockResolvedValueOnce({
        sessionId: "imp-1",
        fileName: "parts.csv",
        totalRows: 2,
        detectedColumns: ["ipn", "name"],
      })
      .mockResolvedValueOnce({
        totalRows: 2,
        validRows: 2,
        invalidRows: 0,
        errors: [],
      })
      .mockResolvedValueOnce({
        committedRows: 2,
      });

    const { container } = render(
      <ImportWizard
        targetType="PART"
        targetFields={[
          { key: "ipn", label: "IPN", required: true },
          { key: "name", label: "Name", required: false },
        ]}
        onComplete={onComplete}
      />
    );
    expect(screen.getByText(/Click to select a \.csv or \.xlsx file/i)).toBeInTheDocument();

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [new File(["x"], "bad.txt", { type: "text/plain" })] } });
    expect(screen.getByText(/Only \.csv or \.xlsx files are supported/i)).toBeInTheDocument();

    fireEvent.change(fileInput, { target: { files: [new File([], "empty.csv", { type: "text/csv" })] } });
    expect(screen.getByText(/selected file is empty/i)).toBeInTheDocument();

    fireEvent.change(fileInput, { target: { files: [new File(["ipn,name\nR1,Res"], "parts.csv", { type: "text/csv" })] } });
    await waitFor(() => expect(screen.getByText(/Run Dry-Run Validation/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Run Dry-Run Validation/i }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Commit 2 Rows/i })).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Commit 2 Rows/i }));
    await waitFor(() => expect(screen.getByText(/Successfully committed/i)).toBeInTheDocument());
    expect(onComplete).toHaveBeenCalledWith({ committedRows: 2 });

    fireEvent.click(screen.getByRole("button", { name: /Import Another File/i }));
    expect(screen.getByText(/Click to select a \.csv or \.xlsx file/i)).toBeInTheDocument();
  });

  it("TreeExplorerPane renders nodes and triggers selection", () => {
    const onSelect = vi.fn();
    render(
      <TreeExplorerPane
        title="Categories"
        subtitle="Part tree"
        allLabel="All Parts"
        allIcon={<span>*</span>}
        allCount={10}
        nodes={[
          { id: "c1", name: "Resistors", pathString: "Resistors", depth: 0, count: 4 },
        ]}
        selectedId={null}
        onSelect={onSelect}
        includeSubtree
        includeSubtreeLabel="Include subcategories"
        onToggleIncludeSubtree={vi.fn()}
        mobileTriggerIcon={<span>Tree</span>}
      />
    );
    fireEvent.click(screen.getByText("Resistors"));
    expect(onSelect).toHaveBeenCalledWith("c1");
  });

  it("ResponsiveSubTable renders empty state and populated rows", () => {
    const { container, rerender } = render(
      <ResponsiveSubTable<{ id: string; name: string }>
        data={[]}
        getRowKey={(r) => r.id}
        columns={[{ key: "name", header: "Name", cell: (r) => r.name }]}
        renderMobileCard={(r) => <div>{r.name}</div>}
        emptyTitle="No lines"
      />
    );
    expect(screen.getByText("No lines")).toBeInTheDocument();

    rerender(
      <ResponsiveSubTable
        data={[{ id: "1", name: "Line 1" }]}
        getRowKey={(r) => r.id}
        columns={[{ key: "name", header: "Name", cell: (r) => r.name }]}
        renderMobileCard={(r) => <div>{r.name}</div>}
      />
    );
    expect(screen.getByText("Line 1")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("min-w-0", "max-w-full");
    const tableContainer = container.querySelector('[data-slot="table-container"]');
    expect(tableContainer).toHaveClass("overflow-x-auto", "md:overflow-y-auto");

    const onPageChange = vi.fn();
    rerender(
      <ResponsiveSubTable<{ id: string; name: string }>
        data={[]}
        getRowKey={(r) => r.id}
        columns={[{ key: "name", header: "Name", cell: (r) => r.name }]}
        renderMobileCard={(r) => <div>{r.name}</div>}
        emptyTitle="No lines"
        pageIndex={1}
        pageSize={20}
        totalCount={20}
        onPageChange={onPageChange}
      />
    );
    expect(screen.getByText("No records on page 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Previous page/i }));
    expect(onPageChange).toHaveBeenCalledWith(0);
  });
});
