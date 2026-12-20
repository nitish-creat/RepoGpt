"use client";

import GlassButton from "./GlassButton";
import Reveal from "./Reveal";
import { HERO_CONTENT } from "@/lib/marketingContent";

export default function Hero() {
  const handleScrollToDemo = () => {
    const el = document.getElementById("chat-mockup");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  return (
    <section className="relative pt-32 pb-16 sm:pt-40 sm:pb-24 overflow-hidden">
      {/* Ambient background glow orbs */}
      <div
        className="animate-orb-1 pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[600px] sm:w-[800px] h-[400px] bg-gradient-to-b from-[#7c5cff]/20 via-[#5de6ff]/10 to-transparent blur-[120px] rounded-full -z-10"
        aria-hidden="true"
      />
      <div
        className="animate-orb-2 pointer-events-none absolute top-40 right-10 w-[350px] h-[350px] bg-[#5de6ff]/10 blur-[100px] rounded-full -z-10"
        aria-hidden="true"
      />

      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 flex flex-col items-center text-center">
        {/* Announcement Badge */}
        <Reveal delay={100}>
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.1] backdrop-blur-md mb-6 hover:border-primary/40 transition-colors shadow-[0_0_15px_rgba(208,188,255,0.08)]">
            <span className="text-xs sm:text-sm font-medium text-[#dfe2f3]">
              {HERO_CONTENT.badge}
            </span>
            <svg
              className="w-3.5 h-3.5 text-primary"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </div>
        </Reveal>

        {/* Main H1 Headline */}
        <Reveal delay={200}>
          <h1 className="text-4xl sm:text-6xl md:text-7xl font-bold tracking-tight text-white max-w-[900px] leading-[1.08]">
            {HERO_CONTENT.headlinePrefix}
            <span className="bg-gradient-to-r from-[#d0bcff] via-[#5de6ff] to-[#ffffff] bg-clip-text text-transparent">
              {HERO_CONTENT.headlineGradient}
            </span>
          </h1>
        </Reveal>

        {/* Subtitle */}
        <Reveal delay={300}>
          <p className="mt-6 text-base sm:text-lg md:text-xl text-[#cbc3d7] max-w-[700px] leading-relaxed font-normal">
            {HERO_CONTENT.subtitle}
          </p>
        </Reveal>

        {/* CTAs */}
        <Reveal delay={400} className="w-full">
          <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row items-center justify-center gap-4 w-full">
            <GlassButton
              href="/app"
              variant="primary"
              size="lg"
              className="w-full sm:w-auto"
              icon={
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              }
            >
              Start for free
            </GlassButton>

            <GlassButton
              onClick={handleScrollToDemo}
              variant="secondary"
              size="lg"
              className="w-full sm:w-auto"
              icon={
                <svg
                  className="w-4 h-4 text-[#5de6ff]"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
              }
              iconPosition="left"
            >
              Watch interactive demo
            </GlassButton>
          </div>
        </Reveal>

        {/* Guarantees */}
        <Reveal delay={500}>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[#cbc3d7]/70">
            {HERO_CONTENT.guarantees.map((item) => (
              <div key={item} className="flex items-center gap-2">
                <svg
                  className="w-4 h-4 text-[#5de6ff]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

