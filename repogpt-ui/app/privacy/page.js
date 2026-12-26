import Link from "next/link";
import { BrandLogo, BrandShell, Container, Eyebrow } from "@/components/brand";
import { LINKS } from "@/lib/marketingContent";

export const metadata = {
  title: "Privacy Policy",
  description:
    "How RepoGPT handles notebooks, sources, citations, third-party LLM processing, and data deletion.",
};

export default function PrivacyPage() {
  return (
    <BrandShell>
      <div className="min-h-screen bg-[#07080A] text-[#F4F4F5] py-10 sm:py-16">
        <Container size="narrow">
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.10] pb-6 mb-10">
            <BrandLogo href="/" />
            <div className="flex items-center gap-5">
              <Link
                href="/terms"
                className="inline-flex items-center min-h-[44px] brand-type-13 text-[#A1A1AA] hover:text-white transition-colors rounded-[6px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
              >
                Terms of Service
              </Link>
              <Link
                href="/"
                className="inline-flex items-center min-h-[44px] brand-type-13 text-[#60A5FA] hover:text-white hover:underline rounded-[6px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
              >
                Back home
              </Link>
            </div>
          </div>

          <main className="space-y-8 max-w-[72ch]">
            <header className="space-y-2">
              <Eyebrow tone="accent">Legal</Eyebrow>
              <h1 className="brand-type-48 text-white">Privacy Policy</h1>
              <p className="font-brand-mono brand-type-13 text-[#71717A]">
                Last updated: December 25, 2026
              </p>
            </header>

            <section className="rounded-[12px] border border-[#F59E0B]/40 bg-[#0E1013] p-6 space-y-2">
              <h2 className="brand-type-20 font-semibold text-[#F59E0B]">
                Important Notice on Public / Free-Tier AI Processing
              </h2>
              <p className="brand-type-16 text-[#F4F4F5]">
                Do <strong>not</strong> upload confidential, proprietary,
                regulated, or secret data (such as private API keys, passwords,
                or internal company code). When configured with the Google
                Gemini free tier, prompts and retrieved excerpts sent to Gemini
                may be used by Google to improve its products according to
                Google&apos;s API terms.
              </p>
            </section>

            <section className="rounded-[12px] border border-white/[0.10] bg-[#0E1013] p-6 space-y-3">
              <h2 className="brand-type-20 font-semibold text-white">
                1. Information We Store
              </h2>
              <p className="brand-type-16 text-[#A1A1AA]">
                When you sign in via GitHub OAuth (powered by Supabase Auth), we
                receive your account identifier, display name, and email address
                so your workspace stays isolated. Inside PostgreSQL and pgvector,
                we store:
              </p>
              <ul className="list-disc pl-6 space-y-1.5 brand-type-16 text-[#A1A1AA]">
                <li>Notebooks you create (titles and descriptions)</li>
                <li>
                  Sources you add (public GitHub URLs and uploaded PDF, DOCX,
                  TXT, or Markdown files), plus extracted text chunks and
                  768-dim vectors
                </li>
                <li>
                  Chat messages, verified citations, saved Studio notes, and
                  generated artifacts (overview, questions, briefing, mind map,
                  architecture graph)
                </li>
                <li>
                  Per-account daily usage counters and ingestion job status
                  records
                </li>
              </ul>
            </section>

            <section className="rounded-[12px] border border-white/[0.10] bg-[#0E1013] p-6 space-y-3">
              <h2 className="brand-type-20 font-semibold text-white">
                2. Third-Party Services
              </h2>
              <ul className="list-disc pl-6 space-y-1.5 brand-type-16 text-[#A1A1AA]">
                <li>
                  <strong className="text-white">Supabase:</strong>{" "}
                  Authentication (GitHub OAuth JWTs) and PostgreSQL + pgvector
                  storage.
                </li>
                <li>
                  <strong className="text-white">
                    Google Gemini API (or configured LLM provider):
                  </strong>{" "}
                  Processes chat questions and artifact prompts using retrieved
                  context snippets.
                </li>
                <li>
                  <strong className="text-white">
                    Vercel &amp; Hugging Face Spaces:
                  </strong>{" "}
                  Host the web interface and FastAPI backend runtime.
                </li>
              </ul>
            </section>

            <section className="rounded-[12px] border border-white/[0.10] bg-[#0E1013] p-6 space-y-3">
              <h2 className="brand-type-20 font-semibold text-white">
                3. Deleting Your Data
              </h2>
              <p className="brand-type-16 text-[#A1A1AA]">
                You can delete individual sources or notebooks inside the
                workspace, or wipe all notebooks, sources, files, chunks, chats,
                notes, artifacts, jobs, and usage records in one click using{" "}
                <strong className="text-white">Delete my data</strong> from{" "}
                <Link href="/app" className="text-[#60A5FA] hover:underline">
                  /app
                </Link>
                .
              </p>
            </section>

            <section className="rounded-[12px] border border-white/[0.10] bg-[#0E1013] p-6 space-y-3">
              <h2 className="brand-type-20 font-semibold text-white">
                4. Contact
              </h2>
              <p className="brand-type-16 text-[#A1A1AA]">
                For privacy questions or removal requests, open an issue in{" "}
                <a
                  href={LINKS.githubIssues}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#60A5FA] hover:underline"
                >
                  GitHub Issues
                </a>
                .
              </p>
            </section>
          </main>
        </Container>
      </div>
    </BrandShell>
  );
}
