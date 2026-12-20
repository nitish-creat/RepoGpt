"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Edit3,
  FileText,
  FolderGit2,
  Loader2,
  MessageSquare,
  Network,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  StickyNote,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import UserMenu from "@/components/UserMenu";
import {
  ApiError,
  createNote,
  deleteNote,
  deleteSource,
  getNotebook,
  listMessages,
  listNotes,
  listSources,
  updateNotebook,
  updateSource,
} from "@/lib/api";

const COMING_SOON_CARDS = [
  {
    id: "overview",
    title: "Overview",
    description: "Auto-generated repository brief and key entry points.",
    icon: Sparkles,
  },
  {
    id: "mindmap",
    title: "Mind map",
    description: "Interactive concept graph across repos and docs.",
    icon: Network,
  },
  {
    id: "architecture",
    title: "Architecture",
    description: "Call flow and module boundary diagram.",
    icon: Workflow,
  },
];

export default function NotebookWorkspace({ notebookId }) {
  const [notebook, setNotebook] = useState(null);
  const [notebookLoading, setNotebookLoading] = useState(true);
  const [notebookError, setNotebookError] = useState("");

  // Inline title editor
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [savingTitle, setSavingTitle] = useState(false);
  const [titleError, setTitleError] = useState("");

  // Mobile/tablet pane tab (< 1024px)
  const [activeTab, setActiveTab] = useState("studio"); // "sources" | "chat" | "studio"

  // Sources
  const [sources, setSources] = useState([]);
  const [sourcesLoading, setSourcesLoading] = useState(true);
  const [sourcesError, setSourcesError] = useState("");
  const [sourceActionError, setSourceActionError] = useState("");

  // Messages
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(true);
  const [messagesError, setMessagesError] = useState("");

  // Notes (fully working with optimistic updates)
  const [notes, setNotes] = useState([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [notesError, setNotesError] = useState("");
  const [noteActionError, setNoteActionError] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  const loadNotebook = useCallback(async () => {
    setNotebookLoading(true);
    setNotebookError("");
    try {
      const data = await getNotebook(notebookId);
      setNotebook(data);
      setTitleDraft(data?.title || "");
    } catch (err) {
      setNotebookError(
        err instanceof ApiError
          ? err.message
          : "Could not load this notebook."
      );
    } finally {
      setNotebookLoading(false);
    }
  }, [notebookId]);

  const loadSources = useCallback(async () => {
    setSourcesLoading(true);
    setSourcesError("");
    try {
      const data = await listSources(notebookId);
      setSources(Array.isArray(data) ? data : []);
    } catch (err) {
      setSourcesError(
        err instanceof ApiError ? err.message : "Failed to load sources."
      );
    } finally {
      setSourcesLoading(false);
    }
  }, [notebookId]);

  const loadMessages = useCallback(async () => {
    setMessagesLoading(true);
    setMessagesError("");
    try {
      const data = await listMessages(notebookId);
      setMessages(Array.isArray(data) ? data : []);
    } catch (err) {
      setMessagesError(
        err instanceof ApiError ? err.message : "Failed to load messages."
      );
    } finally {
      setMessagesLoading(false);
    }
  }, [notebookId]);

  const loadNotes = useCallback(async () => {
    setNotesLoading(true);
    setNotesError("");
    try {
      const data = await listNotes(notebookId);
      setNotes(Array.isArray(data) ? data : []);
    } catch (err) {
      setNotesError(
        err instanceof ApiError ? err.message : "Failed to load notes."
      );
    } finally {
      setNotesLoading(false);
    }
  }, [notebookId]);

  useEffect(() => {
    if (!notebookId) return;
    loadNotebook();
    loadSources();
    loadMessages();
    loadNotes();
  }, [notebookId, loadNotebook, loadSources, loadMessages, loadNotes]);

  async function handleSaveTitle(e) {
    e?.preventDefault();
    const cleaned = titleDraft.trim();
    if (!cleaned || !notebook) return;
    if (cleaned === notebook.title) {
      setEditingTitle(false);
      return;
    }

    setSavingTitle(true);
    setTitleError("");
    try {
      const updated = await updateNotebook(notebookId, { title: cleaned });
      setNotebook(updated);
      setTitleDraft(updated.title);
      setEditingTitle(false);
    } catch (err) {
      setTitleError(
        err instanceof ApiError ? err.message : "Could not update title."
      );
    } finally {
      setSavingTitle(false);
    }
  }

  async function handleToggleSource(source) {
    setSourceActionError("");
    const nextEnabled = !source.enabled;
    setSources((prev) =>
      prev.map((s) => (s.id === source.id ? { ...s, enabled: nextEnabled } : s))
    );
    try {
      const updated = await updateSource(source.id, { enabled: nextEnabled });
      setSources((prev) =>
        prev.map((s) => (s.id === source.id ? updated : s))
      );
    } catch (err) {
      setSources((prev) =>
        prev.map((s) =>
          s.id === source.id ? { ...s, enabled: source.enabled } : s
        )
      );
      setSourceActionError(
        err instanceof ApiError ? err.message : "Could not update source."
      );
    }
  }

  async function handleDeleteSource(source) {
    setSourceActionError("");
    const previous = sources;
    setSources((prev) => prev.filter((s) => s.id !== source.id));
    try {
      await deleteSource(source.id);
    } catch (err) {
      setSources(previous);
      setSourceActionError(
        err instanceof ApiError ? err.message : "Could not remove source."
      );
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    const cleaned = noteDraft.trim();
    if (!cleaned || addingNote) return;

    setNoteActionError("");
    setAddingNote(true);

    const tempId = `temp-${Date.now()}`;
    const optimisticNote = {
      id: tempId,
      notebook_id: notebookId,
      content: cleaned,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      _optimistic: true,
    };

    setNotes((prev) => [optimisticNote, ...prev]);
    setNoteDraft("");

    try {
      const created = await createNote(notebookId, { content: cleaned });
      setNotes((prev) => prev.map((n) => (n.id === tempId ? created : n)));
    } catch (err) {
      setNotes((prev) => prev.filter((n) => n.id !== tempId));
      setNoteDraft(cleaned);
      setNoteActionError(
        err instanceof ApiError ? err.message : "Could not save note."
      );
    } finally {
      setAddingNote(false);
    }
  }

  async function handleDeleteNote(note) {
    setNoteActionError("");
    const snapshot = notes;
    setNotes((prev) => prev.filter((n) => n.id !== note.id));

    if (String(note.id).startsWith("temp-")) return;

    try {
      await deleteNote(note.id);
    } catch (err) {
      setNotes(snapshot);
      setNoteActionError(
        err instanceof ApiError ? err.message : "Could not delete note."
      );
    }
  }

  if (!notebookLoading && notebookError) {
    return (
      <div className="min-h-screen bg-[#07070D] text-[#dfe2f3] flex flex-col">
        <header className="border-b border-white/10 bg-[#07070D]/85 backdrop-blur-xl">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <Link
              href="/app"
              className="inline-flex items-center gap-2 text-sm text-[#cbc3d7] hover:text-white transition-colors rounded-lg px-2 py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Notebooks</span>
            </Link>
            <UserMenu variant="header" />
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-[480px] rounded-2xl border border-error/30 bg-error-container/15 p-8 text-center">
            <AlertCircle size={28} className="text-error mx-auto mb-3" aria-hidden="true" />
            <h1 className="text-xl font-semibold text-white mb-2">
              Notebook unavailable
            </h1>
            <p className="text-sm text-[#cbc3d7] mb-6">{notebookError}</p>
            <div className="flex items-center justify-center gap-3">
              <Link
                href="/app"
                className="px-4 py-2.5 rounded-xl border border-white/15 text-sm text-[#dfe2f3] hover:bg-white/[0.06] transition-colors"
              >
                Back to notebooks
              </Link>
              <button
                type="button"
                onClick={loadNotebook}
                className="btn-primary-gradient px-4 py-2.5 rounded-xl text-sm font-medium text-white inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw size={15} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:h-screen bg-[#07070D] text-[#dfe2f3] flex flex-col overflow-x-hidden lg:overflow-hidden">
      {/* Workspace Header */}
      <header className="shrink-0 z-30 border-b border-white/10 bg-[#07070D]/90 backdrop-blur-xl">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm text-[#cbc3d7] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Notebooks</span>
            </Link>

            <span className="text-white/20 shrink-0">/</span>

            {notebookLoading ? (
              <div className="h-5 w-44 rounded bg-white/10 animate-pulse" />
            ) : editingTitle ? (
              <form
                onSubmit={handleSaveTitle}
                className="flex items-center gap-2 min-w-0 flex-1 max-w-[460px]"
              >
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setTitleDraft(notebook?.title || "");
                      setEditingTitle(false);
                      setTitleError("");
                    }
                  }}
                  maxLength={200}
                  autoFocus
                  aria-label="Notebook title"
                  disabled={savingTitle}
                  className="flex-1 min-w-0 rounded-lg bg-[#121524] border border-secondary/50 px-3 py-1.5 text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                />
                <button
                  type="submit"
                  disabled={savingTitle || !titleDraft.trim()}
                  aria-label="Save title"
                  className="p-1.5 rounded-lg bg-primary/20 text-primary hover:bg-primary/30 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingTitle ? (
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Check size={16} aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(notebook?.title || "");
                    setEditingTitle(false);
                    setTitleError("");
                  }}
                  disabled={savingTitle}
                  aria-label="Cancel rename"
                  className="p-1.5 rounded-lg text-[#cbc3d7] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-base sm:text-lg font-semibold text-white truncate">
                  {notebook?.title || "Untitled notebook"}
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(notebook?.title || "");
                    setTitleError("");
                    setEditingTitle(true);
                  }}
                  aria-label="Edit notebook title"
                  title="Edit title"
                  className="p-1.5 rounded-lg text-[#958ea0] hover:text-white hover:bg-white/[0.06] transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Edit3 size={15} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          <UserMenu variant="header" />
        </div>

        {titleError && (
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pb-2 text-sm text-error">
            {titleError}
          </div>
        )}

        {/* Mobile/Tablet Tab Switcher (<1024px) */}
        <div
          role="tablist"
          aria-label="Workspace panes"
          className="lg:hidden grid grid-cols-3 border-t border-white/10 bg-[#0b0e18]"
        >
          {[
            { id: "sources", label: "Sources", count: sources.length },
            { id: "chat", label: "Chat", count: messages.length },
            { id: "studio", label: "Studio", count: notes.length },
          ].map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`py-3 text-sm font-medium flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                  selected
                    ? "border-primary text-white bg-white/[0.03]"
                    : "border-transparent text-[#958ea0] hover:text-[#dfe2f3]"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-[#cbc3d7]">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* 3-Pane Workspace */}
      <main className="flex-1 min-h-0 max-w-[1600px] w-full mx-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* PANE 1: Sources */}
        <section
          aria-label="Sources"
          className={`${
            activeTab === "sources" ? "flex" : "hidden"
          } lg:flex lg:col-span-3 flex-col min-h-[420px] lg:min-h-0 rounded-2xl border border-white/10 bg-[#111422]/80 backdrop-blur-xl overflow-hidden`}
        >
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <FolderGit2 size={17} className="text-secondary" aria-hidden="true" />
              <h2 className="text-base font-semibold text-white">Sources</h2>
            </div>
            <span className="text-xs font-mono text-[#958ea0]">
              {sources.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {sourceActionError && (
              <div
                role="alert"
                className="rounded-xl border border-error/30 bg-error-container/20 px-3 py-2.5 text-sm text-error"
              >
                {sourceActionError}
              </div>
            )}

            {sourcesLoading && (
              <div className="space-y-3 animate-pulse">
                {[0, 1].map((i) => (
                  <div
                    key={i}
                    className="h-16 rounded-xl bg-white/[0.04] border border-white/5"
                  />
                ))}
              </div>
            )}

            {!sourcesLoading && sourcesError && (
              <div className="rounded-xl border border-error/30 bg-error-container/15 p-4 text-sm text-error space-y-3">
                <p>{sourcesError}</p>
                <button
                  type="button"
                  onClick={loadSources}
                  className="inline-flex items-center gap-1.5 text-white hover:underline cursor-pointer"
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {!sourcesLoading && !sourcesError && sources.length === 0 && (
              <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-6 text-center my-4">
                <FileText
                  size={24}
                  className="text-[#958ea0] mx-auto mb-3"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-[#dfe2f3]">
                  No sources attached yet
                </p>
                <p className="mt-1.5 text-sm text-[#958ea0] leading-relaxed">
                  Adding repos and documents arrives next
                </p>
              </div>
            )}

            {!sourcesLoading &&
              !sourcesError &&
              sources.map((src) => (
                <div
                  key={src.id}
                  className="rounded-xl border border-white/10 bg-[#171b2d]/70 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-white truncate">
                      {src.title}
                    </p>
                    <p className="text-xs font-mono text-[#958ea0] mt-0.5 uppercase">
                      {src.type} · {src.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(src.enabled)}
                      aria-label={`Toggle ${src.title}`}
                      onClick={() => handleToggleSource(src)}
                      className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        src.enabled ? "bg-primary-container" : "bg-white/15"
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                          src.enabled ? "translate-x-4" : "translate-x-0"
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSource(src)}
                      aria-label={`Delete ${src.title}`}
                      className="p-1.5 rounded-lg text-[#958ea0] hover:text-error hover:bg-error/10 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </section>

        {/* PANE 2: Chat */}
        <section
          aria-label="Chat"
          className={`${
            activeTab === "chat" ? "flex" : "hidden"
          } lg:flex lg:col-span-5 flex-col min-h-[420px] lg:min-h-0 rounded-2xl border border-white/10 bg-[#111422]/80 backdrop-blur-xl overflow-hidden`}
        >
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <MessageSquare size={17} className="text-primary" aria-hidden="true" />
              <h2 className="text-base font-semibold text-white">Chat</h2>
            </div>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-white/[0.05] text-[#cbc3d7]">
              Read-only preview
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messagesLoading && (
              <div className="space-y-3 animate-pulse">
                <div className="h-14 w-3/4 rounded-xl bg-white/[0.05]" />
                <div className="h-20 w-5/6 ml-auto rounded-xl bg-white/[0.04]" />
              </div>
            )}

            {!messagesLoading && messagesError && (
              <div className="rounded-xl border border-error/30 bg-error-container/15 p-4 text-sm text-error space-y-3">
                <p>{messagesError}</p>
                <button
                  type="button"
                  onClick={loadMessages}
                  className="inline-flex items-center gap-1.5 text-white hover:underline cursor-pointer"
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {!messagesLoading && !messagesError && messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10">
                <div className="w-12 h-12 rounded-2xl bg-primary/15 border border-primary/25 flex items-center justify-center mb-4 text-primary">
                  <MessageSquare size={22} aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold text-white mb-1.5">
                  Source-grounded notebook chat
                </h3>
                <p className="text-sm text-[#958ea0] max-w-[340px] leading-relaxed">
                  Conversation history for this notebook appears here. Live source Q&amp;A arrives on Day 4.
                </p>
              </div>
            )}

            {!messagesLoading &&
              !messagesError &&
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "ml-8 bg-primary/15 border border-primary/25 text-white"
                      : "mr-4 bg-[#171b2d]/90 border border-white/10 text-[#dfe2f3]"
                  }`}
                >
                  <div className="text-xs font-mono uppercase tracking-wider text-[#958ea0] mb-1">
                    {msg.role}
                  </div>
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
              ))}
          </div>

          <div className="p-4 border-t border-white/10 bg-[#0b0e18]/80 shrink-0">
            <div className="rounded-xl border border-white/10 bg-[#121524]/70 px-3.5 py-2.5 flex items-center gap-3 opacity-70">
              <input
                type="text"
                disabled
                aria-label="Notebook chat input (disabled until Day 4)"
                placeholder="Chat with sources arrives on Day 4"
                className="flex-1 bg-transparent text-sm text-[#958ea0] placeholder:text-[#958ea0] focus:outline-none cursor-not-allowed"
              />
              <button
                type="button"
                disabled
                aria-label="Send message (coming on Day 4)"
                className="p-2 rounded-lg bg-white/10 text-[#958ea0] cursor-not-allowed"
              >
                <Send size={16} aria-hidden="true" />
              </button>
            </div>
            <p className="mt-2 text-xs text-[#958ea0] text-center">
              Chat with sources arrives on Day 4 · Meanwhile, capture findings in Studio Notes.
            </p>
          </div>
        </section>

        {/* PANE 3: Studio (Placeholders + Working Notes) */}
        <section
          aria-label="Studio"
          className={`${
            activeTab === "studio" ? "flex" : "hidden"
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

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {/* Coming soon cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-2.5">
              {COMING_SOON_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.id}
                    className="rounded-xl border border-white/10 bg-white/[0.02] p-3 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon
                        size={15}
                        className="text-[#958ea0]"
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-[#cbc3d7]">
                        Coming soon
                      </span>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[#dfe2f3]">
                        {card.title}
                      </p>
                      <p className="text-xs text-[#958ea0] mt-0.5 line-clamp-2">
                        {card.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Working Notes Section */}
            <div className="border-t border-white/10 pt-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-white">Notes</h3>
              </div>

              {noteActionError && (
                <div
                  role="alert"
                  className="rounded-xl border border-error/30 bg-error-container/20 px-3.5 py-2.5 text-sm text-error flex items-start gap-2"
                >
                  <AlertCircle
                    size={16}
                    className="shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{noteActionError}</span>
                </div>
              )}

              <form onSubmit={handleAddNote} className="space-y-2.5">
                <label htmlFor="new-note-input" className="sr-only">
                  Add a note
                </label>
                <textarea
                  id="new-note-input"
                  rows={3}
                  maxLength={20000}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      handleAddNote(e);
                    }
                  }}
                  placeholder="Write a note, decision, or snippet…"
                  className="w-full rounded-xl bg-[#0a0e1a] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-[#958ea0] focus:outline-none focus:border-secondary focus-visible:ring-2 focus-visible:ring-secondary/40 resize-y"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#958ea0]">
                    Ctrl+Enter to save
                  </span>
                  <button
                    type="submit"
                    disabled={addingNote || !noteDraft.trim()}
                    className="btn-primary-gradient px-3.5 py-2 rounded-xl text-sm font-medium text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                  >
                    {addingNote ? (
                      <Loader2
                        size={15}
                        className="animate-spin"
                        aria-hidden="true"
                      />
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
                    onClick={loadNotes}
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
                    No notes yet. Save key insights or code snippets above.
                  </p>
                </div>
              )}

              {!notesLoading && !notesError && notes.length > 0 && (
                <ul className="space-y-2.5">
                  {notes.map((note) => (
                    <li
                      key={note.id}
                      className={`rounded-xl border border-white/10 bg-[#171b2d]/80 p-3.5 group transition-opacity ${
                        note._optimistic ? "opacity-70" : "opacity-100"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <p className="text-sm text-[#dfe2f3] whitespace-pre-wrap break-words flex-1 leading-relaxed">
                          {note.content}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(note)}
                          aria-label="Delete note"
                          title="Delete note"
                          className="p-1.5 rounded-lg text-[#958ea0] hover:text-error hover:bg-error/10 transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
