"use client";

import Reveal from "./Reveal";
import { HIGHLIGHTS } from "@/lib/marketingContent";

export default function Testimonials() {
  return (
    <section className="relative py-20 sm:py-28 overflow-hidden bg-[#07070D]/40 border-y border-white/[0.04]">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6">
        {/* Header */}
        <div className="text-center max-w-[720px] mx-auto mb-16 sm:mb-20">
          <Reveal>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-mono uppercase tracking-wider text-primary mb-4">
              <span>✦ Architecture &amp; Benchmark Highlights</span>
            </div>
          </Reveal>
          <Reveal delay={100}>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
              Grounded answers, measured openly.
            </h2>
          </Reveal>
          <Reveal delay={200}>
            <p className="mt-4 text-base sm:text-lg text-[#cbc3d7]">
              Designed from the ground up for verifiable citations, deterministic diagrams, and transparent free-tier safeguards.
            </p>
          </Reveal>
        </div>

        {/* 3 Highlight Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          {HIGHLIGHTS.map((item, idx) => (
            <Reveal key={item.id} delay={idx * 150} className="h-full">
              <div className="marketing-glass-card rounded-2xl p-7 flex flex-col justify-between h-full">
                <div>
                  <span
                    className={`inline-flex items-center text-[11px] font-mono px-2.5 py-1 rounded-full border mb-5 ${item.accentClass}`}
                  >
                    {item.eyebrow}
                  </span>

                  <h3 className="text-lg sm:text-xl font-semibold text-white tracking-tight mb-3">
                    {item.metric}
                  </h3>

                  <p className="text-sm sm:text-base text-[#dfe2f3]/90 leading-relaxed font-normal mb-6">
                    {item.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs font-mono text-[#cbc3d7]/75">
                  <span>{item.footerLabel}</span>
                  <span className="text-[#5de6ff]">Verified spec</span>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
