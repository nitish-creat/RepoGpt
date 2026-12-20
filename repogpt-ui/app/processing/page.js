"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { FolderArchive, CheckCircle2, RotateCw, Circle, XCircle, AlertTriangle } from "lucide-react";
import { ingestRepo, ApiError } from "@/lib/api";
import { upsertRepoHistory } from "@/lib/chatHistory";

const ParticleBackground = dynamic(() => import("@/components/ParticleBackground"), {
  ssr: false,
  loading: () => null,
});

// The backend does all 6 phases in one synchronous call — it doesn't
// stream progress back. So this list is a visual approximation of what's
// happening, advanced on a timer, while the real request runs in parallel.
// The important part (chunks_created / chunks_stored) is real, from the API
// response, not simulated.
const STEP_LABELS = [
  "Cloning repository structure...",
  "Filtering out noise (node_modules, .git, etc.)...",
  "Parsing AST — mapping functions and classes...",
  "Chunking code into meaningful pieces...",
  "Generating vector embeddings...",
  "Storing in ChromaDB...",
];

function ProcessingContent() {
  const [stepIndex, setStepIndex] = useState(0);
  const [status, setStatus] = useState("processing"); // processing | done | error
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState(null);

  const router = useRouter();
  const searchParams = useSearchParams();
  const repoUrl = searchParams.get("repo_url");

  useEffect(() => {
    if (!repoUrl) {
      router.replace("/legacy");
      return;
    }

    let cancelled = false;

    // Advance the visual step list on a timer, independent of the real
    // request, so the UI doesn't look frozen during the (possibly
    // several-second) backend call.
    const stepTimer = setInterval(() => {
      setStepIndex((i) => (i < STEP_LABELS.length - 1 ? i + 1 : i));
    }, 900);

    ingestRepo(repoUrl)
      .then((data) => {
        if (cancelled) return;
        setResult(data);
        setStepIndex(STEP_LABELS.length - 1);
        setStatus("done");
        // Saved so /chat (and later, sidebar links to it) can recover the
        // repo context even when navigated to without the ?repo_id= param —
        // see the "sidebar navigation causes a reset" fix in chat/page.js.
        sessionStorage.setItem("repogpt_last_repo_id", data.repo_id);
        // Record this repo in the persistent history list so the sidebar's
        // "Previous Chats" section can display it across browser sessions.
        upsertRepoHistory({ repo_id: data.repo_id, repo_url: repoUrl });
        setTimeout(() => {
          if (!cancelled) {
            router.push(`/chat?repo_id=${encodeURIComponent(data.repo_id)}`);
          }
        }, 900);
      })
      .catch((err) => {
        if (cancelled) return;
        const message =
          err instanceof ApiError ? err.message : "Something went wrong ingesting this repo.";
        setErrorMsg(message);
        setStatus("error");
      });

    return () => {
      cancelled = true;
      clearInterval(stepTimer);
    };
  }, [repoUrl, router]);

  const progress =
    status === "done" ? 100 : Math.round(((stepIndex + 1) / STEP_LABELS.length) * 90);

  return (
    <div className="relative h-screen w-screen overflow-hidden flex flex-col bg-surface-container-lowest">
      <div className="absolute inset-0 z-0 pointer-events-none opacity-80">
        <ParticleBackground />
      </div>
      <div className="absolute top-1/4 left-1/4 w-[500px] h-[500px] bg-primary/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] bg-secondary/10 rounded-full blur-[100px] pointer-events-none" />

      <main className="relative z-10 flex-1 flex flex-col justify-end p-margin max-w-[1440px] mx-auto w-full pb-xl">
        <div className="w-full max-w-2xl mx-auto glass-panel rounded-xl p-md shadow-2xl flex flex-col gap-sm">
          <div className="flex items-center justify-between border-b border-white/5 pb-sm">
            <div>
              <h1 className="text-2xl font-semibold text-primary">
                {status === "error" ? "Ingestion Failed" : "Ingesting Repository"}
              </h1>
              <p className="font-mono text-xs text-on-surface-variant flex items-center gap-xs mt-1 break-all">
                <FolderArchive size={16} className="flex-shrink-0" />
                {repoUrl}
              </p>
            </div>
            <div
              className={`flex items-center gap-xs px-3 py-1.5 rounded-full border ${
                status === "error"
                  ? "bg-error-container/20 border-error/30 text-error"
                  : "bg-surface-container-high border-white/5 text-primary"
              }`}
            >
              <div
                className={`w-2 h-2 rounded-full ${
                  status === "error" ? "bg-error" : "bg-primary pulse-dot"
                }`}
              />
              <span className="font-mono text-[11px] tracking-wide">
                {status === "done" ? "DONE" : status === "error" ? "ERROR" : "PROCESSING"}
              </span>
            </div>
          </div>

          {status !== "error" && (
            <>
              <div className="w-full bg-surface-container-highest rounded-full h-2 mt-xs overflow-hidden border border-white/5">
                <div
                  className="progress-gradient h-full rounded-full transition-all duration-500 shadow-[0_0_10px_rgba(208,188,255,0.5)]"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="flex justify-between font-mono text-xs text-on-surface-variant">
                <span>{progress}% Complete</span>
                {result && (
                  <span>
                    {result.chunks_stored} chunks stored from {result.filtering_summary.source_files_kept} files
                  </span>
                )}
              </div>
            </>
          )}

          <div className="mt-sm bg-[#0A0E1A] rounded-lg p-sm border border-white/5 flex flex-col gap-xs font-mono text-xs overflow-hidden min-h-[160px] relative">
            {status === "error" ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-sm text-center py-md">
                <AlertTriangle size={28} className="text-error" />
                <p className="text-error">{errorMsg}</p>
                <p className="text-on-surface-variant text-[11px]">
                  Make sure the backend is running at the URL in NEXT_PUBLIC_API_URL.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-xs flex-1">
                {STEP_LABELS.map((label, i) => {
                  const state =
                    i < stepIndex || status === "done" ? "done" : i === stepIndex ? "active" : "pending";
                  return (
                    <div
                      key={label}
                      className={`flex items-start gap-sm ${
                        state === "done"
                          ? "text-on-surface-variant"
                          : state === "active"
                          ? "text-primary"
                          : "text-on-surface-variant/40"
                      }`}
                    >
                      {state === "done" && <CheckCircle2 size={18} className="text-secondary" />}
                      {state === "active" && <RotateCw size={18} className="animate-spin" />}
                      {state === "pending" && <Circle size={18} />}
                      <span className="flex-1">{label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end mt-xs pt-xs border-t border-white/5">
            <button
              onClick={() => router.push("/legacy")}
              className="font-mono text-xs tracking-wide text-on-surface-variant hover:text-error transition-colors flex items-center gap-xs px-sm py-2 rounded-lg hover:bg-error/10"
            >
              <XCircle size={16} />
              {status === "error" ? "BACK" : "ABORT"}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function ProcessingPage() {
  return (
    <Suspense fallback={null}>
      <ProcessingContent />
    </Suspense>
  );
}
