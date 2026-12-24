"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookmarkPlus,
  Check,
  FileCode2,
  FileText,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import MessageContent from "@/components/MessageContent";

const SUGGESTED_PROMPTS = [
  "Give me an overview",
  "Where is authentication handled?",
  "Summarize the main document",
  "Explain the core architecture",
];

function formatCitationLabel(cit, showSourcePrefix) {
  const isDoc = cit?.source_type === "document" || cit?.page != null;
  const loc = isDoc
    ? `${cit.file_path} · p.${cit.page ?? cit.start_line}`
    : `${cit.file_path}:${cit.start_line}-${cit.end_line}`;
  if (showSourcePrefix && cit?.source_title) {
    return `${cit.source_title} · ${loc}`;
  }
  return loc;
}

export default function ChatPane({
  messages,
  loading,
  error,
  chatError,
  onRetryLoad,
  onSendMessage,
  onRetryLastQuestion,
  onSaveMessageToNotes,
  onClearChat,
  suggestedQuestions = null,
  draftToFill = null,
  onDraftFilled = null,
  sending,
  hasActiveSources,
  multiSourceEnabled,
  onSelectCitation,
  isVisibleOnMobile,
}) {
  const [input, setInput] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);
  const [savingMsgId, setSavingMsgId] = useState(null);
  const [savedMsgIds, setSavedMsgIds] = useState({});
  const [saveMsgErrors, setSaveMsgErrors] = useState({});
  const inputRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (draftToFill && draftToFill.text) {
      Promise.resolve().then(() => {
        setInput(draftToFill.text);
        inputRef.current?.focus();
        onDraftFilled?.();
      });
    }
  }, [draftToFill, onDraftFilled]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages.length, sending]);

  async function handleSubmit(e) {
    e?.preventDefault();
    const cleaned = input.trim();
    if (!cleaned || sending || !hasActiveSources) return;
    setInput("");
    await onSendMessage(cleaned);
  }

  function handleSuggestionClick(promptText) {
    if (!hasActiveSources || sending) return;
    onSendMessage?.(promptText);
  }

  async function handleSaveToNotes(msg) {
    if (!onSaveMessageToNotes || !msg?.id || savingMsgId === msg.id) return;
    setSavingMsgId(msg.id);
    setSaveMsgErrors((prev) => ({ ...prev, [msg.id]: "" }));
    try {
      await onSaveMessageToNotes(msg);
      setSavedMsgIds((prev) => ({ ...prev, [msg.id]: true }));
    } catch (err) {
      setSaveMsgErrors((prev) => ({
        ...prev,
        [msg.id]: err?.message || "Could not save to notes.",
      }));
    } finally {
      setSavingMsgId(null);
    }
  }

  async function handleConfirmClearChat() {
    if (!onClearChat || clearingChat) return;
    setClearingChat(true);
    try {
      await onClearChat();
      setConfirmClear(false);
    } finally {
      setClearingChat(false);
    }
  }

  const promptChips =
    Array.isArray(suggestedQuestions) && suggestedQuestions.length > 0
      ? suggestedQuestions
      : SUGGESTED_PROMPTS;

  return (
    <section
      aria-label="Chat"
      className={`${
        isVisibleOnMobile ? "flex" : "hidden"
      } lg:flex lg:col-span-5 flex-col min-h-[460px] lg:min-h-0 rounded-2xl border border-white/10 bg-[#111422]/80 backdrop-blur-xl overflow-hidden`}
    >
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquare size={17} className="text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-white">Chat</h2>
        </div>
        <div className="flex items-center gap-2">
          {messages.length > 0 && onClearChat && (
            confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={clearingChat}
                  onClick={handleConfirmClearChat}
                  className="px-2.5 py-1 rounded-lg bg-error/20 text-error text-sm font-medium hover:bg-error/30 cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {clearingChat ? "Clearing…" : "Confirm"}
                </button>
                <button
                  type="button"
                  disabled={clearingChat}
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-1 rounded-lg text-[#cbc3d7] text-sm hover:bg-white/10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-sm text-[#958ea0] hover:text-error hover:bg-error/10 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Trash2 size={13} aria-hidden="true" />
                <span>Clear chat</span>
              </button>
            )
          )}
          <span className="text-xs font-mono text-[#958ea0]">
            {hasActiveSources ? "Grounded Q&A" : "Sources required"}
          </span>
        </div>
      </div>

      {/* Aria-live region for assistive feedback */}
      <div aria-live="polite" className="sr-only">
        {sending
          ? "Generating grounded answer…"
          : chatError?.message || ""}
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {loading && (
          <div className="space-y-3 animate-pulse" aria-label="Loading chat">
            <div className="h-14 w-3/4 rounded-xl bg-white/[0.05]" />
            <div className="h-24 w-5/6 rounded-xl bg-white/[0.04]" />
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="rounded-xl border border-error/30 bg-error-container/15 p-4 text-sm text-error space-y-3"
          >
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

        {!loading && !error && messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center px-3 py-8">
            <div className="w-12 h-12 rounded-2xl bg-primary/15 border border-primary/25 flex items-center justify-center mb-4 text-primary">
              <Sparkles size={22} aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-white mb-1.5">
              Ask anything about your enabled sources
            </h3>
            <p className="text-sm text-[#958ea0] max-w-[380px] leading-relaxed mb-6">
              {hasActiveSources
                ? "Answers include file/line or document page citations that open right inside your workspace."
                : "Add and enable a repository or document in the Sources pane to start asking questions."}
            </p>

            <div className="flex flex-wrap justify-center gap-2 max-w-[460px]">
              {promptChips.map((promptText) => (
                <button
                  key={promptText}
                  type="button"
                  disabled={!hasActiveSources || sending}
                  onClick={() => handleSuggestionClick(promptText)}
                  className="px-3 py-1.5 rounded-full text-sm border border-white/10 bg-white/[0.04] text-[#dfe2f3] hover:border-primary/40 hover:bg-primary/10 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {promptText}
                </button>
              ))}
            </div>
          </div>
        )}

        {!loading &&
          !error &&
          messages.map((msg) => {
            const isUser = msg.role === "user";
            const citations = Array.isArray(msg.citations) ? msg.citations : [];
            const verified = msg.verification?.verified;
            const verifyReason = msg.verification?.reason;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  isUser ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[94%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? "bg-primary/20 border border-primary/30 text-white"
                      : "w-full bg-[#171b2d]/90 border border-white/10 text-[#dfe2f3]"
                  } ${msg._optimistic ? "opacity-80" : ""}`}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-semibold text-primary">
                            RepoGPT
                          </span>
                          {onSaveMessageToNotes && !msg._optimistic && (
                            <button
                              type="button"
                              disabled={savingMsgId === msg.id}
                              onClick={() => handleSaveToNotes(msg)}
                              aria-label="Save answer to notes"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs text-[#cbc3d7] hover:text-white hover:bg-white/[0.08] border border-white/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              {savingMsgId === msg.id ? (
                                <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                              ) : savedMsgIds[msg.id] ? (
                                <Check size={12} className="text-emerald-300" aria-hidden="true" />
                              ) : (
                                <BookmarkPlus size={12} aria-hidden="true" />
                              )}
                              <span>{savedMsgIds[msg.id] ? "Saved" : "Save to notes"}</span>
                            </button>
                          )}
                        </div>
                        {msg.verification && verifyReason !== "no_matches" && (() => {
                          const vTier =
                            msg.verification?.tier ||
                            (verified ? "verified" : "fabricated");
                          const badgeClass =
                            vTier === "verified"
                              ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
                              : vTier === "exists"
                              ? "bg-sky-500/15 text-sky-200 border-sky-400/30"
                              : "bg-amber-500/15 text-amber-300 border-amber-400/30";
                          return (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono border ${badgeClass}`}>
                              {vTier === "verified" ? (
                                <>
                                  <ShieldCheck size={12} aria-hidden="true" />
                                  <span>Verified</span>
                                </>
                              ) : vTier === "exists" ? (
                                <>
                                  <FileCode2 size={12} aria-hidden="true" />
                                  <span>Found in repo</span>
                                </>
                              ) : (
                                <>
                                  <AlertTriangle size={12} aria-hidden="true" />
                                  <span>Unverified citations</span>
                                </>
                              )}
                            </span>
                          );
                        })()}
                      </div>

                      <MessageContent text={msg.content} />

                      {saveMsgErrors[msg.id] && (
                        <p role="alert" className="text-sm text-error">
                          {saveMsgErrors[msg.id]}
                        </p>
                      )}

                      {citations.length > 0 && (
                        <div className="pt-2.5 border-t border-white/10 flex flex-wrap gap-2">
                          {citations.map((cit, idx) => {
                            const isDoc =
                              cit?.source_type === "document" ||
                              cit?.page != null;
                            const label = formatCitationLabel(
                              cit,
                              multiSourceEnabled
                            );
                            const clickable = Boolean(cit?.source_id);
                            const cTier =
                              cit?.tier || (cit?.verified ? "verified" : clickable ? "exists" : "fabricated");

                            return (
                              <button
                                key={`${cit.file_path}-${cit.start_line}-${idx}`}
                                type="button"
                                disabled={!clickable}
                                onClick={() => clickable && onSelectCitation(cit)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
                                  !clickable
                                    ? "bg-white/[0.02] border-white/10 text-[#958ea0] cursor-not-allowed"
                                    : cTier === "exists"
                                    ? "bg-sky-500/[0.08] border-sky-400/25 text-sky-200 hover:border-sky-300/60 hover:bg-sky-500/15 cursor-pointer"
                                    : "bg-white/[0.05] border-white/15 text-[#5de6ff] hover:border-secondary/60 hover:bg-secondary/10 cursor-pointer"
                                }`}
                                title={
                                  !clickable
                                    ? "Citation path or line range not found"
                                    : cTier === "exists"
                                    ? `Found in repo: ${label} (outside retrieved snippet)`
                                    : `Verified: open ${label}`
                                }
                              >
                                {isDoc ? (
                                  <FileText size={12} aria-hidden="true" />
                                ) : (
                                  <FileCode2 size={12} aria-hidden="true" />
                                )}
                                <span className="truncate max-w-[260px]">
                                  {label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

        {sending && (
          <div className="flex items-start">
            <div className="rounded-2xl bg-[#171b2d]/90 border border-white/10 px-4 py-3 text-sm text-[#cbc3d7] flex items-center gap-2.5">
              <Loader2
                size={16}
                className="animate-spin text-primary"
                aria-hidden="true"
              />
              <span>Thinking and verifying citations…</span>
            </div>
          </div>
        )}

        {chatError && (
          <div
            role="alert"
            className="rounded-xl border border-error/30 bg-error-container/20 px-4 py-3 text-sm text-error flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2">
              <AlertCircle
                size={16}
                className="shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{chatError.message}</span>
            </div>
            {chatError.retryable && onRetryLastQuestion && (
              <button
                type="button"
                onClick={onRetryLastQuestion}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-white/10 bg-[#0b0e18]/85 shrink-0"
      >
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex items-end gap-2.5 transition-colors ${
            hasActiveSources
              ? "border-white/15 bg-[#121524] focus-within:border-secondary"
              : "border-white/10 bg-[#121524]/60 opacity-75"
          }`}
        >
          <label htmlFor="notebook-chat-input" className="sr-only">
            Ask a question about your sources
          </label>
          <textarea
            ref={inputRef}
            id="notebook-chat-input"
            rows={1}
            maxLength={4000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            disabled={!hasActiveSources || sending}
            placeholder={
              hasActiveSources
                ? "Ask a question about your enabled sources…"
                : "Add and enable a source first"
            }
            className="flex-1 bg-transparent text-sm text-white placeholder:text-[#958ea0] focus:outline-none resize-none max-h-32 disabled:cursor-not-allowed py-1"
          />
          <button
            type="submit"
            disabled={!hasActiveSources || sending || !input.trim()}
            aria-label="Send message"
            className="p-2 rounded-lg btn-primary-gradient text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary shrink-0"
          >
            {sending ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Send size={16} aria-hidden="true" />
            )}
          </button>
        </div>
        <p className="mt-1.5 text-xs text-[#958ea0] flex items-center justify-between gap-2">
          <span>
            {hasActiveSources
              ? "Enter to send · Shift+Enter for new line"
              : "Enable at least one ready source to ask questions."}
          </span>
        </p>
      </form>
    </section>
  );
}
