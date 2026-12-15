import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DataTable } from "../data-table";
import { ColumnDef } from "@tanstack/react-table";

interface RowItem {
  id: string;
  name: string;
  remaining: number;
}

const columns: ColumnDef<RowItem>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "remaining", header: "Remaining" },
];

const sampleRows: RowItem[] = [
  { id: "1", name: "Item 1", remaining: 5 },
  { id: "2", name: "Item 2", remaining: 0 },
  { id: "3", name: "Item 3", remaining: 2 },
];

describe("DataTable selection enhancements", () => {
  it("clears all checkboxes and emits [] when selectionResetKey changes", () => {
    const onSelected = vi.fn();
    const { rerender } = render(
      <DataTable
        columns={columns}
        data={sampleRows}
        enableRowSelection
        onSelectedRowsChange={onSelected}
        selectionResetKey={0}
      />
    );

    const checkboxes = screen.getAllByRole("checkbox", { name: "Select row" });
    fireEvent.click(checkboxes[0]);
    expect(onSelected).toHaveBeenLastCalledWith([sampleRows[0]]);
    expect(checkboxes[0]).toHaveAttribute("data-state", "checked");

    rerender(
      <DataTable
        columns={columns}
        data={sampleRows}
        enableRowSelection
        onSelectedRowsChange={onSelected}
        selectionResetKey={1}
      />
    );

    expect(onSelected).toHaveBeenLastCalledWith([]);
    expect(screen.getAllByRole("checkbox", { name: "Select row" })[0]).toHaveAttribute(
      "data-state",
      "unchecked"
    );
  });

  it("drops disappeared row ids when data updates", () => {
    const onSelected = vi.fn();
    const { rerender } = render(
      <DataTable
        columns={columns}
        data={sampleRows}
        enableRowSelection
        onSelectedRowsChange={onSelected}
      />
    );

    const checkboxes = screen.getAllByRole("checkbox", { name: "Select row" });
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[2]);
    expect(onSelected).toHaveBeenLastCalledWith([sampleRows[0], sampleRows[2]]);

    rerender(
      <DataTable
        columns={columns}
        data={[sampleRows[1], sampleRows[2]]}
        enableRowSelection
        onSelectedRowsChange={onSelected}
      />
    );

    expect(onSelected).toHaveBeenLastCalledWith([sampleRows[2]]);
  });

  it("supports per-row enableRowSelection and skips disabled rows on select-all", () => {
    const onSelected = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={sampleRows}
        enableRowSelection={(r) => r.remaining > 0}
        onSelectedRowsChange={onSelected}
      />
    );

    const rowBoxes = screen.getAllByRole("checkbox", { name: "Select row" });
    expect(rowBoxes[0]).not.toBeDisabled();
    expect(rowBoxes[1]).toBeDisabled();
    expect(rowBoxes[2]).not.toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }));
    expect(onSelected).toHaveBeenLastCalledWith([sampleRows[0], sampleRows[2]]);
  });

  it("does not re-report unchanged selection on data rerender and allows reselection after reset", () => {
    const onSelected = vi.fn();
    const { rerender } = render(
      <DataTable
        columns={columns}
        data={sampleRows}
        enableRowSelection
        onSelectedRowsChange={onSelected}
        selectionResetKey={0}
      />
    );

    fireEvent.click(screen.getAllByRole("checkbox", { name: "Select row" })[0]);
    expect(onSelected).toHaveBeenCalledTimes(1);
    expect(onSelected).toHaveBeenLastCalledWith([sampleRows[0]]);

    // Rerender with a new array reference containing the same row objects
    rerender(
      <DataTable
        columns={columns}
        data={[...sampleRows]}
        enableRowSelection
        onSelectedRowsChange={onSelected}
        selectionResetKey={0}
      />
    );
    expect(onSelected).toHaveBeenCalledTimes(1);

    // Reset selection while data also changes; must emit [] once and not report stale rows
    rerender(
      <DataTable
        columns={columns}
        data={[...sampleRows]}
        enableRowSelection
        onSelectedRowsChange={onSelected}
        selectionResetKey={1}
      />
    );
    expect(onSelected).toHaveBeenCalledTimes(2);
    expect(onSelected).toHaveBeenLastCalledWith([]);

    // Reselecting the same row after reset must report again
    fireEvent.click(screen.getAllByRole("checkbox", { name: "Select row" })[0]);
    expect(onSelected).toHaveBeenCalledTimes(3);
    expect(onSelected).toHaveBeenLastCalledWith([sampleRows[0]]);
  });
});
