import "@testing-library/jest-dom/vitest";
import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQueryClient } from "@/test-utils/render";
import { NotificationBell } from "../notification-bell";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn(), refresh: vi.fn() }),
}));

const mockApiFetch = vi.fn();

vi.mock("@ims/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ims/api-client")>();
  return {
    ...actual,
    apiFetch: (...args: unknown[]) => mockApiFetch(...args),
  };
});

describe("NotificationBell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders unread badge, loads paginated notifications, supports View more, and marks read", async () => {
    const firstPage = {
      items: [
        {
          id: "n-1",
          type: "LOW_STOCK_ALERT",
          severity: "WARNING",
          title: "Low stock: M3 Hex Bolt",
          message: "M3 Hex Bolt dropped to 4 available (minimum 10).",
          entityType: "PART",
          entityId: "part-1",
          actionUrl: "/parts/part-1",
          readAt: null,
          createdAt: new Date().toISOString(),
        },
      ],
      nextCursor: "cursor-1",
      hasMore: true,
      unreadCount: 2,
    };

    const secondPage = {
      items: [
        {
          id: "n-2",
          type: "OUT_OF_STOCK_ALERT",
          severity: "CRITICAL",
          title: "Out of stock: 10k Resistor",
          message: "10k Resistor is out of stock.",
          entityType: "PART",
          entityId: "part-2",
          actionUrl: "/parts/part-2",
          readAt: null,
          createdAt: new Date(Date.now() - 60_000).toISOString(),
        },
      ],
      nextCursor: null,
      hasMore: false,
      unreadCount: 2,
    };

    mockApiFetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/v1/notifications/stream-ticket")) {
        return Promise.resolve({ ticket: "ticket-1" });
      }
      if (url.startsWith("/api/v1/notifications?") && url.includes("cursor=cursor-1")) {
        return Promise.resolve(secondPage);
      }
      if (url.startsWith("/api/v1/notifications?")) {
        return Promise.resolve(firstPage);
      }
      if (url === "/api/v1/notifications/n-1/read" && init?.method === "PATCH") {
        return Promise.resolve(undefined);
      }
      if (url === "/api/v1/notifications/read-all" && init?.method === "POST") {
        return Promise.resolve({ markedCount: 2 });
      }
      return Promise.resolve({});
    });

    renderWithQueryClient(<NotificationBell />);

    const badge = await screen.findByTestId("notification-unread-badge");
    expect(badge).toHaveTextContent("2");

    fireEvent.click(screen.getByRole("button", { name: /Notifications/i }));

    expect(await screen.findByText("Low stock: M3 Hex Bolt")).toBeInTheDocument();

    const viewMore = await screen.findByRole("button", { name: "View more" });
    fireEvent.click(viewMore);

    expect(await screen.findByText("Out of stock: 10k Resistor")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View more" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Low stock: M3 Hex Bolt"));

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith(
        "/api/v1/notifications/n-1/read",
        { method: "PATCH" }
      );
    });
    expect(mockPush).toHaveBeenCalledWith("/parts/part-1");
  });

  it("supports Mark all read", async () => {
    mockApiFetch.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/v1/notifications/stream-ticket")) {
        return Promise.resolve({ ticket: "ticket-1" });
      }
      if (url.startsWith("/api/v1/notifications?")) {
        return Promise.resolve({
          items: [
            {
              id: "n-1",
              type: "LOW_STOCK_ALERT",
              severity: "WARNING",
              title: "Low stock: Washer",
              message: "Washer dropped to 2 available.",
              entityType: "PART",
              entityId: "part-1",
              actionUrl: "/parts/part-1",
              readAt: null,
              createdAt: new Date().toISOString(),
            },
          ],
          nextCursor: null,
          hasMore: false,
          unreadCount: 1,
        });
      }
      if (url === "/api/v1/notifications/read-all" && init?.method === "POST") {
        return Promise.resolve({ markedCount: 1 });
      }
      return Promise.resolve({});
    });

    renderWithQueryClient(<NotificationBell />);

    await screen.findByTestId("notification-unread-badge");
    fireEvent.click(screen.getByRole("button", { name: /Notifications/i }));

    const markAllBtn = await screen.findByRole("button", { name: /Mark all read/i });
    fireEvent.click(markAllBtn);

    await waitFor(() => {
      expect(mockApiFetch).toHaveBeenCalledWith("/api/v1/notifications/read-all", {
        method: "POST",
      });
    });
  });
});
