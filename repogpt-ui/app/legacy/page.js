"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Boxes, Link2, ArrowRight, Loader2, FileText, UploadCloud } from "lucide-react";
import { getRepoHistory, upsertRepoHistory } from "@/lib/chatHistory";
import { uploadDocument, ApiError } from "@/lib/api";

const ShaderBackground = dynamic(() => import("@/components/ShaderBackground"), {
  ssr: false,
  loading: () => null,
});

const CHIPS = [
  { label: "AST-based parsing", dot: "bg-secondary" },
  { label: "Zero hallucination", dot: "bg-primary" },
  { label: "Multi-repo support", dot: "bg-tertiary" },
];

function cleanGithubUrl(url) {
  let cleaned = url.trim().split(/[?#]/)[0].replace(/\/+$/, "");
  if (cleaned.startsWith("git@github.com:")) {
    cleaned = "https://github.com/" + cleaned.slice("git@github.com:".length);
  }
  return cleaned;
}

function isValidGithubUrl(url) {
  const cleaned = cleanGithubUrl(url).replace(/\.git$/, "");
  return /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(cleaned);
}

/**
 * Inner component that contains the actual page logic.
 * Separated out because useSearchParams requires a Suspense boundary
 * in Next.js App Router.
 */
function LandingPageInner() {
  const [tab, setTab] = useState("repo");
  const [repoUrl, setRepoUrl] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);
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
    const cleaned = cleanGithubUrl(trimmed);
    router.push(`/processing?repo_url=${encodeURIComponent(cleaned)}`);
  }

  async function handleFileSelect(file) {
    if (!file) return;
    const ext = "." + (file.name.split(".").pop() || "").toLowerCase();
    const allowed = [".pdf", ".docx", ".txt", ".md"];
    if (!allowed.includes(ext)) {
      setError("Unsupported format. Please choose a .pdf, .docx, .txt, or .md file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("File exceeds the 10 MB maximum upload limit.");
      return;
    }

    setError("");
    setSubmitting(true);

    try {
      const res = await uploadDocument(file);
      upsertRepoHistory({
        repo_id: res.repo_id,
        repo_url: null,
        type: "document",
        label: res.filename,
      });
      router.push(`/chat?repo_id=${encodeURIComponent(res.repo_id)}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to upload document.");
      setSubmitting(false);
    }
  }

  // While checking localStorage / redirecting, render nothing.
  if (!ready) return null;

  return (
    <div className="h-screen w-screen flex flex-col relative overflow-hidden">
      <div className="absolute inset-0 w-full h-full z-0 opacity-60">
        <ShaderBackground />
      </div>

      <header className="absolute top-0 w-full z-10 flex justify-between items-center px-lg h-16">
        <Link href="/" className="flex items-center gap-xs hover:opacity-90 transition-opacity">
          <Boxes size={26} className="text-primary" />
          <span className="text-2xl font-bold text-primary tracking-tight">RepoGPT</span>
        </Link>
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

          {/* Segmented Mode Toggle */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-container-high/60 border border-white/10 mb-xs">
            <button
              onClick={() => {
                setTab("repo");
                setError("");
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-xs transition-all ${
                tab === "repo"
                  ? "bg-primary-container text-white shadow-sm font-semibold"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <Link2 size={13} />
              GitHub Repo
            </button>
            <button
              onClick={() => {
                setTab("document");
                setError("");
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-xs transition-all ${
                tab === "document"
                  ? "bg-primary-container text-white shadow-sm font-semibold"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              <FileText size={13} />
              Document
            </button>
          </div>

          <div className="w-full relative group">
            {tab === "repo" ? (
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
                    className="btn-primary-gradient text-white font-mono text-xs tracking-wide px-md py-sm rounded-lg flex items-center gap-xs disabled:opacity-60 cursor-pointer"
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
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const droppedFile = e.dataTransfer.files?.[0];
                  if (droppedFile) handleFileSelect(droppedFile);
                }}
                onClick={() => !submitting && fileInputRef.current?.click()}
                className={`w-full rounded-xl border-2 border-dashed p-6 flex flex-col items-center justify-center transition-all ${
                  isDragging
                    ? "border-primary bg-primary/10"
                    : "border-white/15 bg-surface-container-low/60 hover:border-white/30 hover:bg-surface-container-high/50"
                } ${submitting ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  className="hidden"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    e.target.value = "";
                    if (selected) handleFileSelect(selected);
                  }}
                  disabled={submitting}
                />
                {submitting ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Loader2 size={24} className="animate-spin text-primary" />
                    <span className="font-mono text-xs text-on-surface">
                      Uploading and indexing document...
                    </span>
                    <span className="font-mono text-[11px] text-on-surface-variant/60">
                      Extracting text and building search index (first upload after startup may take ~1 min).
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <div className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center text-primary">
                      <UploadCloud size={20} />
                    </div>
                    <div className="font-mono text-xs text-on-surface">
                      <span className="text-primary font-semibold">Click to upload</span> or drag and drop
                    </div>
                    <p className="font-mono text-[11px] text-on-surface-variant/60">
                      PDF, DOCX, TXT, or MD (up to 10 MB)
                    </p>
                  </div>
                )}
              </div>
            )}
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
