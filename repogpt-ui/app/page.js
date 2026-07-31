"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { Boxes, Link2, ArrowRight, Loader2 } from "lucide-react";
import { getRepoHistory } from "@/lib/chatHistory";

const ShaderBackground = dynamic(() => import("@/components/ShaderBackground"), {
  ssr: false,
  loading: () => null,
});

const CHIPS = [
  { label: "AST-based parsing", dot: "bg-secondary" },
  { label: "Zero hallucination", dot: "bg-primary" },
  { label: "Multi-repo support", dot: "bg-tertiary" },
];

function isValidGithubUrl(url) {
  return /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(url.trim());
}

/**
 * Inner component that contains the actual page logic.
 * Separated out because useSearchParams requires a Suspense boundary
 * in Next.js App Router.
 */
function LandingPageInner() {
  const [repoUrl, setRepoUrl] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // `ready` stays false until the localStorage check completes.
  // This avoids a flash of the landing page before redirecting.
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();

  // Hydration-safe redirect check — runs once on mount (client-only).
  useEffect(() => {
    const forceNew = searchParams.get("new") === "true";

    if (!forceNew) {
      const history = getRepoHistory();
      if (history.length > 0) {
        // Redirect to the most recently active chat.
        const mostRecent = history[0]; // already sorted most-recent-first
        router.replace(`/chat?repo_id=${encodeURIComponent(mostRecent.repo_id)}`);
        return; // don't set ready — we're navigating away
      }
    }

    // No history, or ?new=true — show the landing page.
    setReady(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function handleAnalyze() {
    const trimmed = repoUrl.trim();
    if (!trimmed) {
      setError("Paste a GitHub repo URL first.");
      return;
    }
    if (!isValidGithubUrl(trimmed)) {
      setError("That doesn't look like a GitHub repo URL — e.g. https://github.com/org/repo");
      return;
    }
    setError("");
    setSubmitting(true);
    // Ingestion (Phases 1-6) can take a while for real repos, so we don't
    // await it here — /processing kicks off the same call and shows
    // progress while it runs, then redirects to /chat once it's done.
    router.push(`/processing?repo_url=${encodeURIComponent(trimmed)}`);
  }

  // While checking localStorage / redirecting, render nothing.
  if (!ready) return null;

  return (
    <div className="h-screen w-screen flex flex-col relative overflow-hidden">
      <div className="absolute inset-0 w-full h-full z-0 opacity-60">
        <ShaderBackground />
      </div>

      <header className="absolute top-0 w-full z-10 flex justify-between items-center px-lg h-16">
        <div className="flex items-center gap-xs">
          <Boxes size={26} className="text-primary" />
          <span className="text-2xl font-bold text-primary tracking-tight">RepoGPT</span>
        </div>
        <button className="font-mono text-xs tracking-wide text-on-surface-variant hover:text-secondary transition-colors px-sm py-xs rounded-lg border border-transparent hover:border-white/10 hover:bg-surface-container/30">
          Log In
        </button>
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-gutter w-full max-w-[1440px] mx-auto">
        <div className="max-w-2xl w-full text-center flex flex-col items-center gap-md">
          <div className="mb-sm">
            <h1 className="text-5xl font-bold mb-xs bg-clip-text text-transparent bg-gradient-to-b from-white to-on-surface-variant">
              Talk to your codebase
            </h1>
            <p className="text-on-surface-variant max-w-[32rem] mx-auto">
              Connect your repository and instantly query, refactor, and understand
              complex architecture using deterministic AI.
            </p>
          </div>

          <div className="w-full relative group">
            <div className="glass-input-container rounded-xl p-[2px] flex items-center relative overflow-hidden">
              <div className="pl-sm flex items-center justify-center text-outline">
                <Link2 size={20} />
              </div>
              <input
                type="text"
                value={repoUrl}
                onChange={(e) => {
                  setRepoUrl(e.target.value);
                  if (error) setError("");
                }}
                onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
                placeholder="https://github.com/organization/repository"
                disabled={submitting}
                className="w-full bg-transparent border-none focus:ring-0 focus:outline-none text-on-surface font-mono text-sm px-sm py-md placeholder-outline-variant h-full disabled:opacity-50"
              />
              <div className="pr-[2px]">
                <button
                  onClick={handleAnalyze}
                  disabled={submitting}
                  className="btn-primary-gradient text-white font-mono text-xs tracking-wide px-md py-sm rounded-lg flex items-center gap-xs disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <>
                      Analyze
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </div>
            </div>
            {error && (
              <p className="text-error text-xs font-mono mt-xs text-left px-sm">{error}</p>
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-xs mt-sm">
            {CHIPS.map(({ label, dot }) => (
              <div
                key={label}
                className="glass-panel chip-glow rounded-full px-sm py-[6px] flex items-center gap-xs cursor-default"
              >
                <div className={`w-[6px] h-[6px] rounded-full ${dot}`} />
                <span className="font-mono text-[11px] tracking-wide text-on-surface-variant uppercase">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </main>

      <footer className="absolute bottom-0 w-full z-10 flex justify-center pb-lg">
        <div className="font-mono text-xs text-outline-variant flex items-center gap-xs opacity-50">
          Press
          <kbd className="px-2 py-1 rounded bg-surface-container-high border border-outline-variant/30 text-on-surface-variant font-mono">
            ⌘
          </kbd>
          +
          <kbd className="px-2 py-1 rounded bg-surface-container-high border border-outline-variant/30 text-on-surface-variant font-mono">
            K
          </kbd>
          to open command palette
        </div>
      </footer>
    </div>
  );
}

/**
 * Root page export — wraps the inner component in Suspense because
 * useSearchParams requires it in Next.js App Router (otherwise the
 * build will fail with a missing-suspense-boundary error).
 */
export default function LandingPage() {
  return (
    <Suspense fallback={null}>
      <LandingPageInner />
    </Suspense>
  );
}

