"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  apiFetch,
  AttachmentView,
  BomItemView,
  CategoryView,
  CompanyView,
  LocationView,
  ManufacturerPartView,
  NoteView,
  PageResponse,
  ParameterTemplateView,
  PartView,
  StockItemView,
  StockSummaryView,
  StockTrackingView,
  SupplierPartView,
} from "@ims/api-client";
import {
  Alert,
  AlertDescription,
  AsyncCombobox,
  Button,
  Card,
  Checkbox,
  Combobox,
  ConfirmDialog,
  DetailPageHeader,
  ErrorState,
  FormField,
  FormModal,
  getApiFieldErrors,
  Input,
  internalSkuSchema,
  nonNegativeDecimalSchema,
  optionalNonNegativeDecimalSchema,
  optionalTrimmed,
  PageSkeleton,
  positiveQtySchema,
  serviceMinutesSchema,
  ResponsiveSubTable,
  StatGrid,
  StatusBadge,
  Tabs,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
  toastApiError,
  trimmedRequired,
  validateWithZod,
  z,
} from "@ims/ui";
import { RecordLink, useRecordHref } from "@/components/record-link";
import { replaceUrlParams } from "@/lib/use-list-url-state";
import { BackToListLink } from "@/components/back-to-list-link";
import { useEntitlements } from "@/lib/entitlements";
import { useRecordTitle } from "@/lib/record-title";
import { useEditMode } from "@/lib/edit-mode";
import { canEnterAddedUnitCost } from "@/lib/stock-cost";
import { StockSourceField } from "@/components/stock-source-field";
import { AddedUnitCostField } from "@/components/added-unit-cost-field";
import { usePartIpnAvailability } from "@/lib/use-sku-availability";
import { EditModeHint } from "@/components/edit-mode-hint";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { SupplierPartsSection } from "@/components/supplier-parts-section";
import { StockSummaryPopover } from "@/components/stock-summary-popover";
import { fetchPartOptions, resolvePartOption } from "@/lib/async-pickers";
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  DollarSign,
  Edit3,
  FileText,
  History,
  Layers,
  MapPin,
  Minus,
  Package,
  Paperclip,
  Plus,
  Printer,
  QrCode,
  ShoppingCart,
  SlidersHorizontal,
} from "lucide-react";

type DetailTab =
  | "overview"
  | "locations"
  | "activity"
  | "specs"
  | "kit"
  | "suppliers"
  | "variants"
  | "notes";

type StockOpModal =
  | null
  | { type: "add" | "remove" | "count" | "transfer"; item: StockItemView };

function readMetaString(meta: Record<string, unknown> | undefined, key: string, fallback = ""): string {
  const val = meta?.[key];
  if (typeof val === "string") return val;
  if (typeof val === "number") return String(val);
  return fallback;
}

function readMetaNumber(meta: Record<string, unknown> | undefined, key: string): number | null {
  const val = meta?.[key];
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function nextAvailableVariantSku(baseIpn: string, variants: PartView[]): string {
  const upper = baseIpn.trim().toUpperCase();
  const prefixMatch = /^[A-Z]{1,3}/.exec(upper);
  const prefix = prefixMatch ? prefixMatch[0] : "SKU";
  const taken = new Set([upper, ...variants.map((v) => v.ipn.trim().toUpperCase())]);
  const baseDigitsMatch = /(\d{3})$/.exec(upper);
  const start = baseDigitsMatch ? Number(baseDigitsMatch[1]) + 1 : 2;
  for (let n = start; n <= 999; n += 1) {
    const candidate = `${prefix}-${String(n).padStart(3, "0")}`;
    if (!taken.has(candidate)) return candidate;
  }
  for (let n = 1; n < start; n += 1) {
    const candidate = `${prefix}-${String(n).padStart(3, "0")}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${prefix}-001`;
}

export default function PartDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const recordHref = useRecordHref();
  const queryClient = useQueryClient();
  const partId = params.id;
  const { me, hasPermission, hasFeature } = useEntitlements();
  const { editMode } = useEditMode();

  const [part, setPart] = useState<PartView | null>(null);
  useRecordTitle(part?.ipn);
  const [parentPart, setParentPart] = useState<PartView | null>(null);
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [locations, setLocations] = useState<LocationView[]>([]);
  const [templates, setTemplates] = useState<ParameterTemplateView[]>([]);
  const [variants, setVariants] = useState<PartView[]>([]);
  const [notes, setNotes] = useState<NoteView[]>([]);
  const [attachments, setAttachments] = useState<AttachmentView[]>([]);
  const [stockSummary, setStockSummary] = useState<StockSummaryView | null>(null);
  const [stockItems, setStockItems] = useState<StockItemView[]>([]);
  const [stockPageIndex, setStockPageIndex] = useState(0);
  const [stockTotal, setStockTotal] = useState(0);
  const [trackingHistory, setTrackingHistory] = useState<StockTrackingView[]>([]);
  const [trackingPageIndex, setTrackingPageIndex] = useState(0);
  const [trackingTotal, setTrackingTotal] = useState(0);
  const [supplierParts, setSupplierParts] = useState<SupplierPartView[]>([]);
  const [spPageIndex, setSpPageIndex] = useState(0);
  const [spTotal, setSpTotal] = useState(0);
  const [manufacturerParts, setManufacturerParts] = useState<ManufacturerPartView[]>([]);
  const [bomItems, setBomItems] = useState<BomItemView[]>([]);
  const [bomPageIndex, setBomPageIndex] = useState(0);
  const [bomTotal, setBomTotal] = useState(0);
  const [whereUsed, setWhereUsed] = useState<BomItemView[]>([]);
  const [wuPageIndex, setWuPageIndex] = useState(0);
  const [wuTotal, setWuTotal] = useState(0);
  const [varPageIndex, setVarPageIndex] = useState(0);
  const [varTotal, setVarTotal] = useState(0);

  const fetchBomParts = useMemo(() => fetchPartOptions({ itemType: "GOODS" }), []);

  const [bomSubPartId, setBomSubPartId] = useState("");
  const [bomQuantity, setBomQuantity] = useState("1");
  const [bomError, setBomError] = useState<string | null>(null);
  const [savingBom, setSavingBom] = useState(false);
  // The requested tab loads its data even while it is hidden, because some tabs appear only when they have data.
  const requestedTab = (useSearchParams().get("tab") ?? "overview") as DetailTab;
  const setActiveTab = (tab: DetailTab) => replaceUrlParams({ tab: tab === "overview" ? null : tab });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add/Update Specification state
  const [paramName, setParamName] = useState("");
  const [paramValue, setParamValue] = useState("");
  const [paramError, setParamError] = useState<string | null>(null);
  const [savingParam, setSavingParam] = useState(false);

  // Variant creation modal
  const [showVariantModal, setShowVariantModal] = useState(false);
  const [variantSku, setVariantSku] = useState("");
  const [variantName, setVariantName] = useState("");
  const [variantError, setVariantError] = useState<string | null>(null);
  const [savingVariant, setSavingVariant] = useState(false);

  // Edit Item modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string>>({});
  const [editForm, setEditForm] = useState({
    ipn: "",
    name: "",
    description: "",
    categoryId: "",
    unit: "pcs",
    minimumStock: "0",
    costPrice: "",
    sellingPrice: "",
    taxRate: "",
    currency: "LKR",
    barcode: "",
    active: true,
    assembly: false,
    trackable: false,
    purchaseable: true,
    salable: true,
    virtual: false,
    durationMins: "",
    bufferMins: "0",
  });
  const [editError, setEditError] = useState<string | null>(null);

  // Quick Stock Operation Modal
  const [stockOp, setStockOp] = useState<StockOpModal>(null);
  const [opQty, setOpQty] = useState("1");
  const [opLocationId, setOpLocationId] = useState("");
  const [opNotes, setOpNotes] = useState("");
  const [opUnitCost, setOpUnitCost] = useState("");
  const [suppliedByOwner, setSuppliedByOwner] = useState(false);
  const [opError, setOpError] = useState<string | null>(null);
  const [opSaving, setOpSaving] = useState(false);

  // Notes & Files
  const [noteContent, setNoteContent] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [attachmentComment, setAttachmentComment] = useState("");
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<
    null | { type: "param" | "bom" | "note"; id: string; label: string }
  >(null);

  const loadTabData = useCallback(
    async (tab: DetailTab) => {
      try {
        if (tab === "locations") {
          const [locs, itemsPage] = await Promise.all([
            locations.length === 0
              ? apiFetch<LocationView[]>("/api/v1/stock-locations").catch(() => [])
              : Promise.resolve(locations),
            apiFetch<PageResponse<StockItemView>>(
              `/api/v1/stock-items?partId=${partId}&inWarehouseOnly=true&page=${stockPageIndex}&size=20`
            ),
          ]);
          if (locations.length === 0) setLocations(locs);
          setStockItems(itemsPage.content);
          setStockTotal(itemsPage.totalElements);
        } else if (tab === "activity") {
          const trkPage = await apiFetch<PageResponse<StockTrackingView>>(
            `/api/v1/parts/${partId}/tracking?page=${trackingPageIndex}&size=20`
          );
          setTrackingHistory(trkPage.content);
          setTrackingTotal(trkPage.totalElements);
        } else if (tab === "suppliers") {
          const [spsPage, mpsPage] = await Promise.all([
            apiFetch<PageResponse<SupplierPartView>>(
              `/api/v1/parts/${partId}/supplier-parts?page=${spPageIndex}&size=20`
            ).catch(() => null),
            apiFetch<PageResponse<ManufacturerPartView>>(
              `/api/v1/parts/${partId}/manufacturer-parts?page=0&size=20`
            ).catch(() => null),
          ]);
          setSupplierParts(spsPage?.content ?? []);
          setSpTotal(spsPage?.totalElements ?? 0);
          setManufacturerParts(mpsPage?.content ?? []);
        } else if (tab === "specs") {
          const tpls = await apiFetch<ParameterTemplateView[]>("/api/v1/parameter-templates");
          setTemplates(tpls);
        } else if (tab === "kit") {
          const [bomPage, wuPage] = await Promise.all([
            apiFetch<PageResponse<BomItemView>>(
              `/api/v1/parts/${partId}/bom?page=${bomPageIndex}&size=50`
            ).catch(() => null),
            apiFetch<PageResponse<BomItemView>>(
              `/api/v1/parts/${partId}/where-used?page=${wuPageIndex}&size=20`
            ).catch(() => null),
          ]);
          setBomItems(bomPage?.content ?? []);
          setBomTotal(bomPage?.totalElements ?? 0);
          setWhereUsed(wuPage?.content ?? []);
          setWuTotal(wuPage?.totalElements ?? 0);
        } else if (tab === "variants") {
          const varsPage = await apiFetch<PageResponse<PartView>>(
            `/api/v1/parts/${partId}/variants?page=${varPageIndex}&size=20`
          );
          setVariants(varsPage.content);
          setVarTotal(varsPage.totalElements);
        } else if (tab === "notes") {
          const [nts, atts] = await Promise.all([
            apiFetch<NoteView[]>(`/api/v1/notes?entityType=Part&entityId=${partId}`),
            apiFetch<AttachmentView[]>(`/api/v1/attachments?entityType=Part&entityId=${partId}`),
          ]);
          setNotes(nts);
          setAttachments(atts);
        }
      } catch {
        // non-fatal tab fetch error
      }
    },
    [
      partId,
      locations,
      stockPageIndex,
      trackingPageIndex,
      spPageIndex,
      bomPageIndex,
      wuPageIndex,
      varPageIndex,
    ]
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, cats, summary] = await Promise.all([
        apiFetch<PartView>(`/api/v1/parts/${partId}`),
        apiFetch<CategoryView[]>("/api/v1/part-categories"),
        apiFetch<StockSummaryView>(`/api/v1/parts/${partId}/stock-summary`).catch(() => null),
      ]);

      setPart(p);
      setCategories(cats);
      setStockSummary(summary);

      if (p.variantOfId) {
        const fetchedParent = await apiFetch<PartView>(`/api/v1/parts/${p.variantOfId}`).catch(() => null);
        setParentPart(fetchedParent);
      } else {
        setParentPart(null);
      }
      await loadTabData(requestedTab);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load item details");
    } finally {
      setLoading(false);
    }
  }, [partId, requestedTab, loadTabData]);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partId]);

  useEffect(() => {
    if (!part) return;
    loadTabData(requestedTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedTab, stockPageIndex, trackingPageIndex, spPageIndex, bomPageIndex, wuPageIndex, varPageIndex]);

  const costPrice = useMemo(() => readMetaNumber(part?.metadata, "costPrice"), [part]);
  const sellingPrice = useMemo(() => readMetaNumber(part?.metadata, "sellingPrice"), [part]);
  const taxRate = useMemo(() => readMetaNumber(part?.metadata, "taxRate"), [part]);
  const storedCurrency = useMemo(() => readMetaString(part?.metadata, "currency", ""), [part]);
  const currency = useMemo(
    () => storedCurrency || me?.baseCurrency || "LKR",
    [storedCurrency, me?.baseCurrency]
  );
  const barcodeValue = useMemo(
    () => readMetaString(part?.metadata, "barcode", part?.ipn ?? ""),
    [part]
  );

  const grossMarginPct = useMemo(() => {
    if (sellingPrice === null || sellingPrice <= 0 || costPrice === null) return null;
    return ((sellingPrice - costPrice) / sellingPrice) * 100;
  }, [costPrice, sellingPrice]);

  const isLowStock = useMemo(() => {
    if (!part || !stockSummary) return false;
    return Number(part.minimumStock) > 0 && Number(stockSummary.inStock) <= Number(part.minimumStock);
  }, [part, stockSummary]);

  const reservedStock = useMemo(() => {
    if (!stockSummary) return 0;
    return Number(stockSummary.allocatedToSales ?? 0) + Number(stockSummary.allocatedToBuilds ?? 0);
  }, [stockSummary]);

  const editIpnCheck = usePartIpnAvailability({
    ipn: editForm.ipn,
    revision: part?.revision,
    excludeId: part?.id,
    initialIpn: part?.ipn,
    enabled: showEditModal,
  });

  const variantIpnCheck = usePartIpnAvailability({
    ipn: variantSku,
    revision: part?.revision || "A",
    enabled: showVariantModal,
  });

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!part) return;
    const schema = z
      .object({
        ipn: internalSkuSchema("SKU / Item Code"),
        name: trimmedRequired("Item Name", 200),
        description: optionalTrimmed(2000),
        unit: z
          .string()
          .trim()
          .max(32, "Unit must be at most 32 characters")
          .transform((v) => v || "pcs"),
        minimumStock: nonNegativeDecimalSchema("Reorder Point", {
          integer: editForm.trackable,
          maxDecimals: 4,
        }),
        costPrice: optionalNonNegativeDecimalSchema("Cost Price", { maxDecimals: 6 }),
        sellingPrice: optionalNonNegativeDecimalSchema("Selling Price", { maxDecimals: 6 }),
        taxRate: optionalNonNegativeDecimalSchema("Tax %", { max: 100, maxDecimals: 4 }),
        barcode: optionalTrimmed(128),
        durationMins: editForm.virtual ? serviceMinutesSchema("Duration", 5, 1440) : z.string(),
        bufferMins: editForm.virtual ? serviceMinutesSchema("Buffer", 0, 240) : z.string(),
      });
    const parsed = validateWithZod(schema, editForm);
    if (!parsed.ok) {
      setEditFieldErrors(parsed.fieldErrors);
      setEditError(parsed.firstError);
      return;
    }

    setEditError(null);
    setEditFieldErrors({});
    setSavingEdit(true);
    try {
      const nextMetadata: Record<string, unknown> = { ...(part.metadata ?? {}) };
      if (parsed.data.costPrice !== null) nextMetadata.costPrice = parsed.data.costPrice;
      else delete nextMetadata.costPrice;

      if (parsed.data.sellingPrice !== null) nextMetadata.sellingPrice = parsed.data.sellingPrice;
      else delete nextMetadata.sellingPrice;

      if (parsed.data.taxRate !== null) nextMetadata.taxRate = parsed.data.taxRate;
      else delete nextMetadata.taxRate;

      const nextCurrency = editForm.currency.trim().toUpperCase();
      if (storedCurrency || (nextCurrency && nextCurrency !== (me?.baseCurrency ?? "LKR"))) {
        nextMetadata.currency = nextCurrency || storedCurrency || "LKR";
      }
      if (parsed.data.barcode !== null) nextMetadata.barcode = parsed.data.barcode;
      else delete nextMetadata.barcode;

      const updated = await apiFetch<PartView>(`/api/v1/parts/${part.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ipn: parsed.data.ipn,
          name: parsed.data.name,
          description: parsed.data.description ?? "",
          categoryId: editForm.categoryId || null,
          unit: parsed.data.unit,
          active: editForm.active,
          salable: editForm.salable,
          itemType: editForm.virtual ? "SERVICE" : "GOODS",
          ...(editForm.virtual
            ? {
                assembly: false,
                serviceDurationMins: parsed.data.durationMins,
                serviceBufferMins: parsed.data.bufferMins,
              }
            : {
                minimumStock: parsed.data.minimumStock,
                assembly: editForm.assembly,
                trackable: editForm.trackable,
                purchaseable: editForm.purchaseable,
              }),
          metadata: nextMetadata,
        }),
      });
      setPart(updated);
      setShowEditModal(false);
      await queryClient.invalidateQueries({ queryKey: ["sku-availability"] });
      toast.success("Item updated", { description: `${updated.ipn} saved` });
    } catch (err) {
      setEditFieldErrors(getApiFieldErrors(err));
      setEditError(err instanceof Error ? err.message : "Failed to update item");
      toastApiError(err, "Failed to update item");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleRunStockOp(e: React.FormEvent) {
    e.preventDefault();
    if (!part || !stockOp) return;
    const opType = stockOp.type;
    const availableQty = Number(stockOp.item.quantity);
    const isSerialized = Boolean(stockOp.item.serialNumber);

    if (opType === "transfer") {
      if (!opLocationId) {
        setOpError("Select a destination location.");
        return;
      }
      if (opLocationId === stockOp.item.locationId) {
        setOpError("Destination location must differ from current location.");
        return;
      }
    }

    const qtySchema =
      opType === "count"
        ? nonNegativeDecimalSchema("Quantity", {
            max: isSerialized ? 1 : undefined,
            integer: isSerialized,
          })
        : positiveQtySchema("Quantity", {
            max: opType === "remove" || opType === "transfer" ? availableQty : undefined,
            integer: isSerialized,
          });
    const parsedQty = validateWithZod(qtySchema, opQty);
    if (!parsedQty.ok) {
      setOpError(parsedQty.firstError);
      return;
    }
    let addedUnitCost: number | null = null;
    if (hasPermission("STOCK:COST") && canEnterAddedUnitCost(stockOp.item, opType, opQty)) {
      const cost = validateWithZod(optionalNonNegativeDecimalSchema("Unit cost"), opUnitCost);
      if (!cost.ok) {
        setOpError(cost.firstError);
        return;
      }
      addedUnitCost = cost.data;
    }

    setOpError(null);
    setOpSaving(true);
    try {
      const notes = opNotes.trim() || null;
      if (opType === "transfer") {
        await apiFetch(`/api/v1/stock-items/${stockOp.item.id}/transfer`, {
          method: "POST",
          body: JSON.stringify({
            targetLocationId: opLocationId,
            quantity: parsedQty.data,
            notes,
          }),
        });
      } else {
        await apiFetch(`/api/v1/stock-items/${stockOp.item.id}/${opType}`, {
          method: "POST",
          body: JSON.stringify({
            quantity: parsedQty.data,
            unitCost: addedUnitCost,
            ...(opType === "add" && suppliedByOwner ? { suppliedByOwner } : {}),
            notes,
          }),
        });
      }
      setStockOp(null);
      toast.success(
        opType === "add"
          ? "Stock added"
          : opType === "remove"
            ? "Stock removed"
            : opType === "count"
              ? "Stock count updated"
              : "Stock moved",
        { description: `${parsedQty.data} ${part.unit} (${part.ipn})` }
      );
      await loadAll();
    } catch (err) {
      setOpError(err instanceof Error ? err.message : "Stock operation failed");
      toastApiError(err, "Stock operation failed");
    } finally {
      setOpSaving(false);
    }
  }

  async function handleUpsertParameter(e: React.FormEvent) {
    e.preventDefault();
    if (!part) return;
    const specSchema = z.object({
      name: trimmedRequired("Specification Name", 150),
      value: trimmedRequired("Specification Value", 500),
    });
    const parsed = validateWithZod(specSchema, { name: paramName, value: paramValue });
    if (!parsed.ok) {
      setParamError(parsed.firstError);
      return;
    }

    setParamError(null);
    setSavingParam(true);
    try {
      let matchedTemplate = templates.find(
        (t) => t.name.toLowerCase() === parsed.data.name.toLowerCase()
      );
      if (!matchedTemplate) {
        matchedTemplate = await apiFetch<ParameterTemplateView>("/api/v1/parameter-templates", {
          method: "POST",
          body: JSON.stringify({ name: parsed.data.name }),
        });
      }
      await apiFetch(`/api/v1/parts/${part.id}/parameters`, {
        method: "POST",
        body: JSON.stringify({ templateId: matchedTemplate.id, value: parsed.data.value }),
      });
      setParamName("");
      setParamValue("");
      toast.success("Specification saved");
      await loadAll();
    } catch (err) {
      setParamError(err instanceof Error ? err.message : "Failed to save specification");
      toastApiError(err, "Failed to save specification");
    } finally {
      setSavingParam(false);
    }
  }

  async function handleDeleteParameter(parameterId: string) {
    if (!part) return;
    try {
      await apiFetch<void>(`/api/v1/parts/${part.id}/parameters/${parameterId}`, {
        method: "DELETE",
      });
      toast.success("Specification removed");
      await loadAll();
    } catch (err) {
      setParamError(err instanceof Error ? err.message : "Failed to remove specification");
      toastApiError(err, "Failed to remove specification");
    }
  }

  async function handleCreateVariant(e: React.FormEvent) {
    e.preventDefault();
    if (!part) return;
    const variantSchema = z.object({
      sku: internalSkuSchema("Variant SKU"),
      name: trimmedRequired("Variant Name", 200),
    });
    const parsed = validateWithZod(variantSchema, { sku: variantSku, name: variantName });
    if (!parsed.ok) {
      setVariantError(parsed.firstError);
      return;
    }

    setVariantError(null);
    setSavingVariant(true);
    try {
      const childMetadata = { ...(part.metadata ?? {}) };
      delete childMetadata.barcode;
      const created = await apiFetch<PartView>("/api/v1/parts", {
        method: "POST",
        body: JSON.stringify({
          ipn: parsed.data.sku,
          name: parsed.data.name,
          description: part.description,
          categoryId: part.categoryId,
          revision: part.revision || "A",
          variantOfId: part.id,
          unit: part.unit,
          minimumStock: part.minimumStock,
          assembly: part.assembly,
          component: part.component,
          trackable: part.trackable,
          purchaseable: part.purchaseable,
          salable: part.salable,
          itemType: part.itemType,
          serviceDurationMins: part.serviceDurationMins,
          serviceBufferMins: part.serviceBufferMins,
          metadata: childMetadata,
        }),
      });
      setShowVariantModal(false);
      await queryClient.invalidateQueries({ queryKey: ["sku-availability"] });
      toast.success("Variant created", { description: created.ipn });
      router.push(recordHref(`/parts/${created.id}`));
    } catch (err) {
      setVariantError(err instanceof Error ? err.message : "Failed to create variant");
      toastApiError(err, "Failed to create variant");
    } finally {
      setSavingVariant(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!part || !noteContent.trim()) return;
    setSavingNote(true);
    try {
      await apiFetch<NoteView>("/api/v1/notes", {
        method: "POST",
        body: JSON.stringify({
          entityType: "Part",
          entityId: part.id,
          content: noteContent.trim(),
        }),
      });
      setNoteContent("");
      toast.success("Note added");
      await loadAll();
    } catch (err) {
      toastApiError(err, "Failed to add note");
    } finally {
      setSavingNote(false);
    }
  }

  async function handleDeleteNote(noteId: string) {
    try {
      await apiFetch<void>(`/api/v1/notes/${noteId}`, { method: "DELETE" });
      toast.success("Note deleted");
      await loadAll();
    } catch (err) {
      toastApiError(err, "Failed to delete note");
    }
  }

  async function handleCreateAttachment(e: React.FormEvent) {
    e.preventDefault();
    if (!part || !attachmentFile) return;
    if (attachmentFile.size === 0) {
      toast.error("Selected file is empty");
      return;
    }
    if (attachmentFile.size > 52_428_800) {
      toast.error("File exceeds 50 MB maximum attachment size");
      return;
    }
    setUploadingAttachment(true);
    try {
      const res = await apiFetch<{ attachment: AttachmentView; uploadUrl: string }>(
        "/api/v1/attachments/upload-url",
        {
          method: "POST",
          body: JSON.stringify({
            entityType: "Part",
            entityId: part.id,
            fileName: attachmentFile.name,
            contentType: attachmentFile.type || "application/octet-stream",
            sizeBytes: attachmentFile.size,
            comment: attachmentComment.trim() || null,
          }),
        }
      );
      if (res.uploadUrl && /^https?:\/\//i.test(res.uploadUrl)) {
        await fetch(res.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": attachmentFile.type || "application/octet-stream" },
          body: attachmentFile,
        }).catch(() => undefined);
      }
      await apiFetch(`/api/v1/attachments/${res.attachment.id}/complete`, { method: "POST" });
      const fileName = attachmentFile.name;
      setAttachmentFile(null);
      setAttachmentComment("");
      toast.success("File attached", { description: fileName });
      await loadAll();
    } catch (err) {
      toastApiError(err, "Failed to attach file");
    } finally {
      setUploadingAttachment(false);
    }
  }

  if (loading) {
    return <PageSkeleton variant="detail" />;
  }

  if (error || !part) {
    return <ErrorState message={error ?? "Item not found"} onRetry={loadAll} />;
  }

  const isService = part.itemType === "SERVICE";

  function openEditModal() {
    if (!part) return;
    setEditForm({
      ipn: part.ipn,
      name: part.name,
      description: part.description ?? "",
      categoryId: part.categoryId ?? "",
      unit: part.unit,
      minimumStock: String(part.minimumStock),
      costPrice: costPrice !== null ? String(costPrice) : "",
      sellingPrice: sellingPrice !== null ? String(sellingPrice) : "",
      taxRate: taxRate !== null ? String(taxRate) : "",
      currency,
      barcode: readMetaString(part.metadata, "barcode", ""),
      active: part.active,
      assembly: part.assembly,
      trackable: part.trackable,
      purchaseable: part.purchaseable,
      salable: part.salable,
      virtual: part.virtual,
      durationMins: String(part.serviceDurationMins ?? 30),
      bufferMins: String(part.serviceBufferMins ?? 0),
    });
    setEditFieldErrors({});
    setEditError(null);
    setShowEditModal(true);
  }

  const itemTypeLabel = isService
    ? "Service"
    : hasFeature("MANUFACTURING") && part.assembly
      ? "Kit / Bundle"
      : "Standard Item";

  const tabs: Array<{ id: DetailTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "overview", label: "Overview", icon: Package },
    ...(isService
      ? []
      : [
          { id: "locations" as DetailTab, label: `Stock & Locations (${stockItems.length})`, icon: MapPin },
          { id: "activity" as DetailTab, label: `Stock History (${trackingHistory.length})`, icon: History },
          { id: "suppliers" as DetailTab, label: `Suppliers (${supplierParts.length})`, icon: Building2 },
        ]),
    { id: "specs", label: `Specs (${part.parameters.length})`, icon: SlidersHorizontal },
    ...(hasFeature("MANUFACTURING") && (part.assembly || bomItems.length > 0 || whereUsed.length > 0)
      ? [{ id: "kit" as DetailTab, label: `Kit / Bundle (${bomItems.length})`, icon: Layers }]
      : []),
    { id: "variants", label: `Variants (${variants.length})`, icon: Layers },
    { id: "notes", label: `Notes & Files (${notes.length + attachments.length})`, icon: Paperclip },
  ];

  const activeTab = tabs.some((tab) => tab.id === requestedTab) ? requestedTab : "overview";

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Action Bar */}
      <DetailPageHeader
        backLink={<BackToListLink href="/parts">Back to Items</BackToListLink>}
        code={part.ipn}
        title={part.name}
        badges={
          <>
            <StatusBadge
              label={part.active ? "Active" : "Inactive"}
              tone={part.active ? "success" : "neutral"}
            />
            <span className="rounded border border-border bg-card px-2 py-0.5 text-[12px] text-muted-foreground">
              {itemTypeLabel}
            </span>
            {part.categoryPathString && (
              <span className="rounded border border-border bg-background px-2 py-0.5 text-[12px] text-muted-foreground">
                {part.categoryPathString}
              </span>
            )}
            {parentPart && (
              <RecordLink
                href={`/parts/${parentPart.id}`}
                className="inline-flex items-center gap-1 rounded border border-[var(--border-brand)] bg-[var(--brand-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--brand-primary)] hover:underline"
              >
                <Layers className="h-3 w-3" />
                <span>Variant of {parentPart.ipn}</span>
              </RecordLink>
            )}
          </>
        }
        subtitle={part.description}
        actions={
          <>
            {hasPermission("STOCK:CREATE") && !isService && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/stock?addStock=true&partId=${part.id}`}>
                  <Plus className="h-4 w-4 text-[var(--status-success-fg)]" />
                  <span>Add Stock</span>
                </Link>
              </Button>
            )}

            {hasPermission("PART:CREATE") && editMode && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setVariantSku(nextAvailableVariantSku(part.ipn, variants));
                  setVariantName(`${part.name} Variant ${variants.length + 1}`);
                  setVariantError(null);
                  setShowVariantModal(true);
                }}
              >
                <Layers className="h-4 w-4 text-[var(--status-violet-fg)]" />
                <span>+ Variant</span>
              </Button>
            )}

            {hasPermission("PART:UPDATE") && editMode && (
              <Button
                type="button"
                size="sm"
                onClick={openEditModal}
              >
                <Edit3 className="h-4 w-4" />
                <span>Edit Item</span>
              </Button>
            )}
          </>
        }
      />

      <EditModeHint actionDescription="edit item details, add variants, or remove specs/notes" />

      {/* Low Stock Alert */}
      {isLowStock && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>Low stock alert:</strong> Current stock ({Number(stockSummary?.inStock ?? 0).toLocaleString()}{" "}
              {part.unit}) is at or below the reorder point ({Number(part.minimumStock).toLocaleString()}{" "}
              {part.unit}).
            </span>
          </div>
          <Button asChild size="sm" className="bg-[var(--status-warning-fg)] text-card hover:opacity-90">
            <Link href="/purchasing">
              <ShoppingCart className="h-3.5 w-3.5" />
              <span>Reorder Stock</span>
            </Link>
          </Button>
        </Alert>
      )}

      {/* Summary Strip */}
      <StatGrid
        columns={isService ? 3 : 4}
        items={isService ? [
          {
            label: "Duration",
            value: part.serviceDurationMins ? `${part.serviceDurationMins} min` : "Not set",
            mono: true,
          },
          {
            label: "Buffer After",
            value: `${part.serviceBufferMins} min`,
            hint: "Time kept free after the service",
            mono: true,
          },
          {
            label: "Selling Price",
            value: sellingPrice !== null ? `${currency} ${sellingPrice.toFixed(2)}` : "Not set",
            mono: true,
          },
        ] : [
          {
            label: "In Stock",
            value: `${Number(stockSummary?.inStock ?? 0).toLocaleString()} ${part.unit}`,
            hint: `Reorder point: ${Number(part.minimumStock).toLocaleString()} ${part.unit}`,
            mono: true,
          },
          {
            label: "Available",
            value: `${Number(stockSummary?.availableStock ?? 0).toLocaleString()} ${part.unit}`,
            hint: "Ready to sell or use",
            mono: true,
          },
          {
            label: "Reserved",
            value: `${reservedStock.toLocaleString()} ${part.unit}`,
            hint: "Committed to customer orders",
            mono: true,
          },
          {
            label: "On Order",
            value: `${Number(stockSummary?.onOrder ?? 0).toLocaleString()} ${part.unit}`,
            hint: "Incoming from suppliers",
            mono: true,
          },
        ]}
      />

      {/* Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as DetailTab)}>
        <TabsList className="no-scrollbar w-full justify-start overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <TabsTrigger key={tab.id} value={tab.id}>
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      {/* TAB: Overview */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Pricing & Margin */}
          <Card>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-[var(--brand-primary)]" />
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Pricing & Margin</h2>
              </div>
              {hasPermission("PART:UPDATE") && (
                <button
                  type="button"
                  onClick={openEditModal}
                  className="text-[12px] font-medium text-[var(--brand-primary)] hover:underline"
                >
                  Edit pricing →
                </button>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-[8px] border border-border bg-background p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Cost Price
                </div>
                <div className="mt-1 font-mono text-[16px] font-semibold text-foreground">
                  {costPrice !== null ? `${currency} ${costPrice.toFixed(2)}` : "Not set"}
                </div>
              </div>
              <div className="rounded-[8px] border border-border bg-background p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Selling Price
                </div>
                <div className="mt-1 font-mono text-[16px] font-semibold text-primary">
                  {sellingPrice !== null ? `${currency} ${sellingPrice.toFixed(2)}` : "Not set"}
                </div>
              </div>
              <div className="rounded-[8px] border border-border bg-background p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Gross Margin
                </div>
                <div className="mt-1 font-mono text-[15px] font-semibold text-[var(--status-success-fg)]">
                  {grossMarginPct !== null ? `${grossMarginPct.toFixed(1)}%` : "—"}
                </div>
              </div>
              <div className="rounded-[8px] border border-border bg-background p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Tax Rate
                </div>
                <div className="mt-1 font-mono text-[15px] font-semibold text-foreground">
                  {taxRate !== null ? `${taxRate}%` : "—"}
                </div>
              </div>
            </div>
          </Card>

          {/* Barcode & Label */}
          <Card>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-primary" />
                <h2 className="text-[15px] font-semibold text-foreground">Barcode & Label</h2>
              </div>
              <Button type="button" variant="outline" size="xs" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" />
                <span>Print Label</span>
              </Button>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-4 rounded-[8px] border border-border bg-background p-4">
              {hasFeature("BARCODES") ? (
                <img
                  src={`/api/v1/barcode/image?code=${encodeURIComponent(barcodeValue)}&format=CODE_128&width=220&height=70`}
                  alt={`Barcode ${barcodeValue}`}
                  className="h-[70px] rounded border border-[var(--border-subtle)] bg-white p-1"
                />
              ) : (
                <div className="flex h-[70px] w-[180px] items-center justify-center rounded border border-dashed border-[var(--border-strong)] bg-card text-[12px] text-[var(--text-muted)]">
                  Barcode preview
                </div>
              )}
              <div className="space-y-1 text-[13px]">
                <div className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                  Scan Code
                </div>
                <div className="font-mono text-[15px] font-semibold text-[var(--text-primary)]">
                  {barcodeValue}
                </div>
                <div className="text-[12px] text-[var(--text-secondary)]">
                  Unit: <span className="font-mono">{part.unit}</span>
                </div>
              </div>
            </div>
          </Card>

          {/* Item Settings & Capabilities */}
          <Card>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Item Settings</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
              {[
                { label: "For Sale", enabled: part.salable },
                ...(isService
                  ? []
                  : [
                      { label: "Purchased from Suppliers", enabled: part.purchaseable },
                      { label: "Track Serial Numbers", enabled: part.trackable },
                    ]),
                ...(hasFeature("MANUFACTURING") && !isService
                  ? [{ label: "Kit / Bundle", enabled: part.assembly }]
                  : []),
              ].map((flag) => (
                <div
                  key={flag.label}
                  className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  <span className="text-[var(--text-primary)]">{flag.label}</span>
                  <StatusBadge
                    label={flag.enabled ? "Yes" : "No"}
                    tone={flag.enabled ? "primary" : "neutral"}
                    showDot={false}
                  />
                </div>
              ))}
            </div>
          </Card>

          {/* Stock by Location Snapshot */}
          {!isService && (
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Stock by Location</h2>
              <button
                type="button"
                onClick={() => setActiveTab("locations")}
                className="text-[12px] font-medium text-[var(--brand-primary)] hover:underline"
              >
                Manage stock →
              </button>
            </div>
            {stockItems.length === 0 ? (
              <p className="mt-4 text-[13px] text-[var(--text-muted)]">
                No stock recorded yet. Use <strong>Add Stock</strong> above to receive initial inventory.
              </p>
            ) : (
              <dl className="mt-4 divide-y divide-[var(--border-subtle)] text-[13px]">
                {stockItems.slice(0, 5).map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2">
                    <dt className="text-[var(--text-secondary)]">
                      {item.locationPathString ?? item.locationName ?? "Unassigned Location"}
                      {item.serialNumber ? ` · SN: ${item.serialNumber}` : ""}
                    </dt>
                    <dd className="font-mono font-semibold text-[var(--text-primary)]">
                      {Number(item.quantity).toLocaleString()} {part.unit}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>
          )}
        </div>
      )}

      {/* TAB: Stock & Locations */}
      {activeTab === "locations" && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-foreground">
                Stock by Location ({stockItems.length})
              </h2>
              <p className="text-[12px] text-muted-foreground">
                View quantities across shelves/rooms and quickly adjust or transfer stock.
              </p>
            </div>
            {hasPermission("STOCK:CREATE") && (
              <Button asChild size="sm">
                <Link href={`/stock?addStock=true&partId=${part.id}`}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Stock</span>
                </Link>
              </Button>
            )}
          </div>

          <ResponsiveSubTable
            data={stockItems}
            getRowKey={(item) => item.id}
            pageIndex={stockPageIndex}
            pageSize={20}
            totalCount={stockTotal}
            onPageChange={setStockPageIndex}
            emptyTitle="No stock lots found for this item."
            columns={[
              {
                key: "location",
                header: "Location",
                cell: (item) => (
                  <span className="font-medium text-foreground">
                    {item.locationPathString ?? item.locationName ?? "Unassigned"}
                  </span>
                ),
              },
              {
                key: "batch",
                header: "Batch / Serial",
                cell: (item) => (
                  <span className="font-mono text-[12px] text-muted-foreground">
                    {item.serialNumber
                      ? `SN: ${item.serialNumber}`
                      : item.batchCode
                        ? `Lot: ${item.batchCode}`
                        : "—"}
                  </span>
                ),
              },
              {
                key: "status",
                header: "Status",
                cell: (item) => <OrderStatusBadge status={item.status} />,
              },
              {
                key: "qty",
                header: "Quantity",
                align: "right",
                cell: (item) => (
                  <span className="font-mono font-semibold text-foreground">
                    {Number(item.quantity).toLocaleString()} {part.unit}
                  </span>
                ),
              },
              {
                key: "actions",
                header: "Quick Actions",
                align: "right",
                cell: (item) =>
                  hasPermission("STOCK:UPDATE") ? (
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        title="Add stock"
                        onClick={() => {
                          setOpQty("1");
                          setOpNotes("");
                          setOpError(null);
                          setOpUnitCost("");
                          setSuppliedByOwner(false);
                          setStockOp({ type: "add", item });
                        }}
                      >
                        <Plus className="h-3 w-3 text-[var(--status-success-fg)]" />
                        <span>Add</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        title="Remove stock"
                        onClick={() => {
                          setOpQty("1");
                          setOpNotes("");
                          setOpError(null);
                          setStockOp({ type: "remove", item });
                        }}
                      >
                        <Minus className="h-3 w-3 text-[var(--status-danger-fg)]" />
                        <span>Remove</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        title="Transfer location"
                        onClick={() => {
                          setOpQty(String(item.quantity));
                          setOpLocationId(
                            locations.find((l) => !l.structural && l.id !== item.locationId)?.id ?? ""
                          );
                          setOpNotes("");
                          setOpError(null);
                          setStockOp({ type: "transfer", item });
                        }}
                      >
                        <ArrowRightLeft className="h-3 w-3 text-primary" />
                        <span>Move</span>
                      </Button>
                    </div>
                  ) : null,
              },
            ]}
            renderMobileCard={(item) => (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-foreground">
                      {item.locationPathString ?? item.locationName ?? "Unassigned"}
                    </div>
                    <div className="font-mono text-[12px] text-muted-foreground">
                      {item.serialNumber
                        ? `SN: ${item.serialNumber}`
                        : item.batchCode
                          ? `Lot: ${item.batchCode}`
                          : "Standard lot"}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-mono text-[14px] font-semibold text-foreground">
                      {Number(item.quantity).toLocaleString()} {part.unit}
                    </span>
                    <OrderStatusBadge status={item.status} />
                  </div>
                </div>
                {hasPermission("STOCK:UPDATE") && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setOpQty("1");
                        setOpNotes("");
                        setOpError(null);
                        setOpUnitCost("");
                        setSuppliedByOwner(false);
                        setStockOp({ type: "add", item });
                      }}
                    >
                      <Plus className="h-3.5 w-3.5 text-[var(--status-success-fg)]" />
                      <span>Add</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setOpQty("1");
                        setOpNotes("");
                        setOpError(null);
                        setStockOp({ type: "remove", item });
                      }}
                    >
                      <Minus className="h-3.5 w-3.5 text-[var(--status-danger-fg)]" />
                      <span>Remove</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setOpQty(String(item.quantity));
                        setOpLocationId(
                          locations.find((l) => !l.structural && l.id !== item.locationId)?.id ?? ""
                        );
                        setOpNotes("");
                        setOpError(null);
                        setStockOp({ type: "transfer", item });
                      }}
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5 text-primary" />
                      <span>Move</span>
                    </Button>
                  </div>
                )}
              </div>
            )}
          />
        </Card>
      )}

      {/* TAB: Stock History */}
      {activeTab === "activity" && (
        <Card className="space-y-4">
          <div>
            <h2 className="text-[15px] font-semibold text-foreground">Stock Movement History</h2>
            <p className="text-[12px] text-muted-foreground">
              Recent additions, removals, stock counts, and location transfers for this item.
            </p>
          </div>
          <ResponsiveSubTable
            data={trackingHistory}
            getRowKey={(tr) => tr.id}
            pageIndex={trackingPageIndex}
            pageSize={20}
            totalCount={trackingTotal}
            onPageChange={setTrackingPageIndex}
            emptyTitle="No stock movements yet"
            emptyDescription="Additions, sales, counts, and transfers will appear here automatically."
            columns={[
              {
                key: "date",
                header: "Date",
                cell: (tr) => (
                  <span className="text-[12px] text-muted-foreground">
                    {new Date(tr.createdAt).toLocaleString()}
                  </span>
                ),
              },
              {
                key: "action",
                header: "Action",
                cell: (tr) => <span className="font-medium text-foreground">{tr.trackingType}</span>,
              },
              {
                key: "location",
                header: "Location",
                cell: (tr) => (
                  <span className="text-[12px] text-muted-foreground">
                    {tr.locationPathString ?? "—"}
                  </span>
                ),
              },
              {
                key: "change",
                header: "Change",
                align: "right",
                cell: (tr) => (
                  <span
                    className={`font-mono font-semibold ${
                      tr.quantityDelta >= 0 ? "text-[var(--status-success-fg)]" : "text-[var(--status-danger-fg)]"
                    }`}
                  >
                    {tr.quantityDelta >= 0 ? `+${tr.quantityDelta}` : tr.quantityDelta}
                  </span>
                ),
              },
              {
                key: "balance",
                header: "Balance",
                align: "right",
                cell: (tr) => (
                  <span className="font-mono text-foreground">
                    {tr.quantityAfter} {part.unit}
                  </span>
                ),
              },
              {
                key: "notes",
                header: "Notes",
                cell: (tr) => <span className="text-[12px] text-muted-foreground">{tr.notes ?? "—"}</span>,
              },
            ]}
            renderMobileCard={(tr) => (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">{tr.trackingType}</span>
                  <span
                    className={`font-mono font-semibold ${
                      tr.quantityDelta >= 0 ? "text-[var(--status-success-fg)]" : "text-[var(--status-danger-fg)]"
                    }`}
                  >
                    {tr.quantityDelta >= 0 ? `+${tr.quantityDelta}` : tr.quantityDelta} → {tr.quantityAfter} {part.unit}
                  </span>
                </div>
                <div className="text-[12px] text-muted-foreground">
                  {tr.locationPathString ?? "—"} · {new Date(tr.createdAt).toLocaleString()}
                </div>
                {tr.notes && <div className="text-[12px] text-muted-foreground">{tr.notes}</div>}
              </div>
            )}
          />
        </Card>
      )}

      {/* TAB: Specifications */}
      {activeTab === "specs" && (
        <Card className="space-y-4">
          <div>
            <h2 className="text-[15px] font-semibold text-foreground">Item Specifications</h2>
            <p className="text-[12px] text-muted-foreground">
              Store searchable attributes such as size, color, material, or electrical rating.
            </p>
          </div>

          {paramError && (
            <Alert variant="destructive">
              <AlertDescription>{paramError}</AlertDescription>
            </Alert>
          )}

          {hasPermission("PART:UPDATE") && (
            <form
              onSubmit={handleUpsertParameter}
              className="flex flex-wrap items-center gap-2.5 rounded-[10px] border border-border bg-background p-3"
            >
              <div className="min-w-[220px] flex-1">
                <Input
                  type="text"
                  maxLength={150}
                  required
                  list="spec-template-options"
                  value={paramName}
                  onChange={(e) => setParamName(e.target.value)}
                  placeholder="Specification name (e.g. Weight, Color)…"
                />
                <datalist id="spec-template-options">
                  {templates.map((t) => (
                    <option key={t.id} value={t.name} />
                  ))}
                </datalist>
              </div>

              <Input
                type="text"
                maxLength={500}
                required
                value={paramValue}
                onChange={(e) => setParamValue(e.target.value)}
                placeholder="Enter value (e.g. 10 kg, Black)…"
                className="min-w-[240px] flex-1"
              />

              <Button
                type="submit"
                disabled={savingParam || !paramName.trim() || !paramValue.trim()}
              >
                <Plus className="h-4 w-4" />
                <span>{savingParam ? "Saving…" : "Save Spec"}</span>
              </Button>
            </form>
          )}

          <ResponsiveSubTable
            data={part.parameters}
            getRowKey={(pp) => pp.id}
            emptyTitle="No specifications recorded for this item yet."
            columns={[
              {
                key: "name",
                header: "Specification",
                cell: (pp) => <span className="font-medium text-foreground">{pp.templateName}</span>,
              },
              {
                key: "value",
                header: "Value",
                cell: (pp) => <span className="font-mono font-semibold text-primary">{pp.valueText}</span>,
              },
              {
                key: "unit",
                header: "Unit / Type",
                cell: (pp) => (
                  <span className="text-[12px] text-muted-foreground">
                    {pp.checkbox ? "Yes/No" : pp.templateUnits || "Text"}
                  </span>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                align: "right",
                cell: (pp) =>
                  hasPermission("PART:UPDATE") && editMode ? (
                    <Button
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={() =>
                        setConfirmDelete({
                          type: "param",
                          id: pp.id,
                          label: pp.templateName,
                        })
                      }
                      className="text-[var(--status-danger-fg)]"
                    >
                      Remove
                    </Button>
                  ) : null,
              },
            ]}
            renderMobileCard={(pp) => (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-foreground">{pp.templateName}</div>
                  <div className="font-mono text-[13px] font-semibold text-primary">{pp.valueText}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {pp.checkbox ? "Yes/No" : pp.templateUnits || "Text"}
                  </div>
                </div>
                {hasPermission("PART:UPDATE") && editMode && (
                  <Button
                    type="button"
                    variant="destructive-outline"
                    size="xs"
                    onClick={() =>
                      setConfirmDelete({
                        type: "param",
                        id: pp.id,
                        label: pp.templateName,
                      })
                    }
                  >
                    Remove
                  </Button>
                )}
              </div>
            )}
          />
        </Card>
      )}

      {/* TAB: Suppliers */}
      {activeTab === "suppliers" && (
        <div className="space-y-6">
          <SupplierPartsSection
            mode="by-part"
            partId={part.id}
            partIpn={part.ipn}
            partUnit={part.unit}
            defaultCurrency={currency || "LKR"}
            supplierParts={supplierParts}
            pageIndex={spPageIndex}
            pageSize={20}
            totalCount={spTotal}
            onPageChange={setSpPageIndex}
            canCreate={hasPermission("COMPANY:CREATE")}
            canUpdate={hasPermission("COMPANY:UPDATE")}
            onChanged={() => loadTabData("suppliers")}
          />

          {manufacturerParts.length > 0 && (
            <Card>
              <h2 className="text-[15px] font-semibold text-foreground">
                Manufacturer Part Numbers ({manufacturerParts.length})
              </h2>
              <div className="mt-3 divide-y divide-border rounded-[8px] border border-border text-[13px]">
                {manufacturerParts.map((mp) => (
                  <div key={mp.id} className="flex items-center justify-between px-4 py-2.5">
                    <div>
                      <span className="font-mono font-semibold text-primary">{mp.mpn}</span>
                      <span className="ml-2 text-muted-foreground">by {mp.manufacturerName}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB: Kit / Bundle */}
      {activeTab === "kit" && (
        <div className="space-y-6">
          <Card>
            <h2 className="text-[15px] font-semibold text-foreground">Kit / Bundle Contents</h2>
            <p className="text-[12px] text-muted-foreground">
              Items included in one unit of {part.name}.
            </p>
          </Card>

          {hasFeature("MANUFACTURING") && hasPermission("PART:UPDATE") && part.assembly && (
            <Card className="p-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!bomSubPartId) {
                    setBomError("Select a component item.");
                    return;
                  }
                  if (bomSubPartId === partId) {
                    setBomError("A part cannot reference itself in its own BOM.");
                    return;
                  }
                  const qtyParsed = validateWithZod(positiveQtySchema("Quantity"), bomQuantity);
                  if (!qtyParsed.ok) {
                    setBomError(qtyParsed.firstError);
                    return;
                  }
                  setBomError(null);
                  setSavingBom(true);
                  try {
                    await apiFetch(`/api/v1/parts/${partId}/bom`, {
                      method: "POST",
                      body: JSON.stringify({
                        subPartId: bomSubPartId,
                        quantity: qtyParsed.data,
                        reference: null,
                      }),
                    });
                    setBomSubPartId("");
                    setBomQuantity("1");
                    toast.success("Item added to kit");
                    await loadAll();
                  } catch (err) {
                    setBomError(err instanceof Error ? err.message : "Failed to add item");
                    toastApiError(err, "Failed to add item to kit");
                  } finally {
                    setSavingBom(false);
                  }
                }}
                className="space-y-3"
              >
                <div className="text-[13px] font-semibold text-foreground">Add Item to Kit</div>
                {bomError && (
                  <Alert variant="destructive">
                    <AlertDescription>{bomError}</AlertDescription>
                  </Alert>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="flex items-center gap-1.5 sm:col-span-2">
                    <div className="min-w-0 flex-1">
                      <AsyncCombobox
                        title="Select Item to Add"
                        value={bomSubPartId}
                        fetchOptions={fetchBomParts}
                        resolveSelected={resolvePartOption}
                        onValueChange={setBomSubPartId}
                        placeholder="Select item…"
                        searchPlaceholder="Search parts by SKU or name…"
                      />
                    </div>
                    {bomSubPartId && (
                      <StockSummaryPopover partId={bomSubPartId} context="stock" />
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      step="any"
                      min="0.0001"
                      required
                      value={bomQuantity}
                      onChange={(e) => setBomQuantity(e.target.value)}
                      placeholder="Qty"
                      className="flex-1"
                    />
                    <Button type="submit" disabled={savingBom || !bomSubPartId}>
                      {savingBom ? "Adding…" : "Add"}
                    </Button>
                  </div>
                </div>
              </form>
            </Card>
          )}

          <Card className="p-0">
            <ResponsiveSubTable
              data={bomItems}
              getRowKey={(b) => b.id}
              emptyTitle="No items in this kit yet."
              columns={[
                {
                  key: "item",
                  header: "Included Item",
                  cell: (b) => (
                    <RecordLink
                      href={`/parts/${b.subPartId}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {b.subPartIpn ? `${b.subPartIpn} · ` : ""}
                      {b.subPartName}
                    </RecordLink>
                  ),
                },
                {
                  key: "qty",
                  header: "Quantity",
                  align: "right",
                  cell: (b) => (
                    <span className="font-mono">
                      {b.quantity} {b.subPartUnit ?? ""}
                    </span>
                  ),
                },
                {
                  key: "actions",
                  header: "Actions",
                  align: "right",
                  cell: (b) =>
                    hasPermission("PART:UPDATE") && editMode ? (
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        onClick={() =>
                          setConfirmDelete({
                            type: "bom",
                            id: b.id,
                            label: b.subPartName,
                          })
                        }
                        className="text-destructive"
                      >
                        Remove
                      </Button>
                    ) : null,
                },
              ]}
              renderMobileCard={(b) => (
                <div className="flex items-center justify-between gap-2">
                  <RecordLink
                    href={`/parts/${b.subPartId}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {b.subPartIpn ? `${b.subPartIpn} · ` : ""}
                    {b.subPartName}
                  </RecordLink>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[12px]">
                      {b.quantity} {b.subPartUnit ?? ""}
                    </span>
                    {hasPermission("PART:UPDATE") && editMode && (
                      <Button
                        type="button"
                        variant="destructive-outline"
                        size="xs"
                        onClick={() =>
                          setConfirmDelete({
                            type: "bom",
                            id: b.id,
                            label: b.subPartName,
                          })
                        }
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              )}
            />
          </Card>

          {whereUsed.length > 0 && (
            <Card className="space-y-3">
              <h3 className="text-[14px] font-semibold text-foreground">
                Included in Kits ({whereUsed.length})
              </h3>
              <div className="divide-y divide-border">
                {whereUsed.map((wu) => (
                  <div key={wu.id} className="flex items-center justify-between py-2 text-[13px]">
                    <RecordLink
                      href={`/parts/${wu.partId}`}
                      className="font-medium text-primary hover:underline"
                    >
                      Kit {wu.partId}
                    </RecordLink>
                    <span className="font-mono text-muted-foreground">Qty: {wu.quantity}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB: Variants */}
      {activeTab === "variants" && (
        <Card>
          {parentPart && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--border-brand)] bg-[var(--brand-tint)] px-3.5 py-2.5 text-[13px]">
              <div>
                <span className="text-muted-foreground">This item is a variant of </span>
                <RecordLink
                  href={`/parts/${parentPart.id}`}
                  className="font-mono font-semibold text-primary hover:underline"
                >
                  {parentPart.ipn} — {parentPart.name}
                </RecordLink>
              </div>
              <RecordLink
                href={`/parts/${parentPart.id}`}
                className="text-[12px] font-medium text-primary hover:underline"
              >
                View Parent →
              </RecordLink>
            </div>
          )}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[15px] font-semibold text-foreground">
                Product Variants ({variants.length})
              </h2>
              <p className="text-[12px] text-muted-foreground">
                Size, color, or model variations of this item.
              </p>
            </div>
            {hasPermission("PART:CREATE") && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setVariantSku(nextAvailableVariantSku(part.ipn, variants));
                  setVariantName(`${part.name} Variant ${variants.length + 1}`);
                  setVariantError(null);
                  setShowVariantModal(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Variant</span>
              </Button>
            )}
          </div>

          <div className="mt-4">
            <ResponsiveSubTable
              data={variants}
              getRowKey={(v) => v.id}
              emptyTitle="No variants defined"
              emptyDescription="Create variants when you sell multiple sizes, colors, or models of this item."
              columns={[
                {
                  key: "ipn",
                  header: "SKU / Code",
                  cell: (v) => (
                    <RecordLink
                      href={`/parts/${v.id}`}
                      className="font-mono text-[13px] font-medium text-primary hover:underline"
                    >
                      {v.ipn}
                    </RecordLink>
                  ),
                },
                {
                  key: "name",
                  header: "Variant Name",
                  cell: (v) => <span className="text-foreground">{v.name}</span>,
                },
                {
                  key: "status",
                  header: "Status",
                  align: "right",
                  cell: (v) => (
                    <StatusBadge
                      label={v.active ? "Active" : "Inactive"}
                      tone={v.active ? "success" : "neutral"}
                      showDot={false}
                    />
                  ),
                },
              ]}
              renderMobileCard={(v) => (
                <div className="flex items-center justify-between">
                  <div>
                    <RecordLink
                      href={`/parts/${v.id}`}
                      className="font-mono text-[13px] font-medium text-primary hover:underline"
                    >
                      {v.ipn}
                    </RecordLink>
                    <div className="text-[12px] text-foreground">{v.name}</div>
                  </div>
                  <StatusBadge
                    label={v.active ? "Active" : "Inactive"}
                    tone={v.active ? "success" : "neutral"}
                    showDot={false}
                  />
                </div>
              )}
            />
          </div>
        </Card>
      )}

      {/* TAB: Notes & Files */}
      {activeTab === "notes" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <h2 className="text-[15px] font-semibold text-foreground">
              Internal Notes ({notes.length})
            </h2>
            <p className="text-[12px] text-muted-foreground">
              Keep supplier remarks, warranty details, or handling instructions for staff.
            </p>

            <form onSubmit={handleAddNote} className="mt-3 space-y-2">
              <Textarea
                rows={3}
                required
                maxLength={5000}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Add a note for this item…"
              />
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={savingNote || !noteContent.trim()}>
                  {savingNote ? "Saving…" : "Save Note"}
                </Button>
              </div>
            </form>

            <div className="mt-4 space-y-2">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-[8px] border border-border bg-background p-3 text-[13px]"
                >
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{new Date(n.createdAt).toLocaleString()}</span>
                    {editMode && (
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        onClick={() =>
                          setConfirmDelete({
                            type: "note",
                            id: n.id,
                            label: "this note",
                          })
                        }
                        className="h-auto p-0 text-[var(--status-danger-fg)]"
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                  <p className="mt-1 text-foreground">{n.content}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="text-[15px] font-semibold text-foreground">
              Files & Manuals ({attachments.length})
            </h2>
            <p className="text-[12px] text-muted-foreground">
              Attach product manuals, warranty cards, or supplier quotes.
            </p>

            <form
              onSubmit={handleCreateAttachment}
              className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3"
            >
              <Input
                type="file"
                required
                onChange={(e) => setAttachmentFile(e.target.files?.[0] ?? null)}
              />
              <Input
                type="text"
                maxLength={500}
                value={attachmentComment}
                onChange={(e) => setAttachmentComment(e.target.value)}
                placeholder="Comment (optional)"
              />
              <Button type="submit" variant="outline" disabled={uploadingAttachment || !attachmentFile}>
                {uploadingAttachment ? "Uploading…" : "+ Attach File"}
              </Button>
            </form>

            <div className="mt-4 divide-y divide-border rounded-[8px] border border-border">
              {attachments.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-muted-foreground">
                  No files attached to this item yet.
                </div>
              ) : (
                attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between px-3.5 py-2.5 text-[13px]"
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      <div>
                        <div className="font-medium text-foreground">{att.fileName}</div>
                        {att.comment && (
                          <div className="text-[11px] text-muted-foreground">{att.comment}</div>
                        )}
                      </div>
                    </div>
                    <StatusBadge label={att.status} tone="success" showDot={false} />
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Modal: Quick Stock Operation */}
      <FormModal
        open={Boolean(stockOp)}
        onOpenChange={(open) => !open && setStockOp(null)}
        maxWidthClass="sm:max-w-md"
        title={
          stockOp?.type === "add"
            ? "Increase Stock"
            : stockOp?.type === "remove"
              ? "Remove Stock"
              : stockOp?.type === "count"
                ? "Stock Count"
                : "Move Stock"
        }
        error={opError}
        busy={opSaving}
        submitDisabled={stockOp?.type === "transfer" && !opLocationId}
        submitLabel={opSaving ? "Saving…" : "Confirm"}
        onSubmit={handleRunStockOp}
      >
        {stockOp?.type === "transfer" && (
          <FormField label="Destination Location" required>
            <Combobox
              value={opLocationId}
              onValueChange={setOpLocationId}
              placeholder="Select location…"
              searchPlaceholder="Search locations…"
              options={locations
                .filter((l) => !l.structural && l.id !== stockOp.item.locationId)
                .map((l) => ({ value: l.id, label: l.pathString }))}
            />
          </FormField>
        )}

        <FormField label={`Quantity (${part.unit})`} required>
          <Input
            type="number"
            step={stockOp?.item.serialNumber ? "1" : "any"}
            min={stockOp?.type === "count" ? "0" : "0.0001"}
            max={
              stockOp?.type === "remove" || stockOp?.type === "transfer"
                ? Number(stockOp.item.quantity)
                : undefined
            }
            required
            value={opQty}
            onChange={(e) => setOpQty(e.target.value)}
            className="font-mono"
          />
        </FormField>

        {stockOp?.type === "add" && <StockSourceField byOwner={suppliedByOwner} onChange={setSuppliedByOwner} />}
        {stockOp && hasPermission("STOCK:COST") && (
          <AddedUnitCostField
            item={stockOp.item}
            mode={stockOp.type}
            quantity={opQty}
            value={opUnitCost}
            onChange={setOpUnitCost}
          />
        )}

        <FormField label="Reason / Notes">
          <Input
            type="text"
            maxLength={500}
            value={opNotes}
            onChange={(e) => setOpNotes(e.target.value)}
            placeholder="e.g. Walk-in sale, damaged, restock…"
          />
        </FormField>
      </FormModal>

      {/* Modal: Create Variant */}
      <FormModal
        open={showVariantModal}
        onOpenChange={setShowVariantModal}
        maxWidthClass="sm:max-w-md"
        title="Create Product Variant"
        error={variantError}
        busy={savingVariant}
        submitDisabled={variantIpnCheck.isTaken}
        submitLabel={savingVariant ? "Creating…" : "Create"}
        onSubmit={handleCreateVariant}
      >
        <FormField
          label="Variant SKU"
          required
          reserveFeedbackSpace
          error={variantIpnCheck.conflictMessage || undefined}
          hint={variantIpnCheck.hintText}
        >
          <Input
            type="text"
            maxLength={100}
            required
            value={variantSku}
            onChange={(e) => {
              setVariantSku(e.target.value.toUpperCase());
              setVariantError(null);
            }}
            placeholder="EL-002"
            className="font-mono uppercase"
          />
        </FormField>
        <FormField label="Variant Name" required>
          <Input
            type="text"
            maxLength={200}
            required
            value={variantName}
            onChange={(e) => setVariantName(e.target.value)}
          />
        </FormField>
      </FormModal>

      {/* Modal: Edit Item */}
      <FormModal
        open={showEditModal}
        onOpenChange={setShowEditModal}
        title={`Edit Item · ${part.ipn}`}
        error={editError}
        busy={savingEdit}
        submitDisabled={editIpnCheck.isTaken}
        submitLabel={savingEdit ? "Saving…" : "Save Changes"}
        onSubmit={handleSaveEdit}
      >
        <div className="grid grid-cols-2 gap-3">
          <FormField
            label="SKU / Item Code"
            required
            reserveFeedbackSpace
            error={editFieldErrors.ipn || editIpnCheck.conflictMessage || undefined}
            hint={!editFieldErrors.ipn ? editIpnCheck.hintText : undefined}
          >
            <Input
              type="text"
              maxLength={100}
              required
              value={editForm.ipn}
              onChange={(e) => {
                setEditForm({ ...editForm, ipn: e.target.value.toUpperCase() });
                setEditFieldErrors((p) => ({ ...p, ipn: "" }));
              }}
              className="font-mono uppercase"
            />
          </FormField>
          <FormField label="Barcode" error={editFieldErrors.barcode}>
            <Input
              type="text"
              maxLength={128}
              value={editForm.barcode}
              onChange={(e) => setEditForm({ ...editForm, barcode: e.target.value })}
              placeholder="Defaults to SKU"
              className="font-mono"
            />
          </FormField>
        </div>
        <FormField label="Item Name" required error={editFieldErrors.name}>
          <Input
            type="text"
            maxLength={200}
            required
            value={editForm.name}
            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
          />
        </FormField>
        <FormField label="Description" error={editFieldErrors.description}>
          <Input
            type="text"
            maxLength={2000}
            value={editForm.description}
            onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
          />
        </FormField>
        <FormField label="Category">
          <Combobox
            value={editForm.categoryId}
            onValueChange={(val) => setEditForm({ ...editForm, categoryId: val })}
            placeholder="Uncategorized"
            searchPlaceholder="Search categories…"
            options={[
              { value: "", label: "Uncategorized" },
              ...categories.map((c) => ({
                value: c.id,
                label: `${c.pathString} ${c.structural ? "(Folder)" : ""}`,
                disabled: c.structural,
              })),
            ]}
          />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Unit" error={editFieldErrors.unit}>
            <Input
              type="text"
              maxLength={32}
              value={editForm.unit}
              onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })}
              className="font-mono"
            />
          </FormField>
          {editForm.virtual ? (
            <>
              <FormField
                label="Duration (min)"
                required
                error={editFieldErrors.durationMins || editFieldErrors.serviceDurationMins}
              >
                <Input
                  type="number"
                  min="5"
                  max="1440"
                  value={editForm.durationMins}
                  onChange={(e) => setEditForm({ ...editForm, durationMins: e.target.value })}
                  className="font-mono"
                />
              </FormField>
              <FormField
                label="Buffer After (min)"
                error={editFieldErrors.bufferMins || editFieldErrors.serviceBufferMins}
              >
                <Input
                  type="number"
                  min="0"
                  max="240"
                  value={editForm.bufferMins}
                  onChange={(e) => setEditForm({ ...editForm, bufferMins: e.target.value })}
                  className="font-mono"
                />
              </FormField>
            </>
          ) : (
          <FormField label="Reorder Point" error={editFieldErrors.minimumStock}>
            <Input
              type="number"
              step={editForm.trackable ? "1" : "any"}
              min="0"
              value={editForm.minimumStock}
              onChange={(e) => setEditForm({ ...editForm, minimumStock: e.target.value })}
              className="font-mono"
            />
          </FormField>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label={`Cost Price (${currency})`} error={editFieldErrors.costPrice}>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={editForm.costPrice}
              onChange={(e) => setEditForm({ ...editForm, costPrice: e.target.value })}
              className="font-mono"
            />
          </FormField>
          <FormField label={`Selling Price (${currency})`} error={editFieldErrors.sellingPrice}>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={editForm.sellingPrice}
              onChange={(e) => setEditForm({ ...editForm, sellingPrice: e.target.value })}
              className="font-mono"
            />
          </FormField>
          <FormField label="Tax %" error={editFieldErrors.taxRate}>
            <Input
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={editForm.taxRate}
              onChange={(e) => setEditForm({ ...editForm, taxRate: e.target.value })}
              className="font-mono"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-[8px] border border-border bg-background p-3 text-[12px]">
          {[
            { key: "active", label: "Active" },
            { key: "salable", label: "For Sale" },
            ...(editForm.virtual
              ? []
              : [
                  { key: "purchaseable", label: "Purchased from Suppliers" },
                  { key: "trackable", label: "Track Serial Numbers" },
                  ...(hasFeature("MANUFACTURING")
                    ? [{ key: "assembly", label: "Kit / Bundle" }]
                    : []),
                ]),
            // Goods can become a service; the server rejects the reverse.
            ...(isService ? [] : [{ key: "virtual", label: "Convert to Service (permanent)" }]),
          ].map((opt) => (
            <label key={opt.key} className="flex cursor-pointer items-center gap-2 text-foreground">
              <Checkbox
                checked={Boolean(editForm[opt.key as keyof typeof editForm])}
                onCheckedChange={(v) => setEditForm({ ...editForm, [opt.key]: Boolean(v) })}
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      </FormModal>

      {/* Confirm Delete Spec / BOM Item / Note */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
        title="Confirm removal"
        description={
          <>
            Are you sure you want to remove{" "}
            <strong className="text-foreground">{confirmDelete?.label}</strong>? This action
            cannot be undone.
          </>
        }
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!confirmDelete) return;
          const target = confirmDelete;
          setConfirmDelete(null);
          if (target.type === "param") {
            await handleDeleteParameter(target.id);
          } else if (target.type === "note") {
            await handleDeleteNote(target.id);
          } else if (target.type === "bom") {
            try {
              await apiFetch(`/api/v1/bom-items/${target.id}`, { method: "DELETE" });
              toast.success("Item removed from kit");
              await loadAll();
            } catch (err) {
              toastApiError(err, "Failed to remove item from kit");
            }
          }
        }}
      />
    </div>
  );
}
