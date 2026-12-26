import { Button, Container, Stat } from "@/components/brand";
import { HERO_COPY } from "@/lib/marketingContent";
import HeroVisual from "./HeroVisual";

export default function Hero() {
  return (
    <section className="bg-[#0A0A0A] text-white border-b border-[#262626] pt-12 pb-16 sm:pt-20 sm:pb-24 overflow-hidden">
      <Container>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left column: clear rank order */}
          <div className="lg:col-span-7 space-y-6">
            <h1 className="brand-type-72 text-white max-w-[16ch]">
              {HERO_COPY.headlineBefore}
              <span className="brand-serif-italic font-normal text-[#60A5FA]">
                {HERO_COPY.headlineAccent}
              </span>
              {HERO_COPY.headlineAfter}
            </h1>

            <p className="brand-type-20 text-[#D4D4D8] max-w-[54ch]">
              {HERO_COPY.subline}
            </p>

            <p className="brand-type-13 text-[#A1A1AA] max-w-[60ch]">
              {HERO_COPY.audience}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <Button variant="primary" surface="dark" href="/app">
                {HERO_COPY.primaryCta}
              </Button>
              <Button variant="text-link" surface="dark" href="#chapters">
                {HERO_COPY.secondaryLink}
              </Button>
            </div>

            <div className="pt-6 border-t border-[#262626] grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-[540px]">
              {HERO_COPY.stats.map((s) => (
                <Stat
                  key={s.label}
                  surface="dark"
                  value={s.value}
                  label={s.label}
                  caption={s.caption}
                />
              ))}
            </div>
          </div>

          {/* Right column: notebook-bot mascot + 1 glow + 3 dimmer floating sample cards */}
          <div className="lg:col-span-5">
            <HeroVisual />
          </div>
        </div>
      </Container>
    </section>
  );
}
