import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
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
      getUser: async () => ({ data: { user: { email: "dev@example.com" } } }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
      signOut: async () => ({ error: null }),
    },
  }),
}));

import CommandPalette from "@/components/app/CommandPalette";
import DataPrivacyDialog from "@/components/app/DataPrivacyDialog";
import CreateFromSourceDialog from "@/components/notebooks/CreateFromSourceDialog";
import MindMapPreviewSvg from "@/components/notebooks/MindMapPreviewSvg";
import { DeleteNotebookDialog } from "@/components/notebooks/NotebookDialogs";
import {
  filterAndSortNotebooks,
  getCardSubtitle,
  pickClosestMeterKey,
  readDashboardPrefs,
  readSidebarCollapsed,
  selectContinueNotebook,
  suggestTitleFromInput,
  writeDashboardPrefs,
} from "@/lib/dashboardUtils";
import {
  validateDocumentFile,
  validateGitHubRepoUrl,
} from "@/lib/sourceValidation";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UI_ROOT = path.resolve(__dirname, "..");

describe("dashboardUtils", () => {
  it("selects Continue notebook by latest stats.last_activity_at over updated_at", () => {
    const a = {
      id: "a",
      updated_at: "2026-04-05T00:00:00Z",
      stats: { last_activity_at: "2026-04-12T00:00:00Z" },
    };
    const b = {
      id: "b",
      updated_at: "2026-04-10T00:00:00Z",
      stats: { last_activity_at: "2026-04-10T00:00:00Z" },
    };
    expect(selectContinueNotebook([b, a])?.id).toBe("a");
    expect(selectContinueNotebook([])).toBeNull();
  });

  it("filters, excludes Continue id, and sorts cleanly by recent, name, and sources", () => {
    const list = [
      {
        id: "1",
        title: "Zeta",
        source_count: 1,
        stats: { source_count: 1, last_activity_at: "2026-04-01T00:00:00Z" },
      },
      {
        id: "2",
        title: "Alpha",
        source_count: 4,
        stats: {
          source_count: 4,
          last_activity_at: "2026-04-10T00:00:00Z",
          overview_snippet: "Vector search service",
        },
      },
    ];

    expect(filterAndSortNotebooks(list, { excludeId: "2" }).map((n) => n.id)).toEqual(["1"]);
    expect(filterAndSortNotebooks(list, { searchQuery: "vector" }).map((n) => n.id)).toEqual(["2"]);
    expect(filterAndSortNotebooks(list, { sortBy: "name" }).map((n) => n.title)).toEqual([
      "Alpha",
      "Zeta",
    ]);
    expect(filterAndSortNotebooks(list, { sortBy: "sources" }).map((n) => n.id)).toEqual(["2", "1"]);
  });

  it("never falls back to 'No description'", () => {
    expect(getCardSubtitle({ description: "", stats: {} })).not.toMatch(/no description/i);
    expect(
      getCardSubtitle({
        description: null,
        stats: { overview_snippet: "API routes summary" },
      })
    ).toBe("API routes summary");
  });

  it("highlights only the quota meter closest to its limit", () => {
    expect(
      pickClosestMeterKey([
        { key: "notebooks", used: 9, limit: 10 },
        { key: "queries", used: 5, limit: 50 },
      ])
    ).toBe("notebooks");

    expect(
      pickClosestMeterKey([
        { key: "notebooks", used: 2, limit: 10 },
        { key: "queries", used: 45, limit: 50 },
      ])
    ).toBe("queries");
  });

  it("derives readable notebook titles from repo URLs and document names", () => {
    expect(
      suggestTitleFromInput({
        mode: "repo",
        repoUrl: "https://github.com/fastapi/fastapi.git",
      })
    ).toBe("fastapi");
    expect(
      suggestTitleFromInput({
        mode: "document",
        fileName: "system_architecture-v2.pdf",
      })
    ).toBe("system architecture v2");
  });

  it("handles missing or throwing localStorage without crashing", () => {
    expect(readDashboardPrefs()).toEqual({ sortBy: "recent", viewMode: "grid" });
    expect(readSidebarCollapsed()).toBe(false);
    expect(() => writeDashboardPrefs({ sortBy: "name", viewMode: "list" })).not.toThrow();
  });
});

describe("Dashboard dialogs and visual components", () => {
  it("renders CommandPalette notebooks and actions cleanly when open", () => {
    const html = renderToStaticMarkup(
      React.createElement(CommandPalette, {
        open: true,
        onClose: vi.fn(),
        notebooks: [
          {
            id: "nb-1",
            title: "Query Pipeline",
            stats: { last_activity_at: "2026-04-12T10:00:00Z" },
          },
        ],
        viewMode: "grid",
        onNewNotebook: vi.fn(),
        onToggleViewMode: vi.fn(),
        onOpenPrivacy: vi.fn(),
        onSignOut: vi.fn(),
      })
    );

    expect(html).toContain("Query Pipeline");
    expect(html).toContain("New notebook");
    expect(html).toContain("Switch to list view");
    expect(html).toContain("Data &amp; privacy");
    expect(html).toContain("Sign out");
    expect(
      renderToStaticMarkup(
        React.createElement(CommandPalette, { open: false, onClose: vi.fn() })
      )
    ).toBe("");
  });

  it("requires typed DELETE confirmation path in DataPrivacyDialog and exact name in DeleteNotebookDialog", () => {
    const privacyHtml = renderToStaticMarkup(
      React.createElement(DataPrivacyDialog, {
        open: true,
        onClose: vi.fn(),
      })
    );
    expect(privacyHtml).toContain("Data &amp; privacy");
    expect(privacyHtml).toContain("Delete my data");
    expect(privacyHtml).toContain("Gemini free tier");

    const delHtml = renderToStaticMarkup(
      React.createElement(DeleteNotebookDialog, {
        notebook: { id: "nb-1", title: "Critical Repo" },
        deleting: false,
        onClose: vi.fn(),
        onConfirm: vi.fn(),
      })
    );
    expect(delHtml).toContain("Critical Repo");
    expect(delHtml).toContain("Confirm notebook name");
    expect(delHtml).toContain("disabled");
  });

  it("renders CreateFromSourceDialog modes and MindMapPreviewSvg tree or glyphs", () => {
    const createHtml = renderToStaticMarkup(
      React.createElement(CreateFromSourceDialog, {
        open: true,
        initialMode: "repo",
        onClose: vi.fn(),
      })
    );
    expect(createHtml).toContain("Start a notebook");
    expect(createHtml).toContain("GitHub Repo");
    expect(createHtml).toContain("Document");
    expect(createHtml).toContain("Empty");
    expect(createHtml).toContain("Create &amp; index");

    const treeSvg = renderToStaticMarkup(
      React.createElement(MindMapPreviewSvg, {
        nb: {
          stats: {
            mindmap_preview: [
              { id: "r", label: "Root", depth: 0, parent_id: null },
              { id: "c1", label: "Auth", depth: 1, parent_id: "r" },
            ],
          },
        },
      })
    );
    expect(treeSvg).toContain("<svg");
    expect(treeSvg).toContain("<circle");
    expect(treeSvg).toContain("<path");

    const glyphView = renderToStaticMarkup(
      React.createElement(MindMapPreviewSvg, {
        nb: { stats: { repo_count: 2, document_count: 1, mindmap_preview: [] } },
      })
    );
    expect(glyphView).toContain("2 repos");
    expect(glyphView).toContain("1 doc");
  });

  it("enforces source URL/file validation and removes legacy Obsidian palette tokens", () => {
    expect(validateGitHubRepoUrl("http://localhost/foo").valid).toBe(false);
    expect(validateGitHubRepoUrl("https://github.com/vercel/next.js").valid).toBe(true);
    expect(validateDocumentFile({ name: "notes.exe", size: 100 }).valid).toBe(false);
    expect(validateDocumentFile({ name: "spec.pdf", size: 2048 }).valid).toBe(true);

    const css = fs.readFileSync(path.join(UI_ROOT, "app", "globals.css"), "utf8");
    expect(css).toContain(".app-dot-grid");
    expect(css).toContain(".dashboard-card::before");
    expect(css).toContain("prefers-reduced-motion");

    const filesToCheck = [
      "components/notebooks/NotebooksView.js",
      "components/Sidebar.js",
      "components/notebooks/ChatPane.js",
      "components/notebooks/SourcesPane.js",
      "components/notebooks/StudioPane.js",
      "components/notebooks/CitationDrawer.js",
      "components/notebooks/NotebookWorkspace.js",
    ];
    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(UI_ROOT, rel), "utf8");
      expect(content).not.toMatch(/#7c5cff/i);
      expect(content).not.toMatch(/#5de6ff/i);
      expect(content).not.toMatch(/#07070d/i);
    }
  });
});
