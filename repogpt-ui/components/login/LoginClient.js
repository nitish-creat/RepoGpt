"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { BrandLogo, Button, Eyebrow, Stat } from "@/components/brand";
import { sanitizeRedirectPath } from "@/lib/authRedirect";
import { REAL_NUMBERS } from "@/lib/marketingContent";
import { createClient } from "@/lib/supabase/client";

export const LOGIN_ERROR_MESSAGES = {
  oauth_denied:
    "GitHub sign-in was cancelled or denied. You can try again anytime.",
  missing_code:
    "Sign-in could not be completed because the authorization code was missing.",
  auth_exchange_failed:
    "Could not verify your GitHub session. Please try signing in again.",
  auth_not_configured:
    "Authentication is not configured yet in this environment. Check your Supabase environment variables.",
};

const BENEFITS = [
  "Repos and PDF, DOCX, TXT or Markdown specs inside one notebook.",
  "Every answer cites exact repository lines or document pages.",
  "Architecture diagrams and mind maps generated from your sources.",
];

export async function startGitHubOAuth({ nextPath = "/app", onError } = {}) {
  const safeNext = sanitizeRedirectPath(nextPath, "/app");
  const supabase = createClient();
  const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
    safeNext
  )}`;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo },
  });
  if (error) {
    onError?.(error.message || "Could not start GitHub sign-in.");
    return false;
  }
  return true;
}

function GitHubMark() {
  return (
    <svg
      className="w-[18px] h-[18px]"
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
  );
}

export function LoginContent({
  initialError = "",
  initialNext = "/app",
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorCode = searchParams.get("error");
  const safeNext = sanitizeRedirectPath(
    searchParams.get("next") ?? initialNext,
    "/app"
  );

  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const urlErrorMessage = errorCode
    ? LOGIN_ERROR_MESSAGES[errorCode] || "Sign-in failed. Please try again."
    : "";
  const errorMessage = actionError || urlErrorMessage || initialError;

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
      const ok = await startGitHubOAuth({
        nextPath: safeNext,
        onError: (msg) => {
          setActionError(msg);
          setLoading(false);
        },
      });
      if (!ok) return;
    } catch (err) {
      setActionError(
        err?.message || "Could not start GitHub sign-in. Please try again."
      );
      setLoading(false);
    }
  }

  const citationStat = REAL_NUMBERS.citationsVerified;

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F5F3EF] text-[#0A0A0A]">
      {/* Left dark panel (compact header on mobile, full panel on desktop) */}
      <aside className="lg:col-span-5 bg-[#0A0A0A] text-white border-b lg:border-b-0 lg:border-r border-[#262626] px-6 py-6 sm:px-10 lg:px-12 lg:py-12 flex flex-col justify-between gap-6 lg:gap-12">
        <div className="flex items-center justify-between gap-4">
          <BrandLogo href="/" surface="dark" />
          <Link
            href="/"
            className="inline-flex items-center min-h-[44px] brand-type-13 text-[#A1A1AA] hover:text-white transition-colors rounded-[6px] px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          >
            Back home
          </Link>
        </div>

        {/* Desktop details: 3 plain benefit lines */}
        <div className="hidden lg:block space-y-6 max-w-[420px]">
          <div className="space-y-2">
            <Eyebrow tone="dark">Workspace Access</Eyebrow>
            <h2 className="brand-type-32 text-white">
              Answers grounded in the lines you{" "}
              <span className="brand-serif-italic font-normal">can inspect</span>.
            </h2>
          </div>

          <ul className="space-y-4 pt-2 border-t border-[#262626]">
            {BENEFITS.map((line) => (
              <li
                key={line}
                className="flex items-start gap-3 brand-type-16 text-[#D4D4D8]"
              >
                <span
                  className="mt-2.5 w-1.5 h-1.5 rounded-full bg-[#3B82F6] shrink-0"
                  aria-hidden="true"
                />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Real number footer (compact on mobile too) */}
        <div className="pt-4 lg:pt-6 border-t border-[#262626]">
          <Stat
            surface="dark"
            value={citationStat.formatted}
            label={`Citations verified (${citationStat.totalChecked} checked, ${citationStat.fabricatedPct}% fabricated)`}
            caption="Measured on our eval set (docs/EVAL.md)"
          />
        </div>
      </aside>

      {/* Right warm-white panel */}
      <main className="lg:col-span-7 flex flex-col items-center justify-center px-4 py-10 sm:px-8 sm:py-16">
        <div className="w-full max-w-[440px]">
          <div className="bg-white border border-[#E5E2DC] rounded-[16px] p-6 sm:p-10 shadow-[0_2px_8px_rgba(10,10,10,0.06)]">
            <Eyebrow tone="default" className="mb-3">
              GitHub OAuth
            </Eyebrow>

            <h1 className="brand-type-32 text-[#0A0A0A]">Sign in to RepoGPT</h1>
            <p className="mt-2 brand-type-16 text-[#6B6B6B] max-w-[40ch]">
              Access your notebooks, indexed repositories, and cited chats.
            </p>

            {errorMessage && (
              <div
                role="alert"
                className="mt-6 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 brand-type-13 text-[#DC2626] flex items-start gap-2.5"
              >
                <AlertCircle
                  size={16}
                  className="shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="mt-8">
              <Button
                type="button"
                variant="primary"
                fullWidth
                loading={loading}
                loadingText="Redirecting to GitHub…"
                onClick={handleGitHubLogin}
                icon={<GitHubMark />}
              >
                Continue with GitHub
              </Button>
            </div>

            <p className="mt-5 brand-type-13 text-[#6B6B6B]">
              Read-only profile and email for workspace isolation; do not upload confidential code on the free Gemini tier.
            </p>

            <div className="mt-6 pt-5 border-t border-[#E5E2DC] flex items-center justify-between gap-4 brand-type-13 text-[#6B6B6B]">
              <span>By signing in, you agree to:</span>
              <div className="flex items-center gap-4 shrink-0">
                <Link
                  href="/privacy"
                  className="inline-flex items-center min-h-[44px] text-[#2563EB] hover:text-[#1D4ED8] hover:underline rounded-[4px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  Privacy
                </Link>
                <Link
                  href="/terms"
                  className="inline-flex items-center min-h-[44px] text-[#2563EB] hover:text-[#1D4ED8] hover:underline rounded-[4px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  Terms
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginClient() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
