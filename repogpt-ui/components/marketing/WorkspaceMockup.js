"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, FileText, FolderGit2, GitBranch } from "lucide-react";
import { getMotionCapabilities } from "@/lib/gsapSetup";

function SourcesScene({ highlighted }) {
  const rows = [
    {
      name: "nitish-creat/RepoGpt",
      meta: "138 files · 7.8 MB sparse",
      kind: "repo",
      chunks: "842 chunks",
      isTarget: true,
    },
    {
      name: "architecture-spec.pdf",
      meta: "18 pages · PDF",
      kind: "doc",
      chunks: "46 chunks",
      isTarget: false,
    },
    {
      name: "onboarding-notes.docx",
      meta: "6 pages · DOCX",
      kind: "doc",
      chunks: "14 chunks",
      isTarget: false,
    },
  ];

  return (
    <div className="space-y-3">
      <div className="rounded-[8px] border border-white/[0.10] bg-[#07080A] px-3 py-2 flex items-center justify-between gap-2">
        <span className="font-brand-mono text-[12px] text-[#A1A1AA] truncate">
          https://github.com/nitish-creat/RepoGpt
        </span>
        <span className="font-brand-mono text-[11px] px-2 py-0.5 rounded-[4px] bg-[#1C2027] text-[#F4F4F5] shrink-0">
          indexed
        </span>
      </div>

      <div className="space-y-2">
        {rows.map((row) => {
          const active = highlighted && row.isTarget;
          return (
            <div
              key={row.name}
              className={`rounded-[10px] border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors duration-300 ${
                active
                  ? "border-[#60A5FA] bg-[rgba(37,99,235,0.14)]"
                  : "border-white/[0.10] bg-[#15181D]"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {row.kind === "repo" ? (
                  <FolderGit2
                    size={16}
                    aria-hidden="true"
                    className={active ? "text-[#60A5FA]" : "text-[#A1A1AA]"}
                  />
                ) : (
                  <FileText size={16} aria-hidden="true" className="text-[#A1A1AA]" />
                )}
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-white truncate">
                    {row.name}
                  </p>
                  <p className="font-brand-mono text-[11px] text-[#A1A1AA]">
                    {row.meta}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-brand-mono text-[11px] text-[#A1A1AA]">
                  {row.chunks}
                </span>
                <span
                  className={`font-brand-mono text-[11px] px-2 py-0.5 rounded-[4px] border ${
                    active
                      ? "border-[#60A5FA]/50 text-[#60A5FA] bg-[#07080A]"
                      : "border-white/[0.10] text-[#22C55E] bg-[#07080A]"
                  }`}
                >
                  ready
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ChatAndVerifyScene({ mode }) {
  const isVerify = mode === "verify";

  return (
    <div
      className={`grid gap-3 transition-all duration-300 ${
        isVerify ? "grid-cols-1 md:grid-cols-12" : "grid-cols-1"
      }`}
    >
      <div className={`space-y-3 ${isVerify ? "md:col-span-6" : ""}`}>
        <div className="ml-auto max-w-[88%] rounded-[10px] border border-white/[0.10] bg-[#1C2027] px-3.5 py-2.5 text-[13px] text-white">
          How does RepoGPT separate verified citations from unverified ones?
        </div>

        <div className="rounded-[10px] border border-white/[0.10] bg-[#15181D] p-3.5 space-y-3 text-[13px] text-[#F4F4F5] leading-relaxed">
          <p>
            Every <span className="font-brand-mono text-[#A1A1AA]">[source: ...]</span>{" "}
            bracket emitted by the model is parsed on the backend and matched
            against the retrieved pgvector chunks before any line range is shown.
          </p>

          <div className="flex flex-wrap gap-2">
            <span
              className={`font-brand-mono text-[12px] px-2.5 py-1 rounded-[6px] border transition-colors ${
                !isVerify
                  ? "border-[#60A5FA] bg-[rgba(37,99,235,0.14)] text-[#60A5FA]"
                  : "border-white/[0.14] bg-[#07080A] text-[#F4F4F5]"
              }`}
            >
              app/services/query_pipeline.py:258-266
            </span>
            <span className="font-brand-mono text-[12px] px-2.5 py-1 rounded-[6px] border border-white/[0.10] bg-[#07080A] text-[#A1A1AA]">
              architecture-spec.pdf:4-4
            </span>
          </div>
        </div>
      </div>

      {isVerify && (
        <div className="md:col-span-6 rounded-[10px] border border-[#60A5FA]/60 bg-[#07080A] overflow-hidden">
          <div className="px-3 py-2 border-b border-white/[0.10] bg-[#15181D] flex items-center justify-between gap-2">
            <span className="font-brand-mono text-[11px] text-white truncate">
              query_pipeline.py
            </span>
            <span className="inline-flex items-center gap-1 font-brand-mono text-[11px] text-[#22C55E]">
              <CheckCircle2 size={12} aria-hidden="true" />
              verified
            </span>
          </div>

          <div className="p-2.5 font-brand-mono text-[11px] leading-[1.65]">
            <div className="px-2 py-0.5 rounded-[4px] bg-[rgba(37,99,235,0.18)] border-l-2 border-[#60A5FA] text-white">
              <span className="text-[#60A5FA] mr-2">258</span>
              raw_cited = _extract_raw_citations(answer)
            </div>
            <div className="px-2 py-0.5 rounded-[4px] bg-[rgba(37,99,235,0.14)] border-l-2 border-[#60A5FA] text-white">
              <span className="text-[#60A5FA] mr-2">259</span>
              if not raw_cited:
            </div>
            <div className="px-2 py-0.5 text-[#A1A1AA]">
              <span className="text-[#71717A] mr-2">260</span>
              return [], {"{"}&quot;verified&quot;: False, &quot;tier&quot;: &quot;none&quot;{"}"}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MindMapScene() {
  const [drawn, setDrawn] = useState(false);
  const [focusBranch, setFocusBranch] = useState("retrieval");

  useEffect(() => {
    const raf = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const strokeStyle = (active) => ({
    strokeDasharray: 220,
    strokeDashoffset: drawn ? 0 : 220,
    transition: "stroke-dashoffset 700ms cubic-bezier(0.16, 1, 0.3, 1), stroke 200ms ease",
    stroke: active ? "#60A5FA" : "rgba(255,255,255,0.18)",
    strokeWidth: active ? 2.2 : 1.5,
  });

  return (
    <div className="rounded-[10px] border border-white/[0.10] bg-[#07080A] p-4">
      <svg
        viewBox="0 0 540 210"
        className="w-full h-[190px]"
        role="img"
        aria-label="Sample mind map isolating a selected branch"
      >
        <path
          d="M 140 105 C 195 105, 195 44, 252 44"
          fill="none"
          style={strokeStyle(focusBranch === "ingest")}
        />
        <path
          d="M 140 105 C 195 105, 195 105, 252 105"
          fill="none"
          style={strokeStyle(focusBranch === "retrieval")}
        />
        <path
          d="M 402 105 L 434 105"
          fill="none"
          style={strokeStyle(focusBranch === "retrieval")}
        />
        <path
          d="M 140 105 C 195 105, 195 166, 252 166"
          fill="none"
          style={strokeStyle(focusBranch === "studio")}
        />

        <g transform="translate(18, 86)">
          <rect
            width="122"
            height="38"
            rx="8"
            fill="#15181D"
            stroke="rgba(255,255,255,0.18)"
          />
          <text x="61" y="24" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="600">
            RepoGPT System
          </text>
        </g>

        <g
          transform="translate(252, 26)"
          opacity={focusBranch === "ingest" ? 1 : 0.45}
          onMouseEnter={() => setFocusBranch("ingest")}
          className="cursor-pointer transition-opacity duration-200"
        >
          <rect
            width="150"
            height="36"
            rx="8"
            fill={focusBranch === "ingest" ? "rgba(37,99,235,0.16)" : "#15181D"}
            stroke={focusBranch === "ingest" ? "#60A5FA" : "rgba(255,255,255,0.14)"}
          />
          <text x="14" y="22" fill={focusBranch === "ingest" ? "#FFFFFF" : "#A1A1AA"} fontSize="11.5">
            Sparse Repo Ingest
          </text>
        </g>

        <g
          transform="translate(252, 87)"
          opacity={focusBranch === "retrieval" ? 1 : 0.45}
          onMouseEnter={() => setFocusBranch("retrieval")}
          className="cursor-pointer transition-opacity duration-200"
        >
          <rect
            width="150"
            height="36"
            rx="8"
            fill={focusBranch === "retrieval" ? "rgba(37,99,235,0.16)" : "#15181D"}
            stroke={focusBranch === "retrieval" ? "#60A5FA" : "rgba(255,255,255,0.14)"}
            strokeWidth={focusBranch === "retrieval" ? "1.5" : "1"}
          />
          <text x="14" y="22" fill="#FFFFFF" fontSize="11.5" fontWeight="600">
            Retrieval &amp; Citations
          </text>
        </g>

        <g
          transform="translate(434, 87)"
          opacity={focusBranch === "retrieval" ? 1 : 0.45}
          className="transition-opacity duration-200"
        >
          <rect width="88" height="36" rx="8" fill="#1C2027" stroke="#60A5FA" />
          <text x="12" y="22" fill="#60A5FA" fontSize="11" fontFamily="monospace">
            hit@3 88.6%
          </text>
        </g>

        <g
          transform="translate(252, 148)"
          opacity={focusBranch === "studio" ? 1 : 0.45}
          onMouseEnter={() => setFocusBranch("studio")}
          className="cursor-pointer transition-opacity duration-200"
        >
          <rect
            width="150"
            height="36"
            rx="8"
            fill={focusBranch === "studio" ? "rgba(37,99,235,0.16)" : "#15181D"}
            stroke={focusBranch === "studio" ? "#60A5FA" : "rgba(255,255,255,0.14)"}
          />
          <text x="14" y="22" fill={focusBranch === "studio" ? "#FFFFFF" : "#A1A1AA"} fontSize="11.5">
            Studio Notes Export
          </text>
        </g>
      </svg>
    </div>
  );
}

function ArchitectureScene() {
  const [drawn, setDrawn] = useState(false);
  const [focusMod, setFocusMod] = useState("query_pipeline");

  useEffect(() => {
    const raf = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const lineStyle = (active) => ({
    strokeDasharray: 140,
    strokeDashoffset: drawn ? 0 : 140,
    transition: "stroke-dashoffset 650ms cubic-bezier(0.16, 1, 0.3, 1), stroke 200ms ease",
    stroke: active ? "#60A5FA" : "rgba(255,255,255,0.16)",
    strokeWidth: active ? 2.2 : 1.4,
  });

  return (
    <div className="rounded-[10px] border border-white/[0.10] bg-[#07080A] p-4">
      <svg
        viewBox="0 0 540 205"
        className="w-full h-[185px]"
        role="img"
        aria-label="Sample layered repository dependency graph focusing on query_pipeline"
      >
        <line x1="150" y1="52" x2="215" y2="104" style={lineStyle(focusMod === "chats")} />
        <line x1="150" y1="146" x2="215" y2="104" style={lineStyle(false)} />
        <line x1="345" y1="96" x2="392" y2="52" style={lineStyle(focusMod === "query_pipeline")} />
        <line x1="345" y1="112" x2="392" y2="146" style={lineStyle(focusMod === "query_pipeline")} />

        <g
          transform="translate(18, 32)"
          opacity={focusMod === "chats" ? 1 : 0.55}
          onMouseEnter={() => setFocusMod("chats")}
          className="cursor-pointer transition-opacity duration-200"
        >
          <rect
            width="132"
            height="40"
            rx="8"
            fill={focusMod === "chats" ? "rgba(37,99,235,0.16)" : "#15181D"}
            stroke={focusMod === "chats" ? "#60A5FA" : "rgba(255,255,255,0.14)"}
          />
          <text x="12" y="24" fill={focusMod === "chats" ? "#FFFFFF" : "#A1A1AA"} fontSize="11" fontFamily="monospace">
            api/v1/chats.py
          </text>
        </g>

        <g transform="translate(18, 126)" opacity="0.55">
          <rect width="132" height="40" rx="8" fill="#15181D" stroke="rgba(255,255,255,0.14)" />
          <text x="12" y="24" fill="#A1A1AA" fontSize="11" fontFamily="monospace">
            api/v1/sources.py
          </text>
        </g>

        <g
          transform="translate(215, 84)"
          onMouseEnter={() => setFocusMod("query_pipeline")}
          className="cursor-pointer"
        >
          <rect
            width="130"
            height="42"
            rx="8"
            fill={focusMod === "query_pipeline" ? "rgba(37,99,235,0.16)" : "#15181D"}
            stroke="#60A5FA"
            strokeWidth="1.5"
          />
          <text x="11" y="25" fill="#FFFFFF" fontSize="11" fontWeight="600" fontFamily="monospace">
            query_pipeline.py
          </text>
        </g>

        <g transform="translate(392, 32)" opacity={focusMod === "query_pipeline" ? 1 : 0.45}>
          <rect width="130" height="40" rx="8" fill="#1C2027" stroke="#60A5FA" />
          <text x="12" y="24" fill="#60A5FA" fontSize="11" fontFamily="monospace">
            retrieval.py
          </text>
        </g>

        <g transform="translate(392, 126)" opacity={focusMod === "query_pipeline" ? 1 : 0.45}>
          <rect width="130" height="40" rx="8" fill="#1C2027" stroke="#60A5FA" />
          <text x="12" y="24" fill="#60A5FA" fontSize="11" fontFamily="monospace">
            services/llm.py
          </text>
        </g>
      </svg>
    </div>
  );
}

export default function WorkspaceMockup({ activeScene = 0, interactiveTilt = false }) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMove = (e) => {
    if (!interactiveTilt) return;
    const { reduced, finePointer } = getMotionCapabilities();
    if (reduced || !finePointer) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Math.max(-4, Math.min(4, -y * 6)),
      ry: Math.max(-4, Math.min(4, x * 6)),
    });
  };

  const handleLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const tabName =
    activeScene === 0
      ? "Sources · 3 ready"
      : activeScene === 1
      ? "Chat · Question"
      : activeScene === 2
      ? "Chat + Line Inspector"
      : activeScene === 3
      ? "Studio · Mind Map"
      : "Studio · Architecture";

  return (
    <div
      data-cursor="reticle"
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className="rounded-[14px] border border-white/[0.12] bg-[#0E1013] p-4 sm:p-5 transition-transform duration-300 ease-out motion-reduce:transition-none will-change-transform"
      style={
        interactiveTilt
          ? {
              transform: `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            }
          : undefined
      }
    >
      <div className="pb-3 mb-4 border-b border-white/[0.10] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <GitBranch size={14} className="text-[#60A5FA] shrink-0" aria-hidden="true" />
          <span className="font-brand-mono text-[12px] text-[#F4F4F5] truncate">
            Notebook / {tabName}
          </span>
        </div>
        <span className="font-brand-mono text-[11px] px-2 py-0.5 rounded-[4px] border border-white/[0.10] bg-[#15181D] text-[#A1A1AA] shrink-0">
          Sample
        </span>
      </div>

      {activeScene === 0 && <SourcesScene highlighted />}
      {activeScene === 1 && <ChatAndVerifyScene mode="ask" />}
      {activeScene === 2 && <ChatAndVerifyScene mode="verify" />}
      {activeScene === 3 && <MindMapScene />}
      {activeScene >= 4 && <ArchitectureScene />}
    </div>
  );
}
