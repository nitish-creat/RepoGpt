"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, ShieldAlert, Trash2, X } from "lucide-react";
import { ApiError, deleteMyData } from "@/lib/api";

const CONFIRM_PHRASE = "DELETE";

export default function DataPrivacyDialog({ open, onClose, onDataDeleted }) {
  const [typed, setTyped] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    closeBtnRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === "Escape" && !wiping) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll(
            'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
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
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, wiping, onClose]);

  if (!open) return null;

  const canConfirmWipe = typed.trim() === CONFIRM_PHRASE && !wiping;

  async function handleConfirmWipe(e) {
    e.preventDefault();
    if (!canConfirmWipe) return;
    setWiping(true);
    setError("");
    try {
      const res = await deleteMyData();
      const d = res?.deleted || {};
      const summary = `Deleted ${Number(d.notebooks || 0)} notebooks, ${Number(
        d.sources || 0
      )} sources, and ${Number(d.messages || 0)} chat messages.`;
      setStatusMessage(summary);
      setTyped("");
      setConfirmOpen(false);
      onDataDeleted?.(d, summary);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not delete workspace data right now."
      );
    } finally {
      setWiping(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-privacy-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !wiping) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full sm:max-w-[520px] rounded-t-[16px] sm:rounded-[14px] border border-white/[0.12] bg-[#0E1013] p-6 shadow-[0_24px_72px_rgba(0,0,0,0.75)] space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[10px] border border-white/[0.10] bg-[#15181D] flex items-center justify-center text-[#60A5FA]">
              <ShieldAlert size={18} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="data-privacy-title"
                className="text-[17px] font-semibold text-white"
              >
                Data &amp; privacy
              </h2>
              <p className="text-[12px] font-mono text-[#A1A1AA]">
                Account data controls
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            disabled={wiping}
            aria-label="Close dialog"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-[10px] text-[#A1A1AA] hover:text-white hover:bg-[#1C2027] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-[10px] border border-[#F59E0B]/35 bg-[#15181D] p-4 space-y-1.5">
          <p className="text-[13px] font-medium text-[#F59E0B]">
            Gemini free tier &amp; public repositories only
          </p>
          <p className="text-[13px] text-[#A1A1AA] leading-relaxed">
            RepoGPT stores your notebooks, sources, extracted file text,
            768-dim chunks, chats, notes, and Studio artifacts isolated under
            your account. Prompts sent on the Gemini free tier may be used by
            Google to improve its products; avoid uploading confidential code or
            secrets.
          </p>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="rounded-[10px] border border-[#22C55E]/35 bg-[#22C55E]/10 px-4 py-3 text-[13px] font-mono text-[#22C55E]"
          >
            {statusMessage}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-[10px] border border-[#F87171]/40 bg-[#F87171]/10 px-4 py-3 text-[13px] text-[#F87171] flex items-start gap-2"
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {!confirmOpen ? (
          <div className="pt-2 border-t border-white/[0.10] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[13px] text-[#A1A1AA]">
              Permanently wipe all workspace data without removing your GitHub
              login.
            </p>
            <button
              type="button"
              onClick={() => {
                setConfirmOpen(true);
                setError("");
                setTyped("");
              }}
              className="min-h-[44px] px-4 py-2 rounded-[10px] border border-[#F87171]/40 bg-[#F87171]/10 hover:bg-[#F87171]/20 text-[13px] font-medium text-[#F87171] inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F87171]"
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>Delete my data</span>
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleConfirmWipe}
            className="pt-3 border-t border-white/[0.10] space-y-3"
          >
            <label
              htmlFor="delete-all-data-confirm"
              className="block text-[13px] text-[#F4F4F5]"
            >
              Type{" "}
              <span className="font-mono font-semibold text-[#F87171]">
                {CONFIRM_PHRASE}
              </span>{" "}
              to permanently erase all notebooks, sources, chunks, chats, notes,
              and artifacts.
            </label>
            <input
              id="delete-all-data-confirm"
              type="text"
              autoFocus
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={CONFIRM_PHRASE}
              disabled={wiping}
              className="w-full rounded-[10px] bg-[#07080A] border border-white/[0.14] px-3.5 py-2.5 text-[14px] font-mono text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#F87171]"
            />
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={wiping}
                onClick={() => {
                  setConfirmOpen(false);
                  setTyped("");
                }}
                className="min-h-[44px] px-4 py-2 rounded-[10px] border border-white/[0.12] text-[13px] text-[#A1A1AA] hover:text-white hover:bg-[#15181D] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canConfirmWipe}
                className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[#F87171] text-[#07080A] text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {wiping && (
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                )}
                <span>Confirm delete all data</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
