import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { printA4HtmlElement } from "../print-html";

describe("printA4HtmlElement", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("no-ops when element is null", () => {
    printA4HtmlElement(null, "Empty");
    expect(document.querySelectorAll("iframe")).toHaveLength(0);
  });

  it("writes printable HTML into a hidden iframe, prints, and cleans up", () => {
    const container = document.createElement("div");
    container.innerHTML = "<p>Invoice #100</p>";

    const docMock = {
      open: vi.fn(),
      write: vi.fn(),
      close: vi.fn(),
    };
    const focusMock = vi.fn();
    const printMock = vi.fn();

    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName === "iframe") {
        Object.defineProperty(el, "contentWindow", {
          value: {
            document: docMock,
            focus: focusMock,
            print: printMock,
          },
        });
      }
      return el;
    });

    printA4HtmlElement(container, "Invoice - 100 </title><script>", ".num { text-align: right; }");

    expect(docMock.open).toHaveBeenCalledTimes(1);
    expect(docMock.write).toHaveBeenCalledWith(expect.stringContaining("<title>Invoice - 100 &lt;/title>&lt;script></title>"));
    expect(docMock.write).toHaveBeenCalledWith(expect.stringContaining("<p>Invoice #100</p>"));
    expect(docMock.write).toHaveBeenCalledWith(expect.stringContaining(".num { text-align: right; }"));
    expect(docMock.close).toHaveBeenCalledTimes(1);
    expect(focusMock).toHaveBeenCalledTimes(1);
    expect(printMock).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll("iframe")).toHaveLength(1);

    vi.advanceTimersByTime(500);
    expect(document.querySelectorAll("iframe")).toHaveLength(0);
  });
});
