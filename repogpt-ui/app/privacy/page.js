import Link from "next/link";

export const metadata = {
  title: "Privacy Policy",
  description:
    "How RepoGPT handles notebooks, sources, citations, third-party LLM processing, and data deletion.",
};

export default function PrivacyPage() {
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
            href="/terms"
            className="text-sm text-[#cbc3d7] hover:text-white transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Terms of Service
          </Link>
        </div>

        <main className="space-y-8">
          <header className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Privacy Policy
            </h1>
            <p className="text-sm font-mono text-[#958ea0]">
              Last updated: December 25, 2026
            </p>
          </header>

          <section className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-5 text-sm text-[#dfe2f3] leading-relaxed space-y-2">
            <h2 className="font-semibold text-amber-200">
              Important Notice on Public / Free-Tier AI Processing
            </h2>
            <p>
              Do <strong>not</strong> upload confidential, proprietary, regulated,
              or secret data (such as private API keys, passwords, or internal
              company code). When configured with the Google Gemini free tier,
              prompts and retrieved excerpts sent to Gemini may be used by Google
              to improve its products according to Google&apos;s API terms.
            </p>
          </section>

          <section className="space-y-3 text-sm sm:text-base text-[#cbc3d7] leading-relaxed">
            <h2 className="text-lg font-semibold text-white">
              1. Information We Store
            </h2>
            <p>
              When you sign in via GitHub OAuth (powered by Supabase Auth), we
              receive your user identifier, display name, and email address so
              your workspace is isolated to your account. Inside PostgreSQL and
              pgvector, we store:
            </p>
            <ul className="list-disc pl-6 space-y-1.5">
              <li>Notebooks you create (titles and descriptions)</li>
              <li>
                Sources you add (public GitHub URLs and uploaded PDF, DOCX, TXT,
                or Markdown files), plus extracted text chunks and 768-dim vectors
              </li>
              <li>
                Chat messages, verified citations, saved Studio notes, and
                generated artifacts (overview, questions, briefing, mind map,
                architecture graph)
              </li>
              <li>
                Per-user daily usage counters and ingestion job status records
              </li>
            </ul>
          </section>

          <section className="space-y-3 text-sm sm:text-base text-[#cbc3d7] leading-relaxed">
            <h2 className="text-lg font-semibold text-white">
              2. Third-Party Services
            </h2>
            <ul className="list-disc pl-6 space-y-1.5">
              <li>
                <strong>Supabase:</strong> Authentication (GitHub OAuth JWTs) and
                PostgreSQL + pgvector storage.
              </li>
              <li>
                <strong>Google Gemini API (or configured LLM provider):</strong>{" "}
                Processes chat questions and artifact prompts using retrieved
                context snippets.
              </li>
              <li>
                <strong>Vercel &amp; Hugging Face Spaces:</strong> Host the web
                interface and FastAPI backend runtime.
              </li>
            </ul>
          </section>

          <section className="space-y-3 text-sm sm:text-base text-[#cbc3d7] leading-relaxed">
            <h2 className="text-lg font-semibold text-white">
              3. Deleting Your Data
            </h2>
            <p>
              You can delete individual sources or notebooks at any time inside
              the workspace, or delete all of your stored notebooks, sources,
              files, chunks, chats, notes, artifacts, jobs, and usage records in
              one step using <strong>Delete my data</strong> from your account
              menu in{" "}
              <Link href="/app" className="text-secondary hover:underline">
                /app
              </Link>
              .
            </p>
          </section>

          <section className="space-y-3 text-sm sm:text-base text-[#cbc3d7] leading-relaxed">
            <h2 className="text-lg font-semibold text-white">4. Contact</h2>
            <p>
              For privacy questions or removal requests, open an issue in our{" "}
              <a
                href="https://github.com/nitish-creat/RepoGpt/issues"
                target="_blank"
                rel="noopener noreferrer"
                className="text-secondary hover:underline"
              >
                GitHub repository issues
              </a>
              .
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
