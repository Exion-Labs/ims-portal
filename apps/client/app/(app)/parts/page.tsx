"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  CategoryView,
  ItemType,
  PageResponse,
  PartView,
  StockSummaryView,
} from "@ims/api-client";
import {
  BulkActionBar,
  Button,
  Checkbox,
  Combobox,
  ConfirmDialog,
  DataTable,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ErrorState,
  FilterChipGroup,
  FormField,
  FormModal,
  getApiFieldErrors,
  ImportWizard,
  Input,
  internalSkuSchema,
  nonNegativeDecimalSchema,
  optionalNonNegativeDecimalSchema,
  optionalTrimmed,
  serviceMinutesSchema,
  StatusBadge,
  TreeExplorerPane,
  TruncatedText,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { idFilter, oneOf, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { useEntitlements } from "@/lib/entitlements";
import { useEditMode } from "@/lib/edit-mode";
import { usePartIpnAvailability } from "@/lib/use-sku-availability";
import { EditModeHint } from "@/components/edit-mode-hint";
import { ListToolbar } from "@/components/list-toolbar";
import {
  Download,
  FileSpreadsheet,
  Folder,
  MoreVertical,
  Plus,
} from "lucide-react";

function emptyPartForm(itemType: ItemType = "GOODS", categoryId = "") {
  return {
    itemType,
    ipn: "",
    name: "",
    description: "",
    categoryId,
    unit: "",
    minimumStock: "",
    durationMins: "30",
    bufferMins: "0",
    sellingPrice: "",
    purchaseable: true,
    salable: true,
    trackable: false,
  };
}

function PartsCatalogPageContent() {
  const { me, hasFeature, hasPermission, refetch } = useEntitlements();
  const { editMode } = useEditMode();
  const queryClient = useQueryClient();

  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [partsPage, setPartsPage] = useState<PageResponse<PartView> | null>(null);
  const [stockSummaries, setStockSummaries] = useState<Record<string, StockSummaryView>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const {
    searchQuery,
    pageIndex,
    pageSize,
    sorting,
    filters,
    setSearchQuery,
    setPageIndex,
    setPageSize,
    setSorting,
    setFilters,
    clampPage,
  } = useListUrlState({
    path: "/parts",
    sortable: ["ipn", "name", "categoryPathString"],
    filters: {
      filter: oneOf(["all", "services", "goods", "salable", "purchaseable", "trackable", "low_stock"], "all"),
      categoryId: idFilter,
      subcategories: oneOf(["yes", "no"], "yes"),
    },
    ready: !loading && partsPage !== null,
  });
  const quickFilter = filters.filter;
  const selectedCategoryId = filters.categoryId || null;
  const includeSubcategories = filters.subcategories === "yes";
  const startRequest = useLatestRequest();

  const [selectedParts, setSelectedParts] = useState<PartView[]>([]);
  const [selectionResetKey, setSelectionResetKey] = useState(0);
  const [showImporter, setShowImporter] = useState(false);

  // Modals
  const [showCreatePart, setShowCreatePart] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState<
    null | { mode: "create" | "edit" | "move"; category?: CategoryView }
  >(null);
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<CategoryView | null>(null);

  // Item form state (simplified for small business, defaults to purchaseable + salable)
  const defaultItemType: ItemType = me?.businessVertical === "SALON" ? "SERVICE" : "GOODS";
  const [partForm, setPartForm] = useState(() => emptyPartForm());
  const isServiceForm = partForm.itemType === "SERVICE";
  const [partFormError, setPartFormError] = useState<string | null>(null);
  const [partFieldErrors, setPartFieldErrors] = useState<Record<string, string>>({});
  const [submittingPart, setSubmittingPart] = useState(false);

  // Category form state
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catParentId, setCatParentId] = useState("");
  const [catFormError, setCatFormError] = useState<string | null>(null);
  const [catFieldErrors, setCatFieldErrors] = useState<Record<string, string>>({});
  const [submittingCat, setSubmittingCat] = useState(false);

  const loadMetadata = useCallback(async () => {
    try {
      const cats = await apiFetch<CategoryView[]>("/api/v1/part-categories");
      setCategories(cats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load categories");
    }
  }, []);

  const loadParts = useCallback(async () => {
    const isCurrent = startRequest();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(pageIndex));
      params.set("size", String(pageSize));
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (selectedCategoryId) {
        params.set("categoryId", selectedCategoryId);
        params.set("includeSubcategories", String(includeSubcategories));
      }
      if (quickFilter === "services") params.set("itemType", "SERVICE");
      if (quickFilter === "goods") params.set("itemType", "GOODS");
      if (quickFilter === "salable") params.set("salable", "true");
      if (quickFilter === "purchaseable") params.set("purchaseable", "true");
      if (quickFilter === "trackable") params.set("trackable", "true");
      if (quickFilter === "low_stock") params.set("lowStock", "true");
      if (sorting.length > 0) {
        params.set("sort", `${sorting[0].id},${sorting[0].desc ? "desc" : "asc"}`);
      }

      const res = await apiFetch<PageResponse<PartView>>(`/api/v1/parts?${params.toString()}`);
      if (!isCurrent() || clampPage(res.totalElements)) return;
      setPartsPage(res);
      if (res.content.length > 0) {
        try {
          const summaries = await apiFetch<Record<string, StockSummaryView>>(
            "/api/v1/stock/summaries",
            {
              method: "POST",
              body: JSON.stringify({ partIds: res.content.map((p) => p.id) }),
            }
          );
          if (isCurrent()) setStockSummaries(summaries);
        } catch {
          setStockSummaries({});
        }
      }
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to load items");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [pageIndex, pageSize, sorting, searchQuery, selectedCategoryId, includeSubcategories, quickFilter, clampPage, startRequest]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    loadParts();
  }, [loadParts]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId]
  );

  const lowStockCount = useMemo(() => {
    const items = partsPage?.content ?? [];
    return items.filter((p) => {
      if (p.itemType === "SERVICE") return false;
      const inStock = Number(stockSummaries[p.id]?.inStock ?? 0);
      const minStock = Number(p.minimumStock ?? 0);
      return inStock <= 0 || (minStock > 0 && inStock < minStock);
    }).length;
  }, [partsPage, stockSummaries]);

  const displayedParts = partsPage?.content ?? [];
  const ipnCheck = usePartIpnAvailability({
    ipn: partForm.ipn,
    enabled: showCreatePart,
  });

  async function handleCreatePart(e: React.FormEvent) {
    e.preventDefault();
    const schema = z.object({
      ipn: internalSkuSchema("SKU / Item Code"),
      name: trimmedRequired("Item Name", 200),
      description: optionalTrimmed(2000),
      categoryId: z.string().transform((v) => v || null),
      unit: z
        .string()
        .trim()
        .max(32, "Unit must be at most 32 characters")
        .transform((v) => v || (isServiceForm ? "service" : "pcs")),
      minimumStock: nonNegativeDecimalSchema("Low Stock Alert Threshold", {
        integer: partForm.trackable,
        maxDecimals: 4,
      }),
      durationMins: isServiceForm ? serviceMinutesSchema("Duration", 5, 1440) : z.string(),
      bufferMins: isServiceForm ? serviceMinutesSchema("Buffer", 0, 240) : z.string(),
      sellingPrice: optionalNonNegativeDecimalSchema("Selling Price", { maxDecimals: 6 }),
    });
    const parsed = validateWithZod(schema, {
      ...partForm,
      minimumStock: partForm.minimumStock.trim() || "0",
    });
    if (!parsed.ok) {
      setPartFieldErrors(parsed.fieldErrors);
      setPartFormError(parsed.firstError);
      return;
    }

    setPartFormError(null);
    setPartFieldErrors({});
    setSubmittingPart(true);
    try {
      const created = await apiFetch<PartView>("/api/v1/parts", {
        method: "POST",
        body: JSON.stringify({
          ipn: parsed.data.ipn,
          name: parsed.data.name,
          description: parsed.data.description,
          categoryId: parsed.data.categoryId,
          revision: "A",
          unit: parsed.data.unit,
          assembly: false,
          salable: partForm.salable,
          itemType: partForm.itemType,
          ...(isServiceForm
            ? {
                serviceDurationMins: parsed.data.durationMins,
                serviceBufferMins: parsed.data.bufferMins,
                ...(parsed.data.sellingPrice != null
                  ? { metadata: { sellingPrice: parsed.data.sellingPrice } }
                  : {}),
              }
            : {
                minimumStock: parsed.data.minimumStock,
                component: true,
                trackable: partForm.trackable,
                purchaseable: partForm.purchaseable,
              }),
        }),
      });
      setShowCreatePart(false);
      toast.success("Item created", {
        description: `${created.ipn} — ${created.name}`,
      });
      setPartForm(emptyPartForm(partForm.itemType));
      await Promise.all([
        loadParts(),
        loadMetadata(),
        queryClient.invalidateQueries({ queryKey: ["sku-availability"] }),
      ]);
      refetch();
    } catch (err) {
      setPartFieldErrors(getApiFieldErrors(err));
      setPartFormError(err instanceof Error ? err.message : "Failed to create item");
      toastApiError(err, "Failed to create item");
    } finally {
      setSubmittingPart(false);
    }
  }

  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!showCategoryModal) return;
    const mode = showCategoryModal.mode;

    if (mode !== "move") {
      const catSchema = z.object({
        name: trimmedRequired("Category Name", 150),
        description: optionalTrimmed(500),
      });
      const parsed = validateWithZod(catSchema, { name: catName, description: catDesc });
      if (!parsed.ok) {
        setCatFieldErrors(parsed.fieldErrors);
        setCatFormError(parsed.firstError);
        return;
      }
    } else if (
      showCategoryModal.category &&
      (catParentId || null) === (showCategoryModal.category.parentId ?? null)
    ) {
      const msg = "Select a different parent category to move.";
      setCatFieldErrors({ parentId: msg });
      setCatFormError(msg);
      return;
    }

    setCatFormError(null);
    setCatFieldErrors({});
    setSubmittingCat(true);
    try {
      const trimmedName = catName.trim();
      const trimmedDesc = catDesc.trim();
      if (mode === "create") {
        await apiFetch<CategoryView>("/api/v1/part-categories", {
          method: "POST",
          body: JSON.stringify({
            name: trimmedName,
            description: trimmedDesc || null,
            parentId: catParentId || null,
            structural: false,
          }),
        });
      } else if (mode === "edit" && showCategoryModal.category) {
        await apiFetch<CategoryView>(`/api/v1/part-categories/${showCategoryModal.category.id}`, {
          method: "PUT",
          body: JSON.stringify({
            name: trimmedName,
            description: trimmedDesc,
            structural: showCategoryModal.category.structural,
          }),
        });
      } else if (mode === "move" && showCategoryModal.category) {
        await apiFetch<CategoryView>(
          `/api/v1/part-categories/${showCategoryModal.category.id}/move`,
          {
            method: "POST",
            body: JSON.stringify({
              newParentId: catParentId || null,
            }),
          }
        );
      }
      setShowCategoryModal(null);
      toast.success(
        mode === "create"
          ? "Category created"
          : mode === "edit"
            ? "Category renamed"
            : "Category moved",
        { description: mode === "move" ? showCategoryModal.category?.name : trimmedName }
      );
      await Promise.all([loadMetadata(), loadParts()]);
    } catch (err) {
      setCatFieldErrors(getApiFieldErrors(err));
      setCatFormError(err instanceof Error ? err.message : "Category operation failed");
      toastApiError(err, "Category operation failed");
    } finally {
      setSubmittingCat(false);
    }
  }

  async function handleDeleteCategory(category: CategoryView) {
    try {
      await apiFetch<void>(`/api/v1/part-categories/${category.id}?mode=REPARENT`, {
        method: "DELETE",
      });
      if (selectedCategoryId === category.id) {
        setFilters({ categoryId: "" });
      }
      toast.success("Category deleted", { description: category.name });
      await Promise.all([loadMetadata(), loadParts()]);
    } catch (err) {
      toastApiError(err, "Failed to delete category");
    }
  }

  const columns = useMemo<ColumnDef<PartView, unknown>[]>(
    () => [
      {
        accessorKey: "ipn",
        header: "Code",
        cell: ({ row }) => (
          <Link
            href={`/parts/${row.original.id}`}
            className="font-mono text-[13px] font-medium text-[var(--brand-primary)] hover:underline"
          >
            {row.original.ipn}
          </Link>
        ),
      },
      {
        accessorKey: "name",
        header: "Item Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Link
              href={`/parts/${row.original.id}`}
              className="max-w-md truncate text-[13px] font-medium text-[var(--text-primary)] hover:text-[var(--brand-primary)]"
            >
              {row.original.name}
            </Link>
            {!row.original.active && (
              <StatusBadge label="Inactive" tone="neutral" showDot={false} />
            )}
          </div>
        ),
      },
      {
        accessorKey: "categoryPathString",
        header: "Category",
        cell: ({ row }) =>
          row.original.categoryPathString ? (
            <span className="inline-flex max-w-[220px] items-center gap-1 rounded-[6px] bg-[var(--bg-muted)] px-2 py-0.5 text-[12px] text-[var(--text-secondary)]">
              <Folder className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
              <TruncatedText
                text={row.original.categoryPathString}
                label="Category"
                maxWidthClass="max-w-[180px]"
              />
            </span>
          ) : (
            <span className="text-[12px] text-[var(--text-muted)]">Uncategorized</span>
          ),
      },
      {
        id: "usage",
        header: "Type",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex flex-nowrap gap-1">
              {p.itemType === "SERVICE" && <StatusBadge label="Service" tone="warning" showDot={false} />}
              {p.purchaseable && <StatusBadge label="Buy" tone="success" showDot={false} />}
              {p.salable && <StatusBadge label="Sell" tone="primary" showDot={false} />}
              {p.trackable && <StatusBadge label="Serial" tone="violet" showDot={false} />}
            </div>
          );
        },
      },
      {
        id: "inStock",
        meta: { align: "right" },
        header: () => <div className="text-right">Quantity / Duration</div>,
        cell: ({ row }) => {
          const p = row.original;
          if (p.itemType === "SERVICE") {
            return (
              <div className="text-right font-mono text-[13px] tabular-nums text-[var(--text-muted)]">
                {p.serviceDurationMins ? `${p.serviceDurationMins} min` : "—"}
              </div>
            );
          }
          const summary = stockSummaries[p.id];
          const inStock = Number(summary?.inStock ?? 0);
          const minStock = Number(p.minimumStock ?? 0);
          const textColor =
            inStock <= 0
              ? "text-[var(--status-danger-fg)]"
              : minStock > 0 && inStock < minStock
                ? "text-[var(--status-warning-fg)]"
                : "text-[var(--status-success-fg)]";
          return (
            <div className={`text-right font-mono text-[13px] font-medium tabular-nums ${textColor}`}>
              {inStock.toLocaleString()} {p.unit}
            </div>
          );
        },
      },
    ],
    [stockSummaries]
  );

  const selectedCount = selectedParts.length;

  const openCreatePartModal = useCallback(() => {
    setPartFormError(null);
    setPartFieldErrors({});
    setPartForm(
      emptyPartForm(
        defaultItemType,
        selectedCategory && !selectedCategory.structural ? selectedCategory.id : ""
      )
    );
    setShowCreatePart(true);
  }, [selectedCategory, defaultItemType]);

  const categoryTreeNodes = useMemo(
    () =>
      categories.map((cat) => ({
        id: cat.id,
        name: cat.name,
        pathString: cat.pathString,
        depth: cat.depth,
        count: cat.directPartCount,
        description: cat.description,
        icon: <Folder className="h-3.5 w-3.5 shrink-0 text-primary" />,
        raw: cat,
      })),
    [categories]
  );

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
      {/* Dialog: Import Wizard */}
      <Dialog open={showImporter} onOpenChange={setShowImporter}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Import Items (CSV / XLSX)</DialogTitle>
          </DialogHeader>
          <ImportWizard
            targetType="PART"
            targetFields={[
              { key: "ipn", label: "SKU / Item Code", required: true },
              { key: "name", label: "Item Name", required: true },
              { key: "description", label: "Description", required: false },
              { key: "category", label: "Category Name / Path", required: false },
              { key: "unit", label: "Unit of Measure (pcs, box, kg)", required: false },
              { key: "minimumStock", label: "Minimum Stock Alert", required: false },
              { key: "itemType", label: "Item Type (GOODS/SERVICE)", required: false },
              { key: "serviceDurationMins", label: "Service Duration (minutes)", required: false },
              { key: "serviceBufferMins", label: "Service Buffer (minutes)", required: false },
              { key: "purchaseable", label: "Can be Purchased (true/false)", required: false },
              { key: "salable", label: "Can be Sold (true/false)", required: false },
            ]}
          />
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                setShowImporter(false);
                loadParts();
                refetch();
              }}
            >
              Done &amp; Refresh Table
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Split-Pane Layout: Left Category Tree + Right Items DataTable */}
      <div className="grid grid-cols-1 gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-3 lg:h-full lg:min-h-0">
          <TreeExplorerPane
            title="Categories"
            subtitle="Filter items by folder"
            allLabel="All Categories"
            allIcon={<Folder className="h-3.5 w-3.5" />}
            allCount={me?.usage?.MAX_PARTS ?? partsPage?.totalElements ?? 0}
            nodes={categoryTreeNodes}
            selectedId={selectedCategoryId}
            onSelect={(id) => {
              setFilters({ categoryId: id ?? "" });
            }}
            includeSubtree={includeSubcategories}
            includeSubtreeLabel="Include subcategories"
            onToggleIncludeSubtree={(checked) => {
              setFilters({ subcategories: checked ? "yes" : "no" });
            }}
            canCreate={hasPermission("PART:CREATE")}
            canEdit={editMode}
            editLabel="Rename"
            onCreate={() => {
              setCatName("");
              setCatDesc("");
              setCatParentId(selectedCategoryId ?? "");
              setCatFormError(null);
              setShowCategoryModal({ mode: "create" });
            }}
            onEdit={(node) => {
              setCatName(node.raw.name);
              setCatDesc(node.raw.description ?? "");
              setCatFormError(null);
              setShowCategoryModal({ mode: "edit", category: node.raw });
            }}
            onMove={(node) => {
              setCatParentId(node.raw.parentId ?? "");
              setCatFormError(null);
              setShowCategoryModal({ mode: "move", category: node.raw });
            }}
            onDelete={(node) => setDeleteCategoryTarget(node.raw)}
            footerHint={
              <EditModeHint actionDescription="rename, move, or delete categories" className="mt-1" />
            }
            mobileTriggerIcon={<Folder className="h-4 w-4 shrink-0 text-primary" />}
            mobileRightActions={
              hasFeature("IMPORT_EXPORT") ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="More actions"
                      className="h-10 w-10 shrink-0"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onSelect={() => setShowImporter((v) => !v)}>
                      <FileSpreadsheet className="h-4 w-4 text-primary" />
                      <span>{showImporter ? "Hide Importer" : "Import CSV / XLSX"}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <a href="/api/v1/parts/export?format=csv">
                        <Download className="h-4 w-4 text-muted-foreground" />
                        <span>Export CSV</span>
                      </a>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : undefined
            }
          />
        </div>

        {/* Right Pane: Search & Filters + Items DataTable */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-9 lg:h-full lg:min-h-0">
          <ListToolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search SKU or item…"
            filters={
              <FilterChipGroup
                options={[
                  { id: "all", label: "All Items" },
                  { id: "services", label: "Services" },
                  { id: "goods", label: "Goods" },
                  { id: "salable", label: "For Sale" },
                  { id: "purchaseable", label: "Purchased" },
                  { id: "trackable", label: "Serial Tracked" },
                  { id: "low_stock", label: "Low / Out of Stock" },
                ]}
                isSelected={(id) => quickFilter === id}
                onToggle={(id) => {
                  setFilters({ filter: id });
                }}
              />
            }
            menuItems={
              hasFeature("IMPORT_EXPORT")
                ? [
                    ...(hasPermission("PART:CREATE") && hasPermission("PART:UPDATE")
                      ? [
                          {
                            key: "import",
                            label: showImporter ? "Hide Importer" : "Import CSV / XLSX",
                            icon: <FileSpreadsheet className="h-4 w-4 text-primary" />,
                            onClick: () => setShowImporter((v) => !v),
                          },
                        ]
                      : []),
                    {
                      key: "export",
                      label: "Export CSV",
                      icon: <Download className="h-4 w-4 text-muted-foreground" />,
                      href: "/api/v1/parts/export?format=csv",
                    },
                  ]
                : []
            }
            hideActionsOnMobile
            primaryAction={
              hasPermission("PART:CREATE")
                ? {
                    label: "New Item",
                    onClick: openCreatePartModal,
                  }
                : undefined
            }
          />

          {/* Items Table */}
          {error ? (
            <ErrorState message={error} onRetry={loadParts} />
          ) : (
            <DataTable
              showRowNumbers
              fillHeight
              columns={columns}
              data={displayedParts}
              isLoading={loading}
              emptyTitle="No items found"
              emptyDescription="Add your first item or import a CSV/XLSX catalog to get started."
              emptyAction={
                hasPermission("PART:CREATE") ? (
                  <Button type="button" onClick={openCreatePartModal}>
                    <Plus className="h-4 w-4" />
                    <span>New Item</span>
                  </Button>
                ) : undefined
              }
              enableRowSelection
              onSelectedRowsChange={setSelectedParts}
              selectionResetKey={selectionResetKey}
              pageIndex={pageIndex}
              pageSize={pageSize}
              onPageSizeChange={setPageSize}
              totalCount={partsPage?.totalElements}
              onPageChange={setPageIndex}
              sorting={sorting}
              onSortingChange={setSorting}
              renderMobileCard={(p) => {
                const summary = stockSummaries[p.id];
                const inStock = Number(summary?.inStock ?? 0);
                const minStock = Number(p.minimumStock ?? 0);
                const isService = p.itemType === "SERVICE";
                const stockTone = isService
                  ? "neutral"
                  : inStock <= 0
                    ? "danger"
                    : minStock > 0 && inStock < minStock
                      ? "warning"
                      : "success";
                return (
                  <Link href={`/parts/${p.id}`} className="block space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono text-[12px] font-semibold text-[var(--brand-primary)]">
                          {p.ipn}
                        </span>
                        <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                          {p.name}
                        </div>
                      </div>
                      <StatusBadge
                        label={
                          isService
                            ? p.serviceDurationMins
                              ? `${p.serviceDurationMins} min`
                              : "Service"
                            : `${inStock.toLocaleString()} ${p.unit}`
                        }
                        tone={stockTone}
                        showDot={false}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
                      <span className="truncate">{p.categoryPathString ?? "Uncategorized"}</span>
                      <div className="flex items-center gap-1">
                        {p.purchaseable && <StatusBadge label="Buy" tone="success" showDot={false} />}
                        {p.salable && <StatusBadge label="Sell" tone="primary" showDot={false} />}
                        {p.trackable && <StatusBadge label="Serial" tone="violet" showDot={false} />}
                      </div>
                    </div>
                  </Link>
                );
              }}
            />
          )}
        </div>
      </div>

      {/* Floating Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedCount}
        onClear={() => {
          setSelectedParts([]);
          setSelectionResetKey((k) => k + 1);
        }}
      >
        <a
          href="/api/v1/parts/export?format=csv"
          className="rounded-full bg-background/15 px-3 py-1 text-[12px] font-medium text-background hover:bg-background/25"
        >
          Export CSV
        </a>
        <a
          href="/api/v1/parts/export?format=xlsx"
          className="rounded-full bg-background/15 px-3 py-1 text-[12px] font-medium text-background hover:bg-background/25"
        >
          Export XLSX
        </a>
      </BulkActionBar>

      {/* Dialog: Create Item */}
      <FormModal
        open={showCreatePart}
        onOpenChange={setShowCreatePart}
        title="Add New Item"
        error={partFormError}
        busy={submittingPart}
        submitDisabled={ipnCheck.isTaken}
        submitLabel={submittingPart ? "Saving…" : "Save Item"}
        onSubmit={handleCreatePart}
      >
        <div
          role="group"
          aria-label="Item type"
          className="inline-flex w-full rounded-[8px] border border-border bg-muted/60 p-0.5 text-xs"
        >
          {(
            [
              ["GOODS", "Goods"],
              ["SERVICE", "Service"],
            ] as const
          ).map(([type, label]) => (
            <button
              key={type}
              type="button"
              aria-pressed={partForm.itemType === type}
              className={`flex-1 rounded-[6px] px-3 py-1.5 font-medium transition-colors ${
                partForm.itemType === type
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => {
                setPartForm({ ...partForm, itemType: type });
                setPartFieldErrors({});
                setPartFormError(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField
            label="SKU / Item Code"
            required
            reserveFeedbackSpace
            error={partFieldErrors.ipn || ipnCheck.conflictMessage || undefined}
            hint={!partFieldErrors.ipn ? ipnCheck.hintText : undefined}
          >
            <Input
              type="text"
              maxLength={100}
              required
              value={partForm.ipn}
              onChange={(e) => {
                setPartForm({ ...partForm, ipn: e.target.value.toUpperCase() });
                setPartFieldErrors((p) => ({ ...p, ipn: "" }));
              }}
              placeholder="EL-001"
              className="font-mono uppercase"
            />
          </FormField>
          <FormField label="Category" error={partFieldErrors.categoryId}>
            <Combobox
              value={partForm.categoryId}
              onValueChange={(val) => setPartForm({ ...partForm, categoryId: val })}
              placeholder="Uncategorized"
              searchPlaceholder="Search categories…"
              options={[
                { value: "", label: "Uncategorized" },
                ...categories
                  .filter((c) => !c.structural)
                  .map((c) => ({ value: c.id, label: c.pathString })),
              ]}
            />
          </FormField>
        </div>

        <FormField label="Item Name" required error={partFieldErrors.name}>
          <Input
            type="text"
            maxLength={200}
            required
            value={partForm.name}
            onChange={(e) => {
              setPartForm({ ...partForm, name: e.target.value });
              setPartFieldErrors((p) => ({ ...p, name: "" }));
            }}
            placeholder={isServiceForm ? "e.g. Haircut" : "e.g. Wireless Barcode Scanner"}
          />
        </FormField>

        {isServiceForm ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField
            label="Duration (min)"
            required
            error={partFieldErrors.durationMins || partFieldErrors.serviceDurationMins}
          >
            <Input
              type="number"
              min="5"
              max="1440"
              value={partForm.durationMins}
              onChange={(e) => setPartForm({ ...partForm, durationMins: e.target.value })}
              className="font-mono"
            />
          </FormField>
          <FormField
            label="Buffer After (min)"
            error={partFieldErrors.bufferMins || partFieldErrors.serviceBufferMins}
          >
            <Input
              type="number"
              min="0"
              max="240"
              value={partForm.bufferMins}
              onChange={(e) => setPartForm({ ...partForm, bufferMins: e.target.value })}
              className="font-mono"
            />
          </FormField>
          <FormField
            label={`Selling Price (${me?.baseCurrency ?? "LKR"})`}
            error={partFieldErrors.sellingPrice}
          >
            <Input
              type="number"
              step="0.01"
              min="0"
              value={partForm.sellingPrice}
              onChange={(e) => setPartForm({ ...partForm, sellingPrice: e.target.value })}
              className="font-mono"
            />
          </FormField>
        </div>
        ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Unit of Measure" error={partFieldErrors.unit}>
            <Input
              type="text"
              maxLength={32}
              value={partForm.unit}
              onChange={(e) => {
                setPartForm({ ...partForm, unit: e.target.value });
                setPartFieldErrors((p) => ({ ...p, unit: "" }));
              }}
              placeholder="pcs, box, kg, L"
              className="font-mono"
            />
          </FormField>
          <FormField label="Low Stock Alert Threshold" error={partFieldErrors.minimumStock}>
            <Input
              type="number"
              step={partForm.trackable ? "1" : "any"}
              min="0"
              value={partForm.minimumStock}
              onChange={(e) => {
                setPartForm({ ...partForm, minimumStock: e.target.value });
                setPartFieldErrors((p) => ({ ...p, minimumStock: "" }));
              }}
              placeholder="0"
              className="font-mono"
            />
          </FormField>
        </div>
        )}

        <FormField label="Description (Optional)" error={partFieldErrors.description}>
          <Input
            type="text"
            maxLength={2000}
            value={partForm.description}
            onChange={(e) => setPartForm({ ...partForm, description: e.target.value })}
            placeholder="Short notes or product details"
          />
        </FormField>

        <div>
          <div className="mb-1.5 text-[12px] font-medium text-foreground">
            Item Options
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {!isServiceForm && (
            <label className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-border px-3 py-2 text-[12px]">
              <Checkbox
                checked={partForm.purchaseable}
                onCheckedChange={(v) =>
                  setPartForm({ ...partForm, purchaseable: Boolean(v) })
                }
              />
              <span>We buy this</span>
            </label>
            )}
            <label className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-border px-3 py-2 text-[12px]">
              <Checkbox
                checked={partForm.salable}
                onCheckedChange={(v) =>
                  setPartForm({ ...partForm, salable: Boolean(v) })
                }
              />
              <span>We sell this</span>
            </label>
            {!isServiceForm && (
            <label className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-border px-3 py-2 text-[12px]">
              <Checkbox
                checked={partForm.trackable}
                onCheckedChange={(v) =>
                  setPartForm({ ...partForm, trackable: Boolean(v) })
                }
              />
              <span>Track serial numbers</span>
            </label>
            )}
          </div>
        </div>
      </FormModal>

      {/* Dialog: Create / Edit / Move Category */}
      <FormModal
        open={Boolean(showCategoryModal)}
        onOpenChange={(open) => !open && setShowCategoryModal(null)}
        title={
          showCategoryModal?.mode === "create"
            ? "New Category"
            : showCategoryModal?.mode === "edit"
              ? `Rename Category · ${showCategoryModal?.category?.name}`
              : `Move Category · ${showCategoryModal?.category?.name}`
        }
        maxWidthClass="sm:max-w-md"
        error={catFormError}
        busy={submittingCat}
        submitLabel={submittingCat ? "Saving…" : "Save"}
        onSubmit={handleSaveCategory}
      >
        {showCategoryModal?.mode !== "move" && (
          <>
            <FormField label="Category Name" required error={catFieldErrors.name}>
              <Input
                type="text"
                maxLength={150}
                required
                value={catName}
                onChange={(e) => {
                  setCatName(e.target.value);
                  setCatFieldErrors((p) => ({ ...p, name: "" }));
                }}
                placeholder="e.g. Beverages, Electronics, Packaging"
              />
            </FormField>
            <FormField label="Description (Optional)" error={catFieldErrors.description}>
              <Input
                type="text"
                maxLength={500}
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Optional notes about this category"
              />
            </FormField>
          </>
        )}

        {(showCategoryModal?.mode === "create" || showCategoryModal?.mode === "move") && (
          <FormField label="Parent Category" error={catFieldErrors.parentId}>
            <Combobox
              value={catParentId}
              onValueChange={(val) => {
                setCatParentId(val);
                setCatFieldErrors((p) => ({ ...p, parentId: "" }));
              }}
              placeholder="(Top-level category)"
              searchPlaceholder="Search parent categories…"
              options={[
                { value: "", label: "(Top-level category)" },
                ...categories
                  .filter((c) => {
                    const target = showCategoryModal?.category;
                    if (!target) return true;
                    if (c.id === target.id) return false;
                    if (target.path && c.path?.startsWith(`${target.path}.`)) return false;
                    return true;
                  })
                  .map((c) => ({ value: c.id, label: c.pathString })),
              ]}
            />
          </FormField>
        )}
      </FormModal>

      {/* Confirm Delete Category */}
      <ConfirmDialog
        open={Boolean(deleteCategoryTarget)}
        onOpenChange={(open) => !open && setDeleteCategoryTarget(null)}
        title="Delete category?"
        description={
          <>
            Are you sure you want to delete{" "}
            <strong className="text-foreground">{deleteCategoryTarget?.name}</strong>? Child
            categories and items will be reparented.
          </>
        }
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteCategoryTarget) {
            void handleDeleteCategory(deleteCategoryTarget);
            setDeleteCategoryTarget(null);
          }
        }}
      />
    </div>
  );
}

export default function PartsCatalogPage() {
  return (
    <React.Suspense
      fallback={<div className="p-8 text-sm text-muted-foreground">Loading catalog...</div>}
    >
      <PartsCatalogPageContent />
    </React.Suspense>
  );
}
