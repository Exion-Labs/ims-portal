import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "../data-table";
import { ResponsiveSubTable } from "../responsive-sub-table";

interface Row {
  id: string;
  name: string;
}

const columns: ColumnDef<Row>[] = [{ accessorKey: "name", header: "Name" }];
const rows: Row[] = [
  { id: "1", name: "Cable" },
  { id: "2", name: "Anchor" },
  { id: "3", name: "Bolt" },
];
const firstCells = () =>
  screen.getAllByRole("row").slice(1).map((row) => row.querySelector("td")?.textContent);
const secondCells = () =>
  screen.getAllByRole("row").slice(1).map((row) => row.querySelectorAll("td")[1]?.textContent);

describe("DataTable row numbers", () => {
  it("does not change tables that do not enable them", () => {
    render(<DataTable columns={columns} data={rows} />);
    expect(firstCells()).toEqual(["Cable", "Anchor", "Bolt"]);
  });

  it("continues on the second page and stays in order after sorting", () => {
    render(
      <DataTable columns={columns} data={rows} showRowNumbers pageIndex={1} pageSize={25} totalCount={28} onPageChange={vi.fn()} />
    );
    expect(firstCells()).toEqual(["26", "27", "28"]);
    fireEvent.click(screen.getByRole("button", { name: "Name" }));
    expect(secondCells()).toEqual(["Anchor", "Bolt", "Cable"]);
    expect(firstCells()).toEqual(["26", "27", "28"]);
  });

  it("keeps the original numbers after sorting when they are fixed", () => {
    render(<DataTable columns={columns} data={rows} showRowNumbers="fixed" />);
    fireEvent.click(screen.getByRole("button", { name: "Name" }));
    expect(firstCells()).toEqual(["2", "3", "1"]);
  });

  it("selects with the numbered checkbox and shows a plain number for rows that cannot be selected", () => {
    const onSelected = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={rows}
        showRowNumbers
        enableRowSelection={(row) => row.id !== "2"}
        onSelectedRowsChange={onSelected}
      />
    );
    expect(firstCells()).toEqual(["1", "2", "3"]);
    expect(screen.queryByRole("checkbox", { name: "Select row 2" })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Select row 3" }));
    expect(onSelected).toHaveBeenLastCalledWith([rows[2]]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }));
    expect(onSelected).toHaveBeenLastCalledWith([rows[0], rows[2]]);
  });

  it("restores the standard checkbox when the number is hidden", async () => {
    render(<DataTable columns={columns} data={rows} showRowNumbers enableRowSelection />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Choose columns" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Row number" }));
    expect(screen.getAllByRole("checkbox", { name: "Select row", hidden: true })).toHaveLength(3);
  });
});

it("ResponsiveSubTable numbers rows in their given order", () => {
  render(
    <ResponsiveSubTable
      showRowNumbers
      data={rows}
      getRowKey={(row) => row.id}
      columns={[{ key: "name", header: "Name", cell: (row) => row.name }]}
      renderMobileCard={(row) => row.name}
    />
  );
  expect(firstCells()).toEqual(["1", "2", "3"]);
});
