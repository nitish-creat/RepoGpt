"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Boxes,
  Clock,
  Edit3,
  FileCode2,
  Loader2,
  MoreVertical,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import Sidebar from "@/components/Sidebar";
import UserMenu from "@/components/UserMenu";
import BackendWakeBanner, { useBackendWakeMonitor } from "@/components/BackendWakeBanner";
import {
  ApiError,
  createNotebook,
  deleteMyData,
  deleteNotebook,
  isBackendWakingError,
  listNotebooks,
  updateNotebook,
} from "@/lib/api";

const MAX_NOTEBOOKS = 10;

function formatUpdatedDate(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function NotebookFormModal({
  mode,
  initialTitle = "",
  initialDescription = "",
  onClose,
  onSubmit,
  submitting,
  error,
}) {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape" && !submitting) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submitting, onClose]);

  function handleFormSubmit(e) {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) return;
    onSubmit({
      title: cleanedTitle,
      description: description.trim() || null,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notebook-modal-title"
    >
      <div className="w-full max-w-[480px] rounded-2xl border border-white/10 bg-[#121524] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2
            id="notebook-modal-title"
            className="text-lg font-semibold text-white"
          >
            {mode === "rename" ? "Rename notebook" : "New notebook"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
            className="p-2 rounded-lg text-[#cbc3d7] hover:text-white hover:bg-white/[0.06] transition-colors disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-error/30 bg-error-container/20 px-4 py-3 text-sm text-error flex items-start gap-2.5"
          >
            <AlertCircle size={17} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="notebook-title-input"
              className="block text-sm font-medium text-[#dfe2f3] mb-1.5"
            >
              Title
            </label>
            <input
              id="notebook-title-input"
              type="text"
              required
              autoFocus
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. FastAPI Auth & pgvector"
              disabled={submitting}
              className="w-full rounded-xl bg-[#0a0e1a] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-[#958ea0] focus:outline-none focus:border-secondary focus-visible:ring-2 focus-visible:ring-secondary/40 disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="notebook-desc-input"
              className="block text-sm font-medium text-[#dfe2f3] mb-1.5"
            >
              Description{" "}
              <span className="text-[#958ea0] font-normal">(optional)</span>
            </label>
            <textarea
              id="notebook-desc-input"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes, architecture questions, or target repositories..."
              disabled={submitting}
              className="w-full rounded-xl bg-[#0a0e1a] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-[#958ea0] focus:outline-none focus:border-secondary focus-visible:ring-2 focus-visible:ring-secondary/40 disabled:opacity-50 resize-y"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#cbc3d7] hover:text-white hover:bg-white/[0.06] border border-white/10 transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="btn-primary-gradient px-5 py-2.5 rounded-xl text-sm font-medium text-white flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              {submitting && (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              )}
              <span>
                {mode === "rename" ? "Save changes" : "Create notebook"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function NotebooksView({
  initialNotebooks = null,
  initialLoading = null,
  initialError = "",
  initialOpenCreate = false,
} = {}) {
  const hasInitialData =
    initialNotebooks !== null ||
    initialLoading !== null ||
    Boolean(initialError);
  const [notebooks, setNotebooks] = useState(initialNotebooks ?? []);
  const [loading, setLoading] = useState(initialLoading ?? true);
  const [error, setError] = useState(initialError || "");
  const [sidebarRefreshKey, setSidebarRefreshKey] = useState(0);

  // Create / Rename modal state
  const [modalMode, setModalMode] = useState(
    initialOpenCreate ? "create" : null
  );
  const [editingNotebook, setEditingNotebook] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");

  // Portal kebab dropdown state
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [menuPos, setMenuPos] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [wakeFailure, setWakeFailure] = useState(false);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [wipingData, setWipingData] = useState(false);
  const [wipeStatus, setWipeStatus] = useState("");
  const [wipeError, setWipeError] = useState("");
  const dropdownRef = useRef(null);
  const confirmTimerRef = useRef(null);

  const loadNotebooks = useCallback(async () => {
    try {
      const data = await listNotebooks();
      setNotebooks(Array.isArray(data) ? data : []);
      setError("");
      setWakeFailure(false);
    } catch (err) {
      setWakeFailure(isBackendWakingError(err));
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not load your notebooks. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const wakeMonitor = useBackendWakeMonitor({
    activeFailure: wakeFailure,
    isLoading: !hasInitialData && loading,
    onWake: () => {
      setLoading(true);
      loadNotebooks();
    },
  });

  useEffect(() => {
    if (hasInitialData) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadNotebooks();
    });
    return () => {
      active = false;
    };
  }, [hasInitialData, loadNotebooks]);

  useEffect(() => {
    if (!menuOpenId) return undefined;
    function handleClickOutside(e) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target) &&
        !e.target.closest('[data-kebab="true"]')
      ) {
        setMenuOpenId(null);
        setConfirmDeleteId(null);
      }
    }
    function handleEscape(e) {
      if (e.key === "Escape") {
        setMenuOpenId(null);
        setConfirmDeleteId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpenId]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  function openCreateModal() {
    setEditingNotebook(null);
    setModalError("");
    setModalMode("create");
  }

  function openRenameModal(notebook) {
    setMenuOpenId(null);
    setConfirmDeleteId(null);
    setEditingNotebook(notebook);
    setModalError("");
    setModalMode("rename");
  }

  async function handleModalSubmit({ title, description }) {
    setSubmitting(true);
    setModalError("");

    try {
      if (modalMode === "rename" && editingNotebook) {
        const updated = await updateNotebook(editingNotebook.id, {
          title,
          description,
        });
        setNotebooks((prev) =>
          prev.map((nb) => (nb.id === updated.id ? updated : nb))
        );
      } else {
        const created = await createNotebook({ title, description });
        setNotebooks((prev) => [created, ...prev]);
      }
      setSidebarRefreshKey((k) => k + 1);
      setModalMode(null);
      setEditingNotebook(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setModalError(
          `You have reached the ${MAX_NOTEBOOKS}-notebook limit. Delete an older notebook to create a new one.`
        );
      } else {
        setModalError(
          err instanceof ApiError
            ? err.message
            : "Could not save notebook. Please try again."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteClick(notebookId) {
    if (confirmDeleteId === notebookId) {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      setDeletingId(notebookId);
      try {
        await deleteNotebook(notebookId);
        setNotebooks((prev) => prev.filter((nb) => nb.id !== notebookId));
        setSidebarRefreshKey((k) => k + 1);
        setMenuOpenId(null);
        setConfirmDeleteId(null);
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : "Could not delete notebook. Please try again."
        );
      } finally {
        setDeletingId(null);
      }
    } else {
      setConfirmDeleteId(notebookId);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => {
        setConfirmDeleteId(null);
      }, 3000);
    }
  }

  async function handleDeleteAllData() {
    if (wipingData) return;
    setWipingData(true);
    setWipeError("");
    setWipeStatus("");
    try {
      const res = await deleteMyData();
      const d = res?.deleted || {};
      setNotebooks([]);
      setSidebarRefreshKey((k) => k + 1);
      setWipeOpen(false);
      setWipeStatus(
        `Deleted ${Number(d.notebooks || 0)} notebooks, ${Number(
          d.sources || 0
        )} sources, and ${Number(d.messages || 0)} chat messages.`
      );
    } catch (err) {
      setWipeError(
        err instanceof ApiError
          ? err.message
          : "Could not delete workspace data right now."
      );
    } finally {
      setWipingData(false);
    }
  }

  const activeMenuNotebook =
    notebooks.find((nb) => nb.id === menuOpenId) || null;
  const atNotebookLimit = notebooks.length >= MAX_NOTEBOOKS;

  return (
    <div className="min-h-screen bg-[#07070D] text-[#dfe2f3] flex flex-col relative overflow-x-hidden lg:pl-[240px]">
      <Sidebar
        activeHref="/app"
        onNewNotebook={openCreateModal}
        onNotebookDeleted={(deletedId) =>
          setNotebooks((prev) => prev.filter((nb) => nb.id !== deletedId))
        }
        refreshKey={sidebarRefreshKey}
      />

      {/* Ambient background glow */}
      <div
        className="pointer-events-none fixed -top-32 left-1/2 -translate-x-1/2 w-[780px] h-[340px] bg-gradient-to-b from-[#7c5cff]/18 via-[#5de6ff]/8 to-transparent blur-[120px] rounded-full"
        aria-hidden="true"
      />

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#07070D]/85 backdrop-blur-xl">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="flex lg:hidden items-center gap-2.5 shrink-0 rounded-lg p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label="RepoGPT Home"
            >
              <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/30 shadow-[0_0_12px_rgba(208,188,255,0.2)]">
                <Boxes size={17} className="text-primary" aria-hidden="true" />
              </div>
              <span className="font-semibold text-lg tracking-tight text-white">
                RepoGPT
              </span>
            </Link>
            <span className="text-sm font-medium text-[#cbc3d7] hidden sm:inline truncate">
              Notebooks Workspace
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openCreateModal}
              className="btn-primary-gradient px-3.5 sm:px-4 py-2 rounded-xl text-sm font-medium text-white flex items-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              <Plus size={16} aria-hidden="true" />
              <span>New notebook</span>
            </button>
            <UserMenu variant="header" />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <BackendWakeBanner
          visible={wakeMonitor.visible}
          checking={wakeMonitor.checking}
          timedOut={wakeMonitor.timedOut}
          onRetry={wakeMonitor.retryNow}
        />
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Your Notebooks
            </h1>
            <p className="mt-1.5 text-sm text-[#cbc3d7]">
              Organize repositories, documents, and engineering notes in isolated workspaces.
            </p>
          </div>
          {!loading && !error && (
            <div className="flex items-center gap-2 text-sm font-mono text-[#cbc3d7]">
              <span>
                {notebooks.length} / {MAX_NOTEBOOKS} notebooks
              </span>
            </div>
          )}
        </div>

        {atNotebookLimit && !loading && (
          <div className="mb-6 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-[#dfe2f3] flex items-center justify-between gap-3">
            <span>
              You are using all {MAX_NOTEBOOKS} notebook slots. Delete an existing notebook to create another.
            </span>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && (
          <div
            aria-label="Loading notebooks"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="rounded-2xl border border-white/10 bg-[#121524]/70 p-6 space-y-4 animate-pulse"
              >
                <div className="h-5 w-2/3 rounded bg-white/10" />
                <div className="h-4 w-full rounded bg-white/[0.06]" />
                <div className="h-4 w-4/5 rounded bg-white/[0.06]" />
                <div className="pt-4 border-t border-white/5 flex justify-between">
                  <div className="h-4 w-24 rounded bg-white/[0.06]" />
                  <div className="h-4 w-16 rounded bg-white/[0.06]" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div
            role="alert"
            className="rounded-2xl border border-error/30 bg-error-container/15 p-8 text-center max-w-[540px] mx-auto my-8"
          >
            <div className="w-12 h-12 rounded-2xl bg-error/15 border border-error/30 flex items-center justify-center mx-auto mb-4 text-error">
              <AlertCircle size={24} aria-hidden="true" />
            </div>
            <h2 className="text-lg font-semibold text-white mb-2">
              Unable to load notebooks
            </h2>
            <p className="text-sm text-[#cbc3d7] mb-6">{error}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                loadNotebooks();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-medium text-white transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <RefreshCw size={16} aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && notebooks.length === 0 && (
          <div className="rounded-2xl border border-white/10 bg-[#121524]/70 backdrop-blur-xl p-10 sm:p-14 text-center max-w-[560px] mx-auto my-6 shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary/25 to-secondary/20 border border-primary/30 flex items-center justify-center mx-auto mb-5 shadow-[0_0_24px_rgba(208,188,255,0.2)]">
              <BookOpen size={26} className="text-primary" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-semibold text-white mb-2">
              Create your first notebook
            </h2>
            <p className="text-sm text-[#cbc3d7] leading-relaxed mb-7">
              Keep each codebase exploration, architecture review, and saved note organized in its own dedicated notebook.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="btn-primary-gradient px-5 py-3 rounded-xl text-sm font-medium text-white inline-flex items-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
            >
              <Plus size={17} aria-hidden="true" />
              <span>Create notebook</span>
            </button>
          </div>
        )}

        {/* Notebooks Card Grid */}
        {!loading && !error && notebooks.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {notebooks.map((nb) => {
              const sourceCount =
                typeof nb.source_count === "number" ? nb.source_count : null;
              const updatedLabel = formatUpdatedDate(
                nb.updated_at || nb.created_at
              );

              return (
                <article
                  key={nb.id}
                  className="group relative rounded-2xl border border-white/10 bg-[#121524]/75 backdrop-blur-xl hover:border-primary/40 hover:bg-[#171b2d]/85 transition-all duration-200 shadow-[0_12px_36px_rgba(0,0,0,0.35)] flex flex-col"
                >
                  <Link
                    href={`/app/notebooks/${encodeURIComponent(nb.id)}`}
                    className="flex-1 p-6 pr-12 flex flex-col rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <div className="flex items-start gap-3 mb-3">
                      <div className="w-9 h-9 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0 text-primary">
                        <FileCode2 size={18} aria-hidden="true" />
                      </div>
                      <h2 className="text-base font-semibold text-white group-hover:text-primary transition-colors line-clamp-2 pt-1">
                        {nb.title}
                      </h2>
                    </div>

                    <p className="text-sm text-[#cbc3d7]/85 line-clamp-2 mb-5 flex-1">
                      {nb.description || "No description"}
                    </p>

                    <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between gap-3 text-sm text-[#958ea0]">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={14} aria-hidden="true" />
                        <span>{updatedLabel || "Updated recently"}</span>
                      </span>
                      {sourceCount !== null && (
                        <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 text-[#cbc3d7]">
                          {sourceCount} {sourceCount === 1 ? "source" : "sources"}
                        </span>
                      )}
                    </div>
                  </Link>

                  {/* Kebab trigger */}
                  <button
                    type="button"
                    data-kebab="true"
                    aria-label={`Options for ${nb.title}`}
                    aria-expanded={menuOpenId === nb.id}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (menuOpenId === nb.id) {
                        setMenuOpenId(null);
                        setConfirmDeleteId(null);
                      } else {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setMenuPos({
                          top: rect.bottom + 6,
                          right: Math.max(12, window.innerWidth - rect.right),
                        });
                        setMenuOpenId(nb.id);
                        setConfirmDeleteId(null);
                      }
                    }}
                    className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-[#958ea0] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <MoreVertical size={17} aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Portal-based Kebab Menu */}
      {activeMenuNotebook &&
        menuPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={dropdownRef}
            role="menu"
            style={{
              position: "fixed",
              top: `${menuPos.top}px`,
              right: `${menuPos.right}px`,
            }}
            className="z-[9999] min-w-[168px] rounded-xl border border-white/15 bg-[#171b28]/95 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.6)] py-1.5"
          >
            <button
              type="button"
              role="menuitem"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openRenameModal(activeMenuNotebook);
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#dfe2f3] hover:bg-white/[0.06] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Edit3 size={15} aria-hidden="true" />
              <span>Rename</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={deletingId === activeMenuNotebook.id}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleDeleteClick(activeMenuNotebook.id);
              }}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-sm transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                confirmDeleteId === activeMenuNotebook.id
                  ? "text-error bg-error/15 font-medium"
                  : "text-error/85 hover:text-error hover:bg-error/10"
              }`}
            >
              {deletingId === activeMenuNotebook.id ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 size={15} aria-hidden="true" />
              )}
              <span>
                {confirmDeleteId === activeMenuNotebook.id
                  ? "Confirm delete?"
                  : "Delete"}
              </span>
            </button>
          </div>,
          document.body
        )}

      {/* Account & Data Rights Settings */}
      <section
        aria-label="Account and data management"
        className="relative z-10 w-full max-w-[1240px] mx-auto px-4 sm:px-6 pb-8"
      >
        <div className="rounded-2xl border border-white/10 bg-[#111422]/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white">
              Account &amp; Data Rights
            </h2>
            <p className="text-xs text-[#958ea0] leading-relaxed max-w-[640px]">
              Index public repositories and non-confidential documents only. You can permanently delete all of your stored notebooks, sources, chunks, chats, notes, and artifacts at any time without removing your GitHub login.
            </p>
            {wipeStatus && (
              <p className="text-xs text-emerald-300 font-mono pt-1">
                {wipeStatus}
              </p>
            )}
            {wipeError && (
              <p role="alert" className="text-xs text-error pt-1">
                {wipeError}
              </p>
            )}
          </div>

          {!wipeOpen ? (
            <button
              type="button"
              onClick={() => {
                setWipeOpen(true);
                setWipeError("");
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-error/35 bg-error/10 hover:bg-error/20 text-xs font-medium text-error transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-error"
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>Delete my data</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={wipingData}
                onClick={handleDeleteAllData}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-error text-white text-xs font-semibold hover:brightness-110 transition-all disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-error"
              >
                {wipingData && (
                  <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                )}
                <span>Confirm delete all data</span>
              </button>
              <button
                type="button"
                disabled={wipingData}
                onClick={() => setWipeOpen(false)}
                className="px-3 py-2 rounded-xl border border-white/15 text-xs text-[#cbc3d7] hover:text-white transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="relative z-10 border-t border-white/[0.08] py-5">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-sm text-[#958ea0]">
          <span>RepoGPT Workspace</span>
          <div className="flex items-center gap-4">
            <Link
              href="/privacy"
              className="text-sm text-[#958ea0] hover:text-[#dfe2f3] transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className="text-sm text-[#958ea0] hover:text-[#dfe2f3] transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Terms
            </Link>
            <Link
              href="/"
              className="text-sm text-[#958ea0] hover:text-[#dfe2f3] transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Overview
            </Link>
          </div>
        </div>
      </footer>

      {modalMode !== null && (
        <NotebookFormModal
          key={`${modalMode}-${editingNotebook?.id || "new"}`}
          mode={modalMode}
          initialTitle={editingNotebook?.title || ""}
          initialDescription={editingNotebook?.description || ""}
          onClose={() => !submitting && setModalMode(null)}
          onSubmit={handleModalSubmit}
          submitting={submitting}
          error={modalError}
        />
      )}
    </div>
  );
}
