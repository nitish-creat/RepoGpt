import Link from "next/link";
import { BrandLogo, BrandShell, Container, Eyebrow } from "@/components/brand";
import { LINKS } from "@/lib/marketingContent";

export const metadata = {
  title: "Terms of Service",
  description:
    "Terms and acceptable use guidelines for using the RepoGPT workspace.",
};

export default function TermsPage() {
  return (
    <BrandShell>
      <div className="min-h-screen bg-[#07080A] text-[#F4F4F5] py-10 sm:py-16">
        <Container size="narrow">
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.10] pb-6 mb-10">
            <BrandLogo href="/" />
            <div className="flex items-center gap-5">
              <Link
                href="/privacy"
                className="inline-flex items-center min-h-[44px] brand-type-13 text-[#A1A1AA] hover:text-white transition-colors rounded-[6px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
              >
                Privacy Policy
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
              <h1 className="brand-type-48 text-white">Terms of Service</h1>
              <p className="font-brand-mono brand-type-13 text-[#71717A]">
                Last updated: December 25, 2026
              </p>
            </header>

            <section className="rounded-[12px] border border-white/[0.10] bg-[#0E1013] p-6 space-y-3">
              <h2 className="brand-type-20 font-semibold text-white">
                1. Service Description
              </h2>
              <p className="brand-type-16 text-[#A1A1AA]">
                RepoGPT is an open-source codebase and document research
                workspace provided &ldquo;as is&rdquo; without warranties of
                uptime or fitness for a particular purpose. Free-tier hosting
                may sleep when idle and enforce daily query, upload, and
                concurrency limits.
              </p>
            </section>

            <section className="rounded-[12px] border border-white/[0.10] bg-[#0E1013] p-6 space-y-3">
              <h2 className="brand-type-20 font-semibold text-white">
                2. Acceptable Use &amp; Confidential Data
              </h2>
              <ul className="list-disc pl-6 space-y-1.5 brand-type-16 text-[#A1A1AA]">
                <li>
                  Only add public GitHub repositories or documents that you have
                  the right to analyze.
                </li>
                <li>
                  Do not upload secrets, API credentials, personal financial
                  data, or confidential proprietary materials (free-tier AI
                  inference calls go to third-party APIs such as Google Gemini).
                </li>
                <li>
                  Do not attempt to bypass rate limits, authentication checks,
                  or quota controls.
                </li>
              </ul>
            </section>

            <section className="rounded-[12px] border border-white/[0.10] bg-[#0E1013] p-6 space-y-3">
              <h2 className="brand-type-20 font-semibold text-white">
                3. AI Output Accuracy
              </h2>
              <p className="brand-type-16 text-[#A1A1AA]">
                Although RepoGPT verifies citations against indexed source
                chunks and files, AI-generated summaries, code explanations,
                mind maps, and architecture descriptions can still contain
                mistakes. Always verify important findings against the cited
                source lines.
              </p>
            </section>

            <section className="rounded-[12px] border border-white/[0.10] bg-[#0E1013] p-6 space-y-3">
              <h2 className="brand-type-20 font-semibold text-white">
                4. Contact
              </h2>
              <p className="brand-type-16 text-[#A1A1AA]">
                Questions or abuse reports can be submitted via{" "}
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
