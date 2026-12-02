import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlatformPage from "../page";

describe("PlatformPage", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("renders platform login screen when unauthenticated and handles login", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Unauthorized" }), { status: 401 })
    ) as unknown as typeof fetch;

    render(<PlatformPage />);
    await waitFor(() => expect(screen.getByText(/Sign in with your operator account/i)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Sign In/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Sign In/i })).toBeInTheDocument());
  });
});
