"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FileCode2, FileSpreadsheet, FileText, FolderGit2 } from "lucide-react";

function computeTreeLayout(nodes) {
  if (!Array.isArray(nodes) || nodes.length === 0) return null;

  const byParent = new Map();
  let root = nodes[0];
  for (const n of nodes) {
    const parentId = n.parent_id ?? n.parent;
    if (parentId === null || parentId === undefined) {
      root = n;
    } else {
      const list = byParent.get(parentId) || [];
      list.push(n);
      byParent.set(parentId, list);
    }
  }

  const level1 = (byParent.get(root.id) || []).slice(0, 4);
  const pos = new Map();
  pos.set(root.id, { x: 26, y: 42, depth: 0, label: root.label });

  const edges = [];
  const stepY1 = level1.length > 1 ? 62 / (level1.length - 1) : 0;

  level1.forEach((child, idx) => {
    const cy = level1.length === 1 ? 42 : 11 + idx * stepY1;
    pos.set(child.id, { x: 118, y: cy, depth: 1, label: child.label });
    edges.push({ from: root.id, to: child.id });

    const grand = (byParent.get(child.id) || []).slice(0, 2);
    grand.forEach((gc, gIdx) => {
      const gy = Math.max(8, Math.min(76, cy + (gIdx === 0 ? -7 : 7)));
      pos.set(gc.id, { x: 204, y: gy, depth: 2, label: gc.label });
      edges.push({ from: child.id, to: gc.id });
    });
  });

  return { nodes: Array.from(pos.entries()), edges, pos };
}

export default function MindMapPreviewSvg({ nb }) {
  const stats = nb?.stats || {};
  const preview = stats.mindmap_preview;
  const svgRef = useRef(null);
  const [drawn, setDrawn] = useState(false);

  const layout = useMemo(() => computeTreeLayout(preview), [preview]);

  useEffect(() => {
    if (!layout) return undefined;
    const raf = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(raf);
  }, [layout]);

  if (layout) {
    return (
      <div className="rounded-[8px] border border-white/[0.08] bg-[#07080A] px-2.5 py-2">
        <svg
          ref={svgRef}
          viewBox="0 0 240 84"
          className="w-full h-[64px]"
          aria-hidden="true"
        >
          {layout.edges.map((e, i) => {
            const a = layout.pos.get(e.from);
            const b = layout.pos.get(e.to);
            if (!a || !b) return null;
            const d = `M ${a.x} ${a.y} C ${(a.x + b.x) / 2} ${a.y}, ${(a.x + b.x) / 2} ${b.y}, ${b.x} ${b.y}`;
            return (
              <path
                key={`${e.from}-${e.to}-${i}`}
                d={d}
                fill="none"
                stroke={a.depth === 0 ? "rgba(96,165,250,0.55)" : "rgba(255,255,255,0.18)"}
                strokeWidth={1.35}
                style={{
                  strokeDasharray: 140,
                  strokeDashoffset: drawn ? 0 : 140,
                  transition: "stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)",
                }}
              />
            );
          })}

          {layout.nodes.map(([id, item]) => (
            <g key={id}>
              <circle
                cx={item.x}
                cy={item.y}
                r={item.depth === 0 ? 4.5 : 3}
                fill={item.depth === 0 ? "#60A5FA" : item.depth === 1 ? "#F4F4F5" : "#A1A1AA"}
              />
              {item.depth <= 1 && (
                <text
                  x={item.x + 7}
                  y={item.y + 3}
                  fill={item.depth === 0 ? "#FFFFFF" : "#A1A1AA"}
                  fontSize="7.5"
                  fontFamily="monospace"
                >
                  {item.label.slice(0, 14)}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
    );
  }

  // Fallback: neat row of real source-type glyphs with counts (no fake art)
  const repoCount = Number(stats.repo_count ?? 0);
  const formats = stats.doc_formats || {};
  const pdfCount = Number(formats.pdf ?? 0);
  const docxCount = Number(formats.docx ?? 0);
  const mdCount = Number(formats.md ?? 0);
  const otherDocCount = Math.max(
    0,
    Number(stats.document_count ?? 0) - pdfCount - docxCount - mdCount
  );

  const chips = [
    repoCount > 0 && {
      key: "repo",
      label: `${repoCount} ${repoCount === 1 ? "repo" : "repos"}`,
      Icon: FolderGit2,
    },
    pdfCount > 0 && { key: "pdf", label: `${pdfCount} PDF`, Icon: FileText },
    docxCount > 0 && { key: "docx", label: `${docxCount} DOCX`, Icon: FileSpreadsheet },
    mdCount > 0 && { key: "md", label: `${mdCount} MD`, Icon: FileCode2 },
    otherDocCount > 0 && {
      key: "doc",
      label: `${otherDocCount} ${otherDocCount === 1 ? "doc" : "docs"}`,
      Icon: FileText,
    },
  ].filter(Boolean);

  if (chips.length === 0) {
    return (
      <div className="rounded-[8px] border border-dashed border-white/[0.10] bg-[#07080A]/70 px-3 py-2.5 text-[12px] font-mono text-[#71717A]">
        No indexed sources yet
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map(({ key, label, Icon }) => (
        <span
          key={key}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-white/[0.10] bg-[#07080A] font-mono text-[11px] text-[#D4D4D8]"
        >
          <Icon size={12} className="text-[#60A5FA]" aria-hidden="true" />
          <span>{label}</span>
        </span>
      ))}
    </div>
  );
}
