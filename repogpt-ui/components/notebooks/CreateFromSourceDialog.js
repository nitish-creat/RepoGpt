"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  FileText,
  FolderGit2,
  Loader2,
  UploadCloud,
  X,
} from "lucide-react";
import {
  ApiError,
  createNotebook,
  deleteNotebook,
  ingestDocumentSource,
  ingestRepoSource,
} from "@/lib/api";
import { suggestTitleFromInput } from "@/lib/dashboardUtils";
import {
  ALLOWED_DOCUMENT_EXTENSIONS,
  formatIngestError,
  MAX_DOCUMENT_UPLOAD_MB,
  validateDocumentFile,
  validateGitHubRepoUrl,
} from "@/lib/sourceValidation";

export default function CreateFromSourceDialog({
  open,
  initialMode = "repo", // "repo" | "document" | "empty"
  initialFile = null,
  onClose,
  onCreated,
}) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  const [repoUrl, setRepoUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState(initialFile);
  const [title, setTitle] = useState(() =>
    initialFile
      ? suggestTitleFromInput({ mode: "document", fileName: initialFile.name })
      : ""
  );
  const [titleEdited, setTitleEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [stageText, setStageText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const dialogRef = useRef(null);
  const fileInputRef = useRef(null);
  const repoInputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const targetFocus =
      mode === "repo"
        ? repoInputRef.current
        : dialogRef.current?.querySelector("input, button");
    targetFocus?.focus();

    function onKeyDown(e) {
      if (e.key === "Escape" && !submitting) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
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
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, mode, submitting, onClose]);

  if (!open) return null;

  function handleRepoUrlChange(nextUrl) {
    setRepoUrl(nextUrl);
    if (!titleEdited) {
      const suggested = suggestTitleFromInput({ mode: "repo", repoUrl: nextUrl });
      if (suggested) setTitle(suggested);
    }
  }

  function handlePickFile(file) {
    if (!file) return;
    const check = validateDocumentFile(file);
    if (!check.valid) {
      setError(check.error);
      return;
    }
    setError("");
    setSelectedFile(file);
    if (!titleEdited) {
      const suggested = suggestTitleFromInput({
        mode: "document",
        fileName: file.name,
      });
      if (suggested) setTitle(suggested);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setError("");

    let normalizedRepo = null;
    if (mode === "repo") {
      const check = validateGitHubRepoUrl(repoUrl);
      if (!check.valid) {
        setError(check.error);
        return;
      }
      normalizedRepo = check.normalizedUrl;
    } else if (mode === "document") {
      const check = validateDocumentFile(selectedFile);
      if (!check.valid) {
        setError(check.error);
        return;
      }
    }

    const finalTitle =
      title.trim() ||
      suggestTitleFromInput({
        mode,
        repoUrl: normalizedRepo || repoUrl,
        fileName: selectedFile?.name || "",
      });
    if (!finalTitle) {
      setError("Enter a notebook title.");
      return;
    }

    setSubmitting(true);
    let createdNb = null;
    try {
      setStageText("Creating notebook…");
      createdNb = await createNotebook({
        title: finalTitle,
        description: description.trim() || null,
      });

      if (mode === "repo" && normalizedRepo) {
        setStageText("Queuing sparse clone & AST indexing…");
        await ingestRepoSource(createdNb.id, normalizedRepo);
      } else if (mode === "document" && selectedFile) {
        setStageText("Uploading document & parsing pages…");
        await ingestDocumentSource(createdNb.id, selectedFile);
      }

      onCreated?.(createdNb);
      onClose();
      router.push(`/app/notebooks/${encodeURIComponent(createdNb.id)}`);
    } catch (err) {
      // Roll back half-created empty notebook if source ingestion failed cleanly
      if (createdNb?.id && mode !== "empty") {
        try {
          await deleteNotebook(createdNb.id);
        } catch {
          // Best-effort cleanup
        }
      }
      if (err instanceof ApiError && err.status === 409 && !createdNb) {
        setError(
          "You have reached the 10-notebook limit. Delete an older notebook first."
        );
      } else {
        setError(formatIngestError(err));
      }
    } finally {
      setSubmitting(false);
      setStageText("");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-source-dialog-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full sm:max-w-[540px] rounded-t-[16px] sm:rounded-[14px] border border-white/[0.14] bg-[#0E1013] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.8)]"
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2
              id="create-source-dialog-title"
              className="text-[18px] font-semibold text-white"
            >
              Start a notebook
            </h2>
            <p className="text-[13px] text-[#A1A1AA] mt-0.5">
              Start directly from a public GitHub repo, document, or empty workspace.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-[10px] text-[#A1A1AA] hover:text-white hover:bg-[#1C2027] disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Mode selector tabs */}
        <div
          role="tablist"
          aria-label="Start mode"
          className="grid grid-cols-3 gap-1.5 p-1 rounded-[10px] border border-white/[0.10] bg-[#07080A] mb-5"
        >
          {[
            { id: "repo", label: "GitHub Repo", Icon: FolderGit2 },
            { id: "document", label: "Document", Icon: FileText },
            { id: "empty", label: "Empty", Icon: BookOpen },
          ].map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={submitting}
                onClick={() => {
                  setMode(id);
                  setError("");
                }}
                className={`min-h-[40px] px-2.5 py-2 rounded-[8px] text-[13px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? "bg-[#15181D] text-white border border-white/[0.14]"
                    : "text-[#A1A1AA] hover:text-white border border-transparent"
                }`}
              >
                <Icon
                  size={14}
                  className={active ? "text-[#60A5FA]" : "text-[#A1A1AA]"}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-[10px] border border-[#F87171]/40 bg-[#F87171]/10 px-4 py-3 text-[13px] text-[#F87171] flex items-start gap-2.5"
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "repo" && (
            <div>
              <label
                htmlFor="source-repo-url-input"
                className="block text-[13px] font-medium text-[#F4F4F5] mb-1.5"
              >
                GitHub repository URL
              </label>
              <input
                ref={repoInputRef}
                id="source-repo-url-input"
                type="url"
                value={repoUrl}
                onChange={(e) => handleRepoUrlChange(e.target.value)}
                placeholder="https://github.com/owner/repo"
                disabled={submitting}
                className="w-full min-h-[44px] rounded-[10px] bg-[#07080A] border border-white/[0.14] px-3.5 py-2.5 text-[14px] font-mono text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#60A5FA] disabled:opacity-50"
              />
            </div>
          )}

          {mode === "document" && (
            <div>
              <label className="block text-[13px] font-medium text-[#F4F4F5] mb-1.5">
                Document ({ALLOWED_DOCUMENT_EXTENSIONS.join(", ")} · max {MAX_DOCUMENT_UPLOAD_MB} MB)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept={ALLOWED_DOCUMENT_EXTENSIONS.join(",")}
                className="sr-only"
                onChange={(e) => handlePickFile(e.target.files?.[0] || null)}
                aria-label="Choose document file"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handlePickFile(e.dataTransfer?.files?.[0] || null);
                }}
                className="w-full rounded-[10px] border border-dashed border-white/[0.18] hover:border-[#60A5FA]/60 bg-[#07080A] px-4 py-5 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
              >
                <UploadCloud
                  size={20}
                  className="mx-auto mb-2 text-[#60A5FA]"
                  aria-hidden="true"
                />
                {selectedFile ? (
                  <p className="font-mono text-[13px] text-white">
                    {selectedFile.name}
                  </p>
                ) : (
                  <p className="text-[13px] text-[#A1A1AA]">
                    Drop PDF, DOCX, TXT, or MD here, or{" "}
                    <span className="text-[#60A5FA]">browse file</span>
                  </p>
                )}
              </button>
            </div>
          )}

          <div>
            <label
              htmlFor="create-notebook-title"
              className="block text-[13px] font-medium text-[#F4F4F5] mb-1.5"
            >
              Notebook title
            </label>
            <input
              id="create-notebook-title"
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={(e) => {
                setTitleEdited(true);
                setTitle(e.target.value);
              }}
              placeholder={
                mode === "repo"
                  ? "Auto-filled from repository name"
                  : mode === "document"
                  ? "Auto-filled from file name"
                  : "e.g. Architecture Notes"
              }
              disabled={submitting}
              className="w-full min-h-[44px] rounded-[10px] bg-[#07080A] border border-white/[0.14] px-3.5 py-2.5 text-[14px] text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#60A5FA] disabled:opacity-50"
            />
          </div>

          {mode === "empty" && (
            <div>
              <label
                htmlFor="create-notebook-desc"
                className="block text-[13px] font-medium text-[#F4F4F5] mb-1.5"
              >
                Description <span className="text-[#71717A] font-normal">(optional)</span>
              </label>
              <textarea
                id="create-notebook-desc"
                rows={2}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Goals, modules, or docs to explore..."
                disabled={submitting}
                className="w-full rounded-[10px] bg-[#07080A] border border-white/[0.14] px-3.5 py-2.5 text-[14px] text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#60A5FA] disabled:opacity-50 resize-none"
              />
            </div>
          )}

          {stageText && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-[10px] border border-[#60A5FA]/40 bg-[rgba(37,99,235,0.14)] px-3.5 py-2.5 text-[13px] font-mono text-[#60A5FA] flex items-center gap-2"
            >
              <Loader2 size={14} className="animate-spin shrink-0" aria-hidden="true" />
              <span>{stageText}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="min-h-[44px] px-4 py-2 rounded-[10px] border border-white/[0.14] text-[14px] text-[#A1A1AA] hover:text-white hover:bg-[#15181D] cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 rounded-[10px] bg-white text-[#07080A] hover:bg-[#F4F4F5] text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              {submitting && (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              )}
              <span>
                {mode === "empty" ? "Create notebook" : "Create & index"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
