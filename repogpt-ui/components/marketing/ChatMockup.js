"use client";

import { useState } from "react";
import Reveal from "./Reveal";

export default function ChatMockup() {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState("ast"); // "ast" | "symbols"

  const codeSnippet = `pub fn resolve_lockfile_cache(
    manifest: &LockfileManifest,
    policy: OfflineCachePolicy,
) -> Result<VerifiedResolution, CacheError> {
    // Exact AST hook: verify immutable blake3 digest
    let tree_digest = manifest.compute_tree_hash()?;
    if policy.require_strict_offline() {
        return manifest.lookup_local_store(tree_digest);
    }
    manifest.stream_network_fallback(tree_digest)
}`;

  const handleCopy = () => {
    navigator.clipboard?.writeText(codeSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section id="chat-mockup" className="relative py-12 sm:py-20 overflow-hidden">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6">
        <Reveal>
          {/* Outer glow container */}
          <div className="relative rounded-2xl sm:rounded-3xl p-1 bg-gradient-to-b from-white/[0.15] via-white/[0.04] to-transparent shadow-[0_25px_60px_-15px_rgba(0,0,0,0.8),0_0_50px_rgba(124,92,255,0.15)]">
            {/* Inner window */}
            <div className="rounded-[calc(1rem-1px)] sm:rounded-[calc(1.5rem-1px)] bg-[#0e0e14] border border-white/[0.08] overflow-hidden">
              {/* Window Title Bar */}
              <div className="h-12 px-4 sm:px-6 bg-[#131319] border-b border-white/[0.08] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-[#ff5f56]/80" />
                  <div className="w-3 h-3 rounded-full bg-[#ffbd2e]/80" />
                  <div className="w-3 h-3 rounded-full bg-[#27c93f]/80" />
                  <div className="h-4 w-px bg-white/10 mx-2" />
                  <div className="flex items-center gap-2 text-xs font-mono text-[#cbc3d7]">
                    <span className="text-[#5de6ff]">astral-sh/uv</span>
                    <span className="text-white/30">/</span>
                    <span className="text-white/70">main</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    AST Synced (84,210 symbols)
                  </span>
                </div>
              </div>

              {/* Window Body: 2 columns on lg */}
              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[520px]">
                {/* Left Column: Chat Conversation Stream (7 cols) */}
                <div className="lg:col-span-7 p-4 sm:p-6 sm:border-r border-white/[0.08] flex flex-col justify-between gap-6">
                  <div className="space-y-5">
                    {/* User Prompt */}
                    <div className="flex items-start gap-3 justify-end">
                      <div className="max-w-[90%] sm:max-w-[80%] rounded-2xl rounded-tr-sm bg-gradient-to-r from-[#262a37] to-[#1e2230] p-4 text-xs sm:text-sm text-white shadow-md border border-white/[0.08]">
                        <p className="leading-relaxed">
                          How does the dependency resolution engine enforce strict wheel lockfile caching in offline environments?
                        </p>
                      </div>
                      <div className="w-7 h-7 rounded-full bg-[#5de6ff]/20 border border-[#5de6ff]/40 flex items-center justify-center text-[10px] font-bold text-[#5de6ff] shrink-0">
                        YOU
                      </div>
                    </div>

                    {/* Agent Response Stream */}
                    <div className="flex items-start gap-3">
                      <div className="w-7 h-7 rounded-full bg-primary/20 border border-primary/40 flex items-center justify-center text-[10px] font-bold text-primary shrink-0 shadow-[0_0_10px_rgba(208,188,255,0.3)]">
                        AI
                      </div>

                      <div className="flex-1 space-y-3.5">
                        {/* Reasoning Badge */}
                        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-white/[0.03] border border-white/[0.08] text-[11px] font-mono text-[#cbc3d7]">
                          <svg className="w-3.5 h-3.5 text-primary animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <circle cx="12" cy="12" r="10" strokeWidth="3" strokeDasharray="16" />
                          </svg>
                          <span>AST Call Graph parsed in 210ms • 3 files cited</span>
                        </div>

                        {/* Text explanation */}
                        <p className="text-xs sm:text-sm text-[#dfe2f3] leading-relaxed">
                          In offline mode, RepoGPT traces execution to{" "}
                          <span className="font-mono text-[11px] text-[#5de6ff] bg-[#5de6ff]/10 px-1.5 py-0.5 rounded border border-[#5de6ff]/20">
                            crates/uv/src/commands/pip/sync.rs#L84-L112
                          </span>
                          . The engine calculates an immutable Blake3 AST digest of the lockfile tree. If{" "}
                          <code className="text-primary font-mono text-xs">OfflineCachePolicy</code> is active, network fallbacks are bypassed entirely:
                        </p>

                        {/* Interactive Code Snippet */}
                        <div className="rounded-xl overflow-hidden bg-[#07070D] border border-white/[0.08] shadow-inner">
                          <div className="px-3.5 py-2 bg-[#171b28]/60 border-b border-white/[0.06] flex items-center justify-between">
                            <span className="text-[11px] font-mono text-[#cbc3d7]">
                              crates/uv/src/commands/pip/sync.rs
                            </span>
                            <button
                              type="button"
                              onClick={handleCopy}
                              className="text-[11px] font-mono text-white/70 hover:text-white px-2 py-0.5 rounded hover:bg-white/10 transition-colors flex items-center gap-1"
                              aria-label="Copy code snippet"
                            >
                              {copied ? (
                                <>
                                  <svg className="w-3 h-3 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                  <span className="text-emerald-400">Copied!</span>
                                </>
                              ) : (
                                <>
                                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                  </svg>
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="p-3.5 text-xs font-mono text-[#dfe2f3] overflow-x-auto leading-relaxed">
                            <code>{codeSnippet}</code>
                          </pre>
                        </div>

                        {/* Verified Citation Pill */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[11px] text-[#cbc3d7]/60 font-mono">AST Citations:</span>
                          <span className="cursor-pointer text-[11px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/25 hover:bg-primary/20 transition-colors">
                            sync.rs:92
                          </span>
                          <span className="cursor-pointer text-[11px] font-mono px-2 py-0.5 rounded bg-[#5de6ff]/10 text-[#5de6ff] border border-[#5de6ff]/25 hover:bg-[#5de6ff]/20 transition-colors">
                            graph.rs:210
                          </span>
                          <span className="cursor-pointer text-[11px] font-mono px-2 py-0.5 rounded bg-white/[0.05] text-[#cbc3d7] border border-white/10 hover:bg-white/10 transition-colors">
                            manifest.rs:44
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Mock Input field */}
                  <div className="pt-4 border-t border-white/[0.06]">
                    <div className="rounded-xl bg-[#171b28]/60 border border-white/[0.1] px-4 py-2.5 flex items-center justify-between shadow-inner">
                      <span className="text-xs text-[#cbc3d7]/50 font-mono">
                        Ask any question about astral-sh/uv AST...
                      </span>
                      <div className="w-6 h-6 rounded-lg bg-primary/30 flex items-center justify-center text-primary">
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="22" y1="2" x2="11" y2="13" />
                          <polygon points="22 2 15 22 11 13 2 9 22 2" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Interactive AST & Symbol Visualizer (5 cols) */}
                <div className="hidden lg:flex lg:col-span-5 flex-col bg-[#07070D]/60 p-5">
                  <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab("ast")}
                        className={`text-xs font-mono px-2.5 py-1 rounded transition-colors ${
                          activeTab === "ast"
                            ? "bg-primary/20 text-primary border border-primary/30"
                            : "text-[#cbc3d7]/60 hover:text-white"
                        }`}
                      >
                        Symbol Graph
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("symbols")}
                        className={`text-xs font-mono px-2.5 py-1 rounded transition-colors ${
                          activeTab === "symbols"
                            ? "bg-primary/20 text-primary border border-primary/30"
                            : "text-[#cbc3d7]/60 hover:text-white"
                        }`}
                      >
                        File Explorer
                      </button>
                    </div>
                    <span className="text-[10px] font-mono text-[#5de6ff]">Live AST</span>
                  </div>

                  {/* Visual Node Tree */}
                  <div className="py-4 space-y-3 flex-1 flex flex-col justify-center">
                    {/* Node 1 */}
                    <div className="rounded-lg p-3 bg-[#131319] border border-white/[0.06] hover:border-primary/40 transition-colors">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-white font-medium">resolve_lockfile_cache()</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400">fn</span>
                      </div>
                      <p className="text-[11px] text-[#cbc3d7]/70 font-mono mt-1">
                        Returns: Result&lt;VerifiedResolution, CacheError&gt;
                      </p>
                    </div>

                    {/* Connector line */}
                    <div className="h-4 border-l-2 border-dashed border-primary/30 ml-6" />

                    {/* Node 2 - Highlighted */}
                    <div className="rounded-lg p-3 bg-primary/10 border border-primary/30 shadow-[0_0_15px_rgba(208,188,255,0.15)]">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-primary font-semibold">OfflineCachePolicy</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/20 text-primary">struct</span>
                      </div>
                      <p className="text-[11px] text-[#cbc3d7] font-mono mt-1">
                        Strict isolation: Blake3 local hash tree lookup
                      </p>
                    </div>

                    {/* Connector line */}
                    <div className="h-4 border-l-2 border-dashed border-primary/30 ml-6" />

                    {/* Node 3 */}
                    <div className="rounded-lg p-3 bg-[#131319] border border-white/[0.06] hover:border-[#5de6ff]/40 transition-colors">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-[#5de6ff]">WheelVerification</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#5de6ff]/10 text-[#5de6ff]">enum</span>
                      </div>
                      <p className="text-[11px] text-[#cbc3d7]/70 font-mono mt-1">
                        Variants: LocalCached | NetworkBypass | HashMismatch
                      </p>
                    </div>
                  </div>

                  {/* Bottom context status */}
                  <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between text-[11px] font-mono text-[#cbc3d7]/60">
                    <span>Memory: 1.2MB AST Cache</span>
                    <span className="text-emerald-400">Zero Speculation ✓</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

