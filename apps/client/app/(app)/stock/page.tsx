"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table";
import {
  apiFetch,
  LocationView,
  PageResponse,
  ScanResolutionResult,
  StockItemTestResultView,
  StockItemView,
  StockTrackingView,
} from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  AsyncCombobox,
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
  FormField,
  FormModal,
  formatMoney,
  getApiFieldErrors,
  ImportWizard,
  Input,
  Label,
  nonNegativeDecimalSchema,
  optionalNonNegativeDecimalSchema,
  optionalTrimmed,
  positiveQtySchema,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  StatusBadge,
  TruncatedText,
  Textarea,
  TreeExplorerPane,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { RecordLink, useRecordHref } from "@/components/record-link";
import { idFilter, oneOf, replaceUrlParams, useLatestRequest, useListUrlState } from "@/lib/use-list-url-state";
import { FeatureGate, useEntitlements } from "@/lib/entitlements";
import { useEditMode } from "@/lib/edit-mode";
import { EditModeHint } from "@/components/edit-mode-hint";
import { ListToolbar, ListToolbarMenuItem } from "@/components/list-toolbar";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { fetchPartOptions, resolvePartOption } from "@/lib/async-pickers";
import { StockSummaryPopover } from "@/components/stock-summary-popover";
import { StockSourceField } from "@/components/stock-source-field";
import { AddedUnitCostField } from "@/components/added-unit-cost-field";
import { LastPurchaseCostHint } from "@/components/last-purchase-cost-hint";
import { MissingCostsNotice } from "@/components/missing-costs-notice";
import { StockCostDialog, type StockCostChange } from "@/components/stock-cost-dialog";
import { canEnterAddedUnitCost, mergedUnitCost } from "@/lib/stock-cost";
import {
  Boxes,
  CheckCircle2,
  Coins,
  FileSpreadsheet,
  GitFork,
  GitMerge,
  Hash,
  History,
  MapPin,
  MoreHorizontal,
  MoreVertical,
  Plus,
  QrCode,
  RefreshCw,
  TrendingDown,
} from "lucide-react";

type OperationModal =
  | null
  | { type: "transfer"; item: StockItemView }
  | { type: "adjust"; item: StockItemView; mode: "add" | "remove" | "count" }
  | { type: "split"; item: StockItemView }
  | { type: "serialize"; item: StockItemView }
  | { type: "status"; item: StockItemView }
  | { type: "inspect"; item: StockItemView };

function StockAndLocationsPageContent() {
  const router = useRouter();
  const recordHref = useRecordHref();
  const searchParams = useSearchParams();
  // Links from an item open the Add Stock dialog once. The effect below removes these parameters.
  const [initialAddStock] = useState(() => searchParams.get("addStock") === "true");
  const [initialPartId] = useState(() => searchParams.get("partId") ?? "");
  useEffect(() => {
    if (initialAddStock) replaceUrlParams({ addStock: null, partId: null });
  }, [initialAddStock]);
  const { me, hasPermission, hasFeature, refetch } = useEntitlements();
  const { editMode } = useEditMode();
  const canEditCost = hasPermission("STOCK:COST");
  const canViewCost = canEditCost || hasPermission("FINANCE:VIEW");

  const [locations, setLocations] = useState<LocationView[]>([]);
  const [stockPage, setStockPage] = useState<PageResponse<StockItemView> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchParts = useMemo(
    () => fetchPartOptions({ itemType: "GOODS", baseCurrency: me?.baseCurrency }),
    [me?.baseCurrency]
  );

  // Filters
  const [costChange, setCostChange] = useState<StockCostChange | null>(null);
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
    path: "/stock",
    sortable: ["partIpn", "locationPathString", "status", "quantity"],
    filters: {
      locationId: idFilter,
      sublocations: oneOf(["yes", "no"], "yes"),
      status: oneOf(["OK", "ATTENTION", "QUARANTINED", "IN_TRANSIT", "DAMAGED", "RETURNED", "REJECTED", "LOST", "DESTROYED"]),
      cost: oneOf(["missing"]),
    },
    ready: !loading && stockPage !== null,
  });
  const selectedLocationId = filters.locationId || null;
  const includeSublocations = filters.sublocations === "yes";
  const statusFilter = filters.status;
  const costMissingOnly = filters.cost === "missing";
  const startRequest = useLatestRequest();
  const [selectedItems, setSelectedItems] = useState<StockItemView[]>([]);
  const [selectionResetKey, setSelectionResetKey] = useState(0);
  const [showImporter, setShowImporter] = useState(false);

  // Reconciliation status
  const [reconciling, setReconciling] = useState(false);
  const [reconcileBanner, setReconcileBanner] = useState<string | null>(null);

  // Create Stock Modal
  const [showCreateStock, setShowCreateStock] = useState(initialAddStock);
  const [createStockForm, setCreateStockForm] = useState({
    partId: initialPartId,
    locationId: "",
    quantity: "",
    purchasePrice: "",
    serialNumber: "",
    batchCode: "",
    status: "",
    customBarcode: "",
    notes: "",
  });
  const [createStockError, setCreateStockError] = useState<string | null>(null);
  const [createStockFieldErrors, setCreateStockFieldErrors] = useState<Record<string, string>>({});
  const [creatingStock, setCreatingStock] = useState(false);

  // Location Modal
  const [showLocationModal, setShowLocationModal] = useState<
    null | { mode: "create" | "edit" | "move"; location?: LocationView }
  >(null);
  const [deleteLocationTarget, setDeleteLocationTarget] = useState<LocationView | null>(null);
  const [confirmMergeOpen, setConfirmMergeOpen] = useState(false);
  const [locName, setLocName] = useState("");
  const [locDesc, setLocDesc] = useState("");
  const [locParentId, setLocParentId] = useState("");
  const [locType, setLocType] = useState("BIN");
  const [locStructural, setLocStructural] = useState(false);
  const [locExternal, setLocExternal] = useState(false);
  const [locBarcode, setLocBarcode] = useState("");
  const [locError, setLocError] = useState<string | null>(null);
  const [locFieldErrors, setLocFieldErrors] = useState<Record<string, string>>({});
  const [savingLocation, setSavingLocation] = useState(false);

  // Atomic Operation Modal
  const [opModal, setOpModal] = useState<OperationModal>(null);
  const [opQty, setOpQty] = useState("");
  const [opStatus, setOpStatus] = useState("OK");
  const [opTargetLocId, setOpTargetLocId] = useState("");
  const [opSerialsText, setOpSerialsText] = useState("");
  const [opNotes, setOpNotes] = useState("");
  const [opUnitCost, setOpUnitCost] = useState("");
  const [suppliedByOwner, setSuppliedByOwner] = useState(false);
  const [opError, setOpError] = useState<string | null>(null);
  const [runningOp, setRunningOp] = useState(false);

  // Inspect Sheet (Tracking History & Test Results)
  const [trackingList, setTrackingList] = useState<StockTrackingView[]>([]);
  const [trackingPage, setTrackingPage] = useState(0);
  const [trackingHasMore, setTrackingHasMore] = useState(false);
  const [trackingTotal, setTrackingTotal] = useState(0);
  const [loadingMoreTracking, setLoadingMoreTracking] = useState(false);
  const [testResults, setTestResults] = useState<StockItemTestResultView[]>([]);
  const [newTestName, setNewTestName] = useState("");
  const [newTestPassed, setNewTestPassed] = useState(true);
  const [newTestValue, setNewTestValue] = useState("");
  const [recordingTest, setRecordingTest] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);

  // Barcode Scanner Modal
  const [showScanner, setShowScanner] = useState(false);
  const [scanInput, setScanInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResolutionResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const loadMetadata = useCallback(async () => {
    try {
      const locs = await apiFetch<LocationView[]>("/api/v1/stock-locations");
      setLocations(locs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load warehouse locations");
    }
  }, []);

  const loadStock = useCallback(async () => {
    const isCurrent = startRequest();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(pageIndex));
      params.set("size", String(pageSize));
      params.set("inWarehouseOnly", "true");
      if (selectedLocationId) {
        params.set("locationId", selectedLocationId);
        params.set("includeSublocations", String(includeSublocations));
      }
      if (statusFilter) params.set("status", statusFilter);
      if (costMissingOnly) params.set("costMissing", "true");
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (sorting.length > 0) {
        params.set("sort", `${sorting[0].id},${sorting[0].desc ? "desc" : "asc"}`);
      }

      const res = await apiFetch<PageResponse<StockItemView>>(
        `/api/v1/stock-items?${params.toString()}`
      );
      if (!isCurrent() || clampPage(res.totalElements)) return;
      setStockPage(res);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "Failed to load stock items");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [pageIndex, pageSize, sorting, selectedLocationId, includeSublocations, statusFilter, costMissingOnly, searchQuery, clampPage, startRequest]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    loadStock();
  }, [loadStock]);

  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === selectedLocationId) ?? null,
    [locations, selectedLocationId]
  );

  async function openInspectModal(item: StockItemView) {
    setOpModal({ type: "inspect", item });
    setTrackingPage(0);
    try {
      const trk = await apiFetch<PageResponse<StockTrackingView>>(
        `/api/v1/stock-items/${item.id}/tracking?page=0&size=20`
      );
      setTrackingList(trk.content);
      setTrackingHasMore(trk.number + 1 < trk.totalPages);
      setTrackingTotal(trk.totalElements);
      if (hasFeature("QUALITY_TESTS")) {
        const tests = await apiFetch<PageResponse<StockItemTestResultView>>(
          `/api/v1/stock-items/${item.id}/test-results?page=0&size=20`
        );
        setTestResults(tests.content);
      }
    } catch {
      setTrackingList([]);
      setTrackingHasMore(false);
      setTrackingTotal(0);
      setTestResults([]);
    }
  }

  async function loadMoreTracking() {
    if (!opModal || opModal.type !== "inspect" || loadingMoreTracking || !trackingHasMore) return;
    setLoadingMoreTracking(true);
    try {
      const nextPage = trackingPage + 1;
      const trk = await apiFetch<PageResponse<StockTrackingView>>(
        `/api/v1/stock-items/${opModal.item.id}/tracking?page=${nextPage}&size=20`
      );
      setTrackingList((prev) => [...prev, ...trk.content]);
      setTrackingPage(nextPage);
      setTrackingHasMore(trk.number + 1 < trk.totalPages);
    } catch {
      // ignore
    } finally {
      setLoadingMoreTracking(false);
    }
  }

  async function handleCreateStock(e: React.FormEvent) {
    e.preventDefault();
    const hasSerial = createStockForm.serialNumber.trim() !== "";
    const schema = z
      .object({
        partId: z.string().min(1, "Part is required"),
        locationId: z.string().transform((v) => v || null),
        quantity: positiveQtySchema("Quantity", { integer: hasSerial }),
        purchasePrice: optionalNonNegativeDecimalSchema("Unit cost"),
        serialNumber: optionalTrimmed(100),
        batchCode: optionalTrimmed(100),
        status: z.string().transform((v) => v || "OK"),
        customBarcode: optionalTrimmed(128),
        notes: optionalTrimmed(500),
      })
      .refine((d) => !d.serialNumber || d.quantity === 1, {
        path: ["quantity"],
        message: "Serialized stock items must have a quantity of 1",
      });
    const parsed = validateWithZod(schema, createStockForm);
    if (!parsed.ok) {
      setCreateStockFieldErrors(parsed.fieldErrors);
      setCreateStockError(parsed.firstError);
      return;
    }

    setCreateStockError(null);
    setCreateStockFieldErrors({});
    setCreatingStock(true);
    try {
      await apiFetch<StockItemView>("/api/v1/stock-items", {
        method: "POST",
        body: JSON.stringify({ ...parsed.data, ...(suppliedByOwner ? { suppliedByOwner } : {}) }),
      });
      setShowCreateStock(false);
      toast.success("Stock item created");
      await Promise.all([loadStock(), loadMetadata()]);
    } catch (err) {
      setCreateStockFieldErrors(getApiFieldErrors(err));
      setCreateStockError(err instanceof Error ? err.message : "Failed to create stock");
      toastApiError(err, "Failed to create stock");
    } finally {
      setCreatingStock(false);
    }
  }

  async function handleSaveLocation(e: React.FormEvent) {
    e.preventDefault();
    if (!showLocationModal) return;
    const mode = showLocationModal.mode;

    if (mode !== "move") {
      const schema = z.object({
        name: trimmedRequired("Location Name", 150),
        description: optionalTrimmed(500),
        customBarcode: optionalTrimmed(128),
      });
      const parsed = validateWithZod(schema, {
        name: locName,
        description: locDesc,
        customBarcode: locBarcode,
      });
      if (!parsed.ok) {
        setLocFieldErrors(parsed.fieldErrors);
        setLocError(parsed.firstError);
        return;
      }
    }

    setLocError(null);
    setLocFieldErrors({});
    setSavingLocation(true);
    try {
      const trimmedName = locName.trim();
      const trimmedDesc = locDesc.trim() || null;
      const trimmedBarcode = locBarcode.trim() || null;
      if (mode === "create") {
        await apiFetch<LocationView>("/api/v1/stock-locations", {
          method: "POST",
          body: JSON.stringify({
            name: trimmedName,
            description: trimmedDesc,
            parentId: locParentId || null,
            locationType: locType,
            structural: locStructural,
            externalLocation: locExternal,
            customBarcode: trimmedBarcode,
          }),
        });
      } else if (mode === "edit" && showLocationModal.location) {
        await apiFetch<LocationView>(`/api/v1/stock-locations/${showLocationModal.location.id}`, {
          method: "PUT",
          body: JSON.stringify({
            name: trimmedName,
            description: trimmedDesc,
            locationType: locType,
            structural: locStructural,
            externalLocation: locExternal,
            customBarcode: trimmedBarcode,
          }),
        });
      } else if (mode === "move" && showLocationModal.location) {
        await apiFetch<LocationView>(
          `/api/v1/stock-locations/${showLocationModal.location.id}/move`,
          {
            method: "POST",
            body: JSON.stringify({ newParentId: locParentId || null }),
          }
        );
      }
      setShowLocationModal(null);
      toast.success(
        mode === "create"
          ? "Location created"
          : mode === "edit"
            ? "Location updated"
            : "Location moved",
        { description: mode === "move" ? showLocationModal.location?.name : trimmedName }
      );
      await Promise.all([loadMetadata(), loadStock()]);
      refetch();
    } catch (err) {
      setLocFieldErrors(getApiFieldErrors(err));
      setLocError(err instanceof Error ? err.message : "Location save failed");
      toastApiError(err, "Location save failed");
    } finally {
      setSavingLocation(false);
    }
  }

  async function handleDeleteLocation(loc: LocationView) {
    try {
      await apiFetch<void>(`/api/v1/stock-locations/${loc.id}?mode=REPARENT`, {
        method: "DELETE",
      });
      if (selectedLocationId === loc.id) setFilters({ locationId: "" });
      toast.success("Location deleted", { description: loc.name });
      await Promise.all([loadMetadata(), loadStock()]);
      refetch();
    } catch (err) {
      toastApiError(err, "Failed to delete location");
    }
  }

  async function handleRunStockOperation(e: React.FormEvent) {
    e.preventDefault();
    if (!opModal || opModal.type === "inspect") return;
    const modal = opModal;
    const itemQty = Number(modal.item.quantity);
    const isSerialized = Boolean(modal.item.serialNumber);
    const notes = opNotes.trim() || null;

    if (modal.type === "transfer") {
      if (!opTargetLocId) {
        setOpError("Select a destination location.");
        return;
      }
      if (opTargetLocId === modal.item.locationId) {
        setOpError("Destination location must differ from current location.");
        return;
      }
      const q = validateWithZod(
        positiveQtySchema("Quantity", { max: itemQty, integer: isSerialized }),
        opQty
      );
      if (!q.ok) {
        setOpError(q.firstError);
        return;
      }
    } else if (modal.type === "adjust") {
      const schema =
        modal.mode === "count"
          ? nonNegativeDecimalSchema("Quantity", {
              max: isSerialized ? 1 : undefined,
              integer: isSerialized,
            })
          : positiveQtySchema("Quantity", {
              max: modal.mode === "remove" ? itemQty : undefined,
              integer: isSerialized,
            });
      const q = validateWithZod(schema, opQty);
      if (!q.ok) {
        setOpError(q.firstError);
        return;
      }
    } else if (modal.type === "split") {
      const q = validateWithZod(positiveQtySchema("Split Quantity"), opQty);
      if (!q.ok) {
        setOpError(q.firstError);
        return;
      }
      if (q.data >= itemQty) {
        setOpError(`Split quantity must be strictly less than ${itemQty}.`);
        return;
      }
    } else if (modal.type === "serialize") {
      const serials = opSerialsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (serials.length === 0) {
        setOpError("Enter at least one serial number.");
        return;
      }
      if (new Set(serials).size !== serials.length) {
        setOpError("Duplicate serial numbers are not allowed.");
        return;
      }
      if (serials.some((s) => s.length > 100)) {
        setOpError("Each serial number must be at most 100 characters.");
        return;
      }
      if (serials.length > Math.floor(itemQty)) {
        setOpError(`Cannot serialize ${serials.length} units from a batch of ${itemQty}.`);
        return;
      }
    }

    let addedUnitCost: number | null = null;
    if (modal.type === "adjust" && canEditCost && canEnterAddedUnitCost(modal.item, modal.mode, opQty)) {
      const cost = validateWithZod(optionalNonNegativeDecimalSchema("Unit cost"), opUnitCost);
      if (!cost.ok) {
        setOpError(cost.firstError);
        return;
      }
      addedUnitCost = cost.data;
    }

    setOpError(null);
    setRunningOp(true);
    try {
      if (modal.type === "transfer") {
        await apiFetch(`/api/v1/stock-items/${modal.item.id}/transfer`, {
          method: "POST",
          body: JSON.stringify({
            targetLocationId: opTargetLocId,
            quantity: Number(opQty),
            notes,
          }),
        });
      } else if (modal.type === "adjust") {
        await apiFetch(`/api/v1/stock-items/${modal.item.id}/${modal.mode}`, {
          method: "POST",
          body: JSON.stringify({
            quantity: Number(opQty),
            unitCost: addedUnitCost,
            ...(modal.mode === "add" && suppliedByOwner ? { suppliedByOwner } : {}),
            notes,
          }),
        });
      } else if (modal.type === "split") {
        await apiFetch(`/api/v1/stock-items/${modal.item.id}/split`, {
          method: "POST",
          body: JSON.stringify({
            splitQuantity: Number(opQty),
            targetLocationId: opTargetLocId || null,
            notes,
          }),
        });
      } else if (modal.type === "serialize") {
        const serials = opSerialsText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        await apiFetch(`/api/v1/stock-items/${modal.item.id}/serialize`, {
          method: "POST",
          body: JSON.stringify({
            serialNumbers: serials,
            targetLocationId: opTargetLocId || null,
            notes,
          }),
        });
      } else if (modal.type === "status") {
        await apiFetch(`/api/v1/stock-items/${modal.item.id}/status`, {
          method: "POST",
          body: JSON.stringify({
            status: opStatus,
            targetLocationId: opTargetLocId || null,
            notes,
          }),
        });
      }
      setOpModal(null);
      const opTitle =
        modal.type === "transfer"
          ? "Stock transferred"
          : modal.type === "split"
            ? "Batch split"
            : modal.type === "serialize"
              ? "Batch serialized"
              : modal.type === "status"
                ? `Status updated to ${opStatus}`
                : modal.mode === "count"
                  ? "Stock count updated"
                  : modal.mode === "add"
                    ? "Stock added"
                    : "Stock removed";
      toast.success(opTitle, { description: modal.item.partIpn });
      await Promise.all([loadStock(), loadMetadata()]);
    } catch (err) {
      setOpError(err instanceof Error ? err.message : "Stock operation failed");
      toastApiError(err, "Stock operation failed");
    } finally {
      setRunningOp(false);
    }
  }

  const selectedMergeCost = mergedUnitCost(selectedItems);

  async function handleMergeSelected() {
    if (selectedItems.length < 2) return;
    if (new Set(selectedItems.map((i) => i.partId)).size > 1) {
      toast.error("Cannot merge different parts", {
        description: "Select stock lots belonging to the same part.",
      });
      return;
    }
    if (selectedItems.some((i) => Boolean(i.serialNumber))) {
      toast.error("Cannot merge serialized stock items");
      return;
    }
    if (canViewCost && selectedMergeCost == null) {
      toast.error("Cannot merge lots with an unknown cost", {
        description: "Enter the missing cost first.",
      });
      return;
    }
    const count = selectedItems.length;
    try {
      await apiFetch("/api/v1/stock-items/merge", {
        method: "POST",
        body: JSON.stringify({
          stockItemIds: selectedItems.map((i) => i.id),
          targetLocationId: selectedItems[0].locationId,
          notes: "Bulk merged from stock table",
        }),
      });
      setSelectedItems([]);
      setSelectionResetKey((k) => k + 1);
      toast.success(`Merged ${count} stock batches`);
      await Promise.all([loadStock(), loadMetadata()]);
    } catch (err) {
      toastApiError(err, "Failed to merge selected batches");
    }
  }

  async function handleRecordTestResult(e: React.FormEvent) {
    e.preventDefault();
    if (!opModal || opModal.type !== "inspect") return;
    const schema = z.object({
      testName: trimmedRequired("Test Name", 150),
      value: optionalTrimmed(500),
    });
    const parsed = validateWithZod(schema, { testName: newTestName, value: newTestValue });
    if (!parsed.ok) {
      setTestError(parsed.firstError);
      return;
    }
    setTestError(null);
    setRecordingTest(true);
    try {
      await apiFetch(`/api/v1/stock-items/${opModal.item.id}/test-results`, {
        method: "POST",
        body: JSON.stringify({
          testName: parsed.data.testName,
          passed: newTestPassed,
          value: parsed.data.value,
        }),
      });
      toast.success("Inspection result recorded", {
        description: `${parsed.data.testName}: ${newTestPassed ? "PASS" : "FAIL"}`,
      });
      setNewTestName("");
      setNewTestValue("");
      await openInspectModal(opModal.item);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : "Failed to record test result");
      toastApiError(err, "Failed to record test result");
    } finally {
      setRecordingTest(false);
    }
  }

  async function handleScanResolve(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = scanInput.trim();
    if (!trimmed) {
      setScanError("Enter or scan a barcode value.");
      return;
    }
    setScanError(null);
    setScanResult(null);
    setScanning(true);
    try {
      const res = await apiFetch<ScanResolutionResult>("/api/v1/barcode/scan", {
        method: "POST",
        body: JSON.stringify({ barcode: trimmed }),
      });
      setScanResult(res);
      toast.success("Barcode matched", { description: res.title });
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Barcode not recognized");
      toastApiError(err, "Barcode not recognized");
    } finally {
      setScanning(false);
    }
  }

  async function handleReconcile() {
    setReconciling(true);
    setReconcileBanner(null);
    try {
      const res = await apiFetch<{
        partsChecked: number;
        driftsFoundAndCorrected: number;
      }>("/api/v1/stock/reconcile", { method: "POST" });
      const summary = `${res.driftsFoundAndCorrected} counter drifts corrected`;
      setReconcileBanner(`Reconciled ${res.partsChecked} parts · ${summary}`);
      if (res.driftsFoundAndCorrected > 0) {
        toast.warning(`Reconciled ${res.partsChecked} parts`, { description: summary });
      } else {
        toast.success(`Reconciled ${res.partsChecked} parts`, { description: "No drifts found" });
      }
    } catch (err) {
      toastApiError(err, "Reconciliation failed");
    } finally {
      setReconciling(false);
    }
  }

  const columns = useMemo<ColumnDef<StockItemView, unknown>[]>(
    () => [
      {
        accessorKey: "partIpn",
        header: "Part",
        cell: ({ row }) => (
          <div>
            <RecordLink
              href={`/parts/${row.original.partId}`}
              className="font-mono text-[13px] font-medium text-[var(--brand-primary)] hover:underline"
            >
              {row.original.partIpn}
            </RecordLink>
            <TruncatedText
              text={row.original.partName}
              label="Item Name"
              maxWidthClass="max-w-[220px]"
              className="text-[12px] text-[var(--text-secondary)]"
            />
          </div>
        ),
      },
      {
        accessorKey: "locationPathString",
        header: "Warehouse Location",
        cell: ({ row }) =>
          row.original.locationPathString ? (
            <span className="inline-flex max-w-[240px] items-center gap-1 rounded-[6px] bg-[var(--bg-muted)] px-2 py-0.5 text-[12px] text-[var(--text-primary)]">
              <MapPin className="h-3 w-3 shrink-0 text-[var(--brand-primary)]" />
              <TruncatedText
                text={row.original.locationPathString}
                label="Warehouse Location"
                maxWidthClass="max-w-[200px]"
              />
            </span>
          ) : (
            <span className="text-[12px] text-[var(--text-muted)]">Unassigned</span>
          ),
      },
      {
        id: "batchSerial",
        header: "Serial / Batch",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[12px]">
              {item.serialNumber && (
                <span className="rounded border border-[var(--border-violet)] bg-[var(--status-violet-bg)] px-2 py-0.5 text-[var(--status-violet-fg)]">
                  SN: {item.serialNumber}
                </span>
              )}
              {item.batchCode && (
                <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[var(--text-secondary)]">
                  Batch: {item.batchCode}
                </span>
              )}
              {!item.serialNumber && !item.batchCode && (
                <span className="text-[var(--text-muted)]">—</span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "quantity",
        meta: { align: "right" },
        header: () => <div className="text-right">Quantity</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
            {Number(row.original.quantity).toLocaleString()} {row.original.partUnit}
          </div>
        ),
      },
      ...(canViewCost
        ? [
            {
              id: "unitCost",
              meta: { align: "right" as const },
              header: () => <div className="text-right">Unit Cost</div>,
              cell: ({ row }: { row: { original: StockItemView } }) => (
                <div className="text-right font-mono text-[13px] tabular-nums text-[var(--text-primary)]">
                  {row.original.purchasePrice != null ? (
                    formatMoney(row.original.purchasePrice)
                  ) : (
                    <span className="font-sans text-[12px] text-[var(--status-warning-fg)]">Unknown</span>
                  )}
                </div>
              ),
            },
          ]
        : []),
      {
        id: "actions",
        header: () => <div className="text-right">Stock Operations</div>,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
              <button
                type="button"
                onClick={() => {
                  setOpTargetLocId(item.locationId ?? "");
                  setOpQty(String(item.quantity));
                  setOpNotes("");
                  setOpError(null);
                  setOpModal({ type: "transfer", item });
                }}
                title="Transfer (full or partial auto-split)"
                className="inline-flex h-7 items-center rounded border border-[var(--border-subtle)] bg-card px-2 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]"
              >
                Transfer
              </button>
              {!item.serialNumber && (
                <button
                  type="button"
                  onClick={() => {
                    setOpQty(String(item.quantity));
                    setOpNotes("");
                    setOpError(null);
                    setOpUnitCost("");
                    setSuppliedByOwner(false);
                    setOpModal({ type: "adjust", item, mode: "count" });
                  }}
                  className="inline-flex h-7 items-center rounded border border-[var(--border-subtle)] bg-card px-2 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]"
                >
                  Count / +/-
                </button>
              )}
              <button
                type="button"
                onClick={() => openInspectModal(item)}
                className="inline-flex h-7 items-center gap-1 rounded border border-[var(--border-brand)] bg-[var(--brand-tint)] px-2 text-[11px] font-medium text-[var(--brand-primary)]"
              >
                <History className="h-3 w-3" />
                <span>History</span>
              </button>
              {(!item.serialNumber || hasPermission("STOCK:UPDATE") || canEditCost) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="More stock operations"
                      title="More actions"
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--border-subtle)] bg-card text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)]"
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    {hasPermission("STOCK:UPDATE") && (
                      <DropdownMenuItem
                        onSelect={() => {
                          setOpStatus(item.status || "OK");
                          setOpTargetLocId(item.locationId ?? "");
                          setOpNotes("");
                          setOpError(null);
                          setOpModal({ type: "status", item });
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Change Status</span>
                      </DropdownMenuItem>
                    )}
                    {!item.serialNumber && (
                      <DropdownMenuItem
                        onSelect={() => {
                          setOpQty("1");
                          setOpTargetLocId(item.locationId ?? "");
                          setOpNotes("");
                          setOpError(null);
                          setOpModal({ type: "split", item });
                        }}
                      >
                        <GitFork className="h-3.5 w-3.5" />
                        <span>Split Lot</span>
                      </DropdownMenuItem>
                    )}
                    {!item.serialNumber && item.partTrackable && hasFeature("SERIAL_TRACKING") && (
                      <DropdownMenuItem
                        onSelect={() => {
                          setOpSerialsText("");
                          setOpTargetLocId(item.locationId ?? "");
                          setOpNotes("");
                          setOpError(null);
                          setOpModal({ type: "serialize", item });
                        }}
                      >
                        <Hash className="h-3.5 w-3.5 text-[var(--status-violet-fg)]" />
                        <span>Serialize</span>
                      </DropdownMenuItem>
                    )}
                    {canEditCost && (
                      <DropdownMenuItem onSelect={() => setCostChange({ item, mode: "correct" })}>
                        <Coins className="h-3.5 w-3.5" />
                        <span>{item.purchasePrice == null ? "Enter Cost" : "Correct Cost"}</span>
                      </DropdownMenuItem>
                    )}
                    {canEditCost && item.purchasePrice != null && (
                      <DropdownMenuItem onSelect={() => setCostChange({ item, mode: "write-down" })}>
                        <TrendingDown className="h-3.5 w-3.5" />
                        <span>Write Down</span>
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          );
        },
      },
    ],
    [hasFeature, hasPermission, canEditCost, canViewCost]
  );

  const openCreateStockModal = useCallback(() => {
    setCreateStockError(null);
    setCreateStockForm({
      partId: "",
      locationId: "",
      quantity: "",
      purchasePrice: "",
      serialNumber: "",
      batchCode: "",
      status: "",
      customBarcode: "",
      notes: "",
    });
    setShowCreateStock(true);
  }, []);

  const locationTreeNodes = useMemo(
    () =>
      locations.map((loc) => ({
        id: loc.id,
        name: loc.name,
        pathString: loc.pathString,
        depth: loc.depth,
        count: loc.directItemCount,
        badge: loc.locationType,
        icon: (
          <MapPin
            className={`h-3.5 w-3.5 shrink-0 ${
              loc.structural ? "text-[var(--status-warning-fg)]" : "text-primary"
            }`}
          />
        ),
        raw: loc,
      })),
    [locations]
  );

  const stockMenuItems = useMemo<ListToolbarMenuItem[]>(() => {
    const items: ListToolbarMenuItem[] = [];
    if (hasFeature("IMPORT_EXPORT") && hasPermission("STOCK:CREATE")) {
      items.push({
        key: "import",
        label: showImporter ? "Hide Importer" : "Import Stock",
        icon: <FileSpreadsheet className="h-4 w-4 text-[var(--brand-primary)]" />,
        onClick: () => setShowImporter((v) => !v),
      });
    }
    if (hasFeature("BARCODES")) {
      items.push({
        key: "scan",
        label: "Scan Barcode",
        icon: <QrCode className="h-4 w-4 text-[var(--brand-primary)]" />,
        onClick: () => {
          setScanInput("");
          setScanResult(null);
          setScanError(null);
          setShowScanner(true);
        },
      });
    }
    items.push({
      key: "reconcile",
      label: reconciling ? "Reconciling…" : "Verify & Reconcile",
      icon: (
        <RefreshCw
          className={`h-4 w-4 text-[var(--status-success-fg)] ${reconciling ? "animate-spin" : ""}`}
        />
      ),
      onClick: handleReconcile,
      disabled: reconciling,
    });
    return items;
  }, [hasFeature, hasPermission, showImporter, reconciling]);

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:min-h-0 lg:gap-6">
      {reconcileBanner && (
        <Alert variant="success" className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4" />
            <span>{reconcileBanner}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setReconcileBanner(null)}
            className="underline"
          >
            Dismiss
          </Button>
        </Alert>
      )}

      {canEditCost && <MissingCostsNotice />}

      {showImporter && (
        <Dialog open={showImporter} onOpenChange={setShowImporter}>
          <DialogContent className="sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>Import Stock (CSV / XLSX)</DialogTitle>
            </DialogHeader>
            <ImportWizard
              targetType="STOCK"
              targetFields={[
                { key: "ipn", label: "Part IPN", required: true },
                { key: "quantity", label: "Quantity", required: true },
                { key: "location", label: "Location Name or Path", required: false },
                { key: "batchCode", label: "Batch / Lot Code", required: false },
                { key: "serialNumber", label: "Serial Number", required: false },
                ...(canEditCost
                  ? [{ key: "unitCost", label: "Unit Cost (blank = unknown)", required: false }]
                  : []),
              ]}
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Split-Pane Layout: Left Warehouse Location Tree + Right Stock Items Table */}
      <div className="grid grid-cols-1 gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-3 lg:h-full lg:min-h-0">
          <TreeExplorerPane
            title="Locations"
            subtitle="Warehouse / Room / Aisle / Bin"
            allLabel="All Locations"
            allIcon={<Boxes className="h-3.5 w-3.5" />}
            allCount={locations.length}
            nodes={locationTreeNodes}
            selectedId={selectedLocationId}
            onSelect={(id) => {
              setFilters({ locationId: id ?? "" });
            }}
            includeSubtree={includeSublocations}
            includeSubtreeLabel="Include sub-locations"
            onToggleIncludeSubtree={(checked) => {
              setFilters({ sublocations: checked ? "yes" : "no" });
            }}
            canCreate={hasPermission("STOCK:CREATE")}
            canEdit={editMode}
            editLabel="Edit"
            onCreate={() => {
              setLocName("");
              setLocDesc("");
              setLocParentId(selectedLocationId ?? "");
              setLocType("BIN");
              setLocStructural(false);
              setLocExternal(false);
              setLocBarcode("");
              setLocError(null);
              setShowLocationModal({ mode: "create" });
            }}
            onEdit={(node) => {
              setLocName(node.raw.name);
              setLocDesc(node.raw.description ?? "");
              setLocType(node.raw.locationType);
              setLocStructural(node.raw.structural);
              setLocExternal(node.raw.externalLocation);
              setLocBarcode(node.raw.customBarcode ?? "");
              setLocError(null);
              setShowLocationModal({ mode: "edit", location: node.raw });
            }}
            onMove={(node) => {
              setLocParentId(node.raw.parentId ?? "");
              setLocError(null);
              setShowLocationModal({ mode: "move", location: node.raw });
            }}
            onDelete={(node) => setDeleteLocationTarget(node.raw)}
            footerHint={<EditModeHint actionDescription="edit, move, or delete locations" />}
            mobileTriggerIcon={<MapPin className="h-4 w-4 shrink-0 text-primary" />}
            mobileRightActions={
              <>
                {hasFeature("BARCODES") && (
                  <Button
                    type="button"
                    onClick={() => {
                      setScanInput("");
                      setScanResult(null);
                      setScanError(null);
                      setShowScanner(true);
                    }}
                    className="h-10 shrink-0"
                  >
                    <QrCode className="h-4 w-4" />
                    <span>Scan</span>
                  </Button>
                )}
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
                  <DropdownMenuContent align="end" className="w-52">
                    {stockMenuItems
                      .filter((item) => item.key !== "scan")
                      .map((item) => (
                        <DropdownMenuItem
                          key={item.key}
                          disabled={item.disabled}
                          onSelect={() => item.onClick?.()}
                        >
                          {item.icon}
                          <span>{item.label}</span>
                        </DropdownMenuItem>
                      ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            }
          />
        </div>

        {/* Right Pane: Stock Filters + DataTable */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-9 lg:h-full lg:min-h-0">
          <ListToolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search batch, serial, or barcode…"
            filters={
              <div className="flex gap-2">
                <Select
                  value={statusFilter || "__all__"}
                  onValueChange={(val) => {
                    setFilters({ status: val === "__all__" ? "" : val });
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[160px]">
                    <SelectValue placeholder="All Statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All Statuses</SelectItem>
                    <SelectItem value="OK">OK</SelectItem>
                    <SelectItem value="ATTENTION">ATTENTION</SelectItem>
                    <SelectItem value="QUARANTINED">QUARANTINED</SelectItem>
                    <SelectItem value="IN_TRANSIT">IN_TRANSIT</SelectItem>
                    <SelectItem value="DAMAGED">DAMAGED</SelectItem>
                    <SelectItem value="RETURNED">RETURNED</SelectItem>
                    <SelectItem value="REJECTED">REJECTED</SelectItem>
                    <SelectItem value="LOST">LOST</SelectItem>
                    <SelectItem value="DESTROYED">DESTROYED</SelectItem>
                  </SelectContent>
                </Select>
                {canViewCost && (
                  <Select
                    value={costMissingOnly ? "missing" : "all"}
                    onValueChange={(val) => {
                      setFilters({ cost: val === "missing" ? "missing" : "" });
                    }}
                  >
                    <SelectTrigger className="w-full sm:w-[170px]" aria-label="Cost filter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Costs</SelectItem>
                      <SelectItem value="missing">Items Without a Cost</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            }
            menuItems={stockMenuItems}
            hideActionsOnMobile
            primaryAction={
              hasPermission("STOCK:CREATE")
                ? {
                    label: "New Stock Item",
                    onClick: openCreateStockModal,
                  }
                : undefined
            }
          />

          {error ? (
            <ErrorState message={error} onRetry={loadStock} />
          ) : (
            <DataTable
              showRowNumbers
              fillHeight
              columns={columns}
              data={stockPage?.content ?? []}
              isLoading={loading}
              emptyTitle="No stock items in this view"
              emptyDescription="Receive or create a stock batch to start tracking inventory quantities."
              emptyAction={
                hasPermission("STOCK:CREATE") ? (
                  <Button type="button" onClick={openCreateStockModal}>
                    <Plus className="h-4 w-4" />
                    <span>Create Stock Item</span>
                  </Button>
                ) : undefined
              }
              enableRowSelection
              onSelectedRowsChange={setSelectedItems}
              selectionResetKey={selectionResetKey}
              pageIndex={pageIndex}
              pageSize={pageSize}
              onPageSizeChange={setPageSize}
              totalCount={stockPage?.totalElements}
              onPageChange={setPageIndex}
              sorting={sorting}
              onSortingChange={setSorting}
              renderMobileCard={(item) => {
                const st = item.status;
                const tone =
                  st === "OK"
                    ? "success"
                    : st === "ATTENTION" || st === "QUARANTINED" || st === "IN_TRANSIT"
                      ? "warning"
                      : "danger";
                return (
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <RecordLink
                          href={`/parts/${item.partId}`}
                          className="font-mono text-[12px] font-semibold text-[var(--brand-primary)] hover:underline"
                        >
                          {item.partIpn}
                        </RecordLink>
                        <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                          {item.partName}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="font-mono text-[14px] font-semibold tabular-nums text-[var(--text-primary)]">
                          {Number(item.quantity).toLocaleString()} {item.partUnit}
                        </span>
                        <StatusBadge label={st} tone={tone} />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1 rounded bg-[var(--bg-muted)] px-2 py-0.5 text-[var(--text-primary)]">
                        <MapPin className="h-3 w-3 text-[var(--brand-primary)]" />
                        <span>{item.locationPathString ?? "Unassigned"}</span>
                      </span>
                      {item.serialNumber && (
                        <span className="rounded border border-[var(--border-violet)] bg-[var(--status-violet-bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--status-violet-fg)]">
                          SN: {item.serialNumber}
                        </span>
                      )}
                      {item.batchCode && (
                        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                          Batch: {item.batchCode}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {!item.serialNumber && (
                        <Button
                          type="button"
                          size="sm"
                          className="flex-1"
                          onClick={() => {
                            setOpQty(String(item.quantity));
                            setOpNotes("");
                            setOpError(null);
                            setOpUnitCost("");
                            setSuppliedByOwner(false);
                            setOpModal({ type: "adjust", item, mode: "count" });
                          }}
                        >
                          Count / +/-
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => {
                          setOpTargetLocId(item.locationId ?? "");
                          setOpQty(String(item.quantity));
                          setOpNotes("");
                          setOpError(null);
                          setOpModal({ type: "transfer", item });
                        }}
                      >
                        Transfer
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button type="button" size="sm" variant="outline" aria-label="More stock operations">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {!item.serialNumber && (
                            <DropdownMenuItem
                              onSelect={() => {
                                setOpQty("1");
                                setOpTargetLocId(item.locationId ?? "");
                                setOpNotes("");
                                setOpError(null);
                                setOpModal({ type: "split", item });
                              }}
                            >
                              <GitFork className="h-4 w-4" />
                              <span>Split Lot</span>
                            </DropdownMenuItem>
                          )}
                          {!item.serialNumber && item.partTrackable && hasFeature("SERIAL_TRACKING") && (
                            <DropdownMenuItem
                              onSelect={() => {
                                setOpSerialsText("");
                                setOpTargetLocId(item.locationId ?? "");
                                setOpNotes("");
                                setOpError(null);
                                setOpModal({ type: "serialize", item });
                              }}
                            >
                              <Hash className="h-4 w-4" />
                              <span>Serialize</span>
                            </DropdownMenuItem>
                          )}
                          {hasPermission("STOCK:UPDATE") && (
                            <DropdownMenuItem
                              onSelect={() => {
                                setOpStatus(item.status || "OK");
                                setOpTargetLocId(item.locationId ?? "");
                                setOpNotes("");
                                setOpError(null);
                                setOpModal({ type: "status", item });
                              }}
                            >
                              <RefreshCw className="h-4 w-4" />
                              <span>Change Status</span>
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onSelect={() => openInspectModal(item)}>
                            <History className="h-4 w-4" />
                            <span>History &amp; QC</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              }}
            />
          )}
        </div>
      </div>

      <BulkActionBar
        selectedCount={selectedItems.length}
        onClear={() => {
          setSelectedItems([]);
          setSelectionResetKey((k) => k + 1);
        }}
      >
        {selectedItems.length >= 2 && (
          <Button
            type="button"
            size="sm"
            onClick={() => setConfirmMergeOpen(true)}
            className="rounded-full"
          >
            <GitMerge className="h-3.5 w-3.5" />
            <span>Merge {selectedItems.length} Batches</span>
          </Button>
        )}
      </BulkActionBar>

      {/* Dialog: Create Stock Item */}
      <FormModal
        open={showCreateStock}
        onOpenChange={setShowCreateStock}
        title="Create Stock Item"
        error={createStockError}
        busy={creatingStock}
        submitDisabled={!createStockForm.partId}
        submitLabel={creatingStock ? "Creating…" : "Create Stock"}
        onSubmit={handleCreateStock}
      >
        <FormField label="Part" required error={createStockFieldErrors.partId}>
          <div className="flex items-center gap-1.5">
            <div className="min-w-0 flex-1">
              <AsyncCombobox
                title="Select Part"
                value={createStockForm.partId}
                fetchOptions={fetchParts}
                resolveSelected={resolvePartOption}
                onValueChange={(val) =>
                  setCreateStockForm({ ...createStockForm, partId: val })
                }
                placeholder="Select part…"
                searchPlaceholder="Search parts by SKU or name…"
              />
            </div>
            {createStockForm.partId && (
              <StockSummaryPopover partId={createStockForm.partId} context="stock" />
            )}
          </div>
        </FormField>

        <FormField label="Storage Location (Non-structural)">
          <Combobox
            value={createStockForm.locationId}
            onValueChange={(val) =>
              setCreateStockForm({ ...createStockForm, locationId: val })
            }
            placeholder="Unassigned"
            searchPlaceholder="Search locations…"
            options={[
              { value: "", label: "Unassigned" },
              ...locations.map((l) => ({
                value: l.id,
                label: `${l.pathString} (${l.locationType}) ${l.structural ? "[Structural]" : ""}`,
                disabled: l.structural,
              })),
            ]}
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Quantity" required error={createStockFieldErrors.quantity}>
            <Input
              type="number"
              step={createStockForm.serialNumber.trim() ? "1" : "any"}
              min={createStockForm.serialNumber.trim() ? "1" : "0.0001"}
              max={createStockForm.serialNumber.trim() ? "1" : undefined}
              required
              value={createStockForm.quantity}
              onChange={(e) => {
                setCreateStockForm({ ...createStockForm, quantity: e.target.value });
                setCreateStockFieldErrors((p) => ({ ...p, quantity: "" }));
              }}
              className="font-mono"
            />
          </FormField>
          <FormField label="Status">
            <Select
              value={createStockForm.status || "__default__"}
              onValueChange={(val) =>
                setCreateStockForm({
                  ...createStockForm,
                  status: val === "__default__" ? "" : val,
                })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Select status…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__default__">Select status…</SelectItem>
                <SelectItem value="OK">OK</SelectItem>
                <SelectItem value="ATTENTION">ATTENTION</SelectItem>
                <SelectItem value="QUARANTINED">QUARANTINED</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>

        {canEditCost && (
          <div className="space-y-1">
            <FormField label="Unit Cost" error={createStockFieldErrors.purchasePrice}>
              <Input
                type="number"
                step="any"
                min="0"
                aria-label="Unit Cost"
                value={createStockForm.purchasePrice}
                onChange={(e) =>
                  setCreateStockForm({ ...createStockForm, purchasePrice: e.target.value })
                }
                placeholder="Unknown"
                className="font-mono"
              />
            </FormField>
            <LastPurchaseCostHint partId={createStockForm.partId} />
          </div>
        )}
        <StockSourceField byOwner={suppliedByOwner} onChange={setSuppliedByOwner} />

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Batch / Lot Code" error={createStockFieldErrors.batchCode}>
            <Input
              type="text"
              maxLength={100}
              value={createStockForm.batchCode}
              onChange={(e) =>
                setCreateStockForm({ ...createStockForm, batchCode: e.target.value })
              }
              placeholder="LOT-2026-11"
              className="font-mono"
            />
          </FormField>
          <FormField
            label="Serial Number (Trackable only)"
            error={createStockFieldErrors.serialNumber}
          >
            <Input
              type="text"
              maxLength={100}
              disabled={!hasFeature("SERIAL_TRACKING")}
              value={createStockForm.serialNumber}
              onChange={(e) => {
                const sn = e.target.value;
                setCreateStockForm((prev) => ({
                  ...prev,
                  serialNumber: sn,
                  quantity: sn.trim() ? "1" : prev.quantity,
                }));
              }}
              placeholder="SN-0001"
              className="font-mono"
            />
          </FormField>
        </div>
      </FormModal>

      {/* Dialog: Location Create / Edit / Move */}
      <FormModal
        open={Boolean(showLocationModal)}
        onOpenChange={(open) => !open && setShowLocationModal(null)}
        title={
          showLocationModal?.mode === "create"
            ? "New Storage Location"
            : showLocationModal?.mode === "edit"
              ? `Edit Location · ${showLocationModal?.location?.name}`
              : `Move Subtree · ${showLocationModal?.location?.name}`
        }
        maxWidthClass="sm:max-w-md"
        error={locError}
        busy={savingLocation}
        submitLabel={savingLocation ? "Saving…" : "Save"}
        onSubmit={handleSaveLocation}
      >
        {showLocationModal?.mode !== "move" && (
          <>
            <FormField label="Location Name" required error={locFieldErrors.name}>
              <Input
                type="text"
                maxLength={150}
                required
                value={locName}
                onChange={(e) => {
                  setLocName(e.target.value);
                  setLocFieldErrors((p) => ({ ...p, name: "" }));
                }}
                placeholder="Bin A-01"
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Location Type">
                <Select value={locType} onValueChange={setLocType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WAREHOUSE">WAREHOUSE</SelectItem>
                    <SelectItem value="ROOM">ROOM</SelectItem>
                    <SelectItem value="AISLE">AISLE</SelectItem>
                    <SelectItem value="RACK">RACK</SelectItem>
                    <SelectItem value="SHELF">SHELF</SelectItem>
                    <SelectItem value="BIN">BIN</SelectItem>
                    <SelectItem value="QUARANTINE">QUARANTINE</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Custom Barcode" error={locFieldErrors.customBarcode}>
                <Input
                  type="text"
                  maxLength={128}
                  value={locBarcode}
                  onChange={(e) => setLocBarcode(e.target.value)}
                  placeholder="LOC-A01"
                  className="font-mono"
                />
              </FormField>
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-border p-2.5 text-[12px]">
              <Checkbox
                checked={locStructural}
                onCheckedChange={(v) => setLocStructural(Boolean(v))}
              />
              <span>
                <strong>Structural location</strong> (cannot hold stock items directly)
              </span>
            </label>
          </>
        )}

        {(showLocationModal?.mode === "create" || showLocationModal?.mode === "move") && (
          <FormField label="Parent Location">
            <Combobox
              value={locParentId}
              onValueChange={setLocParentId}
              placeholder="(Root level)"
              searchPlaceholder="Search parent locations…"
              options={[
                { value: "", label: "(Root level)" },
                ...locations
                  .filter((l) => {
                    const target = showLocationModal?.location;
                    if (!target) return true;
                    if (l.id === target.id) return false;
                    if (target.path && l.path?.startsWith(`${target.path}.`)) return false;
                    return true;
                  })
                  .map((l) => ({ value: l.id, label: l.pathString })),
              ]}
            />
          </FormField>
        )}
      </FormModal>

      {/* Dialog: Transfer / Count / Split / Serialize */}
      <Dialog
        open={Boolean(opModal && opModal.type !== "inspect")}
        onOpenChange={(open) => !open && setOpModal(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {opModal?.type === "transfer"
                ? "Transfer Stock (Auto-splits if partial)"
                : opModal?.type === "adjust"
                  ? "Stocktake Count / Add / Remove"
                  : opModal?.type === "split"
                    ? "Split Stock Batch"
                    : opModal?.type === "status"
                      ? "Change Stock Status"
                      : "Serialize Batch into Tracked Units"}
            </DialogTitle>
          </DialogHeader>

          {opModal && opModal.type !== "inspect" && (
            <form onSubmit={handleRunStockOperation} className="space-y-3">
              {opError && (
                <Alert variant="destructive">
                  <AlertDescription>{opError}</AlertDescription>
                </Alert>
              )}

              <div className="rounded-[8px] bg-background p-2.5 text-[12px]">
                <div className="font-mono font-semibold text-foreground">
                  {opModal.item.partIpn} — {opModal.item.partName}
                </div>
                <div className="text-muted-foreground">
                  Current Qty: {opModal.item.quantity} {opModal.item.partUnit} ·{" "}
                  {opModal.item.locationPathString ?? "Unassigned"}
                </div>
              </div>

              {opModal.type === "adjust" && (
                <div className="flex gap-1.5">
                  {(["count", "add", "remove"] as const).map((m) => (
                    <Button
                      key={m}
                      type="button"
                      size="sm"
                      variant={opModal.mode === m ? "default" : "outline"}
                      onClick={() => {
                        setOpModal({ ...opModal, mode: m });
                        if (m === "count") setOpQty(String(opModal.item.quantity));
                        else if (opQty === String(opModal.item.quantity) && m !== "remove") setOpQty("1");
                      }}
                      className="flex-1"
                    >
                      {m === "count" ? "Set Count (=)" : m === "add" ? "Add (+)" : "Remove (−)"}
                    </Button>
                  ))}
                </div>
              )}

              {opModal.type === "status" ? (
                <div className="space-y-1">
                  <Label>New Status *</Label>
                  <Select value={opStatus} onValueChange={setOpStatus}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="OK">OK (Available)</SelectItem>
                      <SelectItem value="ATTENTION">ATTENTION</SelectItem>
                      <SelectItem value="QUARANTINED">QUARANTINED</SelectItem>
                      <SelectItem value="DAMAGED">DAMAGED</SelectItem>
                      <SelectItem value="REJECTED">REJECTED</SelectItem>
                      <SelectItem value="LOST">LOST</SelectItem>
                      <SelectItem value="DESTROYED">DESTROYED</SelectItem>
                      <SelectItem value="RETURNED">RETURNED</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : opModal.type !== "serialize" ? (
                <div className="space-y-1">
                  <Label>Quantity *</Label>
                  <Input
                    type="number"
                    step="any"
                    required
                    value={opQty}
                    onChange={(e) => setOpQty(e.target.value)}
                    className="font-mono"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <Label>Serial Numbers (comma or newline separated) *</Label>
                  <Textarea
                    rows={3}
                    required
                    value={opSerialsText}
                    onChange={(e) => setOpSerialsText(e.target.value)}
                    placeholder="SN-001, SN-002, SN-003"
                    className="font-mono text-[12px]"
                  />
                </div>
              )}

              {opModal.type === "adjust" && opModal.mode === "add" && (
                <StockSourceField byOwner={suppliedByOwner} onChange={setSuppliedByOwner} />
              )}
              {opModal.type === "adjust" && canEditCost && (
                <AddedUnitCostField
                  item={opModal.item}
                  mode={opModal.mode}
                  quantity={opQty}
                  value={opUnitCost}
                  onChange={setOpUnitCost}
                />
              )}

              {(opModal.type === "transfer" ||
                opModal.type === "split" ||
                opModal.type === "serialize" ||
                opModal.type === "status") && (
                <div className="space-y-1">
                  <Label>Destination Location</Label>
                  <Combobox
                    value={opTargetLocId}
                    onValueChange={setOpTargetLocId}
                    placeholder="Select destination bin…"
                    searchPlaceholder="Search bins…"
                    options={locations.map((l) => ({
                      value: l.id,
                      label: `${l.pathString} ${l.structural ? "[Structural]" : ""}`,
                      disabled: l.structural,
                    }))}
                  />
                </div>
              )}

              <div className="space-y-1">
                <Label>Notes</Label>
                <Input
                  type="text"
                  maxLength={500}
                  value={opNotes}
                  onChange={(e) => setOpNotes(e.target.value)}
                  placeholder="Audit note for StockItemTracking ledger"
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={runningOp}
                  onClick={() => setOpModal(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={runningOp}>
                  {runningOp ? "Saving…" : "Confirm"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Sheet Drawer: Stock History Timeline, ZXing QR Barcode & Quality Tests */}
      <Sheet
        open={Boolean(opModal && opModal.type === "inspect")}
        onOpenChange={(open) => !open && setOpModal(null)}
      >
        <SheetContent className="overflow-y-auto sm:max-w-2xl">
          {opModal && opModal.type === "inspect" && (
            <>
              <SheetHeader>
                <SheetTitle>
                  Stock Ledger &amp; Quality Inspection · {opModal.item.partIpn}
                </SheetTitle>
                <SheetDescription className="font-mono text-[11px]">
                  ID: {opModal.item.id} · Qty: {opModal.item.quantity} {opModal.item.partUnit}
                </SheetDescription>
              </SheetHeader>

              {/* ZXing QR Code Preview */}
              <FeatureGate feature="BARCODES">
                <div className="flex items-center justify-between rounded-[10px] border border-border bg-background p-3">
                  <div>
                    <div className="text-[13px] font-semibold text-foreground">
                      ZXing QR Label Payload
                    </div>
                    <div className="font-mono text-[12px] text-primary">
                      IMS:STOCK:{opModal.item.id}
                    </div>
                  </div>
                  <img
                    src={`/api/v1/barcode/image?code=${encodeURIComponent(`IMS:STOCK:${opModal.item.id}`)}&format=QR_CODE&width=96&height=96`}
                    alt="Stock QR Code"
                    className="h-20 w-20 rounded border border-border bg-card p-1"
                  />
                </div>
              </FeatureGate>

              {/* Quality Control Tests */}
              <FeatureGate feature="QUALITY_TESTS">
                <div className="space-y-2">
                  <h3 className="text-[14px] font-semibold text-foreground">
                    Quality Inspection Results ({testResults.length})
                  </h3>
                  {testError && (
                    <Alert variant="destructive">
                      <AlertDescription>{testError}</AlertDescription>
                    </Alert>
                  )}
                  {hasPermission("STOCK:UPDATE") && (
                    <form onSubmit={handleRecordTestResult} className="flex flex-wrap gap-2">
                      <Input
                        type="text"
                        maxLength={150}
                        required
                        value={newTestName}
                        onChange={(e) => {
                          setNewTestName(e.target.value);
                          setTestError(null);
                        }}
                        placeholder="Test name (e.g. Visual / Electrical)"
                        className="h-8 flex-1 text-[12px]"
                      />
                      <Input
                        type="text"
                        maxLength={500}
                        value={newTestValue}
                        onChange={(e) => setNewTestValue(e.target.value)}
                        placeholder="Measured value"
                        className="h-8 w-36 font-mono text-[12px]"
                      />
                      <Select
                        value={newTestPassed ? "PASS" : "FAIL"}
                        onValueChange={(val) => setNewTestPassed(val === "PASS")}
                      >
                        <SelectTrigger className="h-8 w-24 text-[12px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="PASS">PASS</SelectItem>
                          <SelectItem value="FAIL">FAIL</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={recordingTest || !newTestName.trim()}
                      >
                        {recordingTest ? "Saving…" : "Record"}
                      </Button>
                    </form>
                  )}

                  {testResults.length > 0 && (
                    <div className="divide-y divide-border rounded-[8px] border border-border text-[12px]">
                      {testResults.map((tr) => (
                        <div key={tr.id} className="flex items-center justify-between px-3 py-2">
                          <div>
                            <span className="font-medium text-foreground">{tr.testName}</span>
                            {tr.value && (
                              <span className="ml-2 font-mono text-muted-foreground">({tr.value})</span>
                            )}
                          </div>
                          <StatusBadge
                            label={tr.passed ? "PASS" : "FAIL"}
                            tone={tr.passed ? "success" : "danger"}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </FeatureGate>

              {/* StockItemTracking Timeline */}
              <div className="space-y-2">
                <h3 className="text-[14px] font-semibold text-foreground">
                  Immutable Movement Ledger ({trackingTotal})
                </h3>
                <div className="divide-y divide-border rounded-[8px] border border-border">
                  {trackingList.map((trk) => {
                    const sign =
                      trk.quantityDelta > 0 ? "+" : trk.quantityDelta < 0 ? "" : "→";
                    return (
                      <div
                        key={trk.id}
                        className="flex items-center justify-between px-3.5 py-2.5 text-[12px]"
                      >
                        <div>
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                            {trk.trackingType}
                          </span>
                          {trk.locationPathString && (
                            <span className="ml-2 text-muted-foreground">{trk.locationPathString}</span>
                          )}
                          {trk.notes && <div className="mt-0.5 text-muted-foreground">{trk.notes}</div>}
                        </div>
                        <div className="text-right font-mono">
                          <div
                            className={
                              trk.quantityDelta > 0
                                ? "font-semibold text-[var(--status-success-fg)]"
                                : trk.quantityDelta < 0
                                  ? "font-semibold text-[var(--status-danger-fg)]"
                                  : "text-primary"
                            }
                          >
                            {sign}
                            {trk.quantityDelta} → {trk.quantityAfter}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {new Date(trk.createdAt).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {trackingHasMore && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    disabled={loadingMoreTracking}
                    onClick={loadMoreTracking}
                  >
                    {loadingMoreTracking ? "Loading…" : "Load more events"}
                  </Button>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Dialog: Unified Barcode Scan Resolver */}
      <Dialog open={showScanner} onOpenChange={setShowScanner}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Barcode / QR Scan Resolver</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleScanResolve} className="space-y-3">
            <Input
              type="text"
              autoFocus
              maxLength={128}
              required
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Scan or type barcode (e.g. IMS:STOCK:..., LOC-..., or IPN)…"
              className="h-10 font-mono"
            />
            <Button type="submit" disabled={scanning || !scanInput.trim()} className="w-full">
              {scanning ? "Resolving…" : "Resolve Barcode"}
            </Button>
          </form>

          {scanError && (
            <Alert variant="destructive">
              <AlertDescription>{scanError}</AlertDescription>
            </Alert>
          )}

          {scanResult && (
            <div className="rounded-[10px] border border-[var(--border-brand)] bg-accent/60 p-4">
              <StatusBadge label={scanResult.matchedType} tone="primary" />
              <div className="mt-2 text-[14px] font-semibold text-foreground">
                {scanResult.title}
              </div>
              <div className="text-[12px] text-muted-foreground">{scanResult.subtitle}</div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setShowScanner(false);
                  router.push(recordHref(scanResult.href));
                }}
                className="mt-3"
              >
                Open Record →
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Location */}
      <ConfirmDialog
        open={Boolean(deleteLocationTarget)}
        onOpenChange={(open) => !open && setDeleteLocationTarget(null)}
        title="Delete storage location?"
        description={
          <>
            Are you sure you want to delete{" "}
            <strong className="text-foreground">{deleteLocationTarget?.name}</strong>? Child
            locations and stock items will be reparented.
          </>
        }
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteLocationTarget) {
            void handleDeleteLocation(deleteLocationTarget);
            setDeleteLocationTarget(null);
          }
        }}
      />

      {costChange && (
        <StockCostDialog
          key={`${costChange.item.id}-${costChange.mode}`}
          change={costChange}
          onClose={() => setCostChange(null)}
          onSaved={() => {
            setCostChange(null);
            setSelectedItems([]);
            setSelectionResetKey((k) => k + 1);
            void loadStock();
          }}
        />
      )}

      {/* Confirm Merge Batches */}
      <ConfirmDialog
        open={confirmMergeOpen}
        onOpenChange={setConfirmMergeOpen}
        title={`Merge ${selectedItems.length} stock batches?`}
        description={
          <>
            Selected stock lots will be combined into a single lot at{" "}
            <strong className="text-foreground">
              {selectedItems[0]?.locationPathString ?? "the primary location"}
            </strong>
            .
            {canViewCost && (
              <span className="mt-2 block">
                {selectedMergeCost != null
                  ? `The new unit cost will be ${formatMoney(selectedMergeCost)}, the average weighted by quantity. The total stock value does not change.`
                  : "At least one lot has an unknown cost. Enter its cost before merging."}
              </span>
            )}
          </>
        }
        confirmLabel="Merge Batches"
        variant="default"
        onConfirm={() => {
          setConfirmMergeOpen(false);
          void handleMergeSelected();
        }}
      />
    </div>
  );
}

export default function StockAndLocationsPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading stock...</div>}>
      <StockAndLocationsPageContent />
    </React.Suspense>
  );
}
