"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  FileCode2,
  FileText,
  RefreshCw,
  X,
} from "lucide-react";
import { ApiError, getSourceFile } from "@/lib/api";

const MAX_RENDER_LINES = 400;

/**
 * Computes which line slice [startIdx, endIdx) (0-based) should render so huge
 * files stay responsive without freezing the browser DOM.
 */
export function computeDisplayWindow(totalLines, startLine, endLine, showFullRange = false) {
  if (totalLines <= 0) return { sliceStart: 0, sliceEnd: 0, truncated: false };
  if (showFullRange && totalLines <= 1200) {
    return { sliceStart: 0, sliceEnd: totalLines, truncated: false };
  }
  if (totalLines <= MAX_RENDER_LINES) {
    return { sliceStart: 0, sliceEnd: totalLines, truncated: false };
  }

  const safeStart = Math.max(1, Number(startLine) || 1);
  const safeEnd = Math.max(safeStart, Number(endLine) || safeStart);
  const halfContext = Math.floor(MAX_RENDER_LINES / 2);

  let sliceStart = Math.max(0, safeStart - 1 - halfContext);
  let sliceEnd = Math.min(totalLines, sliceStart + MAX_RENDER_LINES);

  if (sliceEnd - sliceStart < MAX_RENDER_LINES) {
    sliceStart = Math.max(0, sliceEnd - MAX_RENDER_LINES);
  }
  if (safeEnd > sliceEnd) {
    sliceEnd = Math.min(totalLines, safeEnd + 40);
  }

  return {
    sliceStart,
    sliceEnd,
    truncated: sliceStart > 0 || sliceEnd < totalLines,
  };
}

/**
 * Extracts a specific page/section from extracted document text if headers like
 * "--- Page N ---" or "--- Section N ---" are present.
 */
export function extractDocumentPageSection(content, pageNum) {
  if (!content || !pageNum) return null;
  const headerRe = /^---\s*(?:Page|Section)\s+(\d+)\s*---\s*$/gm;
  const matches = [];
  let m;
  while ((m = headerRe.exec(content)) !== null) {
    matches.push({
      num: Number(m[1]),
      headerStart: m.index,
      bodyStart: m.index + m[0].length,
    });
  }
  if (matches.length === 0) return null;

  const targetIdx = matches.findIndex((entry) => entry.num === Number(pageNum));
  if (targetIdx === -1) return null;

  const current = matches[targetIdx];
  const next = matches[targetIdx + 1];
  const sectionText = content
    .slice(current.bodyStart, next ? next.headerStart : content.length)
    .trim();

  return { pageNumber: current.num, text: sectionText };
}

export default function CitationDrawer({
  citation,
  onClose,
  fetchFileFn = getSourceFile,
}) {
  const [fileData, setFileData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedPath, setCopiedPath] = useState(false);
  const [showAllDoc, setShowAllDoc] = useState(false);
  const [showExpandedLines, setShowExpandedLines] = useState(false);

  const drawerRef = useRef(null);
  const closeButtonRef = useRef(null);
  const highlightRef = useRef(null);
  const previousFocusRef = useRef(null);

  const loadFile = useCallback(async () => {
    if (!citation) return;
    if (!citation.source_id) {
      setFileData(null);
      setError(
        "This citation could not be verified against an indexed source file."
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetchFileFn(citation.source_id, citation.file_path);
      setFileData(res);
    } catch (err) {
      setFileData(null);
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not load source file content."
      );
    } finally {
      setLoading(false);
    }
  }, [citation, fetchFileFn]);

  const isOpen = Boolean(citation);

  // Save/restore focus + move initial focus into drawer close button when opened
  useEffect(() => {
    if (!isOpen) return undefined;
    previousFocusRef.current =
      typeof document !== "undefined" ? document.activeElement : null;

    const focusTimer = setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 10);

    return () => {
      clearTimeout(focusTimer);
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen]);

  // Reset display flags and trigger async fetch when citation changes
  useEffect(() => {
    if (!citation) return undefined;
    let active = true;

    async function run() {
      if (!active) return;
      await Promise.resolve();
      if (!active) return;
      setShowAllDoc(false);
      setShowExpandedLines(false);
      await loadFile();
    }

    run();
    return () => {
      active = false;
    };
  }, [citation, loadFile]);

  // Focus trap & Escape handler
  useEffect(() => {
    if (!citation) return undefined;

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !drawerRef.current) return;

      const focusables = drawerRef.current.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [citation, onClose]);

  const startLine = Number(citation?.start_line || 1);
  const endLine = Math.max(startLine, Number(citation?.end_line || startLine));
  const isDocCitation = Boolean(
    citation?.source_type === "document" || citation?.page != null
  );

  const lines = useMemo(() => {
    if (!fileData?.content) return [];
    return fileData.content.split("\n");
  }, [fileData]);

  const docSection = useMemo(() => {
    if (!isDocCitation || !fileData?.content) return null;
    return extractDocumentPageSection(
      fileData.content,
      citation?.page ?? startLine
    );
  }, [isDocCitation, fileData, citation, startLine]);

  const windowRange = useMemo(
    () =>
      computeDisplayWindow(
        lines.length,
        startLine,
        endLine,
        showExpandedLines
      ),
    [lines.length, startLine, endLine, showExpandedLines]
  );

  // Scroll highlighted line into view once content renders
  useEffect(() => {
    if (!loading && fileData && highlightRef.current) {
      highlightRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [loading, fileData, citation]);

  if (!citation) return null;

  const badgeLabel = isDocCitation
    ? `p.${citation.page ?? startLine}`
    : startLine === endLine
    ? `L${startLine}`
    : `L${startLine}-L${endLine}`;

  function handleCopyPath() {
    if (!citation?.file_path || typeof navigator === "undefined") return;
    navigator.clipboard?.writeText(citation.file_path);
    setCopiedPath(true);
    setTimeout(() => setCopiedPath(false), 1500);
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop overlay */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Right drawer (full-screen sheet on mobile) */}
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="citation-drawer-title"
        className="relative z-10 w-full sm:w-[680px] sm:max-w-[92vw] h-full bg-[#0d101c] border-l border-white/10 shadow-[-20px_0_60px_rgba(0,0,0,0.75)] flex flex-col"
      >
        {/* Header */}
        <header className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#121628]/90 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0 text-primary">
              {isDocCitation ? (
                <FileText size={16} aria-hidden="true" />
              ) : (
                <FileCode2 size={16} aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              {citation.source_title && (
                <p className="text-xs font-mono text-[#958ea0] truncate">
                  {citation.source_title}
                </p>
              )}
              <div className="flex items-center gap-2 min-w-0">
                <h2
                  id="citation-drawer-title"
                  className="text-sm font-mono font-semibold text-white truncate"
                  title={citation.file_path}
                >
                  {citation.file_path}
                </h2>
                <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-secondary/15 border border-secondary/30 text-secondary shrink-0">
                  {badgeLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyPath}
              aria-label="Copy file path"
              title="Copy path"
              className="p-2 rounded-lg text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {copiedPath ? (
                <Check size={16} className="text-secondary" aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
            </button>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close citation viewer"
              className="p-2 rounded-lg text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-[#080b14]">
          {loading && (
            <div className="p-6 space-y-3 animate-pulse" aria-label="Loading file">
              <div className="h-4 w-1/3 rounded bg-white/10" />
              <div className="h-4 w-5/6 rounded bg-white/[0.06]" />
              <div className="h-4 w-4/6 rounded bg-white/[0.06]" />
              <div className="h-4 w-3/4 rounded bg-white/[0.06]" />
            </div>
          )}

          {!loading && error && (
            <div className="p-6">
              <div
                role="alert"
                className="rounded-xl border border-error/30 bg-error-container/20 p-4 text-sm text-error space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle size={17} className="shrink-0 mt-0.5" aria-hidden="true" />
                  <p>{error}</p>
                </div>
                {citation.source_id && (
                  <button
                    type="button"
                    onClick={loadFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-sm text-white cursor-pointer"
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {!loading && !error && fileData && !fileData.content && (
            <div className="p-8 text-center text-sm text-[#958ea0]">
              This source file is empty.
            </div>
          )}

          {!loading && !error && fileData && fileData.content && isDocCitation && docSection && !showAllDoc && (
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-secondary">
                  Cited Page / Section {docSection.pageNumber}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllDoc(true)}
                  className="text-sm text-[#cbc3d7] hover:text-white underline underline-offset-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                >
                  View full extracted text
                </button>
              </div>
              <div className="rounded-xl border border-secondary/30 bg-secondary/[0.06] p-4 sm:p-5 text-sm text-[#dfe2f3] whitespace-pre-wrap leading-relaxed font-sans">
                {docSection.text || "No extracted text on this page."}
              </div>
            </div>
          )}

          {!loading && !error && fileData && fileData.content && (!isDocCitation || !docSection || showAllDoc) && (
            <div>
              {isDocCitation && docSection && (
                <div className="px-4 py-2.5 border-b border-white/10 bg-[#121628]/60 flex items-center justify-between text-sm">
                  <span className="text-[#cbc3d7]">Full extracted text</span>
                  <button
                    type="button"
                    onClick={() => setShowAllDoc(false)}
                    className="text-secondary hover:underline cursor-pointer"
                  >
                    Back to page {docSection.pageNumber}
                  </button>
                </div>
              )}

              {windowRange.truncated && (
                <div className="px-4 py-2.5 border-b border-white/10 bg-primary/10 flex flex-wrap items-center justify-between gap-2 text-sm text-[#dfe2f3]">
                  <span>
                    Showing lines {windowRange.sliceStart + 1}–{windowRange.sliceEnd} of{" "}
                    {lines.length}
                  </span>
                  {!showExpandedLines && lines.length <= 1200 && (
                    <button
                      type="button"
                      onClick={() => setShowExpandedLines(true)}
                      className="text-secondary hover:underline cursor-pointer"
                    >
                      Show full file
                    </button>
                  )}
                </div>
              )}

              <div className="py-3 font-mono text-[13px] leading-6 overflow-x-auto">
                {lines
                  .slice(windowRange.sliceStart, windowRange.sliceEnd)
                  .map((lineText, idx) => {
                    const lineNumber = windowRange.sliceStart + idx + 1;
                    const isHighlighted =
                      lineNumber >= startLine && lineNumber <= endLine;
                    const isFirstHighlighted = lineNumber === startLine;

                    return (
                      <div
                        key={lineNumber}
                        ref={isFirstHighlighted ? highlightRef : undefined}
                        className={`flex px-3 sm:px-4 ${
                          isHighlighted
                            ? "bg-primary/15 border-l-2 border-secondary text-white"
                            : "text-[#cbc3d7]/85 hover:bg-white/[0.03]"
                        }`}
                      >
                        <span className="select-none w-12 shrink-0 text-right pr-4 text-[#958ea0]/80">
                          {lineNumber}
                        </span>
                        <code className="whitespace-pre flex-1">
                          {lineText || " "}
                        </code>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
