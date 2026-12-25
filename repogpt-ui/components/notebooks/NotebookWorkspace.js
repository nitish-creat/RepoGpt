"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Edit3,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import UserMenu from "@/components/UserMenu";
import BackendWakeBanner, { useBackendWakeMonitor } from "@/components/BackendWakeBanner";
import CitationDrawer from "@/components/notebooks/CitationDrawer";
import ChatPane from "@/components/notebooks/ChatPane";
import SourcesPane from "@/components/notebooks/SourcesPane";
import StudioPane from "@/components/notebooks/StudioPane";
import {
  ApiError,
  chatNotebook,
  clearMessages,
  createNote,
  deleteNote,
  deleteSource,
  generateArtifact,
  getArtifact,
  getMe,
  getNotebook,
  ingestDocumentSource,
  ingestRepoSource,
  isBackendWakingError,
  listMessages,
  listNotes,
  listSources,
  updateNotebook,
  updateSource,
} from "@/lib/api";
import { buildChatHistoryTurns, formatChatError } from "@/lib/sourceValidation";
import { useArtifactPolling } from "@/lib/useArtifactPolling";
import { useSourcePolling } from "@/lib/useSourcePolling";

export default function NotebookWorkspace({ notebookId }) {
  const [notebook, setNotebook] = useState(null);
  const [notebookLoading, setNotebookLoading] = useState(true);
  const [notebookError, setNotebookError] = useState("");
  const [wakeFailure, setWakeFailure] = useState(false);

  // Inline title & description editor
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [descDraft, setDescDraft] = useState("");
  const [savingTitle, setSavingTitle] = useState(false);
  const [titleError, setTitleError] = useState("");

  // Mobile/tablet pane tab (< 1024px)
  const [activeTab, setActiveTab] = useState("chat"); // "sources" | "chat" | "studio"

  // Sources & account quotas
  const [sources, setSources] = useState([]);
  const [sourcesLoading, setSourcesLoading] = useState(true);
  const [sourcesError, setSourcesError] = useState("");
  const [sourceActionError, setSourceActionError] = useState("");
  const [accountMeta, setAccountMeta] = useState(null);

  // Chat messages
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(true);
  const [messagesError, setMessagesError] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState(null);
  const [lastQuestion, setLastQuestion] = useState("");
  const [draftToFill, setDraftToFill] = useState(null);

  // Studio artifacts (overview, questions, briefing, mindmap, architecture)
  const [artifacts, setArtifacts] = useState({
    overview: { status: "none", content: null, stale: false },
    questions: { status: "none", content: null, stale: false },
    briefing: { status: "none", content: null, stale: false },
    mindmap: { status: "none", content: null, stale: false },
    architecture: { status: "none", content: null, stale: false },
  });
  const [selectedArchSourceId, setSelectedArchSourceId] = useState(null);
  const [highlightedSourceId, setHighlightedSourceId] = useState(null);

  // Citation viewer drawer
  const [activeCitation, setActiveCitation] = useState(null);

  // Notes (working optimistic CRUD)
  const [notes, setNotes] = useState([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [notesError, setNotesError] = useState("");
  const [noteActionError, setNoteActionError] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  const loadNotebook = useCallback(async () => {
    try {
      const data = await getNotebook(notebookId);
      setNotebook(data);
      setTitleDraft(data?.title || "");
      setDescDraft(data?.description || "");
      setNotebookError("");
      setWakeFailure(false);
    } catch (err) {
      setWakeFailure(isBackendWakingError(err));
      setNotebookError(
        err instanceof ApiError ? err.message : "Could not load this notebook."
      );
    } finally {
      setNotebookLoading(false);
    }
  }, [notebookId]);

  const loadAccountMeta = useCallback(async () => {
    try {
      const data = await getMe();
      setAccountMeta(data || null);
    } catch {
      // Non-fatal: keep defaults if /api/v1/me is temporarily unavailable
    }
  }, []);

  const loadSources = useCallback(async () => {
    try {
      const data = await listSources(notebookId);
      setSources(Array.isArray(data) ? data : []);
      setSourcesError("");
    } catch (err) {
      if (isBackendWakingError(err)) setWakeFailure(true);
      setSourcesError(
        err instanceof ApiError ? err.message : "Failed to load sources."
      );
    } finally {
      setSourcesLoading(false);
    }
  }, [notebookId]);

  const wakeMonitor = useBackendWakeMonitor({
    activeFailure: wakeFailure,
    isLoading: notebookLoading,
    onWake: () => {
      setNotebookLoading(true);
      loadNotebook();
      loadSources();
      loadMessages();
      loadNotes();
      loadAccountMeta();
    },
  });

  const loadMessages = useCallback(async () => {
    try {
      const data = await listMessages(notebookId);
      setMessages(Array.isArray(data) ? data : []);
      setMessagesError("");
    } catch (err) {
      setMessagesError(
        err instanceof ApiError ? err.message : "Failed to load messages."
      );
    } finally {
      setMessagesLoading(false);
    }
  }, [notebookId]);

  const loadNotes = useCallback(async () => {
    try {
      const data = await listNotes(notebookId);
      setNotes(Array.isArray(data) ? data : []);
      setNotesError("");
    } catch (err) {
      setNotesError(
        err instanceof ApiError ? err.message : "Failed to load notes."
      );
    } finally {
      setNotesLoading(false);
    }
  }, [notebookId]);

  const loadArtifacts = useCallback(async (archSourceOverride = undefined) => {
    const kinds = ["overview", "questions", "briefing", "mindmap", "architecture"];
    const archSid =
      archSourceOverride !== undefined ? archSourceOverride : selectedArchSourceId;
    const results = await Promise.allSettled(
      kinds.map((k) =>
        k === "architecture"
          ? getArtifact(notebookId, k, archSid)
          : getArtifact(notebookId, k)
      )
    );
    setArtifacts((prev) => {
      const next = { ...prev };
      kinds.forEach((k, idx) => {
        if (results[idx].status === "fulfilled" && results[idx].value) {
          next[k] = results[idx].value;
        }
      });
      return next;
    });
  }, [notebookId, selectedArchSourceId]);

  useEffect(() => {
    if (!notebookId) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      loadNotebook();
      loadSources();
      loadMessages();
      loadNotes();
      loadAccountMeta();
      loadArtifacts();
    });
    return () => {
      active = false;
    };
  }, [notebookId, loadNotebook, loadSources, loadMessages, loadNotes, loadAccountMeta, loadArtifacts]);

  const handlePolledStatus = useCallback((sourceId, statusData) => {
    setSources((prev) =>
      prev.map((s) =>
        s.id === sourceId
          ? {
              ...s,
              status: statusData.status,
              progress: statusData.progress,
              stage: statusData.stage,
              queued_position: statusData.queued_position,
              error: statusData.error,
              stats: statusData.stats || s.stats,
            }
          : s
      )
    );
  }, []);

  const handleArtifactUpdate = useCallback((kind, data) => {
    if (!data) return;
    setArtifacts((prev) => ({ ...prev, [kind]: data }));
  }, []);

  useArtifactPolling({
    notebookId,
    artifacts,
    onArtifactUpdate: handleArtifactUpdate,
    architectureSourceId: selectedArchSourceId,
  });

  useSourcePolling({
    sources,
    onStatusUpdate: handlePolledStatus,
    onSourceReady: () => {
      loadSources();
      loadAccountMeta();
      loadArtifacts();
    },
  });

  async function handleSaveTitle(e) {
    e?.preventDefault();
    const cleaned = titleDraft.trim();
    const cleanedDesc = descDraft.trim();
    if (!cleaned || !notebook) return;
    if (cleaned === notebook.title && cleanedDesc === (notebook.description || "")) {
      setEditingTitle(false);
      return;
    }

    setSavingTitle(true);
    setTitleError("");
    try {
      const updated = await updateNotebook(notebookId, {
        title: cleaned,
        description: cleanedDesc || null,
      });
      setNotebook(updated);
      setTitleDraft(updated.title);
      setDescDraft(updated.description || "");
      setEditingTitle(false);
    } catch (err) {
      setTitleError(
        err instanceof ApiError ? err.message : "Could not update notebook."
      );
    } finally {
      setSavingTitle(false);
    }
  }

  async function handleAddRepoSource(normalizedUrl) {
    await ingestRepoSource(notebookId, normalizedUrl);
    await loadSources();
    loadAccountMeta();
  }

  async function handleAddDocumentSource(file) {
    await ingestDocumentSource(notebookId, file);
    await loadSources();
    loadAccountMeta();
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
      loadArtifacts();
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
    if (activeCitation?.source_id === source.id) {
      setActiveCitation(null);
    }
    try {
      await deleteSource(source.id);
      loadAccountMeta();
      loadArtifacts();
    } catch (err) {
      setSources(previous);
      setSourceActionError(
        err instanceof ApiError ? err.message : "Could not remove source."
      );
    }
  }

  async function handleSendChatMessage(questionText) {
    setChatError(null);
    setLastQuestion(questionText);

    const tempUserId = `temp-user-${Date.now()}`;
    const optimisticUserMsg = {
      id: tempUserId,
      role: "user",
      content: questionText,
      citations: [],
      _optimistic: true,
    };

    const historyTurns = buildChatHistoryTurns(messages);

    setMessages((prev) => [...prev, optimisticUserMsg]);
    setSendingChat(true);

    try {
      const res = await chatNotebook(notebookId, {
        question: questionText,
        history: historyTurns,
      });
      const assistantMsg = {
        id: res.message_id || `assistant-${Date.now()}`,
        role: "assistant",
        content: res.answer,
        citations: res.citations || [],
        verification: res.verification,
      };
      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === tempUserId ? { ...m, _optimistic: false } : m
        ),
        assistantMsg,
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
      setChatError(formatChatError(err));
    } finally {
      setSendingChat(false);
    }
  }

  async function handleTriggerArtifact(kind, body = null) {
    setArtifacts((prev) => ({
      ...prev,
      [kind]: { ...(prev[kind] || {}), kind, status: "pending", error: null },
    }));
    try {
      const data = await generateArtifact(notebookId, kind, body);
      setArtifacts((prev) => ({ ...prev, [kind]: data }));
    } catch (err) {
      setArtifacts((prev) => ({
        ...prev,
        [kind]: {
          ...(prev[kind] || {}),
          kind,
          status: "failed",
          error:
            err instanceof ApiError
              ? err.message
              : `Could not generate ${kind}.`,
        },
      }));
    }
  }

  async function handleSaveMessageToNotes(msg) {
    const created = await createNote(notebookId, {
      content: msg.content,
      origin_message_id: msg.id,
    });
    setNotes((prev) => [created, ...prev]);
  }

  async function handleSaveBriefingAsNote(markdown) {
    const created = await createNote(notebookId, { content: markdown });
    setNotes((prev) => [created, ...prev]);
  }

  async function handleClearChat() {
    await clearMessages(notebookId);
    setMessages([]);
    setChatError(null);
    setLastQuestion("");
  }

  function handleSuggestedQuestionClick(questionText) {
    setActiveTab("chat");
    if (sendingChat) {
      setDraftToFill({ text: questionText, nonce: Date.now() });
      return;
    }
    handleSendChatMessage(questionText);
  }

  function handleSelectArchSource(sourceId) {
    setSelectedArchSourceId(sourceId || null);
    if (sourceId) {
      getArtifact(notebookId, "architecture", sourceId)
        .then((data) => {
          if (data) setArtifacts((prev) => ({ ...prev, architecture: data }));
        })
        .catch(() => {});
    }
  }

  function handleOpenFileFromArch(sourceId, filePath) {
    const src = sources.find((s) => s.id === sourceId);
    setActiveCitation({
      source_id: sourceId,
      source_title: src?.title || "Repository",
      source_type: "repo",
      file_path: filePath,
      start_line: 1,
      end_line: 1,
    });
  }

  function handleAskAboutModule(promptText) {
    setActiveTab("chat");
    setDraftToFill({ text: promptText, nonce: Date.now() });
  }

  function handleSelectSourceFromMindMap(sourceId) {
    if (!sourceId) return;
    setHighlightedSourceId(sourceId);
    setActiveTab("sources");
    setTimeout(() => {
      setHighlightedSourceId((prev) => (prev === sourceId ? null : prev));
    }, 3000);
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
        <main className="flex-1 flex flex-col items-center justify-center p-6">
          <div className="w-full max-w-[480px]">
            <BackendWakeBanner
              visible={wakeMonitor.visible}
              checking={wakeMonitor.checking}
              timedOut={wakeMonitor.timedOut}
              onRetry={wakeMonitor.retryNow}
            />
          </div>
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
                onClick={() => {
                  setNotebookLoading(true);
                  loadNotebook();
                }}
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

  const readySourcesCount = sources.filter(
    (s) => s.enabled && s.status === "ready"
  ).length;
  const hasActiveSources = readySourcesCount > 0;
  const multiSourceEnabled = readySourcesCount > 1;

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
                className="flex flex-wrap items-center gap-2 min-w-0 flex-1 max-w-[640px]"
              >
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setTitleDraft(notebook?.title || "");
                      setDescDraft(notebook?.description || "");
                      setEditingTitle(false);
                      setTitleError("");
                    }
                  }}
                  maxLength={200}
                  autoFocus
                  aria-label="Notebook title"
                  disabled={savingTitle}
                  className="flex-1 min-w-[140px] rounded-lg bg-[#121524] border border-secondary/50 px-3 py-1.5 text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                />
                <input
                  type="text"
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
                  maxLength={500}
                  placeholder="Short description (optional)"
                  aria-label="Notebook description"
                  disabled={savingTitle}
                  className="flex-1 min-w-[140px] rounded-lg bg-[#121524] border border-white/15 px-3 py-1.5 text-sm text-[#dfe2f3] placeholder:text-[#958ea0] focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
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
                    setDescDraft(notebook?.description || "");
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
                <div className="min-w-0">
                  <h1 className="text-base sm:text-lg font-semibold text-white truncate">
                    {notebook?.title || "Untitled notebook"}
                  </h1>
                  {notebook?.description && (
                    <p className="text-xs text-[#958ea0] truncate hidden sm:block">
                      {notebook.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTitleDraft(notebook?.title || "");
                    setDescDraft(notebook?.description || "");
                    setTitleError("");
                    setEditingTitle(true);
                  }}
                  aria-label="Edit notebook title"
                  title="Edit title and description"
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
        <SourcesPane
          sources={sources}
          maxSources={accountMeta?.limits?.max_sources_per_notebook ?? 15}
          usage={
            accountMeta?.usage && accountMeta?.limits
              ? {
                  sources: accountMeta.usage.sources,
                  chunks: accountMeta.usage.chunks,
                  maxSourcesPerUser: accountMeta.limits.max_sources_per_user,
                  maxChunksPerUser: accountMeta.limits.max_chunks_per_user,
                }
              : null
          }
          highlightedSourceId={highlightedSourceId}
          loading={sourcesLoading}
          error={sourcesError}
          actionError={sourceActionError}
          onRetryLoad={() => {
            setSourcesLoading(true);
            loadSources();
          }}
          onAddRepo={handleAddRepoSource}
          onAddDocument={handleAddDocumentSource}
          onToggleSource={handleToggleSource}
          onDeleteSource={handleDeleteSource}
          isVisibleOnMobile={activeTab === "sources"}
        />

        <ChatPane
          messages={messages}
          loading={messagesLoading}
          error={messagesError}
          chatError={chatError}
          onRetryLoad={() => {
            setMessagesLoading(true);
            loadMessages();
          }}
          onSendMessage={handleSendChatMessage}
          onRetryLastQuestion={
            lastQuestion
              ? () => handleSendChatMessage(lastQuestion)
              : null
          }
          onSaveMessageToNotes={handleSaveMessageToNotes}
          onClearChat={handleClearChat}
          suggestedQuestions={artifacts.questions?.content?.questions || null}
          draftToFill={draftToFill}
          onDraftFilled={() => setDraftToFill(null)}
          sending={sendingChat}
          hasActiveSources={hasActiveSources}
          multiSourceEnabled={multiSourceEnabled}
          onSelectCitation={setActiveCitation}
          isVisibleOnMobile={activeTab === "chat"}
        />

        <StudioPane
          hasActiveSources={hasActiveSources}
          sources={sources}
          overviewArtifact={artifacts.overview}
          questionsArtifact={artifacts.questions}
          briefingArtifact={artifacts.briefing}
          mindMapArtifact={artifacts.mindmap}
          architectureArtifact={artifacts.architecture}
          selectedArchSourceId={selectedArchSourceId}
          onSelectArchSourceId={handleSelectArchSource}
          onGenerateArchitecture={(sid) => {
            setSelectedArchSourceId(sid);
            handleTriggerArtifact("architecture", { source_id: sid });
          }}
          onOpenFile={handleOpenFileFromArch}
          onAskAboutModule={handleAskAboutModule}
          onRegenerateOverview={() => handleTriggerArtifact("overview")}
          onRefreshQuestions={() => handleTriggerArtifact("questions")}
          onQuestionClick={handleSuggestedQuestionClick}
          onGenerateBriefing={(noteIds) =>
            handleTriggerArtifact("briefing", { note_ids: noteIds })
          }
          onSaveBriefingAsNote={handleSaveBriefingAsNote}
          onGenerateMindMap={() => handleTriggerArtifact("mindmap")}
          onSelectSource={handleSelectSourceFromMindMap}
          notes={notes}
          notesLoading={notesLoading}
          notesError={notesError}
          noteActionError={noteActionError}
          noteDraft={noteDraft}
          addingNote={addingNote}
          onRetryLoadNotes={() => {
            setNotesLoading(true);
            loadNotes();
          }}
          onNoteDraftChange={setNoteDraft}
          onAddNote={handleAddNote}
          onDeleteNote={handleDeleteNote}
          isVisibleOnMobile={activeTab === "studio"}
        />
      </main>

      <CitationDrawer
        citation={activeCitation}
        onClose={() => setActiveCitation(null)}
      />
    </div>
  );
}
