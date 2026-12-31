import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TenantFeaturesSheet } from "../tenant-features-sheet";

const tenant = (id: string) => ({ id, name: id, slug: id });
const feature = (featureKey: string) => ({
  featureKey, type: "BOOLEAN", enabled: true, limitValue: null, source: "PLAN",
  overrideReason: null, overrideExpiresAt: null, description: "",
});
const sheet = (id: string) => (
  <TenantFeaturesSheet apiBase="/api" tenant={a[id]!} open onOpenChange={vi.fn()} />
);
const a: Record<string, ReturnType<typeof tenant>> = { t1: tenant("t1"), t2: tenant("t2") };

describe("TenantFeaturesSheet", () => {
  const originalFetch = globalThis.fetch;
  let pending: { url: string; reply: (body: unknown, status?: number) => Promise<void> }[];

  beforeEach(() => {
    pending = [];
    globalThis.fetch = vi.fn((url: string) => new Promise<Response>((resolve) => {
      pending.push({
        url,
        reply: (body, status = 200) => act(async () => {
          resolve(new Response(JSON.stringify(body), { status }));
          await new Promise((done) => setTimeout(done, 0));
        }),
      });
    })) as unknown as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it.each([[[feature("OLD")], 200], [{ message: "Old failure" }, 500]])(
    "ignores a superseded response",
    async (body, status) => {
      const { rerender } = render(sheet("t1"));
      rerender(sheet("t2"));
      await pending[0]!.reply(body, status);
      expect(screen.getByText(/Loading feature entitlements/)).toBeInTheDocument();
      await pending[1]!.reply([feature("NEW")]);
      expect(screen.getByText("NEW")).toBeInTheDocument();
      expect(screen.queryByText(/OLD|Old failure/)).not.toBeInTheDocument();
    }
  );

  it("clears the previous tenant and ignores a reload from its late override", async () => {
    const { rerender } = render(sheet("t1"));
    await pending[0]!.reply([feature("OLD")]);
    fireEvent.click(screen.getByRole("switch"));
    rerender(sheet("t2"));
    expect(screen.queryByText("OLD")).not.toBeInTheDocument();
    await pending[2]!.reply([feature("NEW")]);
    await pending[1]!.reply({});
    expect(pending.map((p) => p.url)).toEqual([
      "/api/tenants/t1/features", "/api/tenants/t1/features/OLD", "/api/tenants/t2/features",
    ]);
    expect(screen.getByText("NEW")).toBeInTheDocument();
  });
});
