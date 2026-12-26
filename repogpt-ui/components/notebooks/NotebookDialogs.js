"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Trash2, X } from "lucide-react";

export function EditNotebookDialog({
  notebook,
  submitting,
  error,
  onClose,
  onSubmit,
}) {
  const [title, setTitle] = useState(notebook?.title || "");
  const [description, setDescription] = useState(notebook?.description || "");
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!notebook) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape" && !submitting) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [notebook, submitting, onClose]);

  if (!notebook) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-notebook-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full sm:max-w-[480px] rounded-t-[16px] sm:rounded-[14px] border border-white/[0.14] bg-[#0E1013] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.8)]"
      >
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 id="edit-notebook-title" className="text-[17px] font-semibold text-white">
            Edit notebook
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-[10px] text-[#A1A1AA] hover:text-white hover:bg-[#1C2027] cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-[10px] border border-[#F87171]/40 bg-[#F87171]/10 px-4 py-3 text-[13px] text-[#F87171] flex items-start gap-2"
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            onSubmit({
              title: title.trim(),
              description: description.trim() || null,
            });
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="edit-nb-title-input"
              className="block text-[13px] font-medium text-[#F4F4F5] mb-1.5"
            >
              Title
            </label>
            <input
              id="edit-nb-title-input"
              type="text"
              required
              autoFocus
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
              className="w-full min-h-[44px] rounded-[10px] bg-[#07080A] border border-white/[0.14] px-3.5 py-2.5 text-[14px] text-white focus:outline-none focus:border-[#60A5FA]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-nb-desc-input"
              className="block text-[13px] font-medium text-[#F4F4F5] mb-1.5"
            >
              Description <span className="text-[#71717A] font-normal">(optional)</span>
            </label>
            <textarea
              id="edit-nb-desc-input"
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={submitting}
              className="w-full rounded-[10px] bg-[#07080A] border border-white/[0.14] px-3.5 py-2.5 text-[14px] text-white focus:outline-none focus:border-[#60A5FA] resize-y"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="min-h-[44px] px-4 py-2 rounded-[10px] border border-white/[0.14] text-[14px] text-[#A1A1AA] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="min-h-[44px] px-5 py-2 rounded-[10px] bg-white text-[#07080A] hover:bg-[#F4F4F5] text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting && (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              )}
              <span>Save changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DeleteNotebookDialog({
  notebook,
  deleting,
  error,
  onClose,
  onConfirm,
}) {
  const [typedName, setTypedName] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (!notebook) return undefined;
    inputRef.current?.focus();
    function onKeyDown(e) {
      if (e.key === "Escape" && !deleting) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [notebook, deleting, onClose]);

  if (!notebook) return null;

  const exactMatch = typedName.trim() === String(notebook.title || "").trim();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-notebook-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !deleting) onClose();
      }}
    >
      <div className="w-full sm:max-w-[460px] rounded-t-[16px] sm:rounded-[14px] border border-white/[0.14] bg-[#0E1013] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.8)] space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[10px] border border-[#F87171]/35 bg-[#F87171]/10 flex items-center justify-center text-[#F87171]">
              <Trash2 size={16} aria-hidden="true" />
            </div>
            <h2 id="delete-notebook-title" className="text-[17px] font-semibold text-white">
              Delete notebook
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            aria-label="Close dialog"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-[10px] text-[#A1A1AA] hover:text-white hover:bg-[#1C2027] cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <p className="text-[13px] text-[#A1A1AA] leading-relaxed">
          This permanently deletes all sources, vector chunks, chat history, and
          Studio artifacts inside this notebook. Type{" "}
          <span className="font-mono font-semibold text-white">
            {notebook.title}
          </span>{" "}
          to confirm.
        </p>

        {error && (
          <div
            role="alert"
            className="rounded-[10px] border border-[#F87171]/40 bg-[#F87171]/10 px-4 py-3 text-[13px] text-[#F87171]"
          >
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (exactMatch && !deleting) onConfirm(notebook);
          }}
          className="space-y-4"
        >
          <input
            ref={inputRef}
            type="text"
            aria-label="Confirm notebook name"
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            placeholder={notebook.title}
            disabled={deleting}
            className="w-full min-h-[44px] rounded-[10px] bg-[#07080A] border border-white/[0.14] px-3.5 py-2.5 text-[14px] font-mono text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#F87171]"
          />

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={deleting}
              className="min-h-[44px] px-4 py-2 rounded-[10px] border border-white/[0.14] text-[14px] text-[#A1A1AA] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!exactMatch || deleting}
              className="min-h-[44px] px-5 py-2 rounded-[10px] bg-[#F87171] text-[#07080A] text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {deleting && (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              )}
              <span>Delete notebook</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
