import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  computeDepthMap,
  countMindMapDepth,
  getCollapseAllIds,
  getDefaultCollapsedIds,
  getExpandAllCollapsedIds,
  getVisibleNodesAndEdges,
  layoutMindMap,
} from "@/lib/mindmapLayout";
const mockFitView = vi.fn();
const mockZoomIn = vi.fn();
const mockZoomOut = vi.fn();
let mockNodesInitialized = true;
let capturedPanelChildren = null;

vi.mock("@xyflow/react", () => ({
  ReactFlowProvider: ({ children }) => children,
  ReactFlow: ({ children }) => React.createElement("div", { "data-testid": "rf" }, children),
  Panel: ({ position, children }) => {
    capturedPanelChildren = children;
    return React.createElement("div", { "data-panel-pos": position }, children);
  },
  Background: () => null,
  MiniMap: () => null,
  Handle: () => null,
  Position: { Left: "left", Right: "right" },
  useReactFlow: () => ({
    fitView: mockFitView,
    zoomIn: mockZoomIn,
    zoomOut: mockZoomOut,
  }),
  useNodesInitialized: () => mockNodesInitialized,
}));

vi.mock("@xyflow/react/dist/style.css", () => ({}));

import StudioPane from "@/components/notebooks/StudioPane";
import MindMap from "@/components/notebooks/MindMap";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "tok" } } }),
      getUser: async () => ({ data: { user: { email: "dev@example.com" } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));

const SAMPLE_NODES = [
  { id: "r", label: "Root", parent: null, summary: "Main root." },
  { id: "a", label: "Branch A", parent: "r", summary: "First branch." },
  { id: "a1", label: "Topic A1", parent: "a" },
  { id: "a1_1", label: "Detail A1-1", parent: "a1" },
  { id: "b", label: "Branch B", parent: "r" },
];

describe("mindmapLayout helpers", () => {
  it("computes depths and defaults collapsed at depth >= 2 when node has children", () => {
    const depths = computeDepthMap(SAMPLE_NODES);
    expect(depths).toEqual({ r: 0, a: 1, b: 1, a1: 2, a1_1: 3 });
    expect(countMindMapDepth(SAMPLE_NODES)).toBe(3);

    const collapsed = getDefaultCollapsedIds(SAMPLE_NODES, 2);
    expect(collapsed).toEqual(["a1"]);

    const { visibleNodes, visibleEdges } = getVisibleNodesAndEdges(SAMPLE_NODES, collapsed);
    expect(visibleNodes.map((n) => n.id)).toEqual(["r", "a", "b", "a1"]);
    expect(visibleEdges).toHaveLength(3);

    expect(getExpandAllCollapsedIds()).toEqual([]);
    expect(getCollapseAllIds(SAMPLE_NODES)).toEqual(["a", "a1"]);
  });

  it("produces left-to-right dagre coordinates (root.x < child.x < grandchild.x)", () => {
    const { flowNodes, flowEdges } = layoutMindMap(SAMPLE_NODES, []);
    expect(flowNodes).toHaveLength(5);
    expect(flowEdges).toHaveLength(4);

    const byId = Object.fromEntries(flowNodes.map((n) => [n.id, n]));
    expect(byId.r.position.x).toBeLessThan(byId.a.position.x);
    expect(byId.a.position.x).toBeLessThan(byId.a1.position.x);
    expect(byId.a1.position.x).toBeLessThan(byId.a1_1.position.x);
  });
});

describe("API mindmap helpers", () => {
  it("calls GET and POST /api/v1/notebooks/{id}/artifacts/mindmap", async () => {
    const fetchSpy = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ kind: "mindmap", status: "none", content: null, stale: false }),
    }));
    vi.stubGlobal("fetch", fetchSpy);
    const { getMindMap, generateMindMap } = await import("@/lib/api");

    await getMindMap("nb-123");
    await generateMindMap("nb-123");

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/api/v1/notebooks/nb-123/artifacts/mindmap"),
      expect.objectContaining({ method: "GET" })
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/api/v1/notebooks/nb-123/artifacts/mindmap"),
      expect.objectContaining({ method: "POST" })
    );
    vi.unstubAllGlobals();
  });
});

describe("StudioPane Mind map card states", () => {
  const baseProps = {
    hasActiveSources: true,
    overviewArtifact: { status: "none" },
    questionsArtifact: { status: "none" },
    briefingArtifact: { status: "none" },
    notes: [],
    notesLoading: false,
    notesError: "",
    noteActionError: "",
    noteDraft: "",
    addingNote: false,
    isVisibleOnMobile: true,
  };

  it("renders empty (Generate), pending skeleton, failed Retry, and quota message", () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(StudioPane, {
        ...baseProps,
        mindMapArtifact: { status: "none" },
      })
    );
    expect(emptyHtml).toContain("Mind map");
    expect(emptyHtml).toContain("Generate");
    expect(emptyHtml).toContain("Architecture");
    expect(emptyHtml).not.toContain("Coming soon");

    const pendingHtml = renderToStaticMarkup(
      React.createElement(StudioPane, {
        ...baseProps,
        mindMapArtifact: { status: "pending" },
      })
    );
    expect(pendingHtml).toContain("Generating mind map");

    const failedHtml = renderToStaticMarkup(
      React.createElement(StudioPane, {
        ...baseProps,
        mindMapArtifact: {
          status: "failed",
          error: "Daily artifact generation limit reached (20/day).",
        },
      })
    );
    expect(failedHtml).toContain("Daily artifact generation limit reached");
    expect(failedHtml).toContain("Retry");
  });

  it("renders ready state with Open button, node count, and stale banner", () => {
    const readyHtml = renderToStaticMarkup(
      React.createElement(StudioPane, {
        ...baseProps,
        mindMapArtifact: {
          status: "ready",
          stale: true,
          generated_at: new Date().toISOString(),
          content: { title: "Repo Architecture Map", nodes: SAMPLE_NODES },
        },
      })
    );
    expect(readyHtml).toContain("Open");
    expect(readyHtml).toContain("Regenerate");
    expect(readyHtml).toContain("Sources changed. Regenerate");
    expect(readyHtml).toContain("Repo Architecture Map · 5 nodes");
  });
});

function findElementByAriaLabel(node, targetLabel) {
  if (!node) return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findElementByAriaLabel(child, targetLabel);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof node !== "object") return null;
  if (node.props?.["aria-label"] === targetLabel) return node;
  return findElementByAriaLabel(node.props?.children, targetLabel);
}

describe("MindMap Fit view toolbar button", () => {
  it("renders inside ReactFlow Panel and calls fitView directly when nodes are initialized", () => {
    mockFitView.mockClear();
    mockNodesInitialized = true;
    capturedPanelChildren = null;

    const compactHtml = renderToStaticMarkup(
      React.createElement(MindMap, {
        title: "Compact",
        nodes: SAMPLE_NODES,
        compact: true,
      })
    );
    expect(compactHtml).toContain('data-panel-pos="top-right"');
    const compactFitBtn = findElementByAriaLabel(capturedPanelChildren, "Fit view");
    expect(compactFitBtn).toBeTruthy();
    compactFitBtn.props.onClick();
    expect(mockFitView).toHaveBeenCalledTimes(1);
    expect(mockFitView).toHaveBeenCalledWith({
      padding: 0.18,
      duration: 240,
      minZoom: 0.25,
      maxZoom: 1.5,
    });

    // Full-screen mode (compact=false) also invokes fitView directly
    mockFitView.mockClear();
    capturedPanelChildren = null;
    renderToStaticMarkup(
      React.createElement(MindMap, {
        title: "Fullscreen",
        nodes: SAMPLE_NODES,
        compact: false,
      })
    );
    const fullFitBtn = findElementByAriaLabel(capturedPanelChildren, "Fit view");
    expect(fullFitBtn).toBeTruthy();
    fullFitBtn.props.onClick();
    expect(mockFitView).toHaveBeenCalledWith({
      padding: 0.18,
      duration: 240,
      minZoom: 0.25,
      maxZoom: 1.5,
    });

    // Does not call fitView before nodes are initialized
    mockFitView.mockClear();
    mockNodesInitialized = false;
    capturedPanelChildren = null;
    renderToStaticMarkup(
      React.createElement(MindMap, {
        title: "Unmeasured",
        nodes: SAMPLE_NODES,
      })
    );
    const unmeasuredFitBtn = findElementByAriaLabel(capturedPanelChildren, "Fit view");
    unmeasuredFitBtn.props.onClick();
    expect(mockFitView).not.toHaveBeenCalled();
  });
});
