import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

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
      getUser: async () => ({
        data: { user: { email: "dev@example.com" } },
      }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
      signOut: async () => ({ error: null }),
    },
  }),
}));

import NotebooksView from "@/components/notebooks/NotebooksView";

describe("NotebooksView", () => {
  it("renders loading skeleton state", () => {
    const html = renderToStaticMarkup(
      React.createElement(NotebooksView, {
        initialLoading: true,
        initialNotebooks: [],
      })
    );

    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Your notebooks");
  });

  it("renders empty state when loaded with []", () => {
    const html = renderToStaticMarkup(
      React.createElement(NotebooksView, {
        initialLoading: false,
        initialNotebooks: [],
        initialMe: {
          usage: { notebooks: 0, queries_today: 0, chunks: 0 },
          limits: { max_notebooks_per_user: 10, max_queries_per_day: 50 },
        },
      })
    );

    expect(html).toContain("Create your first notebook");
    expect(html).toContain("Paste a GitHub repo");
    expect(html).toContain("Drop a document");
    expect(html).toContain("Start an empty notebook");
    expect(html).toContain("0 / 10");
    expect(html).toContain("0 / 50");
    expect(html).toContain("Privacy &amp; Data");
  });

  it("renders Continue featured card, standard cards, real quota meters, and never shows 'No description'", () => {
    const html = renderToStaticMarkup(
      React.createElement(NotebooksView, {
        initialLoading: false,
        initialMe: {
          usage: { notebooks: 2, queries_today: 7, chunks: 1240 },
          limits: { max_notebooks_per_user: 10, max_queries_per_day: 50 },
        },
        initialNotebooks: [
          {
            id: "nb-older",
            title: "Backend Architecture",
            description: null,
            source_count: 1,
            created_at: "2026-04-01T10:00:00Z",
            updated_at: "2026-04-02T10:00:00Z",
            stats: {
              source_count: 1,
              repo_count: 1,
              document_count: 0,
              chunk_count: 420,
              active_jobs: 0,
              failed_sources: 0,
              last_activity_at: "2026-04-02T10:00:00Z",
              overview_status: "none",
              overview_snippet: null,
              mindmap_preview: [],
            },
          },
          {
            id: "nb-active",
            title: "RepoGPT Core",
            description: "",
            source_count: 2,
            created_at: "2026-04-01T10:00:00Z",
            updated_at: "2026-04-12T10:00:00Z",
            stats: {
              source_count: 2,
              repo_count: 1,
              document_count: 1,
              chunk_count: 820,
              active_jobs: 1,
              failed_sources: 0,
              last_activity_at: "2026-04-12T12:00:00Z",
              overview_status: "ready",
              overview_snippet: "FastAPI backend with pgvector hybrid retrieval.",
              mindmap_preview: [
                { id: "n1", label: "Core", depth: 0, parent_id: null },
                { id: "n2", label: "Retrieval", depth: 1, parent_id: "n1" },
              ],
            },
          },
        ],
      })
    );

    expect(html).toContain("Continue");
    expect(html).toContain('data-notebook-card="continue"');
    expect(html).toContain("RepoGPT Core");
    expect(html).toContain("Backend Architecture");
    expect(html).toContain("FastAPI backend with pgvector hybrid retrieval.");
    expect(html).toContain("Indexing");
    expect(html).toContain("1 repo · 1 doc · 820 chunks");
    expect(html).toContain("2 / 10");
    expect(html).toContain("7 / 50");
    expect(html).toContain("1,240 chunks indexed");
    expect(html).toContain("/app/notebooks/nb-active");
    expect(html).toContain("/app/notebooks/nb-older");
    expect(html).not.toContain("No description");
    // Only a single primary New notebook button in the header (not duplicated in sidebar)
    const newMatches = html.match(/>New notebook</g) || [];
    expect(newMatches.length).toBe(1);
  });

  it("renders error state with Retry when fetch fails", () => {
    const html = renderToStaticMarkup(
      React.createElement(NotebooksView, {
        initialLoading: false,
        initialNotebooks: [],
        initialError: "Database temporarily down",
      })
    );

    expect(html).toContain("Could not load notebooks");
    expect(html).toContain("Database temporarily down");
    expect(html).toContain("Retry");
  });
});
