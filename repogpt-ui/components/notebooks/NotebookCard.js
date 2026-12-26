"use client";

import { useRef } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  MoreVertical,
} from "lucide-react";
import MindMapPreviewSvg from "@/components/notebooks/MindMapPreviewSvg";
import {
  formatExactTimestamp,
  formatRelativeTime,
  formatSourceSummary,
  getCardSubtitle,
  getNotebookActivityIso,
} from "@/lib/dashboardUtils";

function IndexingRing() {
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] border border-[#60A5FA]/50 bg-[rgba(37,99,235,0.16)] font-mono text-[11px] text-[#60A5FA] shadow-[0_0_16px_rgba(37,99,235,0.28)]"
      title="Indexing active sources"
    >
      <svg className="w-3 h-3 animate-spin" viewBox="0 0 24 24" aria-hidden="true">
        <circle
          cx="12"
          cy="12"
          r="9"
          fill="none"
          stroke="rgba(96,165,250,0.25)"
          strokeWidth="3"
        />
        <path
          d="M12 3a9 9 0 0 1 9 9"
          fill="none"
          stroke="#60A5FA"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <span>Indexing</span>
    </span>
  );
}

export default function NotebookCard({
  nb,
  variant = "standard", // "continue" | "standard"
  viewMode = "grid", // "grid" | "list"
  highlighted = false,
  menuOpen = false,
  onOpenMenu,
}) {
  const cardRef = useRef(null);
  const stats = nb?.stats || {};
  const activityIso = getNotebookActivityIso(nb);
  const relTime = formatRelativeTime(activityIso);
  const exactTime = formatExactTimestamp(activityIso);
  const subtitle = getCardSubtitle(nb);
  const summaryText = formatSourceSummary(nb);

  const isContinue = variant === "continue";
  const isList = !isContinue && viewMode === "list";

  function handlePointerMove(e) {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }

  return (
    <article
      ref={cardRef}
      data-flip-id={nb.id}
      data-notebook-card={isContinue ? "continue" : "standard"}
      onPointerMove={handlePointerMove}
      style={{ "--mx": "50%", "--my": "20%" }}
      className={`dashboard-card group relative rounded-[14px] border bg-[#0E1013] transition-[transform,border-color,background-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-white/[0.18] focus-within:-translate-y-0.5 focus-within:border-[#60A5FA]/60 motion-reduce:transform-none motion-reduce:transition-none overflow-hidden ${
        highlighted
          ? "border-[#60A5FA]"
          : isContinue
          ? "border-white/[0.14] md:col-span-2"
          : "border-white/[0.10]"
      } ${isList ? "flex flex-col sm:flex-row sm:items-center" : "flex flex-col"}`}
    >
      {/* Continue card signature top hairline glow only */}
      {isContinue && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[1px]"
          style={{
            background:
              "linear-gradient(90deg, transparent 6%, rgba(96,165,250,0.75) 50%, transparent 94%)",
          }}
        />
      )}

      {/* Cursor-following card surface spotlight (desktop pointer hover/focus only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200"
        style={{
          background:
            "radial-gradient(240px circle at var(--mx) var(--my), rgba(37,99,235,0.10), transparent 72%)",
        }}
      />

      <Link
        href={`/app/notebooks/${encodeURIComponent(nb.id)}`}
        className={`relative z-10 flex-1 ${
          isList
            ? "p-5 pr-14 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            : isContinue
            ? "p-6 pr-14 flex flex-col justify-between gap-5"
            : "p-5 pr-12 flex flex-col justify-between gap-4"
        } focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#60A5FA] rounded-[14px]`}
      >
        <div className={isList ? "min-w-0 flex-1 space-y-1.5" : "space-y-3"}>
          {/* Top badges */}
          <div className="flex flex-wrap items-center gap-2">
            {isContinue && (
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] px-2 py-0.5 rounded-[5px] border border-[#60A5FA]/40 bg-[rgba(37,99,235,0.14)] text-[#60A5FA]">
                Continue
              </span>
            )}
            {stats.active_jobs > 0 && <IndexingRing />}
            {stats.failed_sources > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 font-mono text-[11px] text-[#F59E0B]">
                <AlertTriangle size={11} aria-hidden="true" />
                <span>{stats.failed_sources} failed</span>
              </span>
            )}
            {stats.overview_status === "ready" && (
              <span className="font-mono text-[11px] px-2 py-0.5 rounded-[6px] border border-[#22C55E]/35 bg-[#22C55E]/10 text-[#22C55E]">
                Overview ready
              </span>
            )}
            {stats.overview_status === "stale" && (
              <span className="font-mono text-[11px] px-2 py-0.5 rounded-[6px] border border-white/[0.12] bg-[#15181D] text-[#A1A1AA]">
                Overview stale
              </span>
            )}
          </div>

          <div className="flex items-start justify-between gap-3">
            <h2
              className={`${
                isContinue ? "text-[22px] sm:text-[24px]" : "text-[17px]"
              } font-semibold text-white group-hover:text-[#60A5FA] transition-colors line-clamp-1`}
            >
              {nb.title}
            </h2>
            {!isList && (
              <span
                aria-hidden="true"
                className="inline-flex items-center gap-1 font-mono text-[12px] text-[#60A5FA] opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-all duration-200 shrink-0 pt-1"
              >
                {isContinue && <span>Open</span>}
                <ArrowUpRight size={15} />
              </span>
            )}
          </div>

          <p className="text-[13px] text-[#A1A1AA] line-clamp-2 leading-relaxed">
            {subtitle}
          </p>
        </div>

        {/* Visual thumbnail + Meta row */}
        <div
          className={
            isList
              ? "flex items-center gap-4 shrink-0"
              : "space-y-3 pt-1"
          }
        >
          {!isList && <MindMapPreviewSvg nb={nb} />}

          <div
            className={`${
              isList
                ? "flex items-center gap-4 text-[12px]"
                : "pt-3 border-t border-white/[0.08] flex items-center justify-between gap-3 text-[12px]"
            }`}
          >
            <span className="font-mono tabular-nums text-[#D4D4D8] truncate">
              {summaryText}
            </span>
            <span
              title={exactTime || undefined}
              className="inline-flex items-center gap-1.5 font-mono text-[#A1A1AA] shrink-0"
            >
              <Clock size={12} aria-hidden="true" />
              <span>{relTime}</span>
            </span>
          </div>
        </div>
      </Link>

      {/* Overflow menu trigger */}
      <button
        type="button"
        data-kebab="true"
        aria-label={`Options for ${nb.title}`}
        aria-expanded={menuOpen}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onOpenMenu?.(nb, e.currentTarget.getBoundingClientRect());
        }}
        className="absolute top-4 right-4 z-20 min-w-[36px] min-h-[36px] rounded-[8px] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1C2027] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
      >
        <MoreVertical size={16} aria-hidden="true" />
      </button>
    </article>
  );
}
