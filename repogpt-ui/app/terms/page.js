import Link from "next/link";

export const metadata = {
  title: "Terms of Service",
  description:
    "Terms and acceptable use guidelines for using the RepoGPT workspace.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#07070D] text-[#dfe2f3] px-4 py-12 sm:py-16">
      <div className="max-w-[780px] mx-auto space-y-8">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-6">
          <Link
            href="/"
            className="text-sm font-mono text-secondary hover:text-white transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            ← Back to RepoGPT
          </Link>
          <Link
            href="/privacy"
            className="text-sm text-[#cbc3d7] hover:text-white transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Privacy Policy
          </Link>
        </div>

        <main className="space-y-8">
          <header className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Terms of Service
            </h1>
            <p className="text-sm font-mono text-[#958ea0]">
              Last updated: December 25, 2026
            </p>
          </header>

          <section className="space-y-3 text-sm sm:text-base text-[#cbc3d7] leading-relaxed">
            <h2 className="text-lg font-semibold text-white">
              1. Service Description
            </h2>
            <p>
              RepoGPT is an open-source codebase and document research workspace
              provided &ldquo;as is&rdquo; without warranties of uptime or
              fitness for a particular purpose. Free-tier hosting may sleep when
              idle and enforce daily query, upload, and concurrency limits.
            </p>
          </section>

          <section className="space-y-3 text-sm sm:text-base text-[#cbc3d7] leading-relaxed">
            <h2 className="text-lg font-semibold text-white">
              2. Acceptable Use &amp; Confidential Data
            </h2>
            <ul className="list-disc pl-6 space-y-1.5">
              <li>
                Only add public GitHub repositories or documents that you have
                the right to analyze.
              </li>
              <li>
                Do not upload secrets, API credentials, personal financial data,
                or confidential proprietary materials (free-tier AI inference
                calls go to third-party APIs such as Google Gemini).
              </li>
              <li>
                Do not attempt to bypass rate limits, authentication checks, or
                quota controls.
              </li>
            </ul>
          </section>

          <section className="space-y-3 text-sm sm:text-base text-[#cbc3d7] leading-relaxed">
            <h2 className="text-lg font-semibold text-white">
              3. AI Output Accuracy
            </h2>
            <p>
              Although RepoGPT verifies citations against indexed source chunks
              and files, AI-generated summaries, code explanations, mind maps,
              and architecture descriptions can still contain mistakes. Always
              verify important findings against the cited source lines.
            </p>
          </section>

          <section className="space-y-3 text-sm sm:text-base text-[#cbc3d7] leading-relaxed">
            <h2 className="text-lg font-semibold text-white">4. Contact</h2>
            <p>
              Questions or abuse reports can be submitted via{" "}
              <a
                href="https://github.com/nitish-creat/RepoGpt/issues"
                target="_blank"
                rel="noopener noreferrer"
                className="text-secondary hover:underline"
              >
                GitHub Issues
              </a>
              .
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
