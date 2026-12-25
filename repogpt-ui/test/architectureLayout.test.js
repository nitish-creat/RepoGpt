import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  buildMermaidFlowchart,
  computeHighlightSets,
  filterArchitectureGroups,
  layoutArchitectureOverview,
  layoutGroupFiles,
} from "@/lib/architectureLayout";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "tok" } } }),
      getUser: async () => ({ data: { user: { email: "dev@example.com" } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));

import StudioPane from "@/components/notebooks/StudioPane";

const SAMPLE_ARCH = {
  source_id: "repo-1",
  repo: "org/sample",
  summary: "Sample architecture.",
  groups: [
    {
      id: "api",
      label: "API Routes",
      description: "FastAPI endpoints",
      layer: "api",
      path: "app/api",
      file_count: 2,
      entry: true,
      externals: ["fastapi"],
    },
    {
      id: "svc",
      label: "Services",
      description: "Business logic",
      layer: "service",
      path: "app/services",
      file_count: 1,
      entry: false,
      externals: ["pydantic"],
    },
    {
      id: "db",
      label: "Database",
      description: "SQLAlchemy models",
      layer: "data",
      path: "app/db",
      file_count: 1,
      entry: false,
      externals: ["sqlalchemy"],
    },
  ],
  edges: [
    { from: "api", to: "svc", weight: 3 },
    { from: "svc", to: "db", weight: 1 },
  ],
  files: {
    api: [
      { path: "app/api/main.py", imports: ["app/api/routes.py"], is_entry: true },
      { path: "app/api/routes.py", imports: [], is_entry: false },
    ],
  },
  file_edges: [{ from: "app/api/main.py", to: "app/api/routes.py" }],
  stats: { files: 4, parsed_files: 4, groups: 3, edges: 2 },
};

describe("architectureLayout helpers", () => {
  it("lays out overview TB/LR and group files deterministically via dagre", () => {
    const tb = layoutArchitectureOverview(SAMPLE_ARCH.groups, SAMPLE_ARCH.edges, {
      direction: "TB",
    });
    const byId = Object.fromEntries(tb.flowNodes.map((n) => [n.id, n]));
    expect(byId.api.position.y).toBeLessThan(byId.svc.position.y);
    expect(byId.svc.position.y).toBeLessThan(byId.db.position.y);
    expect(tb.flowEdges[0].style.strokeWidth).toBeGreaterThan(
      tb.flowEdges[1].style.strokeWidth
    );

    const lr = layoutArchitectureOverview(SAMPLE_ARCH.groups, SAMPLE_ARCH.edges, {
      direction: "LR",
    });
    const lrById = Object.fromEntries(lr.flowNodes.map((n) => [n.id, n]));
    expect(lrById.api.position.x).toBeLessThan(lrById.db.position.x);

    const files = layoutGroupFiles(SAMPLE_ARCH.files.api, SAMPLE_ARCH.file_edges);
    expect(files.flowNodes).toHaveLength(2);
    expect(files.flowEdges).toHaveLength(1);
  });

  it("filters by hidden layers and search query, computes highlights, and exports Mermaid", () => {
    const byLayer = filterArchitectureGroups(
      SAMPLE_ARCH.groups,
      SAMPLE_ARCH.edges,
      SAMPLE_ARCH.files,
      { hiddenLayers: ["data"] }
    );
    expect(byLayer.filteredGroups.map((g) => g.id)).toEqual(["api", "svc"]);
    expect(byLayer.filteredEdges).toHaveLength(1);

    const byFileSearch = filterArchitectureGroups(
      SAMPLE_ARCH.groups,
      SAMPLE_ARCH.edges,
      SAMPLE_ARCH.files,
      { search: "routes.py" }
    );
    expect(byFileSearch.filteredGroups.map((g) => g.id)).toEqual(["api"]);

    const hl = computeHighlightSets("svc", SAMPLE_ARCH.edges);
    expect(hl.connectedNodes.has("api")).toBe(true);
    expect(hl.connectedNodes.has("db")).toBe(true);
    expect(hl.connectedEdgeKeys.has("api->svc")).toBe(true);
    expect(hl.connectedEdgeKeys.has("svc->db")).toBe(true);

    const mermaid = buildMermaidFlowchart(SAMPLE_ARCH.groups, SAMPLE_ARCH.edges, "LR");
    expect(mermaid).toContain("flowchart LR");
    expect(mermaid).toContain("api -->|3| svc");
    expect(mermaid).toContain("svc --> db");
  });
});

describe("API architecture helpers", () => {
  it("passes source_id query on GET and body on POST", async () => {
    const fetchSpy = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ kind: "architecture", status: "none", content: null, stale: false }),
    }));
    vi.stubGlobal("fetch", fetchSpy);
    const { getArchitecture, generateArchitecture } = await import("@/lib/api");

    await getArchitecture("nb-1", "repo-99");
    await generateArchitecture("nb-1", "repo-99");

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/api/v1/notebooks/nb-1/artifacts/architecture?source_id=repo-99"),
      expect.objectContaining({ method: "GET" })
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/api/v1/notebooks/nb-1/artifacts/architecture"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ source_id: "repo-99" }),
      })
    );
    vi.unstubAllGlobals();
  });
});

describe("StudioPane Architecture card states", () => {
  const baseProps = {
    hasActiveSources: true,
    overviewArtifact: { status: "none" },
    questionsArtifact: { status: "none" },
    briefingArtifact: { status: "none" },
    mindMapArtifact: { status: "none" },
    notes: [],
    notesLoading: false,
    notesError: "",
    noteActionError: "",
    noteDraft: "",
    addingNote: false,
    isVisibleOnMobile: true,
  };

  it("shows Add a GitHub repo when no repo sources exist and repo picker for multiple repos", () => {
    const noRepoHtml = renderToStaticMarkup(
      React.createElement(StudioPane, {
        ...baseProps,
        sources: [{ id: "d-1", type: "document", title: "spec.pdf", status: "ready", enabled: true }],
      })
    );
    expect(noRepoHtml).toContain("Add a GitHub repo to see its architecture.");
    expect(noRepoHtml).not.toContain("Coming soon");

    const multiRepoHtml = renderToStaticMarkup(
      React.createElement(StudioPane, {
        ...baseProps,
        sources: [
          { id: "r-1", type: "repo", title: "org/one", status: "ready", enabled: true },
          { id: "r-2", type: "repo", title: "org/two", status: "ready", enabled: true },
        ],
        architectureArtifact: {
          status: "ready",
          stale: true,
          generated_at: new Date().toISOString(),
          content: SAMPLE_ARCH,
        },
      })
    );
    expect(multiRepoHtml).toContain("arch-repo-picker");
    expect(multiRepoHtml).toContain("org/one");
    expect(multiRepoHtml).toContain("org/two");
    expect(multiRepoHtml).toContain("Sources changed. Regenerate");
    expect(multiRepoHtml).toContain("3 modules · 2 edges");
    expect(multiRepoHtml).toContain("Open");
  });

  it("shows pending skeleton and failed Retry states", () => {
    const pendingHtml = renderToStaticMarkup(
      React.createElement(StudioPane, {
        ...baseProps,
        sources: [{ id: "r-1", type: "repo", title: "org/one", status: "ready", enabled: true }],
        architectureArtifact: { status: "pending" },
      })
    );
    expect(pendingHtml).toContain("Analyzing repository imports");

    const failedHtml = renderToStaticMarkup(
      React.createElement(StudioPane, {
        ...baseProps,
        sources: [{ id: "r-1", type: "repo", title: "org/one", status: "ready", enabled: true }],
        architectureArtifact: { status: "failed", error: "Daily artifact limit reached." },
      })
    );
    expect(failedHtml).toContain("Daily artifact limit reached.");
    expect(failedHtml).toContain("Retry");
  });
});
