"use client";

import { useState, useRef, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Sidebar from "@/components/Sidebar";
import {
  Paperclip,
  Braces,
  Send,
  Info,
  RotateCw,
  ShieldCheck,
  ShieldAlert,
  Boxes,
  FileCode2,
  FileText,
  X,
  Copy,
  Check,
  Loader2,
} from "lucide-react";
import { queryRepo, getFileContent, ApiError } from "@/lib/api";
import MessageContent from "@/components/MessageContent";
import { getRepoMessages, setRepoMessages, touchRepoHistory, getRepoHistory } from "@/lib/chatHistory";

const KnowledgeGraphBackground = dynamic(() => import("@/components/KnowledgeGraphBackground"), {
  ssr: false,
  loading: () => null,
});

function ChatContent() {
  // IMPORTANT: this must start as [] on both server and client so the
  // very first render matches (avoiding a hydration mismatch). The actual
  // localStorage restore happens in a useEffect below, which only runs
  // client-side, after hydration — see the restore effect further down.
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [lastSources, setLastSources] = useState([]);
  const [activeFile, setActiveFile] = useState(null); // { filePath, loading, error, data }
  const [copiedFileContent, setCopiedFileContent] = useState(false);
  const [sourceType, setSourceType] = useState("repo");
  const scrollRef = useRef(null);
  const skipNextPersistRef = useRef(false);

  const searchParams = useSearchParams();
  const router = useRouter();
  const urlRepoId = searchParams.get("repo_id");
  // Falls back to the last-ingested repo_id from sessionStorage when
  // navigating here without the query param (e.g. clicking "Search" in
  // the sidebar from another page) — otherwise this page used to bounce
  // straight back to "/", which looked like an unwanted refresh/reset.
  const [repoId, setRepoId] = useState(urlRepoId);

  // ── Restore messages for the active repo (per-repo localStorage key) ──
  useEffect(() => {
    if (urlRepoId) {
      // Load this repo's messages from its own localStorage key.
      // This runs client-side only (useEffect), which is what avoids the
      // hydration mismatch that a useState initializer reading storage
      // directly used to cause (§5 point 3).
      const saved = getRepoMessages(urlRepoId);
      skipNextPersistRef.current = true;
      setMessages(saved);
      setRepoId(urlRepoId);
      const historyEntry = getRepoHistory().find((h) => h.repo_id === urlRepoId);
      const isDoc = historyEntry?.type === "document" || urlRepoId.startsWith("doc_");
      setSourceType(isDoc ? "document" : "repo");
      // Keep sessionStorage in sync so the "navigate to /chat without
      // ?repo_id" fallback below still works.
      sessionStorage.setItem("repogpt_last_repo_id", urlRepoId);
      // Bump this repo to the top of the history list's "most recently
      // active" ordering.
      touchRepoHistory(urlRepoId);
      return;
    }
    // No repo_id in URL — try the sessionStorage fallback.
    const stored = sessionStorage.getItem("repogpt_last_repo_id");
    if (stored) {
      setRepoId(stored);
      router.replace(`/chat?repo_id=${encodeURIComponent(stored)}`);
    } else {
      router.replace("/legacy");
    }
  }, [urlRepoId, router]);

  // ── Persist messages whenever they change (per-repo key) ──
  useEffect(() => {
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    if (repoId) {
      setRepoMessages(repoId, messages);
    }
  }, [messages, repoId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  async function handleOpenFile(filePath) {
    if (!repoId || !filePath) return;
    setActiveFile({ filePath, loading: true, error: null, data: null });
    setCopiedFileContent(false);

    try {
      const data = await getFileContent(repoId, filePath);
      setActiveFile({ filePath, loading: false, error: null, data });
    } catch (err) {
      const errorMsg =
        err instanceof ApiError
          ? err.message
          : "Could not load file content.";
      setActiveFile({ filePath, loading: false, error: errorMsg, data: null });
    }
  }

  function handleCopyFile() {
    if (!activeFile?.data?.content) return;
    navigator.clipboard?.writeText(activeFile.data.content);
    setCopiedFileContent(true);
    setTimeout(() => setCopiedFileContent(false), 1500);
  }

  function formatSourceLabel(s) {
    if (sourceType !== "document") {
      return `${s.file_path}:${s.start_line}`;
    }
    const pageStr =
      s.start_line === s.end_line
        ? `p.${s.start_line}`
        : `pp.${s.start_line}–${s.end_line}`;
    return `${s.file_path} · ${pageStr}`;
  }

  async function handleSend() {
    const text = input.trim();
    if (!text || thinking || !repoId) return;

    const history = messages
      .filter((m) => !m.isError && m.text)
      .slice(-6)
      .map((m) => ({
        role: m.role === "ai" ? "assistant" : "user",
        text: m.text,
      }));

    const userMsg = { id: Date.now(), role: "user", text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setThinking(true);

    try {
      const result = await queryRepo(repoId, text, 8, history);
      setLastSources(result.sources || []);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: "ai",
          text: result.answer,
          sources: result.sources,
          verification: result.verification,
        },
      ]);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Something went wrong answering that question.";
      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, role: "ai", text: message, isError: true },
      ]);
    } finally {
      setThinking(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  const fileLines = activeFile?.data?.content ? activeFile.data.content.split("\n") : [];

  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <Sidebar activeHref="/chat" currentRepoId={repoId} />

      <main className="ml-[240px] flex-1 flex h-full">
        {/* Left: Chat */}
        <section className="w-[60%] h-full relative flex flex-col border-r border-white/5">
          {/* Header */}
          <div className="px-md py-3 border-b border-white/5 flex items-center gap-sm bg-surface/60 backdrop-blur-md z-10">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-primary/80 to-secondary/60 flex items-center justify-center">
              {sourceType === "document" ? (
                <FileText size={14} className="text-surface-container-lowest" />
              ) : (
                <Boxes size={14} className="text-surface-container-lowest" />
              )}
            </div>
            <h2 className="text-sm font-semibold text-on-surface">
              {sourceType === "document" ? "Document Chat" : "Repo Chat"}
            </h2>
            <span className="flex items-center gap-1.5 text-[11px] text-secondary/70 ml-auto font-mono truncate max-w-[220px]">
              <span className="w-1.5 h-1.5 rounded-full bg-secondary/60 animate-pulse flex-shrink-0" />
              {repoId}
            </span>
          </div>

          {/* ── Message list ── */}
          {/* pb-[180px] ensures the last message is fully visible above the
              fixed input bar + its gradient overlay. The old pb-40 (160px)
              wasn't enough once the gradient + disclaimer line are included. */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-md pt-md pb-[180px]">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center px-lg gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary/20 to-secondary/10 flex items-center justify-center border border-white/5">
                  {sourceType === "document" ? (
                    <FileText size={24} className="text-primary/60" />
                  ) : (
                    <Boxes size={24} className="text-primary/60" />
                  )}
                </div>
                <div>
                  <p className="text-on-surface/70 text-sm">
                    {sourceType === "document" ? "Document ready." : "Repository ingested and ready."}
                  </p>
                  <p className="text-on-surface-variant/50 text-xs mt-1">
                    {sourceType === "document"
                      ? "Ask anything about the document content, sections, or tables."
                      : "Ask anything about the code — structure, logic, or specific files."}
                  </p>
                </div>
              </div>
            )}

            {/* Conversation turns */}
            <div className="flex flex-col gap-8">
              {messages.map((msg) =>
                msg.role === "user" ? (
                  /* ── User message ── */
                  <div key={msg.id} className="flex justify-end w-full">
                    <div className="max-w-[75%] rounded-2xl rounded-tr-sm bg-surface-container-high/80 px-4 py-3 border border-white/[0.07] text-on-surface text-[14px] leading-relaxed">
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    </div>
                  </div>
                ) : (
                  /* ── AI message ── */
                  <div key={msg.id} className="flex justify-start w-full">
                    <div className="max-w-[88%] flex flex-col gap-3">
                      {/* Avatar + name + badge row */}
                      <div className="flex items-center gap-2.5">
                        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center flex-shrink-0 shadow-[0_0_10px_rgba(208,188,255,0.15)]">
                          <Boxes size={12} className="text-surface-container-lowest" />
                        </div>
                        <span className="text-[13px] font-semibold text-primary/90 tracking-tight">
                          RepoGPT
                        </span>
                        {msg.verification && (
                          <span
                            title={
                              msg.verification.verified
                                ? msg.verification.detail || "Citations verified"
                                : msg.verification.reason === "no_citations"
                                  ? "Answered using general AI knowledge (no direct file citations)"
                                  : msg.verification.detail || "Unverified citations"
                            }
                            className={`inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded-full transition-colors ${
                              msg.verification.verified
                                ? "text-secondary/80 bg-secondary/[0.08] border border-secondary/15"
                                : msg.verification.reason === "no_citations"
                                  ? "text-primary/80 bg-primary/[0.08] border border-primary/15"
                                  : "text-on-surface-variant/60 bg-surface-container-high/50 border border-white/5"
                            }`}
                          >
                            {msg.verification.verified ? (
                              <ShieldCheck size={10} />
                            ) : msg.verification.reason === "no_citations" ? (
                              <Info size={10} />
                            ) : (
                              <ShieldAlert size={10} />
                            )}
                            {msg.verification.verified
                              ? "Verified"
                              : msg.verification.reason === "no_citations"
                                ? "General AI"
                                : "Unverified"}
                          </span>
                        )}
                      </div>

                      {/* Message body */}
                      <div
                        className={`pl-[34px] text-[14px] leading-relaxed ${
                          msg.isError ? "" : ""
                        }`}
                      >
                        {msg.isError ? (
                          <p className="text-error/90">{msg.text}</p>
                        ) : (
                          <MessageContent text={msg.text} />
                        )}
                      </div>

                      {/* Sources — citation chips */}
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="pl-[34px] flex flex-col gap-2 mt-1">
                          <span className="font-mono text-[10px] text-on-surface-variant/50 uppercase tracking-widest">
                            Sources
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {msg.sources.map((s, i) =>
                              sourceType === "document" ? (
                                <div
                                  key={i}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-high/60 border border-white/[0.06] font-mono text-[11px] text-on-surface-variant/80 cursor-default text-left"
                                >
                                  <FileText size={11} className="text-secondary/60 flex-shrink-0" />
                                  <span className="truncate max-w-[200px]">{formatSourceLabel(s)}</span>
                                  <span className="text-on-surface-variant/30 text-[10px]">
                                    {(s.similarity * 100).toFixed(0)}%
                                  </span>
                                </div>
                              ) : (
                                <button
                                  key={i}
                                  onClick={() => handleOpenFile(s.file_path)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-high/60 border border-white/[0.06] font-mono text-[11px] text-on-surface-variant/80 hover:border-secondary/30 hover:text-secondary hover:bg-secondary/[0.08] transition-colors cursor-pointer text-left"
                                  title={`Click to view full content of ${s.file_path}`}
                                >
                                  <FileCode2 size={11} className="text-secondary/60 flex-shrink-0" />
                                  <span className="truncate max-w-[180px]">{s.file_path}</span>
                                  <span className="text-on-surface-variant/40">
                                    :{s.start_line}
                                  </span>
                                  <span className="text-on-surface-variant/30 text-[10px]">
                                    {(s.similarity * 100).toFixed(0)}%
                                  </span>
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )
              )}

              {/* Thinking indicator */}
              {thinking && (
                <div className="flex justify-start w-full">
                  <div className="max-w-[88%] flex flex-col gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center flex-shrink-0 shadow-[0_0_10px_rgba(208,188,255,0.15)]">
                        <Boxes size={12} className="text-surface-container-lowest" />
                      </div>
                      <span className="text-[13px] font-semibold text-primary/90 tracking-tight">
                        RepoGPT
                      </span>
                    </div>
                    <div className="pl-[34px] flex items-center gap-3">
                      <div className="flex gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-[thinking-dot_1.4s_ease-in-out_infinite]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-[thinking-dot_1.4s_ease-in-out_0.2s_infinite]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-[thinking-dot_1.4s_ease-in-out_0.4s_infinite]" />
                      </div>
                      <span className="text-on-surface-variant/50 text-[13px]">
                        Searching the knowledge graph…
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ── Input bar ── */}
          {/* Fully opaque from-color + taller gradient ensures no content
              peeks through behind the input area. */}
          <div className="absolute bottom-0 left-0 w-full z-20">
            <div className="h-8 bg-gradient-to-t from-[#0a0e1a] to-transparent pointer-events-none" />
            <div className="bg-[#0a0e1a] px-md pb-md pt-1">
              <div className="glass-panel rounded-xl p-xs flex flex-col gap-xs shadow-[0_0_20px_rgba(139,92,246,0.08)] focus-within:shadow-[0_0_30px_rgba(139,92,246,0.18)] transition-shadow">
                <div className="px-sm pt-sm">
                  <textarea
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask about the repository, code structure, or logic..."
                    className="w-full bg-transparent border-none focus:ring-0 focus:outline-none placeholder-on-surface-variant/40 resize-none h-12 text-[14px]"
                  />
                </div>
                <div className="flex items-center justify-between px-xs pb-xs">
                  <div className="flex gap-xs">
                    <button
                      title="Attach Context (coming soon)"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant/40 hover:text-secondary hover:bg-surface-container transition-colors"
                    >
                      <Paperclip size={16} />
                    </button>
                    <button
                      title="Reference File (coming soon)"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant/40 hover:text-secondary hover:bg-surface-container transition-colors"
                    >
                      <Braces size={16} />
                    </button>
                  </div>
                  <button
                    onClick={handleSend}
                    disabled={!input.trim() || thinking}
                    className="w-8 h-8 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center hover:brightness-110 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Send size={14} />
                  </button>
                </div>
              </div>
              <div className="text-center mt-1.5">
                <span className="font-mono text-[10px] text-on-surface-variant/25">
                  AI can make mistakes. Verify critical code.
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Right: 3D Knowledge Graph OR File Editor View */}
        <section className="w-[40%] h-full relative bg-surface-container-lowest flex flex-col overflow-hidden">
          {activeFile ? (
            /* ── Full-File Viewer Panel (VS Code Style) ── */
            <div className="w-full h-full flex flex-col bg-[#0a0e1a] border-l border-white/5">
              {/* Header */}
              <div className="px-md py-3 border-b border-white/5 flex items-center justify-between bg-surface/60 backdrop-blur-md z-10">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-secondary/10 border border-secondary/20 flex items-center justify-center flex-shrink-0">
                    <FileCode2 size={14} className="text-secondary" />
                  </div>
                  <div className="min-w-0 flex flex-col">
                    <span className="font-mono text-xs font-semibold text-on-surface truncate" title={activeFile.filePath}>
                      {activeFile.filePath}
                    </span>
                    {activeFile.data && (
                      <span className="font-mono text-[10px] text-on-surface-variant/50">
                        {activeFile.data.line_count} lines • {activeFile.data.size_kb} KB
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {activeFile.data && (
                    <button
                      onClick={handleCopyFile}
                      className="flex items-center gap-1 font-mono text-[11px] px-2.5 py-1 rounded-lg bg-surface-container-high/60 hover:bg-surface-container-high border border-white/10 text-on-surface-variant hover:text-on-surface transition-colors"
                      title="Copy full file content"
                    >
                      {copiedFileContent ? (
                        <>
                          <Check size={12} className="text-secondary" />
                          <span className="text-secondary">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    onClick={() => setActiveFile(null)}
                    className="p-1.5 rounded-lg text-on-surface-variant/60 hover:text-on-surface hover:bg-surface-container-high transition-colors"
                    title="Close file viewer (Back to Knowledge Graph)"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Panel Content */}
              {activeFile.loading ? (
                <div className="flex-1 flex flex-col items-center justify-center p-md text-center gap-3">
                  <Loader2 size={24} className="text-secondary animate-spin" />
                  <p className="font-mono text-xs text-on-surface-variant/70">
                    Fetching file content…
                  </p>
                </div>
              ) : activeFile.error ? (
                <div className="flex-1 flex flex-col items-center justify-center p-md text-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-error/10 border border-error/20 flex items-center justify-center text-error">
                    <ShieldAlert size={20} />
                  </div>
                  <div className="max-w-[280px]">
                    <h3 className="font-mono text-xs font-semibold text-on-surface mb-1">
                      Couldn't load this file
                    </h3>
                    <p className="font-mono text-[11px] text-error/80 leading-normal">
                      {activeFile.error}
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveFile(null)}
                    className="mt-2 font-mono text-[11px] px-3 py-1.5 rounded-lg bg-surface-container-high border border-white/10 text-on-surface-variant hover:text-on-surface transition-colors"
                  >
                    Return to Knowledge Graph
                  </button>
                </div>
              ) : activeFile.data ? (
                <div className="flex-1 overflow-auto bg-[#0a0e1a] font-mono text-xs leading-relaxed">
                  <table className="w-full border-collapse">
                    <tbody>
                      {fileLines.map((line, idx) => (
                        <tr key={idx} className="hover:bg-white/[0.03]">
                          <td className="select-none text-right pr-3 pl-3 py-0.5 text-on-surface-variant/30 text-[11px] align-top w-12 border-r border-white/5 font-mono">
                            {idx + 1}
                          </td>
                          <td className="pl-4 pr-4 py-0.5 whitespace-pre text-on-surface-variant font-mono align-top text-xs">
                            {line || " "}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ) : (
            /* ── Default: 3D Knowledge Graph View ── */
            <>
              <div className="absolute inset-0 w-full h-full opacity-80 pointer-events-none mix-blend-screen">
                <KnowledgeGraphBackground />
              </div>

              <div className="relative z-10 w-full h-full flex flex-col p-md pointer-events-none">
                <div className="flex justify-between items-start">
                  <div className="glass-card px-sm py-xs rounded-lg pointer-events-auto flex items-center gap-xs">
                    <span className="font-mono text-xs tracking-wide text-secondary">
                      Knowledge Graph
                    </span>
                  </div>
                </div>

                {lastSources.length > 0 && (
                  <div className="mt-auto pointer-events-auto glass-card rounded-xl p-sm w-full max-w-[24rem] ml-auto">
                    <div className="flex items-center gap-xs mb-sm">
                      <Info size={16} className="text-secondary" />
                      <span className="font-mono text-xs">Last Retrieved Chunks</span>
                    </div>
                    <div className="space-y-xs font-mono text-xs max-h-48 overflow-y-auto">
                      {lastSources.map((s, i) =>
                        sourceType === "document" ? (
                          <div
                            key={i}
                            className="w-full flex justify-between items-center gap-2 p-1.5 rounded-lg text-left"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <FileText size={12} className="text-secondary/60 flex-shrink-0" />
                              <span className="text-primary text-xs truncate font-mono">
                                {formatSourceLabel(s)}
                              </span>
                            </div>
                            <span className="text-on-surface-variant flex-shrink-0 text-xs font-mono">
                              {(s.similarity * 100).toFixed(0)}%
                            </span>
                          </div>
                        ) : (
                          <button
                            key={i}
                            onClick={() => handleOpenFile(s.file_path)}
                            className="w-full flex justify-between items-center gap-2 p-1.5 rounded-lg hover:bg-white/[0.06] transition-colors cursor-pointer text-left group"
                            title={`Click to view full content of ${s.file_path}`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <FileCode2 size={12} className="text-secondary/60 group-hover:text-secondary flex-shrink-0" />
                              <span className="text-primary group-hover:text-secondary text-xs truncate font-mono">{s.file_path}</span>
                            </div>
                            <span className="text-on-surface-variant flex-shrink-0 text-xs font-mono">
                              {(s.similarity * 100).toFixed(0)}%
                            </span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </main>

      {/* Thinking-dot animation — defined inline to avoid touching globals.css */}
      <style jsx global>{`
        @keyframes thinking-dot {
          0%, 80%, 100% { opacity: 0.25; transform: scale(0.8); }
          40% { opacity: 1; transform: scale(1.1); }
        }
      `}</style>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <ChatContent />
    </Suspense>
  );
}
