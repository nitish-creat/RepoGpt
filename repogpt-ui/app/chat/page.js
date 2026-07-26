"use client";

import { useState, useRef, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Sidebar from "@/components/Sidebar";
import {
  Paperclip,
  Braces,
  Send,
  Copy,
  Info,
  RotateCw,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import { queryRepo, ApiError } from "@/lib/api";

const KnowledgeGraphBackground = dynamic(() => import("@/components/KnowledgeGraphBackground"), {
  ssr: false,
  loading: () => null,
});

function ChatContent() {
  // Restored from sessionStorage on first render (if present) so navigating
  // to another sidebar tab and back doesn't reset the conversation — each
  // Next.js route is a separate page component, so plain useState alone
  // gets wiped the moment this component unmounts.
  const [messages, setMessages] = useState(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = sessionStorage.getItem("repogpt_chat_messages");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [lastSources, setLastSources] = useState([]);
  const scrollRef = useRef(null);

  const searchParams = useSearchParams();
  const router = useRouter();
  const urlRepoId = searchParams.get("repo_id");
  // Falls back to the last-ingested repo_id from sessionStorage when
  // navigating here without the query param (e.g. clicking "Search" in
  // the sidebar from another page) — otherwise this page used to bounce
  // straight back to "/", which looked like an unwanted refresh/reset.
  const [repoId, setRepoId] = useState(urlRepoId);

  useEffect(() => {
    if (urlRepoId) {
      const previousRepoId = sessionStorage.getItem("repogpt_last_repo_id");
      if (previousRepoId && previousRepoId !== urlRepoId) {
        // A different repo was just ingested — start fresh instead of
        // showing the old repo's conversation under the new context.
        setMessages([]);
        sessionStorage.removeItem("repogpt_chat_messages");
      }
      setRepoId(urlRepoId);
      sessionStorage.setItem("repogpt_last_repo_id", urlRepoId);
      return;
    }
    const stored = sessionStorage.getItem("repogpt_last_repo_id");
    if (stored) {
      setRepoId(stored);
      router.replace(`/chat?repo_id=${encodeURIComponent(stored)}`);
    } else {
      router.replace("/");
    }
  }, [urlRepoId, router]);

  useEffect(() => {
    sessionStorage.setItem("repogpt_chat_messages", JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  async function handleSend() {
    const text = input.trim();
    if (!text || thinking || !repoId) return;

    const userMsg = { id: Date.now(), role: "user", text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setThinking(true);

    try {
      const result = await queryRepo(repoId, text);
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

  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <Sidebar activeHref="/chat" />

      <main className="ml-[240px] flex-1 flex h-full">
        {/* Left: Chat */}
        <section className="w-[60%] h-full relative flex flex-col border-r border-white/5">
          <div className="px-md py-sm border-b border-white/5 flex items-center gap-sm bg-surface/50 backdrop-blur-md">
            <span className="text-lg">💬</span>
            <h2 className="text-lg font-semibold">Repo Chat</h2>
            <span className="flex items-center gap-1 text-xs text-secondary ml-auto font-mono truncate max-w-[200px]">
              <span className="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse flex-shrink-0" />
              {repoId}
            </span>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-md space-y-md pb-40">
            {messages.length === 0 && (
              <div className="h-full flex items-center justify-center text-on-surface-variant text-sm text-center px-lg">
                Repo ingested. Ask anything about the code — e.g. "what does this project do?"
              </div>
            )}

            {messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className="flex justify-end w-full">
                  <div className="max-w-[80%] rounded-2xl rounded-tr-none bg-surface-container-high p-sm border border-white/10 text-on-surface">
                    <p>{msg.text}</p>
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="flex justify-start w-full">
                  <div
                    className={`max-w-[90%] glass-card rounded-2xl rounded-tl-none p-md flex flex-col gap-sm ${
                      msg.isError ? "border-error/40" : ""
                    }`}
                  >
                    <p className="flex items-center gap-2 font-semibold text-primary text-sm">
                      🤖 RepoGPT
                      {msg.verification && (
                        <span
                          title={msg.verification.detail || "Citations verified"}
                          className={`flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded-full ${
                            msg.verification.verified
                              ? "text-secondary bg-secondary/10"
                              : "text-primary bg-primary/10"
                          }`}
                        >
                          {msg.verification.verified ? (
                            <ShieldCheck size={12} />
                          ) : (
                            <ShieldAlert size={12} />
                          )}
                          {msg.verification.verified ? "Verified" : "Unverified"}
                        </span>
                      )}
                    </p>
                    <p className={msg.isError ? "text-error" : ""}>{msg.text}</p>

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="flex flex-col gap-1 mt-1">
                        <span className="font-mono text-[10px] text-on-surface-variant uppercase tracking-wide">
                          Sources
                        </span>
                        {msg.sources.map((s, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between px-sm py-1 rounded-lg bg-surface-container-high border border-white/5 font-mono text-xs"
                          >
                            <span className="text-secondary">
                              {s.file_path}:{s.start_line}-{s.end_line}
                            </span>
                            <span className="text-on-surface-variant">
                              {(s.similarity * 100).toFixed(0)}% match
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

            {thinking && (
              <div className="flex justify-start w-full">
                <div className="max-w-[90%] glass-card rounded-2xl rounded-tl-none p-md flex items-center gap-sm">
                  <RotateCw size={18} className="text-primary animate-spin" />
                  <span className="text-primary/80 text-sm">Searching the knowledge graph...</span>
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <div className="absolute bottom-0 left-0 w-full p-md bg-gradient-to-t from-[#0a0e1a] via-[#0a0e1a]/90 to-transparent">
            <div className="glass-panel rounded-xl p-xs flex flex-col gap-xs shadow-[0_0_20px_rgba(139,92,246,0.1)] focus-within:shadow-[0_0_30px_rgba(139,92,246,0.2)] transition-shadow">
              <div className="px-sm pt-sm">
                <textarea
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about the repository, code structure, or logic..."
                  className="w-full bg-transparent border-none focus:ring-0 focus:outline-none placeholder-on-surface-variant/50 resize-none h-12"
                />
              </div>
              <div className="flex items-center justify-between px-xs pb-xs">
                <div className="flex gap-xs">
                  <button
                    title="Attach Context (coming soon)"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-secondary hover:bg-surface-container transition-colors"
                  >
                    <Paperclip size={18} />
                  </button>
                  <button
                    title="Reference File (coming soon)"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-secondary hover:bg-surface-container transition-colors"
                  >
                    <Braces size={18} />
                  </button>
                </div>
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || thinking}
                  className="w-8 h-8 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Send size={16} />
                </button>
              </div>
            </div>
            <div className="text-center mt-xs">
              <span className="font-mono text-[10px] text-on-surface-variant/40">
                AI can make mistakes. Verify critical code.
              </span>
            </div>
          </div>
        </section>

        {/* Right: 3D Knowledge Graph */}
        <section className="w-[40%] h-full relative bg-surface-container-lowest overflow-hidden">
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
                  {lastSources.map((s, i) => (
                    <div key={i} className="flex justify-between gap-2">
                      <span className="text-primary truncate">{s.file_path}</span>
                      <span className="text-on-surface-variant flex-shrink-0">
                        {(s.similarity * 100).toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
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
