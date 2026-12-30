"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Button,
  cn,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from "@ims/ui";
import { DEFAULT_THEME } from "@/lib/constants/themes";
import { Printer, Share2 } from "lucide-react";
import { printA4HtmlElement } from "@/lib/print-html";

export interface PrintDocumentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dialogTitle: string;
  documentTitle: string;
  printRef: React.RefObject<HTMLDivElement | null>;
  extraCss?: string;
  printLabel?: string;
  maxWidthClass?: string;
  loading?: boolean;
  emptyState?: React.ReactNode;
  pdfUrl?: string;
  pdfFilename?: string;
  shareTitle?: string;
  shareText?: string;
  children?: React.ReactNode;
}

/**
 * Shared single-scroll A4 printable document preview dialog with native device Share and Print actions.
 */
export function PrintDocumentDialog({
  open,
  onOpenChange,
  dialogTitle,
  documentTitle,
  printRef,
  extraCss = "",
  printLabel = "Print / Save PDF",
  maxWidthClass = "sm:max-w-3xl",
  loading = false,
  emptyState,
  pdfUrl,
  pdfFilename,
  shareTitle,
  shareText,
  children,
}: PrintDocumentDialogProps) {
  const cachedPdfRef = useRef<Blob | null>(null);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    cachedPdfRef.current = null;
    if (!open || !pdfUrl || loading || emptyState) return;
    let active = true;
    fetch(pdfUrl)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (active && blob && blob.size > 0) {
          cachedPdfRef.current = blob;
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, pdfUrl, loading, emptyState]);

  function handlePrint() {
    printA4HtmlElement(printRef.current, documentTitle, extraCss);
  }

  function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function resolvePdfBlob(): Promise<Blob | null> {
    if (cachedPdfRef.current) return cachedPdfRef.current;
    if (!pdfUrl) return null;
    try {
      const res = await fetch(pdfUrl);
      if (!res.ok) return null;
      const blob = await res.blob();
      if (blob.size > 0) {
        cachedPdfRef.current = blob;
        return blob;
      }
      return null;
    } catch {
      return null;
    }
  }

  async function handleShare() {
    setSharing(true);
    const filename = pdfFilename || `${documentTitle.replace(/[^a-zA-Z0-9._-]+/g, "-")}.pdf`;
    const title = shareTitle || documentTitle;
    const text = shareText || documentTitle;

    try {
      const blob = await resolvePdfBlob();
      const nav = typeof navigator !== "undefined" ? navigator : undefined;

      if (nav && typeof nav.share === "function") {
        if (blob && typeof File !== "undefined") {
          const file = new File([blob], filename, { type: "application/pdf" });
          if (typeof nav.canShare === "function" && nav.canShare({ files: [file] })) {
            await nav.share({ title, text, files: [file] });
            return;
          }
        }
        await nav.share({
          title,
          text,
          url: typeof window !== "undefined" ? window.location.href : undefined,
        });
        return;
      }

      if (blob) {
        downloadBlob(blob, filename);
        toast.success("PDF downloaded", {
          description: "Device sharing is not supported in this browser — PDF saved instead.",
        });
        return;
      }

      if (nav?.clipboard && typeof window !== "undefined") {
        await nav.clipboard.writeText(window.location.href);
        toast.success("Link copied to clipboard");
        return;
      }

      toast.info("Use Print / Save PDF to export this document");
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      const blob = cachedPdfRef.current;
      if (blob) {
        downloadBlob(blob, filename);
        toast.success("PDF downloaded");
      } else {
        toast.error("Unable to share document");
      }
    } finally {
      setSharing(false);
    }
  }

  const disabled = loading || Boolean(emptyState);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-h-[90vh] sm:p-0",
          maxWidthClass
        )}
      >
        <DialogHeader className="shrink-0 px-5 pt-4 pb-3 pr-10">
          <DialogTitle>{dialogTitle}</DialogTitle>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto bg-muted/30 p-4 sm:p-6">
          {loading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading document…
            </div>
          ) : emptyState ? (
            emptyState
          ) : (
            // Documents are shown as printed: always on white paper, whatever the theme.
            <div
              data-theme={DEFAULT_THEME}
              className="rounded-lg border border-border bg-white p-6 text-gray-900 shadow-xs"
            >
              <div ref={printRef}>{children}</div>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 px-5 py-3">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleShare()}
            disabled={disabled || sharing}
          >
            <Share2 className="h-4 w-4" />
            <span>{sharing ? "Sharing…" : "Share"}</span>
          </Button>
          <Button type="button" onClick={handlePrint} disabled={disabled}>
            <Printer className="h-4 w-4" />
            <span>{printLabel}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
