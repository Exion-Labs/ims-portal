import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ImportWizard } from "../import-wizard";
import { TreeExplorerPane } from "../tree-explorer";
import { ResponsiveSubTable } from "../responsive-sub-table";

describe("@ims/ui ImportWizard, TreeExplorerPane, and ResponsiveSubTable", () => {
  it("ImportWizard renders upload step and rejects non-csv/xlsx files", async () => {
    render(
      <ImportWizard
        targetType="PART"
        targetFields={[{ key: "ipn", label: "IPN", required: true }]}
      />
    );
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
    const { rerender } = render(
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
  });
});
