"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  FileText,
  Loader2,
  Maximize2,
  Network,
  Plus,
  RefreshCw,
  Sparkles,
  StickyNote,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import MessageContent from "@/components/MessageContent";

const MindMapCanvas = dynamic(() => import("@/components/notebooks/MindMap"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full rounded-xl bg-[#0a0e1a] border border-white/10 flex items-center justify-center text-sm text-[#958ea0]">
      Loading mind map…
    </div>
  ),
});

const ArchitectureCanvas = dynamic(
  () => import("@/components/notebooks/ArchitectureGraph"),
  {
    ssr: false,
    loading: () => (
      <div className="h-full w-full rounded-xl bg-[#0a0e1a] border border-white/10 flex items-center justify-center text-sm text-[#958ea0]">
        Loading architecture diagram…
      </div>
    ),
  }
);

function formatRelativeAge(isoString, nowMs = Date.now()) {
  if (!isoString) return "";
  const parsed = new Date(isoString).getTime();
  if (!Number.isFinite(parsed)) return "";
  const diffMin = Math.max(0, Math.floor((nowMs - parsed) / 60000));
  if (diffMin < 1) return "Generated just now";
  if (diffMin === 1) return "Generated 1 min ago";
  if (diffMin < 60) return `Generated ${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr === 1) return "Generated 1 hr ago";
  return `Generated ${diffHr} hrs ago`;
}

export default function StudioPane({
  hasActiveSources,
  sources = [],
  overviewArtifact,
  questionsArtifact,
  briefingArtifact,
  mindMapArtifact = { status: "none", content: null, stale: false },
  architectureArtifact = { status: "none", content: null, stale: false },
  selectedArchSourceId = null,
  onSelectArchSourceId,
  onGenerateArchitecture,
  onOpenFile,
  onAskAboutModule,
  onRegenerateOverview,
  onRefreshQuestions,
  onQuestionClick,
  onGenerateBriefing,
  onSaveBriefingAsNote,
  onGenerateMindMap,
  onSelectSource,
  notes,
  notesLoading,
  notesError,
  noteActionError,
  noteDraft,
  addingNote,
  onRetryLoadNotes,
  onNoteDraftChange,
  onAddNote,
  onDeleteNote,
  isVisibleOnMobile,
}) {
  const [selectedNoteIds, setSelectedNoteIds] = useState(null); // null => default all selected
  const [copiedBriefing, setCopiedBriefing] = useState(false);
  const [savingBriefingNote, setSavingBriefingNote] = useState(false);
  const [briefingSaveError, setBriefingSaveError] = useState("");
  const [briefingSaved, setBriefingSaved] = useState(false);
  const [mindMapOpen, setMindMapOpen] = useState(false);
  const [archOpen, setArchOpen] = useState(false);

  useEffect(() => {
    if (!mindMapOpen && !archOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setMindMapOpen(false);
        setArchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mindMapOpen, archOpen]);

  const effectiveSelectedIds =
    selectedNoteIds === null
      ? notes.map((n) => n.id)
      : selectedNoteIds.filter((id) => notes.some((n) => n.id === id));

  function toggleNoteSelection(noteId) {
    setSelectedNoteIds((prev) => {
      const base = prev === null ? notes.map((n) => n.id) : prev;
      return base.includes(noteId)
        ? base.filter((id) => id !== noteId)
        : [...base, noteId];
    });
  }

  function handleCopyBriefing(markdown) {
    if (!markdown || typeof navigator === "undefined") return;
    navigator.clipboard?.writeText(markdown);
    setCopiedBriefing(true);
    setTimeout(() => setCopiedBriefing(false), 1500);
  }

  async function handleSaveBriefing(markdown) {
    if (!markdown || savingBriefingNote) return;
    setSavingBriefingNote(true);
    setBriefingSaveError("");
    setBriefingSaved(false);
    try {
      await onSaveBriefingAsNote?.(markdown);
      setBriefingSaved(true);
      setTimeout(() => setBriefingSaved(false), 2000);
    } catch (err) {
      setBriefingSaveError(err?.message || "Could not save briefing as note.");
    } finally {
      setSavingBriefingNote(false);
    }
  }

  const ovStatus = overviewArtifact?.status || "none";
  const ovMarkdown = overviewArtifact?.content?.markdown || "";
  const qStatus = questionsArtifact?.status || "none";
  const questions = Array.isArray(questionsArtifact?.content?.questions)
    ? questionsArtifact.content.questions
    : [];
  const bStatus = briefingArtifact?.status || "none";
  const bMarkdown = briefingArtifact?.content?.markdown || "";
  const mmStatus = mindMapArtifact?.status || "none";
  const mmTitle = mindMapArtifact?.content?.title || "Notebook Mind Map";
  const mmNodes = Array.isArray(mindMapArtifact?.content?.nodes)
    ? mindMapArtifact.content.nodes
    : [];
  const repoSources = sources.filter((s) => s.type === "repo");
  const readyRepoSources = repoSources.filter((s) => s.status === "ready" && s.enabled);
  const activeArchRepoId =
    selectedArchSourceId && repoSources.some((s) => s.id === selectedArchSourceId)
      ? selectedArchSourceId
      : readyRepoSources[0]?.id || repoSources[0]?.id || null;
  const activeArchRepo = repoSources.find((s) => s.id === activeArchRepoId) || null;
  const canGenerateArch = Boolean(
    activeArchRepo && activeArchRepo.enabled && activeArchRepo.status === "ready"
  );
  const archStatus = architectureArtifact?.status || "none";
  const archData = architectureArtifact?.content || null;
  const archGroupCount = Array.isArray(archData?.groups) ? archData.groups.length : 0;

  const liveAnnouncement =
    ovStatus === "pending"
      ? "Generating notebook overview…"
      : qStatus === "pending"
      ? "Generating suggested questions…"
      : mmStatus === "pending"
      ? "Generating mind map…"
      : archStatus === "pending"
      ? "Analyzing repository architecture…"
      : bStatus === "pending"
      ? "Generating briefing…"
      : "";

  return (
    <section
      aria-label="Studio"
      className={`${
        isVisibleOnMobile ? "flex" : "hidden"
      } lg:flex lg:col-span-4 flex-col min-h-[420px] lg:min-h-0 rounded-2xl border border-white/10 bg-[#111422]/80 backdrop-blur-xl overflow-hidden`}
    >
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <StickyNote size={17} className="text-tertiary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-white">Studio</h2>
        </div>
        <span className="text-xs font-mono text-[#958ea0]">
          {notes.length} {notes.length === 1 ? "note" : "notes"}
        </span>
      </div>

      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Overview & Suggested Questions Card */}
        <div className="rounded-xl border border-white/10 bg-[#15192b]/85 p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles size={16} className="text-secondary shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-white truncate">Overview</h3>
            </div>
            {hasActiveSources && (
              <button
                type="button"
                disabled={ovStatus === "pending"}
                onClick={onRegenerateOverview}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sm text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] border border-white/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
              >
                <RefreshCw
                  size={13}
                  className={ovStatus === "pending" ? "animate-spin" : ""}
                  aria-hidden="true"
                />
                <span>{ovStatus === "none" ? "Generate" : "Regenerate"}</span>
              </button>
            )}
          </div>

          {!hasActiveSources && (
            <p className="text-sm text-[#958ea0] leading-relaxed">
              Add and enable a source to auto-generate an overview and suggested questions.
            </p>
          )}

          {hasActiveSources && ovStatus === "none" && (
            <p className="text-sm text-[#958ea0] leading-relaxed">
              No overview generated yet. Click Generate to summarize your enabled sources.
            </p>
          )}

          {hasActiveSources && ovStatus === "pending" && (
            <div className="space-y-2 animate-pulse" aria-label="Generating overview">
              <div className="h-3.5 w-full rounded bg-white/10" />
              <div className="h-3.5 w-11/12 rounded bg-white/[0.07]" />
              <div className="h-3.5 w-4/5 rounded bg-white/[0.06]" />
            </div>
          )}

          {hasActiveSources && ovStatus === "failed" && (
            <div
              role="alert"
              className="rounded-lg border border-error/30 bg-error-container/20 p-3 text-sm text-error space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{overviewArtifact?.error || "Could not generate overview."}</span>
              </div>
              <button
                type="button"
                onClick={onRegenerateOverview}
                className="inline-flex items-center gap-1.5 text-sm text-white hover:underline cursor-pointer"
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {hasActiveSources && ovStatus === "ready" && (
            <div className="space-y-2.5">
              {overviewArtifact?.stale && (
                <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-sm text-sky-200 flex items-center justify-between gap-2">
                  <span>Sources changed — Regenerate</span>
                  <button
                    type="button"
                    onClick={onRegenerateOverview}
                    className="text-sky-100 font-medium hover:underline cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded"
                  >
                    Refresh
                  </button>
                </div>
              )}

              <div className="text-sm text-[#dfe2f3] leading-relaxed">
                <MessageContent text={ovMarkdown} />
              </div>

              {overviewArtifact?.generated_at && (
                <p className="text-xs font-mono text-[#958ea0]">
                  {formatRelativeAge(overviewArtifact.generated_at)}
                </p>
              )}
            </div>
          )}

          {/* Suggested Questions */}
          {hasActiveSources && (
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-[#dfe2f3]">
                  Suggested questions
                </span>
                <button
                  type="button"
                  disabled={qStatus === "pending"}
                  onClick={onRefreshQuestions}
                  aria-label="Refresh suggested questions"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-sm text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <RefreshCw
                    size={13}
                    className={qStatus === "pending" ? "animate-spin" : ""}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>
              </div>

              {qStatus === "pending" && (
                <div className="space-y-1.5 animate-pulse">
                  <div className="h-8 w-full rounded-lg bg-white/[0.06]" />
                  <div className="h-8 w-5/6 rounded-lg bg-white/[0.05]" />
                </div>
              )}

              {qStatus === "failed" && (
                <p className="text-sm text-error">
                  {questionsArtifact?.error || "Could not refresh questions."}
                </p>
              )}

              {qStatus === "ready" && questions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {questions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onQuestionClick?.(q)}
                      className="text-left px-3 py-1.5 rounded-xl text-sm border border-white/10 bg-white/[0.04] text-[#dfe2f3] hover:border-secondary/50 hover:bg-secondary/10 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {qStatus === "none" && (
                <p className="text-sm text-[#958ea0]">
                  Click Refresh to generate tailored questions.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Mind Map Card */}
        <div className="rounded-xl border border-white/10 bg-[#15192b]/85 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Network size={16} className="text-primary shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-white truncate">Mind map</h3>
            </div>
            {hasActiveSources && (
              <div className="flex items-center gap-1.5 shrink-0">
                {mmStatus === "ready" && mmNodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMindMapOpen(true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-sm text-secondary hover:bg-secondary/15 border border-secondary/30 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                  >
                    <Maximize2 size={13} aria-hidden="true" />
                    <span>Open</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={mmStatus === "pending"}
                  onClick={onGenerateMindMap}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sm text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] border border-white/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <RefreshCw
                    size={13}
                    className={mmStatus === "pending" ? "animate-spin" : ""}
                    aria-hidden="true"
                  />
                  <span>{mmStatus === "none" ? "Generate" : "Regenerate"}</span>
                </button>
              </div>
            )}
          </div>

          {!hasActiveSources && (
            <p className="text-sm text-[#958ea0] leading-relaxed">
              Add and enable a source to generate an interactive mind map.
            </p>
          )}

          {hasActiveSources && mmStatus === "none" && (
            <p className="text-sm text-[#958ea0] leading-relaxed">
              Visualize key themes and relationships across your enabled sources.
            </p>
          )}

          {hasActiveSources && mmStatus === "pending" && (
            <div className="space-y-2.5" aria-label="Generating mind map">
              <div className="flex items-center gap-2 text-sm text-[#cbc3d7]">
                <Loader2 size={14} className="animate-spin text-primary" aria-hidden="true" />
                <span>Generating mind map…</span>
              </div>
              <div className="h-36 w-full rounded-xl bg-white/[0.06] animate-pulse" />
            </div>
          )}

          {hasActiveSources && mmStatus === "failed" && (
            <div
              role="alert"
              className="rounded-lg border border-error/30 bg-error-container/20 p-3 text-sm text-error space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{mindMapArtifact?.error || "Could not generate mind map."}</span>
              </div>
              <button
                type="button"
                onClick={onGenerateMindMap}
                className="inline-flex items-center gap-1.5 text-sm text-white hover:underline cursor-pointer"
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {hasActiveSources && mmStatus === "ready" && mmNodes.length > 0 && (
            <div className="space-y-2.5">
              {mindMapArtifact?.stale && (
                <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-sm text-sky-200 flex items-center justify-between gap-2">
                  <span>Sources changed. Regenerate</span>
                  <button
                    type="button"
                    onClick={onGenerateMindMap}
                    className="text-sky-100 font-medium hover:underline cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded"
                  >
                    Refresh
                  </button>
                </div>
              )}

              <div className="h-[260px] w-full">
                <MindMapCanvas
                  title={mmTitle}
                  nodes={mmNodes}
                  sources={sources}
                  onSelectSource={onSelectSource}
                  compact
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-xs font-mono text-[#958ea0]">
                <span>
                  {mmTitle} · {mmNodes.length} nodes
                </span>
                {mindMapArtifact?.generated_at && (
                  <span>{formatRelativeAge(mindMapArtifact.generated_at)}</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Architecture Diagram Card */}
        <div className="rounded-xl border border-white/10 bg-[#15192b]/85 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Workflow size={16} className="text-secondary shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-white truncate">Architecture</h3>
            </div>
            {activeArchRepo && (
              <div className="flex items-center gap-1.5 shrink-0">
                {archStatus === "ready" && archGroupCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setArchOpen(true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-sm text-secondary hover:bg-secondary/15 border border-secondary/30 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                  >
                    <Maximize2 size={13} aria-hidden="true" />
                    <span>Open</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={archStatus === "pending" || !canGenerateArch}
                  onClick={() => onGenerateArchitecture?.(activeArchRepo.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-sm text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] border border-white/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <RefreshCw
                    size={13}
                    className={archStatus === "pending" ? "animate-spin" : ""}
                    aria-hidden="true"
                  />
                  <span>{archStatus === "none" ? "Generate" : "Regenerate"}</span>
                </button>
              </div>
            )}
          </div>

          {repoSources.length > 1 && (
            <div>
              <label htmlFor="arch-repo-picker" className="sr-only">
                Select repository for architecture diagram
              </label>
              <select
                id="arch-repo-picker"
                value={activeArchRepoId || ""}
                onChange={(e) => onSelectArchSourceId?.(e.target.value)}
                className="w-full rounded-lg bg-[#0a0e1a] border border-white/15 px-2.5 py-1.5 text-xs font-mono text-[#dfe2f3] focus:outline-none focus:border-secondary"
              >
                {repoSources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {repoSources.length === 0 && (
            <p className="text-sm text-[#958ea0] leading-relaxed">
              Add a GitHub repo to see its architecture.
            </p>
          )}

          {activeArchRepo && archStatus === "none" && (
            <p className="text-sm text-[#958ea0] leading-relaxed">
              {canGenerateArch
                ? "Parse real imports and visualize modules, layers, and entry points."
                : "Enable and finish indexing this repository to generate its architecture diagram."}
            </p>
          )}

          {activeArchRepo && archStatus === "pending" && (
            <div className="space-y-2.5" aria-label="Generating architecture diagram">
              <div className="flex items-center gap-2 text-sm text-[#cbc3d7]">
                <Loader2 size={14} className="animate-spin text-secondary" aria-hidden="true" />
                <span>Analyzing repository imports…</span>
              </div>
              <div className="h-36 w-full rounded-xl bg-white/[0.06] animate-pulse" />
            </div>
          )}

          {activeArchRepo && archStatus === "failed" && (
            <div
              role="alert"
              className="rounded-lg border border-error/30 bg-error-container/20 p-3 text-sm text-error space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{architectureArtifact?.error || "Could not generate architecture diagram."}</span>
              </div>
              <button
                type="button"
                disabled={!canGenerateArch}
                onClick={() => onGenerateArchitecture?.(activeArchRepo.id)}
                className="inline-flex items-center gap-1.5 text-sm text-white hover:underline cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {activeArchRepo && archStatus === "ready" && archGroupCount > 0 && (
            <div className="space-y-2.5">
              {architectureArtifact?.stale && (
                <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-sm text-sky-200 flex items-center justify-between gap-2">
                  <span>Sources changed. Regenerate</span>
                  <button
                    type="button"
                    disabled={!canGenerateArch}
                    onClick={() => onGenerateArchitecture?.(activeArchRepo.id)}
                    className="text-sky-100 font-medium hover:underline cursor-pointer shrink-0 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded"
                  >
                    Refresh
                  </button>
                </div>
              )}

              <div className="h-[240px] w-full">
                <ArchitectureCanvas
                  data={archData}
                  compact
                  onOpenFile={onOpenFile}
                  onAskAboutModule={onAskAboutModule}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-xs font-mono text-[#958ea0]">
                <span>
                  {archData?.repo} · {archGroupCount} modules · {archData?.stats?.edges || 0} edges
                </span>
                {architectureArtifact?.generated_at && (
                  <span>{formatRelativeAge(architectureArtifact.generated_at)}</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Notes & Briefing Section */}
        <div className="border-t border-white/10 pt-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-white">Notes</h3>
            {notes.length > 0 && (
              <button
                type="button"
                disabled={bStatus === "pending" || effectiveSelectedIds.length === 0}
                onClick={() => onGenerateBriefing?.(effectiveSelectedIds)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-secondary/35 bg-secondary/10 text-secondary hover:bg-secondary/20 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                {bStatus === "pending" ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                ) : (
                  <FileText size={14} aria-hidden="true" />
                )}
                <span>Generate briefing</span>
              </button>
            )}
          </div>

          {/* Briefing Output Card */}
          {bStatus !== "none" && (
            <div className="rounded-xl border border-secondary/25 bg-[#12182b]/90 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-white">Briefing</span>
                {bStatus === "ready" && bMarkdown && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyBriefing(bMarkdown)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-sm text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {copiedBriefing ? (
                        <>
                          <Check size={13} className="text-secondary" aria-hidden="true" />
                          <span className="text-secondary">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={13} aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={savingBriefingNote}
                      onClick={() => handleSaveBriefing(bMarkdown)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-sm text-secondary hover:bg-secondary/15 cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                    >
                      {savingBriefingNote ? (
                        <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                      ) : briefingSaved ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <BookmarkPlus size={13} aria-hidden="true" />
                      )}
                      <span>{briefingSaved ? "Saved" : "Save as note"}</span>
                    </button>
                  </div>
                )}
              </div>

              {bStatus === "pending" && (
                <div className="space-y-2 animate-pulse" aria-label="Generating briefing">
                  <div className="h-3.5 w-full rounded bg-white/10" />
                  <div className="h-3.5 w-5/6 rounded bg-white/[0.07]" />
                </div>
              )}

              {bStatus === "failed" && (
                <p role="alert" className="text-sm text-error">
                  {briefingArtifact?.error || "Could not generate briefing."}
                </p>
              )}

              {briefingSaveError && (
                <p role="alert" className="text-sm text-error">
                  {briefingSaveError}
                </p>
              )}

              {bStatus === "ready" && bMarkdown && (
                <div className="text-sm text-[#dfe2f3] leading-relaxed">
                  <MessageContent text={bMarkdown} />
                </div>
              )}
            </div>
          )}

          {noteActionError && (
            <div
              role="alert"
              className="rounded-xl border border-error/30 bg-error-container/20 px-3.5 py-2.5 text-sm text-error flex items-start gap-2"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>{noteActionError}</span>
            </div>
          )}

          <form onSubmit={onAddNote} className="space-y-2.5">
            <label htmlFor="new-note-input" className="sr-only">
              Add a note
            </label>
            <textarea
              id="new-note-input"
              rows={3}
              maxLength={20000}
              value={noteDraft}
              onChange={(e) => onNoteDraftChange?.(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  onAddNote?.(e);
                }
              }}
              placeholder="Write a note, decision, or snippet…"
              className="w-full rounded-xl bg-[#0a0e1a] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-[#958ea0] focus:outline-none focus:border-secondary focus-visible:ring-2 focus-visible:ring-secondary/40 resize-y"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[#958ea0]">Ctrl+Enter to save</span>
              <button
                type="submit"
                disabled={addingNote || !noteDraft.trim()}
                className="btn-primary-gradient px-3.5 py-2 rounded-xl text-sm font-medium text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                {addingNote ? (
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Plus size={15} aria-hidden="true" />
                )}
                <span>Add note</span>
              </button>
            </div>
          </form>

          {notesLoading && (
            <div className="space-y-2.5 animate-pulse">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-20 rounded-xl bg-white/[0.04] border border-white/5"
                />
              ))}
            </div>
          )}

          {!notesLoading && notesError && (
            <div className="rounded-xl border border-error/30 bg-error-container/15 p-4 text-sm text-error space-y-2">
              <p>{notesError}</p>
              <button
                type="button"
                onClick={onRetryLoadNotes}
                className="inline-flex items-center gap-1.5 text-white hover:underline cursor-pointer"
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {!notesLoading && !notesError && notes.length === 0 && (
            <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-5 text-center">
              <p className="text-sm text-[#958ea0]">
                No notes yet. Save key insights or assistant answers above.
              </p>
            </div>
          )}

          {!notesLoading && !notesError && notes.length > 0 && (
            <ul className="space-y-2.5">
              {notes.map((note) => {
                const checked = effectiveSelectedIds.includes(note.id);
                return (
                  <li
                    key={note.id}
                    className={`rounded-xl border border-white/10 bg-[#171b2d]/80 p-3.5 group transition-opacity ${
                      note._optimistic ? "opacity-70" : "opacity-100"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleNoteSelection(note.id)}
                        aria-label="Include note in briefing"
                        className="mt-1 accent-secondary shrink-0 cursor-pointer"
                      />
                      <p className="text-sm text-[#dfe2f3] whitespace-pre-wrap break-words flex-1 leading-relaxed">
                        {note.content}
                      </p>
                      <button
                        type="button"
                        onClick={() => onDeleteNote?.(note)}
                        aria-label="Delete note"
                        title="Delete note"
                        className="p-1.5 rounded-lg text-[#958ea0] hover:text-error hover:bg-error/10 transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Full-screen Mind Map Modal */}
      {mindMapOpen && mmStatus === "ready" && mmNodes.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Mind map: ${mmTitle}`}
          className="fixed inset-0 z-50 bg-[#05060c]/85 backdrop-blur-md p-3 sm:p-6 flex items-center justify-center"
        >
          <div className="w-full h-[92vh] max-w-[1600px] rounded-2xl border border-white/15 bg-[#0b0f1c] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-white truncate">
                  {mmTitle}
                </h2>
                <p className="text-xs font-mono text-[#958ea0]">
                  {mmNodes.length} nodes · Scroll to zoom, drag to pan, click chevron to collapse
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMindMapOpen(false)}
                aria-label="Close full screen mind map"
                className="p-2 rounded-lg border border-white/10 text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary shrink-0"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 min-h-0 p-3">
              <MindMapCanvas
                title={mmTitle}
                nodes={mmNodes}
                sources={sources}
                onSelectSource={(sid) => {
                  onSelectSource?.(sid);
                  setMindMapOpen(false);
                }}
                showMiniMap
              />
            </div>
          </div>
        </div>
      )}

      {/* Full-screen Architecture Diagram Modal */}
      {archOpen && archStatus === "ready" && archGroupCount > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Architecture: ${archData?.repo || "repository"}`}
          className="fixed inset-0 z-50 bg-[#05060c]/85 backdrop-blur-md p-3 sm:p-6 flex items-center justify-center"
        >
          <div className="w-full h-[92vh] max-w-[1600px] rounded-2xl border border-white/15 bg-[#0b0f1c] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-white truncate">
                  Architecture: {archData?.repo}
                </h2>
                <p className="text-xs text-[#958ea0] truncate">
                  {archData?.summary ||
                    `${archData?.stats?.files || 0} files · ${archGroupCount} modules · ${archData?.stats?.edges || 0} edges`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setArchOpen(false)}
                aria-label="Close full screen architecture diagram"
                className="p-2 rounded-lg border border-white/10 text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary shrink-0"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 min-h-0 p-3">
              <ArchitectureCanvas
                data={archData}
                showMiniMap
                onOpenFile={(sid, path) => {
                  onOpenFile?.(sid, path);
                  setArchOpen(false);
                }}
                onAskAboutModule={(prompt) => {
                  onAskAboutModule?.(prompt);
                  setArchOpen(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
