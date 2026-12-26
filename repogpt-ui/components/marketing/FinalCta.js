import { Button, Container, Eyebrow } from "@/components/brand";
import { LINKS } from "@/lib/marketingContent";

export default function FinalCta() {
  return (
    <section className="bg-[#F5F3EF] text-[#0A0A0A] py-16 sm:py-24">
      <Container size="narrow">
        <div className="bg-white border border-[#E5E2DC] rounded-[16px] p-8 sm:p-12 shadow-[0_2px_8px_rgba(10,10,10,0.06)] flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="space-y-3 max-w-[52ch]">
            <Eyebrow tone="default">Open Workspace</Eyebrow>
            <h2 className="brand-type-32 text-[#0A0A0A]">
              Try RepoGPT on a public repo or spec.
            </h2>
            <p className="brand-type-16 brand-text-secondary">
              Sign in with GitHub, paste a repository URL or drop a document, and verify every answer against its exact line or page.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <Button variant="primary" href="/app">
              Get started
            </Button>
            <a
              href={LINKS.githubRepo}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center min-h-[44px] px-3 brand-type-13 font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              Source on GitHub
            </a>
          </div>
        </div>
      </Container>
    </section>
  );
}
