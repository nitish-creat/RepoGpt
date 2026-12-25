"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Handle,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { toPng } from "html-to-image";
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileCode2,
  FileText,
  FolderGit2,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  X,
} from "lucide-react";
import {
  buildSourceMap,
  DEFAULT_EXPAND_DEPTH,
  getCollapseAllIds,
  getDefaultCollapsedIds,
  getExpandAllCollapsedIds,
  layoutMindMap,
} from "@/lib/mindmapLayout";

const DEPTH_NODE_CLASSES = [
  "border-primary/60 bg-[#1a1533]/95 text-white shadow-[0_0_24px_rgba(139,92,246,0.22)]",
  "border-primary/35 bg-[#15172b]/95 text-[#ede8ff]",
  "border-secondary/35 bg-[#121c2c]/95 text-[#d7f3ff]",
  "border-emerald-400/30 bg-[#112023]/95 text-[#d5fbe9]",
  "border-white/15 bg-[#151929]/95 text-[#dfe2f3]",
];

function MindMapNode({ data, selected }) {
  const depthStyle =
    DEPTH_NODE_CLASSES[Math.min(data.depth || 0, DEPTH_NODE_CLASSES.length - 1)];

  return (
    <div
      onMouseEnter={() => data.onHoverNode?.(data)}
      onMouseLeave={() => data.onHoverNode?.(null)}
      onClick={() => data.onSelectNode?.(data)}
      className={`relative rounded-xl border px-3 py-2 backdrop-blur-md transition-all cursor-pointer select-none ${depthStyle} ${
        selected ? "ring-2 ring-secondary/80" : "hover:border-white/35"
      }`}
      style={{ width: data.isRoot ? 256 : 224, minHeight: data.isRoot ? 74 : 62 }}
    >
      {!data.isRoot && (
        <Handle
          type="target"
          position={Position.Left}
          className="!w-1.5 !h-1.5 !bg-white/25 !border-0"
        />
      )}

      <div className="flex items-center justify-between gap-2 h-full">
        <span
          className={`${
            data.isRoot ? "text-sm font-semibold" : "text-xs font-medium"
          } leading-snug line-clamp-2 flex-1`}
        >
          {data.label}
        </span>

        {data.childCount > 0 && (
          <button
            type="button"
            aria-label={
              data.isCollapsed
                ? `Expand ${data.label}`
                : `Collapse ${data.label}`
            }
            aria-expanded={!data.isCollapsed}
            onClick={(e) => {
              e.stopPropagation();
              data.onToggleCollapse?.(data.id);
            }}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white/[0.08] hover:bg-white/[0.16] text-[11px] font-mono text-[#dfe2f3] shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            {data.isCollapsed ? (
              <>
                <ChevronRight size={12} aria-hidden="true" />
                {data.hiddenCount > 0 && <span>+{data.hiddenCount}</span>}
              </>
            ) : (
              <ChevronDown size={12} aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!w-1.5 !h-1.5 !bg-white/25 !border-0"
      />
    </div>
  );
}

const NODE_TYPES = { mindMapNode: MindMapNode };
const FIT_VIEW_OPTIONS = {
  padding: 0.18,
  duration: 240,
  minZoom: 0.25,
  maxZoom: 1.5,
};

function MindMapInner({
  title,
  nodes,
  sources = [],
  onSelectSource = null,
  showMiniMap = false,
  compact = false,
}) {
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const wrapperRef = useRef(null);

  const [collapsedIds, setCollapsedIds] = useState(() =>
    getDefaultCollapsedIds(nodes, DEFAULT_EXPAND_DEPTH)
  );
  const [selectedNode, setSelectedNode] = useState(null);
  const [hoveredNode, setHoveredNode] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const sourceMap = useMemo(() => buildSourceMap(sources), [sources]);

  const handleToggleCollapse = useCallback((nodeId) => {
    setCollapsedIds((prev) =>
      prev.includes(nodeId)
        ? prev.filter((id) => id !== nodeId)
        : [...prev, nodeId]
    );
  }, []);

  const handleExpandAll = useCallback(() => {
    setCollapsedIds(getExpandAllCollapsedIds());
  }, []);

  const handleCollapseAll = useCallback(() => {
    setCollapsedIds(getCollapseAllIds(nodes));
  }, [nodes]);

  const handleFit = useCallback(() => {
    if (!nodesInitialized) return;
    fitView?.(FIT_VIEW_OPTIONS);
  }, [fitView, nodesInitialized]);

  const handleDownloadPng = useCallback(async () => {
    if (!wrapperRef.current || exporting) return;
    setExporting(true);
    setExportError("");
    try {
      const target =
        wrapperRef.current.querySelector(".react-flow__viewport") ||
        wrapperRef.current;
      const dataUrl = await toPng(target, {
        backgroundColor: "#0a0e1a",
        pixelRatio: 2,
      });
      const safeTitle = String(title || "mindmap")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "mindmap";
      const link = document.createElement("a");
      link.download = `${safeTitle}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      setExportError("Could not export PNG in this browser.");
    } finally {
      setExporting(false);
    }
  }, [exporting, title]);

  const { flowNodes, flowEdges } = useMemo(() => {
    const laid = layoutMindMap(nodes, collapsedIds);
    return {
      flowEdges: laid.flowEdges,
      flowNodes: laid.flowNodes.map((n) => ({
        ...n,
        selected: selectedNode?.id === n.id,
        data: {
          ...n.data,
          onToggleCollapse: handleToggleCollapse,
          onSelectNode: setSelectedNode,
          onHoverNode: setHoveredNode,
        },
      })),
    };
  }, [nodes, collapsedIds, selectedNode?.id, handleToggleCollapse]);

  useEffect(() => {
    if (!nodesInitialized || flowNodes.length === 0) return;
    fitView?.(FIT_VIEW_OPTIONS);
  }, [flowNodes.length, nodesInitialized, fitView]);

  const detailNode = selectedNode || hoveredNode;
  const detailSource = detailNode?.source_id
    ? sourceMap[String(detailNode.source_id)]
    : null;

  return (
    <div
      ref={wrapperRef}
      className="relative w-full h-full bg-[#0a0e1a] rounded-xl overflow-hidden border border-white/10"
    >
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        minZoom={0.25}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        onPaneClick={() => setSelectedNode(null)}
        className="w-full h-full"
      >
        <Background color="rgba(255,255,255,0.06)" gap={20} size={1} />
        {showMiniMap && (
          <MiniMap
            nodeColor="rgba(139,92,246,0.55)"
            maskColor="rgba(7,7,13,0.72)"
            className="!bg-[#0f1322] !border !border-white/10 !rounded-lg"
          />
        )}

        {/* Toolbar rendered inside React Flow Panel layer */}
        <Panel
          position="top-right"
          className="nodrag nopan flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#0d111f]/90 backdrop-blur-md p-1"
        >
          <button
            type="button"
            onClick={() => zoomIn?.({ duration: 150 })}
            aria-label="Zoom in"
            title="Zoom in"
            className="p-1.5 rounded-md text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <Plus size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoomOut?.({ duration: 150 })}
            aria-label="Zoom out"
            title="Zoom out"
            className="p-1.5 rounded-md text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <Minus size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleFit}
            aria-label="Fit view"
            title="Fit view"
            className="p-1.5 rounded-md text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <Maximize2 size={14} aria-hidden="true" />
          </button>
          {!compact && (
            <>
              <span className="w-px h-4 bg-white/10 mx-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={handleExpandAll}
                className="px-2 py-1 rounded-md text-xs text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                Expand all
              </button>
              <button
                type="button"
                onClick={handleCollapseAll}
                className="px-2 py-1 rounded-md text-xs text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                Collapse all
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={handleDownloadPng}
                aria-label="Download PNG"
                title="Download PNG"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-secondary hover:bg-secondary/15 cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                {exporting ? (
                  <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Download size={13} aria-hidden="true" />
                )}
                <span>PNG</span>
              </button>
            </>
          )}
        </Panel>
      </ReactFlow>

      {/* Node summary & source chip */}
      {detailNode && (detailNode.summary || detailSource) && (
        <div
          role="status"
          className="absolute bottom-2.5 left-2.5 z-10 max-w-[340px] rounded-xl border border-white/15 bg-[#0f1324]/95 backdrop-blur-md p-3 shadow-xl space-y-1.5"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-white leading-snug">
              {detailNode.label}
            </p>
            {selectedNode && (
              <button
                type="button"
                aria-label="Close node details"
                onClick={() => setSelectedNode(null)}
                className="text-[#958ea0] hover:text-white cursor-pointer"
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>
          {detailNode.summary && (
            <p className="text-xs text-[#cbc3d7] leading-relaxed">
              {detailNode.summary}
            </p>
          )}
          {detailSource && (
            <button
              type="button"
              onClick={() => onSelectSource?.(detailSource.id)}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-mono border border-secondary/30 bg-secondary/10 text-secondary hover:bg-secondary/20 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              {detailSource.type === "document" ? (
                <FileText size={11} aria-hidden="true" />
              ) : detailSource.type === "repo" ? (
                <FolderGit2 size={11} aria-hidden="true" />
              ) : (
                <FileCode2 size={11} aria-hidden="true" />
              )}
              <span className="truncate max-w-[240px]">{detailSource.title}</span>
            </button>
          )}
        </div>
      )}

      {exportError && (
        <div
          role="alert"
          className="absolute bottom-2.5 right-2.5 z-10 rounded-lg border border-error/30 bg-error-container/80 px-2.5 py-1.5 text-xs text-error"
        >
          {exportError}
        </div>
      )}
    </div>
  );
}

export default function MindMap({
  title,
  nodes = [],
  sources = [],
  onSelectSource = null,
  showMiniMap = false,
  compact = false,
}) {
  const layoutKey = useMemo(
    () => `${title || ""}:${nodes.map((n) => n.id).join(",")}`,
    [title, nodes]
  );

  return (
    <ReactFlowProvider>
      <MindMapInner
        key={layoutKey}
        title={title}
        nodes={nodes}
        sources={sources}
        onSelectSource={onSelectSource}
        showMiniMap={showMiniMap}
        compact={compact}
      />
    </ReactFlowProvider>
  );
}
