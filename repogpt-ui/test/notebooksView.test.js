import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }) =>
    React.createElement("a", { href, ...props }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "mock-token" } },
      }),
      getUser: async () => ({
        data: { user: { email: "dev@example.com" } },
      }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
      signOut: async () => ({}),
    },
  }),
}));

import { listNotebooks } from "@/lib/api";
import NotebooksView from "@/components/notebooks/NotebooksView";

describe("NotebooksView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders loading skeleton state", () => {
    const html = renderToStaticMarkup(
      React.createElement(NotebooksView, { initialLoading: true })
    );
    expect(html).toContain('aria-label="Loading notebooks"');
    expect(html).toContain("New notebook");
  });

  it("renders empty state when mocked fetch returns []", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [],
      })
    );

    const notebooks = await listNotebooks();
    const html = renderToStaticMarkup(
      React.createElement(NotebooksView, {
        initialNotebooks: notebooks,
        initialLoading: false,
      })
    );

    expect(html).toContain("Create your first notebook");
    expect(html).toContain("0 / 10 notebooks");
    expect(html).toContain("Delete my data");
    expect(html).toContain('/privacy');
    expect(html).toContain('/terms');
    expect(html).not.toContain("Legacy repo chat");
  });

  it("renders notebook cards when mocked fetch returns notebooks", async () => {
    const mockData = [
      {
        id: "11111111-1111-1111-1111-111111111111",
        title: "Auth Architecture",
        description: "Supabase JWT + FastAPI dependency check",
        source_count: 2,
        created_at: "2026-12-20T10:00:00Z",
        updated_at: "2026-12-20T10:00:00Z",
      },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockData,
      })
    );

    const notebooks = await listNotebooks();
    const html = renderToStaticMarkup(
      React.createElement(NotebooksView, {
        initialNotebooks: notebooks,
        initialLoading: false,
      })
    );

    expect(html).toContain("Auth Architecture");
    expect(html).toContain("Supabase JWT + FastAPI dependency check");
    expect(html).toContain("2 sources");
    expect(html).toContain(
      '/app/notebooks/11111111-1111-1111-1111-111111111111'
    );
  });

  it("renders error state with Retry when mocked fetch fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({ detail: "Database temporarily down" }),
      })
    );

    let errMsg = "";
    try {
      await listNotebooks();
    } catch (err) {
      errMsg = err.message;
    }

    const html = renderToStaticMarkup(
      React.createElement(NotebooksView, {
        initialNotebooks: [],
        initialLoading: false,
        initialError: errMsg,
      })
    );

    expect(html).toContain("Unable to load notebooks");
    expect(html).toContain("Database temporarily down");
    expect(html).toContain("Retry");
  });
});
