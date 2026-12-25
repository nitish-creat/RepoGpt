"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  FileText,
  FolderGit2,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import SourceStatusChip from "@/components/notebooks/SourceStatusChip";
import {
  formatIngestError,
  validateDocumentFile,
  validateGitHubRepoUrl,
} from "@/lib/sourceValidation";

const STAGE_DESCRIPTIONS = {
  queued: "Queued — waiting for an open worker slot",
  cloning: "Cloning repository",
  parsing: "Parsing & chunking files",
  embedding: "Generating embeddings",
  saving: "Saving chunks to vector index",
};

function formatSourceStats(src) {
  const stats = src?.stats || {};
  if (src?.type === "document") {
    const pages = Number(stats.pages || 0);
    const chunks = Number(stats.chunks || 0);
    if (!pages && !chunks) return null;
    return `${pages} ${pages === 1 ? "page" : "pages"} · ${chunks} chunks`;
  }
  const files = Number(stats.files || 0);
  const chunks = Number(stats.chunks || 0);
  if (!files && !chunks) return null;
  return `${files} files · ${chunks} chunks`;
}

export default function SourcesPane({
  sources,
  maxSources = 15,
  usage = null,
  highlightedSourceId = null,
  loading,
  error,
  actionError,
  onRetryLoad,
  onAddRepo,
  onAddDocument,
  onToggleSource,
  onDeleteSource,
  isVisibleOnMobile,
}) {
  const [addMode, setAddMode] = useState("repo"); // "repo" | "document"
  const [repoUrl, setRepoUrl] = useState("");
  const [addError, setAddError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const fileInputRef = useRef(null);
  const repoInputRef = useRef(null);

  async function handleRepoSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    const validation = validateGitHubRepoUrl(repoUrl);
    if (!validation.valid) {
      setAddError(validation.error);
      return;
    }

    setAddError("");
    setSubmitting(true);
    try {
      await onAddRepo(validation.normalizedUrl);
      setRepoUrl("");
    } catch (err) {
      setAddError(formatIngestError(err, { maxSourcesPerNotebook: maxSources }));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFileSelected(file) {
    if (!file || submitting) return;
    const validation = validateDocumentFile(file);
    if (!validation.valid) {
      setAddError(validation.error);
      return;
    }

    setAddError("");
    setSubmitting(true);
    try {
      await onAddDocument(file);
    } catch (err) {
      setAddError(formatIngestError(err, { maxSourcesPerNotebook: maxSources }));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveAndRetry(src) {
    await onDeleteSource(src);
    if (src.type === "repo") {
      setAddMode("repo");
      setRepoUrl(src.origin || "");
      setAddError("");
      setTimeout(() => repoInputRef.current?.focus(), 20);
    } else {
      setAddMode("document");
      setAddError("");
    }
  }

  return (
    <section
      aria-label="Sources"
      className={`${
        isVisibleOnMobile ? "flex" : "hidden"
      } lg:flex lg:col-span-3 flex-col min-h-[420px] lg:min-h-0 rounded-2xl border border-white/10 bg-[#111422]/80 backdrop-blur-xl overflow-hidden`}
    >
      <div className="px-5 py-4 border-b border-white/10 space-y-1 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderGit2 size={17} className="text-secondary" aria-hidden="true" />
            <h2 className="text-base font-semibold text-white">Sources</h2>
          </div>
          <span
            className={`text-xs font-mono ${
              sources.length >= maxSources ? "text-amber-300" : "text-[#958ea0]"
            }`}
          >
            {sources.length} / {maxSources}
          </span>
        </div>
        {usage && (
          <p className="text-[11px] font-mono text-[#958ea0]">
            Account: {usage.sources}/{usage.maxSourcesPerUser} sources ·{" "}
            {Number(usage.chunks || 0).toLocaleString()}/
            {Number(usage.maxChunksPerUser || 0).toLocaleString()} chunks
          </p>
        )}
      </div>

      {/* Add source controls */}
      <div className="p-4 border-b border-white/10 bg-[#0d101b]/70 space-y-3 shrink-0">
        <div
          role="tablist"
          aria-label="Source type"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={addMode === "repo"}
            onClick={() => {
              setAddMode("repo");
              setAddError("");
            }}
            className={`py-1.5 px-2.5 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              addMode === "repo"
                ? "bg-primary-container text-white"
                : "text-[#cbc3d7] hover:text-white"
            }`}
          >
            <Link2 size={14} aria-hidden="true" />
            <span>GitHub Repo</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={addMode === "document"}
            onClick={() => {
              setAddMode("document");
              setAddError("");
            }}
            className={`py-1.5 px-2.5 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              addMode === "document"
                ? "bg-primary-container text-white"
                : "text-[#cbc3d7] hover:text-white"
            }`}
          >
            <FileText size={14} aria-hidden="true" />
            <span>Document</span>
          </button>
        </div>

        {addMode === "repo" ? (
          <form onSubmit={handleRepoSubmit} className="space-y-2">
            <label htmlFor="add-repo-url" className="sr-only">
              GitHub repository URL
            </label>
            <div className="flex gap-2">
              <input
                ref={repoInputRef}
                id="add-repo-url"
                type="url"
                value={repoUrl}
                onChange={(e) => {
                  setRepoUrl(e.target.value);
                  if (addError) setAddError("");
                }}
                placeholder="https://github.com/owner/repo"
                disabled={submitting}
                className="flex-1 min-w-0 rounded-xl bg-[#0a0e1a] border border-white/15 px-3 py-2 text-sm text-white placeholder:text-[#958ea0] focus:outline-none focus:border-secondary focus-visible:ring-2 focus-visible:ring-secondary/40 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={submitting || !repoUrl.trim()}
                aria-label="Add GitHub repository"
                className="btn-primary-gradient px-3.5 py-2 rounded-xl text-sm font-medium text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                {submitting ? (
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Plus size={15} aria-hidden="true" />
                )}
                <span>Add</span>
              </button>
            </div>
          </form>
        ) : (
          <div
            role="button"
            tabIndex={submitting ? -1 : 0}
            aria-label="Upload document"
            onDragOver={(e) => {
              e.preventDefault();
              if (!submitting) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFileSelected(file);
            }}
            onClick={() => !submitting && fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !submitting) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`rounded-xl border-2 border-dashed p-3.5 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              isDragging
                ? "border-secondary bg-secondary/10"
                : "border-white/15 bg-[#0a0e1a]/70 hover:border-white/30"
            } ${submitting ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              disabled={submitting}
              onChange={(e) => {
                const selected = e.target.files?.[0];
                e.target.value = "";
                if (selected) handleFileSelected(selected);
              }}
            />
            {submitting ? (
              <div className="flex items-center justify-center gap-2 py-1 text-sm text-[#dfe2f3]">
                <Loader2 size={16} className="animate-spin text-primary" aria-hidden="true" />
                <span>Uploading document…</span>
              </div>
            ) : (
              <div className="space-y-1">
                <UploadCloud size={18} className="text-primary mx-auto" aria-hidden="true" />
                <p className="text-sm text-[#dfe2f3]">
                  <span className="text-primary font-medium">Upload PDF/DOCX/TXT/MD</span>{" "}
                  or drop file
                </p>
                <p className="text-xs text-[#958ea0]">Max 10 MB per document</p>
              </div>
            )}
          </div>
        )}

        {addError && (
          <div
            role="alert"
            className="rounded-xl border border-error/30 bg-error-container/20 px-3 py-2 text-sm text-error flex items-start gap-2"
          >
            <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>{addError}</span>
          </div>
        )}
      </div>

      {/* Sources list */}
      <div className="flex-1 overflow-y-auto max-h-[520px] lg:max-h-none p-4 space-y-3">
        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-error/30 bg-error-container/20 px-3 py-2.5 text-sm text-error"
          >
            {actionError}
          </div>
        )}

        {loading && (
          <div className="space-y-3 animate-pulse">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-20 rounded-xl bg-white/[0.04] border border-white/5"
              />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-error/30 bg-error-container/15 p-4 text-sm text-error space-y-3">
            <p>{error}</p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="inline-flex items-center gap-1.5 text-white hover:underline cursor-pointer"
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {!loading && !error && sources.length === 0 && (
          <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-6 text-center my-2">
            <FolderGit2
              size={24}
              className="text-[#958ea0] mx-auto mb-2.5"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-[#dfe2f3]">
              No sources yet
            </p>
            <p className="mt-1 text-sm text-[#958ea0] leading-relaxed">
              Add a public GitHub repo or upload a document above to start querying.
            </p>
          </div>
        )}

        {!loading &&
          !error &&
          sources.map((src) => {
            const isActiveJob =
              src.status === "pending" || src.status === "processing";
            const isReady = src.status === "ready";
            const isFailed = src.status === "failed";
            const statsLabel = formatSourceStats(src);
            const progress = Math.max(
              0,
              Math.min(100, Number(src.progress ?? (isReady ? 100 : 0)))
            );

            return (
              <div
                key={src.id}
                data-source-id={src.id}
                className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                  highlightedSourceId === src.id
                    ? "border-secondary/60 bg-secondary/[0.08] ring-1 ring-secondary/40"
                    : "border-white/10 bg-[#171b2d]/75"
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex items-start gap-2.5 flex-1">
                    <div className="w-8 h-8 rounded-lg bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0 text-secondary mt-0.5">
                      {src.type === "document" ? (
                        <FileText size={15} aria-hidden="true" />
                      ) : (
                        <FolderGit2 size={15} aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-sm font-medium text-white truncate"
                        title={src.title}
                      >
                        {src.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <SourceStatusChip
                          status={src.status}
                          stage={src.stage}
                          progress={src.progress}
                          queuedPosition={src.queued_position}
                        />
                        {statsLabel && (
                          <span className="text-xs font-mono text-[#958ea0]">
                            {statsLabel}
                          </span>
                        )}
                      </div>
                      {src.stats?.chunks_truncated && src.stats?.note && (
                        <p className="mt-1 text-[11px] text-amber-300/90 leading-snug">
                          {src.stats.note}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(src.enabled)}
                      disabled={!isReady}
                      aria-label={`Toggle ${src.title}`}
                      title={
                        isReady
                          ? src.enabled
                            ? "Disable source in chat"
                            : "Enable source in chat"
                          : "Available once indexing completes"
                      }
                      onClick={() => isReady && onToggleSource(src)}
                      className={`w-9 h-5 rounded-full transition-colors p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        !isReady
                          ? "bg-white/10 opacity-40 cursor-not-allowed"
                          : src.enabled
                          ? "bg-primary-container cursor-pointer"
                          : "bg-white/15 cursor-pointer"
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                          src.enabled ? "translate-x-4" : "translate-x-0"
                        }`}
                      />
                    </button>

                    {confirmDeleteId === src.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteSource(src);
                          }}
                          className="px-2 py-1 rounded-md bg-error/20 text-error text-xs font-medium hover:bg-error/30 cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-1 rounded-md text-[#cbc3d7] text-xs hover:bg-white/10 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(src.id)}
                        aria-label={`Delete ${src.title}`}
                        className="p-1.5 rounded-lg text-[#958ea0] hover:text-error hover:bg-error/10 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {isActiveJob && (
                  <div className="space-y-1.5 pt-1">
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full progress-gradient transition-all duration-300"
                        style={{
                          width: `${src.status === "pending" ? 4 : Math.max(8, progress)}%`,
                        }}
                      />
                    </div>
                    <p className="text-xs text-[#958ea0]">
                      {src.status === "pending"
                        ? src.queued_position
                          ? `Queued (#${src.queued_position}) — starts automatically when a worker frees`
                          : STAGE_DESCRIPTIONS.queued
                        : `${STAGE_DESCRIPTIONS[src.stage] || "Processing source"} (${progress}%)`}
                    </p>
                  </div>
                )}

                {isFailed && (
                  <div className="rounded-lg border border-error/30 bg-error-container/15 p-2.5 text-xs text-error space-y-2">
                    <p>{src.error || "Ingestion failed."}</p>
                    <button
                      type="button"
                      onClick={() => handleRemoveAndRetry(src)}
                      className="inline-flex items-center gap-1.5 font-medium text-white hover:underline cursor-pointer"
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      <span>Remove &amp; retry</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
      </div>
    </section>
  );
}
