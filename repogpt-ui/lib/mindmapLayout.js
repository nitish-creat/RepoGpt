import dagre from "@dagrejs/dagre";

export const DEFAULT_EXPAND_DEPTH = 2;

export function buildNodeMaps(nodes = []) {
  const byId = new Map();
  const childrenMap = new Map();
  let rootId = null;

  for (const node of nodes) {
    if (!node?.id) continue;
    byId.set(node.id, node);
    if (!childrenMap.has(node.id)) {
      childrenMap.set(node.id, []);
    }
  }

  for (const node of nodes) {
    if (!node?.id) continue;
    const parentId = node.parent && byId.has(node.parent) && node.parent !== node.id
      ? node.parent
      : null;
    if (parentId === null) {
      if (rootId === null) rootId = node.id;
    } else {
      childrenMap.get(parentId).push(node.id);
    }
  }

  if (rootId === null && nodes.length > 0 && nodes[0]?.id) {
    rootId = nodes[0].id;
  }

  return { byId, childrenMap, rootId };
}

export function computeDepthMap(nodes = []) {
  const { childrenMap, rootId } = buildNodeMaps(nodes);
  const depthMap = {};
  if (!rootId) return depthMap;

  const queue = [{ id: rootId, depth: 0 }];
  while (queue.length > 0) {
    const { id, depth } = queue.shift();
    if (id in depthMap) continue;
    depthMap[id] = depth;
    for (const childId of childrenMap.get(id) || []) {
      if (!(childId in depthMap)) {
        queue.push({ id: childId, depth: depth + 1 });
      }
    }
  }
  return depthMap;
}

export function countMindMapDepth(nodes = []) {
  const depthMap = computeDepthMap(nodes);
  const values = Object.values(depthMap);
  return values.length > 0 ? Math.max(...values) : 0;
}

/**
 * Returns IDs of nodes that have children and sit at depth >= maxExpandedDepth,
 * so the tree renders expanded to depth 2 by default (root=0, L1=1, L2=2 visible).
 */
export function getDefaultCollapsedIds(
  nodes = [],
  maxExpandedDepth = DEFAULT_EXPAND_DEPTH
) {
  const { childrenMap } = buildNodeMaps(nodes);
  const depthMap = computeDepthMap(nodes);
  const collapsed = [];
  for (const node of nodes) {
    const depth = depthMap[node.id] ?? 0;
    const hasKids = (childrenMap.get(node.id) || []).length > 0;
    if (hasKids && depth >= maxExpandedDepth) {
      collapsed.push(node.id);
    }
  }
  return collapsed;
}

export function getExpandAllCollapsedIds() {
  return [];
}

/**
 * Collapses all non-root nodes that have children (keeping root + direct children).
 */
export function getCollapseAllIds(nodes = []) {
  const { childrenMap, rootId } = buildNodeMaps(nodes);
  const collapsed = [];
  for (const node of nodes) {
    if (node.id === rootId) continue;
    if ((childrenMap.get(node.id) || []).length > 0) {
      collapsed.push(node.id);
    }
  }
  return collapsed;
}

export function getVisibleNodesAndEdges(nodes = [], collapsedIds = []) {
  const collapsedSet =
    collapsedIds instanceof Set ? collapsedIds : new Set(collapsedIds);
  const { byId, childrenMap, rootId } = buildNodeMaps(nodes);
  const depthMap = computeDepthMap(nodes);

  const visibleNodes = [];
  const visibleEdges = [];
  const childCountMap = {};

  for (const node of nodes) {
    childCountMap[node.id] = (childrenMap.get(node.id) || []).length;
  }

  if (!rootId) {
    return { visibleNodes, visibleEdges, childCountMap, depthMap };
  }

  const visited = new Set();
  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.shift();
    if (visited.has(id)) continue;
    visited.add(id);
    const node = byId.get(id);
    if (!node) continue;
    visibleNodes.push(node);

    if (collapsedSet.has(id)) continue;
    for (const childId of childrenMap.get(id) || []) {
      if (!visited.has(childId) && byId.has(childId)) {
        visibleEdges.push({
          id: `${id}->${childId}`,
          source: id,
          target: childId,
        });
        queue.push(childId);
      }
    }
  }

  return { visibleNodes, visibleEdges, childCountMap, depthMap };
}

export function countHiddenDescendants(nodeId, childrenMap) {
  let count = 0;
  const stack = [...(childrenMap.get(nodeId) || [])];
  const seen = new Set();
  while (stack.length > 0) {
    const curr = stack.pop();
    if (seen.has(curr)) continue;
    seen.add(curr);
    count += 1;
    for (const kid of childrenMap.get(curr) || []) {
      stack.push(kid);
    }
  }
  return count;
}

export function buildSourceMap(sources = []) {
  const map = {};
  for (const s of sources || []) {
    if (s?.id) map[String(s.id)] = s;
  }
  return map;
}

/**
 * Pure Dagre left-to-right tree layout returning React Flow nodes & edges.
 */
export function layoutMindMap(
  nodes = [],
  collapsedIds = [],
  {
    nodeWidth = 224,
    rootWidth = 256,
    nodeHeight = 62,
    rootHeight = 74,
    ranksep = 96,
    nodesep = 24,
  } = {}
) {
  const collapsedSet =
    collapsedIds instanceof Set ? collapsedIds : new Set(collapsedIds);
  const { childrenMap } = buildNodeMaps(nodes);
  const { visibleNodes, visibleEdges, childCountMap, depthMap } =
    getVisibleNodesAndEdges(nodes, collapsedSet);

  if (visibleNodes.length === 0) {
    return { flowNodes: [], flowEdges: [], depthMap };
  }

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "LR", ranksep, nodesep, marginx: 24, marginy: 24 });

  for (const n of visibleNodes) {
    const isRoot = (depthMap[n.id] ?? 0) === 0;
    g.setNode(n.id, {
      width: isRoot ? rootWidth : nodeWidth,
      height: isRoot ? rootHeight : nodeHeight,
    });
  }
  for (const e of visibleEdges) {
    g.setEdge(e.source, e.target);
  }
  dagre.layout(g);

  const flowNodes = visibleNodes.map((n) => {
    const depth = depthMap[n.id] ?? 0;
    const isRoot = depth === 0;
    const w = isRoot ? rootWidth : nodeWidth;
    const h = isRoot ? rootHeight : nodeHeight;
    const pos = g.node(n.id) || { x: 0, y: 0 };
    const childCount = childCountMap[n.id] || 0;
    const isCollapsed = collapsedSet.has(n.id);

    return {
      id: n.id,
      type: "mindMapNode",
      position: { x: pos.x - w / 2, y: pos.y - h / 2 },
      data: {
        id: n.id,
        label: n.label,
        summary: n.summary || "",
        source_id: n.source_id || null,
        depth,
        isRoot,
        childCount,
        hiddenCount: isCollapsed ? countHiddenDescendants(n.id, childrenMap) : 0,
        isCollapsed,
      },
      width: w,
      height: h,
    };
  });

  const flowEdges = visibleEdges.map((e) => {
    const targetDepth = depthMap[e.target] ?? 1;
    const stroke =
      targetDepth === 1
        ? "rgba(139, 92, 246, 0.55)"
        : targetDepth === 2
        ? "rgba(56, 189, 248, 0.45)"
        : targetDepth === 3
        ? "rgba(52, 211, 153, 0.40)"
        : "rgba(148, 163, 184, 0.35)";
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      type: "smoothstep",
      animated: false,
      style: { stroke, strokeWidth: targetDepth === 1 ? 2.2 : 1.6 },
    };
  });

  return { flowNodes, flowEdges, depthMap };
}
