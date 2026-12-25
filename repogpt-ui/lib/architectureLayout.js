import dagre from "@dagrejs/dagre";

export const LAYER_META = {
  ui: {
    label: "UI",
    color: "#38bdf8",
    badgeClass: "border-sky-400/35 bg-sky-500/15 text-sky-200",
    nodeBorder: "border-sky-400/40",
  },
  api: {
    label: "API",
    color: "#a78bfa",
    badgeClass: "border-violet-400/35 bg-violet-500/15 text-violet-200",
    nodeBorder: "border-violet-400/45",
  },
  service: {
    label: "Service",
    color: "#818cf8",
    badgeClass: "border-indigo-400/35 bg-indigo-500/15 text-indigo-200",
    nodeBorder: "border-indigo-400/40",
  },
  data: {
    label: "Data",
    color: "#34d399",
    badgeClass: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
    nodeBorder: "border-emerald-400/40",
  },
  infra: {
    label: "Infra",
    color: "#fbbf24",
    badgeClass: "border-amber-400/35 bg-amber-500/15 text-amber-200",
    nodeBorder: "border-amber-400/35",
  },
  config: {
    label: "Config",
    color: "#fb923c",
    badgeClass: "border-orange-400/35 bg-orange-500/15 text-orange-200",
    nodeBorder: "border-orange-400/35",
  },
  test: {
    label: "Test",
    color: "#f472b6",
    badgeClass: "border-pink-400/35 bg-pink-500/15 text-pink-200",
    nodeBorder: "border-pink-400/35",
  },
  docs: {
    label: "Docs",
    color: "#94a3b8",
    badgeClass: "border-slate-400/35 bg-slate-500/15 text-slate-200",
    nodeBorder: "border-slate-400/30",
  },
  other: {
    label: "Other",
    color: "#94a3b8",
    badgeClass: "border-white/20 bg-white/[0.06] text-[#cbc3d7]",
    nodeBorder: "border-white/20",
  },
};

export function getLayerMeta(layer) {
  return LAYER_META[String(layer || "other").toLowerCase()] || LAYER_META.other;
}

export function getPresentLayers(groups = []) {
  const seen = new Set();
  for (const g of groups || []) {
    seen.add(String(g?.layer || "other").toLowerCase());
  }
  return Object.keys(LAYER_META).filter((l) => seen.has(l));
}

export function filterArchitectureGroups(
  groups = [],
  edges = [],
  filesByGroup = {},
  { hiddenLayers = [], search = "" } = {}
) {
  const hiddenSet =
    hiddenLayers instanceof Set ? hiddenLayers : new Set(hiddenLayers);
  const q = String(search || "").trim().toLowerCase();

  const filteredGroups = (groups || []).filter((g) => {
    const layer = String(g?.layer || "other").toLowerCase();
    if (hiddenSet.has(layer)) return false;
    if (!q) return true;
    if (
      String(g.label || "").toLowerCase().includes(q) ||
      String(g.path || "").toLowerCase().includes(q) ||
      String(g.description || "").toLowerCase().includes(q)
    ) {
      return true;
    }
    const gFiles = filesByGroup?.[g.id] || [];
    return gFiles.some((f) => String(f?.path || "").toLowerCase().includes(q));
  });

  const keepIds = new Set(filteredGroups.map((g) => g.id));
  const filteredEdges = (edges || []).filter(
    (e) => keepIds.has(e.from) && keepIds.has(e.to) && e.from !== e.to
  );

  return { filteredGroups, filteredEdges };
}

export function computeHighlightSets(activeNodeId, edges = []) {
  const connectedNodes = new Set();
  const incomingNodes = new Set();
  const outgoingNodes = new Set();
  const connectedEdgeKeys = new Set();

  if (!activeNodeId) {
    return { connectedNodes, incomingNodes, outgoingNodes, connectedEdgeKeys };
  }

  connectedNodes.add(activeNodeId);
  for (const e of edges || []) {
    if (e.from === activeNodeId) {
      connectedNodes.add(e.to);
      outgoingNodes.add(e.to);
      connectedEdgeKeys.add(`${e.from}->${e.to}`);
    } else if (e.to === activeNodeId) {
      connectedNodes.add(e.from);
      incomingNodes.add(e.from);
      connectedEdgeKeys.add(`${e.from}->${e.to}`);
    }
  }
  return { connectedNodes, incomingNodes, outgoingNodes, connectedEdgeKeys };
}

export function layoutArchitectureOverview(
  groups = [],
  edges = [],
  {
    direction = "TB",
    nodeWidth = 248,
    nodeHeight = 112,
    ranksep = 78,
    nodesep = 34,
  } = {}
) {
  if (!groups || groups.length === 0) {
    return { flowNodes: [], flowEdges: [] };
  }

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction === "LR" ? "LR" : "TB",
    ranksep,
    nodesep,
    marginx: 24,
    marginy: 24,
  });

  for (const grp of groups) {
    g.setNode(grp.id, { width: nodeWidth, height: nodeHeight });
  }
  for (const e of edges || []) {
    if (e.from !== e.to) {
      g.setEdge(e.from, e.to);
    }
  }
  dagre.layout(g);

  const flowNodes = groups.map((grp) => {
    const pos = g.node(grp.id) || { x: 0, y: 0 };
    return {
      id: grp.id,
      type: "archGroupNode",
      position: { x: pos.x - nodeWidth / 2, y: pos.y - nodeHeight / 2 },
      data: { ...grp, direction: direction === "LR" ? "LR" : "TB" },
      width: nodeWidth,
      height: nodeHeight,
    };
  });

  const flowEdges = (edges || []).map((e) => {
    const w = Math.max(1, Number(e.weight || 1));
    const strokeWidth = Math.min(4.2, 1.3 + Math.log2(w + 1) * 0.9);
    return {
      id: `${e.from}->${e.to}`,
      source: e.from,
      target: e.to,
      type: "smoothstep",
      data: { weight: w },
      style: { stroke: "rgba(167, 139, 250, 0.55)", strokeWidth },
    };
  });

  return { flowNodes, flowEdges };
}

export function layoutGroupFiles(
  groupFiles = [],
  fileEdges = [],
  {
    direction = "TB",
    nodeWidth = 236,
    nodeHeight = 56,
    ranksep = 64,
    nodesep = 24,
  } = {}
) {
  if (!groupFiles || groupFiles.length === 0) {
    return { flowNodes: [], flowEdges: [] };
  }

  const pathSet = new Set(groupFiles.map((f) => f.path));
  const internalEdges = (fileEdges || []).filter(
    (e) => pathSet.has(e.from) && pathSet.has(e.to) && e.from !== e.to
  );

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction === "LR" ? "LR" : "TB",
    ranksep,
    nodesep,
    marginx: 24,
    marginy: 24,
  });

  for (const f of groupFiles) {
    g.setNode(f.path, { width: nodeWidth, height: nodeHeight });
  }
  for (const e of internalEdges) {
    g.setEdge(e.from, e.to);
  }
  dagre.layout(g);

  const flowNodes = groupFiles.map((f) => {
    const pos = g.node(f.path) || { x: 0, y: 0 };
    const name = String(f.path || "").split("/").pop() || f.path;
    return {
      id: f.path,
      type: "archFileNode",
      position: { x: pos.x - nodeWidth / 2, y: pos.y - nodeHeight / 2 },
      data: {
        ...f,
        name,
        direction: direction === "LR" ? "LR" : "TB",
      },
      width: nodeWidth,
      height: nodeHeight,
    };
  });

  const flowEdges = internalEdges.map((e) => ({
    id: `${e.from}->${e.to}`,
    source: e.from,
    target: e.to,
    type: "smoothstep",
    style: { stroke: "rgba(56, 189, 248, 0.55)", strokeWidth: 1.6 },
  }));

  return { flowNodes, flowEdges };
}

function sanitizeMermaidId(raw) {
  return String(raw || "node").replace(/[^A-Za-z0-9_]/g, "_");
}

function sanitizeMermaidLabel(raw) {
  return String(raw || "").replace(/"/g, "'").replace(/\r?\n/g, " ").trim();
}

export function buildMermaidFlowchart(groups = [], edges = [], direction = "TB") {
  const dir = direction === "LR" ? "LR" : "TB";
  const lines = [`flowchart ${dir}`];
  const ids = new Set();

  for (const g of groups || []) {
    const id = sanitizeMermaidId(g.id);
    ids.add(g.id);
    const label = sanitizeMermaidLabel(g.label || g.path || g.id);
    const layer = sanitizeMermaidLabel(g.layer || "other");
    lines.push(`  ${id}["${label} (${layer}, ${g.file_count || 0})"]`);
  }

  for (const e of edges || []) {
    if (!ids.has(e.from) || !ids.has(e.to) || e.from === e.to) continue;
    const w = Number(e.weight || 1);
    const fromId = sanitizeMermaidId(e.from);
    const toId = sanitizeMermaidId(e.to);
    if (w > 1) {
      lines.push(`  ${fromId} -->|${w}| ${toId}`);
    } else {
      lines.push(`  ${fromId} --> ${toId}`);
    }
  }

  return lines.join("\n");
}
