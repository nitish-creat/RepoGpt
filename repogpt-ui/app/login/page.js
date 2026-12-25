"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { sanitizeRedirectPath } from "@/lib/authRedirect";

const ERROR_MESSAGES = {
  oauth_denied: "GitHub sign-in was cancelled or denied. You can try again anytime.",
  missing_code: "Sign-in could not be completed because the authorization code was missing.",
  auth_exchange_failed: "Could not verify your GitHub session. Please try signing in again.",
  auth_not_configured:
    "Authentication is not configured yet in this environment. Check your Supabase environment variables.",
};

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorCode = searchParams.get("error");
  const safeNext = sanitizeRedirectPath(searchParams.get("next"), "/app");

  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const urlErrorMessage = errorCode
    ? ERROR_MESSAGES[errorCode] || "Sign-in failed. Please try again."
    : "";
  const errorMessage = actionError || urlErrorMessage;

  useEffect(() => {
    let active = true;
    try {
      const supabase = createClient();
      supabase.auth.getUser().then(({ data }) => {
        if (active && data?.user) {
          router.replace(safeNext);
        }
      });
    } catch {
      // Env not configured — allow UI to display clear error when user interacts
    }
    return () => {
      active = false;
    };
  }, [router, safeNext]);

  async function handleGitHubLogin() {
    setActionError("");
    setLoading(true);

    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "github",
        options: {
          redirectTo,
        },
      });

      if (error) {
        setActionError(error.message || "Could not start GitHub sign-in.");
        setLoading(false);
      }
    } catch (err) {
      setActionError(
        err?.message || "Could not start GitHub sign-in. Please try again."
      );
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#07070D] text-[#dfe2f3] relative overflow-hidden flex flex-col justify-center px-4 py-12">
      {/* Ambient background glow orbs matching the intro page */}
      <div
        className="pointer-events-none fixed -top-24 left-1/2 -translate-x-1/2 w-[680px] h-[360px] bg-gradient-to-b from-[#7c5cff]/25 via-[#5de6ff]/10 to-transparent blur-[120px] rounded-full"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed bottom-0 right-10 w-[360px] h-[360px] bg-[#5de6ff]/10 blur-[110px] rounded-full"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-[440px] mx-auto">
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-[#cbc3d7] hover:text-white transition-colors rounded-lg px-2 py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        </div>

        <main className="rounded-2xl border border-white/10 bg-[#12131f]/80 backdrop-blur-2xl p-8 shadow-[0_24px_80px_rgba(0,0,0,0.65),0_0_60px_rgba(124,92,255,0.12)]">
          {/* Logo */}
          <div className="flex items-center justify-center gap-2.5 mb-6">
            <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/30 shadow-[0_0_16px_rgba(208,188,255,0.22)]">
              <svg
                className="w-5 h-5 text-primary"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M16.5 9.4 7.55 4.24a1.78 1.78 0 0 0-2.5 1.55v12.42a1.78 1.78 0 0 0 2.5 1.55L16.5 14.6a1.78 1.78 0 0 0 0-3.2z" />
              </svg>
            </div>
            <span className="font-semibold text-xl tracking-tight text-white">
              RepoGPT
            </span>
            <span className="text-[11px] uppercase font-mono px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 font-bold tracking-wider">
              BETA
            </span>
          </div>

          <div className="text-center mb-8">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Sign in to RepoGPT
            </h1>
            <p className="mt-2 text-sm text-[#cbc3d7] leading-relaxed">
              Access your private codebase notebooks, saved notes, and AST-grounded citations.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-error/30 bg-error-container/20 px-4 py-3 text-sm text-error flex items-start gap-2.5"
            >
              <AlertCircle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleGitHubLogin}
            disabled={loading}
            className="w-full py-3.5 px-5 rounded-xl font-medium text-sm text-white bg-gradient-to-r from-[#a078ff] via-[#7c5cff] to-[#6d3bd7] border border-white/20 shadow-[0_8px_30px_rgba(124,92,255,0.35)] hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            {loading ? (
              <>
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                <span>Redirecting to GitHub…</span>
              </>
            ) : (
              <>
                <svg
                  className="w-5 h-5"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                  />
                </svg>
                <span>Continue with GitHub</span>
              </>
            )}
          </button>

          <div className="mt-6 pt-5 border-t border-white/10 space-y-3 text-xs text-[#cbc3d7]/75 leading-relaxed">
            <div className="flex items-start gap-2.5">
              <ShieldCheck size={16} className="text-secondary shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                We only request basic GitHub profile and email access to isolate your notebooks. Do not upload confidential data (free-tier AI inference sends snippets to Google Gemini).
              </p>
            </div>
            <p className="text-center text-[#958ea0]">
              By signing in, you agree to our{" "}
              <Link href="/terms" className="text-[#cbc3d7] hover:text-white underline">
                Terms
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="text-[#cbc3d7] hover:text-white underline">
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
