"use client";

import { useEffect, useState } from "react";
import { FolderGit2, Plus, UploadCloud } from "lucide-react";

export default function EmptyDashboardState({
  onStartRepo,
  onStartDocument,
  onStartEmpty,
}) {
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="rounded-[14px] border border-white/[0.10] bg-[#0E1013] p-8 sm:p-12 max-w-[680px] mx-auto my-6 text-center">
      {/* Self-drawing blueprint SVG */}
      <div className="w-[104px] h-[76px] mx-auto mb-5" aria-hidden="true">
        <svg viewBox="0 0 104 76" className="w-full h-full">
          <rect
            x="10"
            y="10"
            width="84"
            height="56"
            rx="8"
            fill="none"
            stroke="#60A5FA"
            strokeWidth="1.5"
            style={{
              strokeDasharray: 280,
              strokeDashoffset: drawn ? 0 : 280,
              transition: "stroke-dashoffset 750ms cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          />
          <line
            x1="40"
            y1="10"
            x2="40"
            y2="66"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="1.2"
          />
          <line
            x1="18"
            y1="26"
            x2="32"
            y2="26"
            stroke="rgba(255,255,255,0.3)"
            strokeWidth="1.4"
          />
          <line
            x1="18"
            y1="36"
            x2="30"
            y2="36"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth="1.4"
          />
          <line
            x1="49"
            y1="26"
            x2="82"
            y2="26"
            stroke="#60A5FA"
            strokeWidth="1.5"
          />
          <line
            x1="49"
            y1="36"
            x2="74"
            y2="36"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="1.4"
          />
          <line
            x1="49"
            y1="46"
            x2="66"
            y2="46"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth="1.4"
          />
        </svg>
      </div>

      <h2 className="text-[20px] font-semibold text-white mb-2">
        Create your first notebook
      </h2>
      <p className="text-[14px] text-[#A1A1AA] max-w-[46ch] mx-auto mb-7 leading-relaxed">
        Start directly from a public GitHub repository, drop a technical
        document, or open a clean workspace.
      </p>

      <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onStartRepo}
          className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-[10px] border border-[#60A5FA]/50 bg-[rgba(37,99,235,0.14)] hover:bg-[rgba(37,99,235,0.22)] text-[14px] font-medium text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
        >
          <FolderGit2 size={16} className="text-[#60A5FA]" aria-hidden="true" />
          <span>Paste a GitHub repo</span>
        </button>

        <button
          type="button"
          onClick={onStartDocument}
          className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-[10px] border border-white/[0.14] bg-[#15181D] hover:bg-[#1C2027] text-[14px] font-medium text-[#F4F4F5] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
        >
          <UploadCloud size={16} className="text-[#A1A1AA]" aria-hidden="true" />
          <span>Drop a document</span>
        </button>

        <button
          type="button"
          onClick={onStartEmpty}
          className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-[10px] border border-white/[0.10] bg-transparent hover:bg-[#15181D] text-[14px] font-medium text-[#A1A1AA] hover:text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
        >
          <Plus size={16} aria-hidden="true" />
          <span>Start an empty notebook</span>
        </button>
      </div>
    </div>
  );
}
