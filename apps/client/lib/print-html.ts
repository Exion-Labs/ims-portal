export function printA4HtmlElement(
  element: HTMLElement | null,
  documentTitle: string,
  extraCss = ""
): void {
  if (!element) return;
  const html = element.innerHTML;
  // The title can contain names that users typed.
  const title = documentTitle.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  // Browsers print the page URL, title and date in the page margin. A zero margin leaves no room for
  // them, so .print-frame supplies the 16mm spacing: its thead and tfoot repeat on every page.
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <style>
      @page { size: A4; margin: 0; }
      * { box-sizing: border-box; }
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; margin: 0; padding: 0; font-size: 13px; line-height: 1.45; }
      table { width: 100%; border-collapse: collapse; margin-top: 16px; }
      th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #4b5563; border-bottom: 1px solid #d1d5db; padding: 8px 6px; }
      td { padding: 8px 6px; border-bottom: 1px solid #f3f4f6; vertical-align: top; }
      .num { text-align: right; font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
      .doc-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 14px; margin-bottom: 18px; }
      .doc-org { font-size: 20px; font-weight: 700; }
      .doc-title { font-size: 20px; font-weight: 700; letter-spacing: 0.04em; text-align: right; }
      .doc-meta { text-align: right; font-size: 12px; color: #4b5563; margin-top: 4px; }
      .doc-grid { display: flex; justify-content: space-between; gap: 24px; margin-bottom: 18px; }
      .doc-box-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #6b7280; margin-bottom: 4px; }
      .doc-totals { margin-top: 18px; margin-left: auto; width: 320px; font-size: 13px; }
      .doc-totals-row { display: flex; justify-content: space-between; padding: 3px 0; }
      .doc-totals-grand { border-top: 2px solid #111827; margin-top: 6px; padding-top: 8px; font-weight: 700; font-size: 15px; display: flex; justify-content: space-between; }
      .doc-footer { margin-top: 28px; border-top: 1px solid #e5e7eb; padding-top: 12px; font-size: 12px; color: #6b7280; display: flex; justify-content: space-between; }
      .print-frame { margin: 0; table-layout: fixed; }
      .print-frame > * > tr > td { border: 0; padding: 0 16mm; }
      .print-frame > thead > tr > td, .print-frame > tfoot > tr > td { height: 16mm; }
      ${extraCss}
    </style>
  </head>
  <body>
    <table class="print-frame" role="presentation">
      <thead><tr><td></td></tr></thead>
      <tfoot><tr><td></td></tr></tfoot>
      <tbody><tr><td>${html}</td></tr></tbody>
    </table>
  </body>
</html>`);
  doc.close();
  iframe.contentWindow?.focus();
  iframe.contentWindow?.print();
  setTimeout(() => {
    if (document.body.contains(iframe)) {
      document.body.removeChild(iframe);
    }
  }, 500);
}
