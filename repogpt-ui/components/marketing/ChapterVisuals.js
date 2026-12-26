"use client";

import { useState } from "react";
import { Check, FileCode2, FileText, FolderGit2 } from "lucide-react";
import TiltCard from "./TiltCard";

const SOURCE_CARDS = [
  {
    id: "repo",
    title: "nitish-creat/RepoGpt",
    meta: "138 files · GitHub repo",
    badge: "repo",
    Icon: FolderGit2,
  },
  {
    id: "pdf",
    title: "invoice.pdf",
    meta: "3 pages · PDF document",
    badge: "pdf",
    Icon: FileText,
  },
  {
    id: "docx",
    title: "rfc-auth.docx",
    meta: "12 pages · Word spec",
    badge: "docx",
    Icon: FileCode2,
  },
];

export function BringEverythingVisual() {
  const [fanned, setFanned] = useState(false);

  return (
    <TiltCard sampleLabel="Sample · hover or focus to inspect sources">
      <div
        tabIndex={0}
        role="group"
        aria-label="Notebook combining repository, PDF, and DOCX sources"
        onMouseEnter={() => setFanned(true)}
        onMouseLeave={() => setFanned(false)}
        onFocus={() => setFanned(true)}
        onBlur={() => setFanned(false)}
        className="rounded-[10px] border border-[#E5E2DC] bg-[#F5F3EF]/70 p-4 sm:p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        <div className="flex items-center justify-between gap-2 mb-4">
          <span className="font-brand-mono brand-type-13 font-medium text-[#0A0A0A]">
            Notebook: Auth &amp; Invoices
          </span>
          <span className="font-brand-mono text-[11px] px-2 py-0.5 rounded-[6px] bg-[#EFF4FF] border border-[#DBE6FE] text-[#2563EB]">
            3 / 15 sources
          </span>
        </div>

        <div className="space-y-2.5">
          {SOURCE_CARDS.map((card, idx) => {
            const Icon = card.Icon;
            const offsetX = fanned ? (idx - 1) * 10 : 0;
            const rot = fanned ? (idx - 1) * 1.5 : 0;
            return (
              <div
                key={card.id}
                className="flex items-center justify-between gap-3 rounded-[10px] bg-white border border-[#E5E2DC] px-3.5 py-2.5 transition-transform duration-200 motion-reduce:transition-none"
                style={{
                  transform: fanned
                    ? `translateX(${offsetX}px) rotate(${rot}deg)`
                    : "none",
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    size={16}
                    className={idx === 0 ? "text-[#2563EB]" : "text-[#6B6B6B]"}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[#0A0A0A] truncate">
                      {card.title}
                    </p>
                    <p className="font-brand-mono text-[12px] text-[#6B6B6B]">
                      {card.meta}
                    </p>
                  </div>
                </div>
                <span className="font-brand-mono text-[11px] uppercase px-2 py-0.5 rounded-[6px] border border-[#E5E2DC] text-[#6B6B6B] shrink-0">
                  {card.badge}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </TiltCard>
  );
}

const CITATIONS = [
  {
    id: "main",
    chip: "app/main.py:42-48",
    title: "repogpt-backend/app/main.py",
    lines: [
      { no: 41, text: "    application.add_middleware(" },
      { no: 42, text: "        CORSMiddleware," },
      { no: 43, text: "        allow_origins=settings.cors_origins_list," },
      { no: 44, text: "        allow_methods=['GET', 'POST', 'PATCH', 'DELETE']," },
    ],
  },
  {
    id: "pdf",
    chip: "invoice.pdf  p.2",
    title: "invoice.pdf (Page 2)",
    lines: [
      { no: 1, text: "Itemized Subtotal: $1,240.00" },
      { no: 2, text: "Tax (0% exempt educational workspace): $0.00" },
      { no: 3, text: "Total Due: $1,240.00" },
    ],
  },
];

export function AskVerifyVisual() {
  const [activeId, setActiveId] = useState("main");
  const activeCitation =
    CITATIONS.find((c) => c.id === activeId) || CITATIONS[0];

  return (
    <TiltCard sampleLabel="Sample · hover or select a citation chip">
      <div className="space-y-4">
        <div className="rounded-[10px] border border-[#E5E2DC] bg-[#F5F3EF]/60 px-3.5 py-2.5 text-[14px] text-[#0A0A0A]">
          <span className="font-brand-mono text-[12px] text-[#6B6B6B] mr-2">
            Q:
          </span>
          Where are CORS origins applied and what was the invoice subtotal?
        </div>

        <div className="rounded-[10px] border border-[#E5E2DC] bg-white p-4 space-y-3">
          <p className="text-[14px] text-[#0A0A0A] leading-relaxed">
            Allowed origins are read from{" "}
            <code className="font-brand-mono text-[13px] text-[#2563EB]">
              cors_origins_list
            </code>{" "}
            when attaching FastAPI CORS middleware, and the invoice subtotal is
            $1,240.00.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {CITATIONS.map((c) => {
              const active = c.id === activeId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onMouseEnter={() => setActiveId(c.id)}
                  onFocus={() => setActiveId(c.id)}
                  onClick={() => setActiveId(c.id)}
                  aria-pressed={active}
                  className={`min-h-[36px] font-brand-mono text-[12px] px-2.5 py-1 rounded-[6px] border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                    active
                      ? "bg-[#EFF4FF] border-[#2563EB] text-[#1D4ED8] shadow-[0_0_0_3px_rgba(37,99,235,0.14)]"
                      : "bg-[#F5F3EF] border-[#E5E2DC] text-[#0A0A0A] hover:border-[#2563EB]"
                  }`}
                >
                  {c.chip}
                </button>
              );
            })}
          </div>
        </div>

        {/* Source snippet preview */}
        <div className="rounded-[10px] border border-[#DBE6FE] bg-[#EFF4FF]/55 p-3.5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="font-brand-mono text-[12px] font-medium text-[#1D4ED8]">
              {activeCitation.title}
            </span>
            <span className="font-brand-mono text-[11px] text-[#16A34A]">
              Verified in chunk
            </span>
          </div>
          <pre className="font-brand-mono text-[12px] text-[#0A0A0A] overflow-x-auto leading-relaxed">
            {activeCitation.lines
              .map((line) => `${String(line.no).padStart(2, " ")} | ${line.text}`)
              .join("\n")}
          </pre>
        </div>
      </div>
    </TiltCard>
  );
}

const MINDMAP_BRANCHES = [
  {
    id: "ingest",
    label: "Ingestion",
    leaves: ["Sparse git clone", "AST + doc parser"],
  },
  {
    id: "retrieval",
    label: "Retrieval",
    leaves: ["pgvector cosine", "Per-source quota"],
  },
  {
    id: "verify",
    label: "Verification",
    leaves: ["Chunk match", "Source files fallback"],
  },
];

export function MindMapVisual() {
  const [hoveredBranch, setHoveredBranch] = useState(null);

  return (
    <TiltCard sampleLabel="Sample · hover or focus a branch node">
      <div className="rounded-[10px] border border-[#E5E2DC] bg-[#F5F3EF]/50 p-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
          {/* Root node */}
          <div className="shrink-0">
            <div className="rounded-[10px] border border-[#0A0A0A] bg-[#0A0A0A] text-white px-3.5 py-2.5 text-[13px] font-medium">
              Notebook (3 sources)
            </div>
          </div>

          {/* Branches + leaves */}
          <div
            className="flex-1 space-y-2.5 border-l border-[#E5E2DC] pl-4"
            onMouseLeave={() => setHoveredBranch(null)}
          >
            {MINDMAP_BRANCHES.map((branch) => {
              const isHighlighted =
                hoveredBranch === null || hoveredBranch === branch.id;
              const isActive = hoveredBranch === branch.id;

              return (
                <div
                  key={branch.id}
                  className={`flex flex-wrap items-center gap-2 transition-opacity duration-150 ${
                    isHighlighted ? "opacity-100" : "opacity-35"
                  }`}
                >
                  <button
                    type="button"
                    onMouseEnter={() => setHoveredBranch(branch.id)}
                    onFocus={() => setHoveredBranch(branch.id)}
                    onBlur={() => setHoveredBranch(null)}
                    aria-pressed={isActive}
                    className={`min-h-[36px] px-3 py-1 rounded-[6px] border text-[13px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                      isActive
                        ? "bg-[#EFF4FF] border-[#2563EB] text-[#1D4ED8]"
                        : "bg-white border-[#E5E2DC] text-[#0A0A0A] hover:border-[#2563EB]"
                    }`}
                  >
                    {branch.label}
                  </button>

                  <span
                    className={`h-px w-3 ${
                      isActive ? "bg-[#2563EB]" : "bg-[#E5E2DC]"
                    }`}
                    aria-hidden="true"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {branch.leaves.map((leaf) => (
                      <span
                        key={leaf}
                        className={`font-brand-mono text-[11px] px-2 py-1 rounded-[6px] border ${
                          isActive
                            ? "bg-[#EFF4FF] border-[#DBE6FE] text-[#1D4ED8]"
                            : "bg-white border-[#E5E2DC] text-[#6B6B6B]"
                        }`}
                      >
                        {leaf}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </TiltCard>
  );
}

const ARCH_MODULES = [
  { id: "chats", name: "api/v1/chats.py", layer: "API", deps: ["retrieval", "query"] },
  { id: "retrieval", name: "services/retrieval.py", layer: "Retrieval", deps: ["models"] },
  { id: "query", name: "services/query_pipeline.py", layer: "RAG", deps: ["llm"] },
  { id: "llm", name: "services/llm.py", layer: "Provider", deps: [] },
  { id: "models", name: "db/models.py", layer: "Postgres", deps: [] },
];

export function ArchitectureVisual() {
  const [activeMod, setActiveMod] = useState(null);

  const selectedObj = ARCH_MODULES.find((m) => m.id === activeMod) || null;
  const connectedIds = new Set(
    selectedObj ? [selectedObj.id, ...selectedObj.deps] : []
  );
  if (selectedObj) {
    for (const m of ARCH_MODULES) {
      if (m.deps.includes(selectedObj.id)) connectedIds.add(m.id);
    }
  }

  return (
    <TiltCard sampleLabel="Sample · hover or focus a module">
      <div
        onMouseLeave={() => setActiveMod(null)}
        className="rounded-[10px] border border-[#E5E2DC] bg-[#F5F3EF]/50 p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-brand-mono text-[12px] text-[#0A0A0A] font-medium">
            repogpt-backend/app import graph
          </span>
          <span className="font-brand-mono text-[11px] text-[#6B6B6B]">
            {selectedObj
              ? `${selectedObj.name} (${selectedObj.deps.length} deps)`
              : "5 modules"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ARCH_MODULES.map((mod) => {
            const isRelated = !activeMod || connectedIds.has(mod.id);
            const isSelected = activeMod === mod.id;

            return (
              <button
                key={mod.id}
                type="button"
                onMouseEnter={() => setActiveMod(mod.id)}
                onFocus={() => setActiveMod(mod.id)}
                onBlur={() => setActiveMod(null)}
                aria-pressed={isSelected}
                className={`text-left rounded-[10px] border p-3 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  isSelected
                    ? "bg-[#EFF4FF] border-[#2563EB] opacity-100"
                    : isRelated
                    ? "bg-white border-[#E5E2DC] opacity-100 hover:border-[#2563EB]"
                    : "bg-white border-[#E5E2DC] opacity-30"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-brand-mono text-[12px] font-medium text-[#0A0A0A] truncate">
                    {mod.name}
                  </span>
                  <span className="font-brand-mono text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#F5F3EF] text-[#6B6B6B] shrink-0">
                    {mod.layer}
                  </span>
                </div>
                <p className="font-brand-mono text-[11px] text-[#6B6B6B] truncate">
                  {mod.deps.length > 0
                    ? `→ ${mod.deps.join(", ")}`
                    : "Leaf dependency"}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </TiltCard>
  );
}

const SUGGESTED_PROMPTS = [
  "How does three-tier citation verification work?",
  "Where are notebook source quotas enforced?",
  "Summarize the uploaded architecture spec",
];

export function NeverBlankVisual() {
  const [selectedPrompt, setSelectedPrompt] = useState(SUGGESTED_PROMPTS[0]);
  const [saved, setSaved] = useState(false);

  return (
    <TiltCard sampleLabel="Sample · click Save to notes">
      <div className="space-y-4">
        <div className="space-y-2">
          <span className="font-brand-mono text-[12px] text-[#6B6B6B]">
            Suggested questions
          </span>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_PROMPTS.map((q) => {
              const active = selectedPrompt === q;
              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => setSelectedPrompt(q)}
                  className={`text-left text-[13px] px-3 py-2 rounded-[10px] border transition-all duration-150 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                    active
                      ? "bg-[#EFF4FF] border-[#2563EB] text-[#1D4ED8]"
                      : "bg-[#F5F3EF]/80 border-[#E5E2DC] text-[#0A0A0A] hover:border-[#2563EB]"
                  }`}
                >
                  {q}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-[10px] border border-[#E5E2DC] bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[13px] text-[#404040] line-clamp-2">
            {selectedPrompt}
          </p>
          <button
            type="button"
            onClick={() => setSaved((prev) => !prev)}
            aria-pressed={saved}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-[8px] border text-[13px] font-medium shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              saved
                ? "bg-[#F0FDF4] border-[#16A34A] text-[#16A34A]"
                : "bg-[#F5F3EF] border-[#E5E2DC] text-[#0A0A0A] hover:border-[#0A0A0A]"
            }`}
          >
            {saved && <Check size={14} aria-hidden="true" />}
            <span>{saved ? "Saved to notes" : "Save to notes"}</span>
          </button>
        </div>
      </div>
    </TiltCard>
  );
}
