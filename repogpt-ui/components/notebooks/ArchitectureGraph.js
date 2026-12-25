"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Handle,
  MarkerType,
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
  ArrowLeft,
  ArrowRightLeft,
  Check,
  Copy,
  Download,
  FileCode2,
  FolderOpen,
  Loader2,
  Maximize2,
  MessageSquarePlus,
  Minus,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  buildMermaidFlowchart,
  computeHighlightSets,
  filterArchitectureGroups,
  getLayerMeta,
  getPresentLayers,
  layoutArchitectureOverview,
  layoutGroupFiles,
} from "@/lib/architectureLayout";

const FIT_VIEW_OPTIONS = {
  padding: 0.16,
  duration: 240,
  minZoom: 0.2,
  maxZoom: 1.4,
};

function ArchGroupNode({ data, selected }) {
  const meta = getLayerMeta(data.layer);
  const isLR = data.direction === "LR";

  return (
    <div
      onMouseEnter={() => data.onHoverNode?.(data.id)}
      onMouseLeave={() => data.onHoverNode?.(null)}
      onClick={() => data.onSelectGroup?.(data.id)}
      onDoubleClick={() => data.onDrillDown?.(data.id)}
      className={`rounded-xl border px-3 py-2.5 backdrop-blur-md bg-[#11162a]/95 transition-all cursor-pointer select-none ${meta.nodeBorder} ${
        selected ? "ring-2 ring-secondary" : "hover:border-white/40"
      } ${data.dimmed ? "opacity-30" : "opacity-100"}`}
      style={{ width: 248, minHeight: 112 }}
    >
      <Handle
        type="target"
        position={isLR ? Position.Left : Position.Top}
        className="!w-1.5 !h-1.5 !bg-white/30 !border-0"
      />

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono border ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {data.entry && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] font-mono border border-amber-400/35 bg-amber-500/15 text-amber-200">
                <Sparkles size={10} aria-hidden="true" />
                <span>Entry</span>
              </span>
            )}
            <span className="text-[11px] font-mono text-[#958ea0]">
              {data.file_count}f
            </span>
          </div>
        </div>

        <p className="text-xs font-semibold text-white leading-snug truncate" title={data.label}>
          {data.label}
        </p>

        <p className="text-[11px] text-[#cbc3d7] leading-snug line-clamp-2">
          {data.description}
        </p>

        {Array.isArray(data.externals) && data.externals.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {data.externals.slice(0, 3).map((pkg) => (
              <span
                key={pkg}
                className="px-1.5 py-0.25 rounded bg-white/[0.06] text-[10px] font-mono text-[#958ea0] truncate max-w-[96px]"
              >
                {pkg}
              </span>
            ))}
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={isLR ? Position.Right : Position.Bottom}
        className="!w-1.5 !h-1.5 !bg-white/30 !border-0"
      />
    </div>
  );
}

function ArchFileNode({ data, selected }) {
  const isLR = data.direction === "LR";

  return (
    <div
      onMouseEnter={() => data.onHoverNode?.(data.id)}
      onMouseLeave={() => data.onHoverNode?.(null)}
      onClick={() => data.onOpenFile?.(data.path)}
      className={`rounded-xl border px-3 py-2 backdrop-blur-md bg-[#12182d]/95 transition-all cursor-pointer select-none ${
        data.is_entry ? "border-amber-400/45" : "border-sky-400/30"
      } ${selected ? "ring-2 ring-secondary" : "hover:border-secondary"} ${
        data.dimmed ? "opacity-30" : "opacity-100"
      }`}
      style={{ width: 236, minHeight: 56 }}
    >
      <Handle
        type="target"
        position={isLR ? Position.Left : Position.Top}
        className="!w-1.5 !h-1.5 !bg-white/30 !border-0"
      />

      <div className="flex items-center gap-2">
        <FileCode2
          size={14}
          className={data.is_entry ? "text-amber-300 shrink-0" : "text-secondary shrink-0"}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-mono font-medium text-white truncate" title={data.path}>
            {data.name}
          </p>
          <p className="text-[11px] font-mono text-[#958ea0] truncate">
            {data.is_entry ? "entry point" : `${(data.imports || []).length} imports`}
          </p>
        </div>
      </div>

      <Handle
        type="source"
        position={isLR ? Position.Right : Position.Bottom}
        className="!w-1.5 !h-1.5 !bg-white/30 !border-0"
      />
    </div>
  );
}

const NODE_TYPES = {
  archGroupNode: ArchGroupNode,
  archFileNode: ArchFileNode,
};

function ArchitectureGraphInner({
  data,
  compact = false,
  showMiniMap = false,
  onOpenFile = null,
  onAskAboutModule = null,
}) {
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const wrapperRef = useRef(null);

  const [direction, setDirection] = useState("TB");
  const [hiddenLayers, setHiddenLayers] = useState([]);
  const [search, setSearch] = useState("");
  const [hoveredId, setHoveredId] = useState(null);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [drillGroupId, setDrillGroupId] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [copiedMermaid, setCopiedMermaid] = useState(false);

  const groups = useMemo(() => data?.groups || [], [data?.groups]);
  const edges = useMemo(() => data?.edges || [], [data?.edges]);
  const filesByGroup = useMemo(() => data?.files || {}, [data?.files]);
  const fileEdges = useMemo(() => data?.file_edges || [], [data?.file_edges]);
  const sourceId = data?.source_id || null;
  const repoTitle = data?.repo || "repository";

  const presentLayers = useMemo(() => getPresentLayers(groups), [groups]);

  const { filteredGroups, filteredEdges } = useMemo(
    () =>
      filterArchitectureGroups(groups, edges, filesByGroup, {
        hiddenLayers,
        search,
      }),
    [groups, edges, filesByGroup, hiddenLayers, search]
  );

  const activeGroupMap = useMemo(() => {
    const map = {};
    for (const g of groups) map[g.id] = g;
    return map;
  }, [groups]);

  const drillGroup = drillGroupId ? activeGroupMap[drillGroupId] : null;
  const selectedGroup = selectedGroupId ? activeGroupMap[selectedGroupId] : null;

  const activeHighlight = hoveredId || (!drillGroup ? selectedGroupId : null);
  const overviewHighlight = useMemo(
    () => computeHighlightSets(activeHighlight, filteredEdges),
    [activeHighlight, filteredEdges]
  );
  const fileHighlight = useMemo(
    () => computeHighlightSets(hoveredId, fileEdges),
    [hoveredId, fileEdges]
  );

  const handleOpenFileClick = useCallback(
    (filePath) => {
      if (sourceId && filePath) onOpenFile?.(sourceId, filePath);
    },
    [sourceId, onOpenFile]
  );

  const handleDrillDown = useCallback((groupId) => {
    setDrillGroupId(groupId);
    setHoveredId(null);
    setSelectedGroupId(null);
  }, []);

  const { flowNodes, flowEdges } = useMemo(() => {
    if (drillGroup) {
      const gFiles = filesByGroup[drillGroup.id] || [];
      const laid = layoutGroupFiles(gFiles, fileEdges, { direction });
      return {
        flowNodes: laid.flowNodes.map((n) => ({
          ...n,
          data: {
            ...n.data,
            dimmed:
              Boolean(hoveredId) && !fileHighlight.connectedNodes.has(n.id),
            onHoverNode: setHoveredId,
            onOpenFile: handleOpenFileClick,
          },
        })),
        flowEdges: laid.flowEdges.map((e) => {
          const isHot =
            Boolean(hoveredId) && fileHighlight.connectedEdgeKeys.has(e.id);
          return {
            ...e,
            markerEnd: {
              type: MarkerType.ArrowClosed,
              width: 14,
              height: 14,
              color: isHot
                ? "rgba(56, 189, 248, 0.95)"
                : "rgba(56, 189, 248, 0.45)",
            },
            style: {
              ...e.style,
              stroke: isHot
                ? "rgba(56, 189, 248, 0.95)"
                : hoveredId
                ? "rgba(148, 163, 184, 0.14)"
                : e.style.stroke,
            },
          };
        }),
      };
    }

    const laid = layoutArchitectureOverview(filteredGroups, filteredEdges, {
      direction,
    });
    return {
      flowNodes: laid.flowNodes.map((n) => ({
        ...n,
        selected: selectedGroupId === n.id,
        data: {
          ...n.data,
          dimmed:
            Boolean(activeHighlight) &&
            !overviewHighlight.connectedNodes.has(n.id),
          onHoverNode: setHoveredId,
          onSelectGroup: setSelectedGroupId,
          onDrillDown: handleDrillDown,
        },
      })),
      flowEdges: laid.flowEdges.map((e) => {
        const isHot =
          Boolean(activeHighlight) &&
          overviewHighlight.connectedEdgeKeys.has(e.id);
        return {
          ...e,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 14,
            height: 14,
            color: isHot
              ? "rgba(56, 189, 248, 0.95)"
              : "rgba(167, 139, 250, 0.55)",
          },
          style: {
            ...e.style,
            stroke: isHot
              ? "rgba(56, 189, 248, 0.95)"
              : activeHighlight
              ? "rgba(148, 163, 184, 0.12)"
              : e.style.stroke,
          },
        };
      }),
    };
  }, [
    drillGroup,
    filesByGroup,
    fileEdges,
    direction,
    hoveredId,
    fileHighlight,
    handleOpenFileClick,
    filteredGroups,
    filteredEdges,
    selectedGroupId,
    activeHighlight,
    overviewHighlight,
    handleDrillDown,
  ]);

  useEffect(() => {
    if (!nodesInitialized || flowNodes.length === 0) return;
    fitView?.(FIT_VIEW_OPTIONS);
  }, [flowNodes.length, direction, drillGroupId, nodesInitialized, fitView]);

  const handleFit = useCallback(() => {
    if (!nodesInitialized) return;
    fitView?.(FIT_VIEW_OPTIONS);
  }, [fitView, nodesInitialized]);

  const handleToggleLayer = useCallback((layer) => {
    setHiddenLayers((prev) =>
      prev.includes(layer) ? prev.filter((l) => l !== layer) : [...prev, layer]
    );
  }, []);

  const handleCopyMermaid = useCallback(() => {
    const diagram = buildMermaidFlowchart(filteredGroups, filteredEdges, direction);
    if (typeof navigator !== "undefined") {
      navigator.clipboard?.writeText(diagram);
      setCopiedMermaid(true);
      setTimeout(() => setCopiedMermaid(false), 1600);
    }
  }, [filteredGroups, filteredEdges, direction]);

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
      const safeRepo = repoTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const link = document.createElement("a");
      link.download = `${safeRepo || "architecture"}-graph.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      setExportError("Could not export PNG in this browser.");
    } finally {
      setExporting(false);
    }
  }, [exporting, repoTitle]);

  const selectedDeps = useMemo(() => {
    if (!selectedGroup) return { dependsOn: [], usedBy: [] };
    const dependsOn = edges
      .filter((e) => e.from === selectedGroup.id)
      .map((e) => ({ group: activeGroupMap[e.to], weight: e.weight }))
      .filter((item) => item.group);
    const usedBy = edges
      .filter((e) => e.to === selectedGroup.id)
      .map((e) => ({ group: activeGroupMap[e.from], weight: e.weight }))
      .filter((item) => item.group);
    return { dependsOn, usedBy };
  }, [selectedGroup, edges, activeGroupMap]);

  return (
    <div className="relative w-full h-full flex flex-col bg-[#0a0e1a] rounded-xl overflow-hidden border border-white/10">
      {/* Top breadcrumb + filters bar (full mode) */}
      {!compact && (
        <div className="shrink-0 px-3 py-2 border-b border-white/10 bg-[#0d1120] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {drillGroup ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrillGroupId(null)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-white hover:bg-white/[0.1] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  <ArrowLeft size={13} aria-hidden="true" />
                  <span>Back</span>
                </button>
                <span className="text-xs font-mono text-[#958ea0]">
                  Overview /{" "}
                  <span className="text-secondary">{drillGroup.path}</span>
                </span>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search
                    size={13}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#958ea0]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter modules or files…"
                    aria-label="Filter modules or files"
                    className="w-[180px] sm:w-[220px] rounded-lg bg-[#090d19] border border-white/15 pl-7 pr-2.5 py-1 text-xs text-white placeholder:text-[#958ea0] focus:outline-none focus:border-secondary"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {presentLayers.map((layer) => {
                    const meta = getLayerMeta(layer);
                    const hidden = hiddenLayers.includes(layer);
                    return (
                      <button
                        key={layer}
                        type="button"
                        aria-pressed={!hidden}
                        onClick={() => handleToggleLayer(layer)}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-mono border transition-opacity cursor-pointer ${meta.badgeClass} ${
                          hidden ? "opacity-35" : "opacity-100"
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          {!drillGroup && (
            <span className="text-[11px] font-mono text-[#958ea0] shrink-0">
              Double-click a module to inspect files
            </span>
          )}
        </div>
      )}

      {/* Flow canvas */}
      <div ref={wrapperRef} className="relative flex-1 min-h-0">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={NODE_TYPES}
          minZoom={0.2}
          maxZoom={2}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable
          onlyRenderVisibleElements
          onPaneClick={() => {
            setSelectedGroupId(null);
            setHoveredId(null);
          }}
          className="w-full h-full"
        >
          <Background color="rgba(255,255,255,0.05)" gap={22} size={1} />
          {showMiniMap && (
            <MiniMap
              nodeColor="rgba(129,140,248,0.55)"
              maskColor="rgba(7,7,13,0.72)"
              className="!bg-[#0f1322] !border !border-white/10 !rounded-lg"
            />
          )}

          {/* Toolbar inside React Flow Panel layer */}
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
                  onClick={() => setDirection((d) => (d === "TB" ? "LR" : "TB"))}
                  aria-label="Toggle layout direction"
                  title="Toggle TB/LR direction"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  <ArrowRightLeft size={12} aria-hidden="true" />
                  <span>{direction}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyMermaid}
                  aria-label="Copy as Mermaid"
                  title="Copy as Mermaid"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  {copiedMermaid ? (
                    <>
                      <Check size={12} className="text-emerald-300" aria-hidden="true" />
                      <span className="text-emerald-300">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={12} aria-hidden="true" />
                      <span>Mermaid</span>
                    </>
                  )}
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
                    <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Download size={12} aria-hidden="true" />
                  )}
                  <span>PNG</span>
                </button>
              </>
            )}
          </Panel>
        </ReactFlow>

        {/* Side detail panel on click (overview mode) */}
        {!compact && !drillGroup && selectedGroup && (
          <aside
            aria-label={`Module details: ${selectedGroup.label}`}
            className="absolute top-3 left-3 bottom-3 z-20 w-[290px] max-w-[90vw] rounded-xl border border-white/15 bg-[#0f1426]/95 backdrop-blur-xl shadow-2xl p-4 flex flex-col gap-3 overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span
                  className={`inline-flex px-1.5 py-0.5 rounded text-[11px] font-mono border mb-1 ${
                    getLayerMeta(selectedGroup.layer).badgeClass
                  }`}
                >
                  {getLayerMeta(selectedGroup.layer).label}
                </span>
                <h3 className="text-sm font-semibold text-white leading-snug">
                  {selectedGroup.label}
                </h3>
                <p className="text-[11px] font-mono text-[#958ea0] truncate">
                  {selectedGroup.path}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close module details"
                onClick={() => setSelectedGroupId(null)}
                className="p-1 rounded-md text-[#958ea0] hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-[#dfe2f3] leading-relaxed">
              {selectedGroup.description}
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleDrillDown(selectedGroup.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-secondary/15 text-secondary border border-secondary/35 hover:bg-secondary/25 cursor-pointer"
              >
                <FolderOpen size={13} aria-hidden="true" />
                <span>Open files ({selectedGroup.file_count})</span>
              </button>
              {onAskAboutModule && (
                <button
                  type="button"
                  onClick={() =>
                    onAskAboutModule(
                      `Explain the ${selectedGroup.label} module in ${repoTitle} and how it connects to the rest`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-primary/15 text-white border border-primary/35 hover:bg-primary/25 cursor-pointer"
                >
                  <MessageSquarePlus size={13} aria-hidden="true" />
                  <span>Ask about this</span>
                </button>
              )}
            </div>

            {selectedDeps.dependsOn.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-mono uppercase text-[#958ea0]">
                  Depends on
                </p>
                <ul className="space-y-1">
                  {selectedDeps.dependsOn.map(({ group, weight }) => (
                    <li key={group.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedGroupId(group.id)}
                        className="w-full text-left px-2 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.08] text-xs text-[#dfe2f3] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate">{group.label}</span>
                        <span className="text-[11px] font-mono text-[#958ea0]">
                          {weight}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedDeps.usedBy.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-mono uppercase text-[#958ea0]">
                  Used by
                </p>
                <ul className="space-y-1">
                  {selectedDeps.usedBy.map(({ group, weight }) => (
                    <li key={group.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedGroupId(group.id)}
                        className="w-full text-left px-2 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.08] text-xs text-[#dfe2f3] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate">{group.label}</span>
                        <span className="text-[11px] font-mono text-[#958ea0]">
                          {weight}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {Array.isArray(selectedGroup.externals) &&
              selectedGroup.externals.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-mono uppercase text-[#958ea0]">
                    External deps
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {selectedGroup.externals.map((pkg) => (
                      <span
                        key={pkg}
                        className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[11px] font-mono text-[#cbc3d7]"
                      >
                        {pkg}
                      </span>
                    ))}
                  </div>
                </div>
              )}

            {(filesByGroup[selectedGroup.id] || []).some((f) => f.is_entry) && (
              <div className="space-y-1">
                <p className="text-[11px] font-mono uppercase text-[#958ea0]">
                  Entry files
                </p>
                <ul className="space-y-1">
                  {(filesByGroup[selectedGroup.id] || [])
                    .filter((f) => f.is_entry)
                    .map((f) => (
                      <li key={f.path}>
                        <button
                          type="button"
                          onClick={() => handleOpenFileClick(f.path)}
                          className="w-full text-left px-2 py-1 rounded-md bg-amber-500/10 border border-amber-400/25 text-xs font-mono text-amber-200 truncate hover:bg-amber-500/20 cursor-pointer"
                        >
                          {f.path}
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </aside>
        )}

        {exportError && (
          <div
            role="alert"
            className="absolute bottom-2.5 right-2.5 z-20 rounded-lg border border-error/30 bg-error-container/85 px-2.5 py-1.5 text-xs text-error"
          >
            {exportError}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ArchitectureGraph({
  data,
  compact = false,
  showMiniMap = false,
  onOpenFile = null,
  onAskAboutModule = null,
}) {
  const key = useMemo(
    () => `${data?.source_id || "none"}:${data?.stats?.groups || 0}`,
    [data?.source_id, data?.stats?.groups]
  );

  return (
    <ReactFlowProvider>
      <ArchitectureGraphInner
        key={key}
        data={data}
        compact={compact}
        showMiniMap={showMiniMap}
        onOpenFile={onOpenFile}
        onAskAboutModule={onAskAboutModule}
      />
    </ReactFlowProvider>
  );
}
