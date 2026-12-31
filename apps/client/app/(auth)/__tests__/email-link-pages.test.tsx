import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AcceptInvitePage from "../accept-invite/page";
import ResetPasswordPage from "../reset-password/page";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

describe("pages opened from emailed links", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    window.history.replaceState(null, "", "/");
    vi.clearAllMocks();
  });

  function fillPasswords(first: string, second = first) {
    fireEvent.change(screen.getByLabelText(/New Password/), { target: { value: first } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/), { target: { value: second } });
    fireEvent.click(screen.getByRole("button", { name: "Change Password" }));
  }

  it("resets the password and removes the token from the address bar", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    window.history.replaceState(null, "", "/reset-password?token=abc123");

    render(<React.StrictMode><ResetPasswordPage /></React.StrictMode>);
    expect(window.location.search).toBe("");

    fillPasswords("NewPass123!", "Different1!");
    expect(fetchMock).not.toHaveBeenCalled();
    fillPasswords("NewPass123!");

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/login"));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      resetToken: "abc123",
      newPassword: "NewPass123!",
    });
  });

  it("shows the API error for an expired link and offers a new one", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Password reset token has expired." }), { status: 400 })
    ) as unknown as typeof fetch;
    window.history.replaceState(null, "", "/reset-password?token=old");

    render(<ResetPasswordPage />);
    fillPasswords("NewPass123!");
    expect(await screen.findByText("Password reset token has expired.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Request a new link" })).toHaveAttribute("href", "/forgot-password");
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("explains when the reset link has no token", () => {
    window.history.replaceState(null, "", "/reset-password");
    render(<ResetPasswordPage />);
    expect(screen.getByText(/reset link is incomplete/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Change Password" })).not.toBeInTheDocument();
  });

  it("fills the invitation token from the link and removes it from the address bar", async () => {
    window.history.replaceState(null, "", "/accept-invite?token=inv-1");
    render(<AcceptInvitePage />);
    await waitFor(() => expect(screen.getByLabelText(/Invitation Token/)).toHaveValue("inv-1"));
    expect(window.location.search).toBe("");
  });
});
