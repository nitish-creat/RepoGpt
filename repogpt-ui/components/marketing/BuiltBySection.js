import { Container, Eyebrow } from "@/components/brand";
import { FOUNDER_NOTE, LINKS, SHIPPED_TIMELINE } from "@/lib/marketingContent";

export default function BuiltBySection() {
  return (
    <section className="bg-[#F5F3EF] text-[#0A0A0A] py-16 sm:py-24 border-b border-[#E5E2DC]">
      <Container>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Founder note */}
          <div className="lg:col-span-5 space-y-5">
            <Eyebrow tone="default">{FOUNDER_NOTE.eyebrow}</Eyebrow>
            <h2 className="brand-type-32 text-[#0A0A0A]">
              {FOUNDER_NOTE.headline}
            </h2>

            <div className="space-y-4 brand-type-16 brand-text-secondary">
              {FOUNDER_NOTE.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {FOUNDER_NOTE.tags.map((tag) => (
                <span
                  key={tag}
                  className="font-brand-mono text-[12px] px-2.5 py-1 rounded-[6px] bg-white border border-[#E5E2DC] text-[#0A0A0A]"
                >
                  {tag}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2">
              <a
                href={LINKS.githubRepo}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-[44px] brand-type-16 font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-[4px]"
              >
                GitHub repository →
              </a>
              {LINKS.linkedin && (
                <a
                  href={LINKS.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center min-h-[44px] brand-type-16 font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-[4px]"
                >
                  LinkedIn →
                </a>
              )}
            </div>
          </div>

          {/* What shipped timeline (real git merge history) */}
          <div className="lg:col-span-7 bg-white border border-[#E5E2DC] rounded-[16px] p-6 sm:p-8 shadow-[0_2px_8px_rgba(10,10,10,0.06)]">
            <Eyebrow tone="default" className="mb-5">
              What shipped (from main merges)
            </Eyebrow>

            <ol className="space-y-4">
              {SHIPPED_TIMELINE.map((item) => (
                <li
                  key={`${item.date}-${item.title}`}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 pb-4 border-b border-[#F0EDE6] last:border-b-0 last:pb-0"
                >
                  <span className="sm:col-span-3 font-brand-mono tabular-nums brand-type-13 text-[#2563EB]">
                    {item.date}
                  </span>
                  <span className="sm:col-span-9 text-[15px] text-[#0A0A0A]">
                    {item.title}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Container>
    </section>
  );
}
