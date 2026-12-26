"use client";

import { useEffect, useRef, useState } from "react";
import { getMotionCapabilities } from "@/lib/gsapSetup";
import { FLAT_HERO_INSPECT_LINES } from "@/lib/inspectSnippets";

const DEFAULT_ACTIVE_ID = "app/services/query_pipeline.py:258";

export default function HeroCodeField({ interactiveTargetRef = null }) {
  const containerRef = useRef(null);
  const [activeId, setActiveId] = useState(DEFAULT_ACTIVE_ID);

  useEffect(() => {
    const el = containerRef.current;
    const host = interactiveTargetRef?.current || el;
    if (!el) return undefined;

    const { reduced, finePointer } = getMotionCapabilities();
    let inViewport = true;

    const syncPauseClass = () => {
      el.classList.toggle(
        "brand-ambient-paused",
        Boolean(reduced || document.hidden || !inViewport)
      );
    };
    syncPauseClass();

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            ([entry]) => {
              inViewport = Boolean(entry?.isIntersecting);
              syncPauseClass();
            },
            { threshold: 0.05 }
          )
        : null;
    observer?.observe(el);

    const onVisibility = () => {
      syncPauseClass();
    };
    document.addEventListener("visibilitychange", onVisibility);

    if (reduced || !finePointer || !host) {
      return () => {
        observer?.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
      };
    }

    let rafId = null;
    let nextX = 68;
    let nextY = 46;

    const applyMask = () => {
      rafId = null;
      if (!el) return;
      el.style.setProperty("--mx", `${nextX.toFixed(1)}%`);
      el.style.setProperty("--my", `${nextY.toFixed(1)}%`);
    };

    const onMove = (e) => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      nextX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      nextY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      if (!rafId) {
        rafId = requestAnimationFrame(applyMask);
      }

      // Compute nearest code line under cursor by vertical slice without blocking foreground clicks
      const rowNodes = el.querySelectorAll("[data-inspect-line]");
      let closestId = DEFAULT_ACTIVE_ID;
      let bestDist = Infinity;
      for (const node of rowNodes) {
        const r = node.getBoundingClientRect();
        const mid = r.top + r.height * 0.5;
        const d = Math.abs(e.clientY - mid);
        if (d < bestDist) {
          bestDist = d;
          closestId = node.getAttribute("data-inspect-line") || DEFAULT_ACTIVE_ID;
        }
      }
      setActiveId((prev) => (prev === closestId ? prev : closestId));
    };

    host.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      host.removeEventListener("pointermove", onMove);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [interactiveTargetRef]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{ "--mx": "68%", "--my": "46%" }}
    >
      {/* Masked dim source-code field illuminated by cursor CSS spotlight */}
      <div className="brand-code-spotlight absolute inset-0 flex justify-end pr-4 sm:pr-10 lg:pr-14 pt-20 pb-8">
        <div className="brand-ambient-drift w-full max-w-[820px] font-brand-mono text-[12px] sm:text-[13px] leading-[1.8] tracking-[-0.01em] whitespace-pre">
          {FLAT_HERO_INSPECT_LINES.map((entry) => {
            const isActive = entry.id === activeId;
            return (
              <div
                key={entry.id}
                data-inspect-line={entry.id}
                className={`flex items-center justify-between gap-4 px-3 rounded-[4px] transition-colors duration-150 ${
                  isActive
                    ? "bg-[#2563EB]/20 text-white"
                    : "text-[#A1A1AA]/75"
                }`}
              >
                <div className="flex items-center gap-4 min-w-0 overflow-hidden">
                  <span className="w-8 shrink-0 text-right tabular-nums text-[#71717A]">
                    {entry.lineNumber}
                  </span>
                  <span className="truncate">{entry.text || " "}</span>
                </div>

                {isActive && (
                  <span className="shrink-0 font-brand-mono text-[11px] px-2 py-0.5 rounded-[4px] border border-[#60A5FA]/50 bg-[#0E1013]/95 text-[#60A5FA]">
                    {entry.id}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle left scrim so foreground typography stays strictly AAA readable */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(90deg, #07080A 0%, rgba(7,8,10,0.94) 36%, rgba(7,8,10,0.58) 68%, rgba(7,8,10,0.45) 100%)",
        }}
      />
    </div>
  );
}
