"use client";

import Reveal from "./Reveal";
import { TESTIMONIALS } from "@/lib/marketingContent";

export default function Testimonials() {
  return (
    <section className="relative py-20 sm:py-28 overflow-hidden bg-[#07070D]/40 border-y border-white/[0.04]">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6">
        {/* Header */}
        <div className="text-center max-w-[700px] mx-auto mb-16 sm:mb-20">
          <Reveal>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-mono uppercase tracking-wider text-primary mb-4">
              <span>✦ Community Feedback</span>
            </div>
          </Reveal>
          <Reveal delay={100}>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
              Trusted by systems builders.
            </h2>
          </Reveal>
          <Reveal delay={200}>
            <p className="mt-4 text-base sm:text-lg text-[#cbc3d7]">
              Engineers, researchers, and architects rely on RepoGPT to eliminate mental friction when reading large codebases.
            </p>
          </Reveal>
        </div>

        {/* 3 Testimonials Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          {TESTIMONIALS.map((t, idx) => (
            <Reveal key={t.id} delay={idx * 150} className="h-full">
              <div className="marketing-glass-card rounded-2xl p-7 flex flex-col justify-between h-full">
                <div>
                  {/* Star Rating */}
                  <div className="flex items-center gap-1 mb-5" aria-label={`${t.rating} out of 5 stars`}>
                    {[...Array(t.rating)].map((_, i) => (
                      <svg
                        key={i}
                        className="w-4 h-4 text-amber-400 fill-amber-400"
                        viewBox="0 0 20 20"
                        aria-hidden="true"
                      >
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                    ))}
                  </div>

                  {/* Quote */}
                  <blockquote className="text-sm sm:text-base text-[#dfe2f3] leading-relaxed font-normal mb-6">
                    &ldquo;{t.quote}&rdquo;
                  </blockquote>
                </div>

                {/* Author row */}
                <div className="pt-4 border-t border-white/[0.06] flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-full bg-gradient-to-br ${t.avatarBg} flex items-center justify-center text-xs font-bold text-white font-mono shadow-md shrink-0`}
                  >
                    {t.avatarInitials}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {t.author}
                    </div>
                    <div className="text-xs text-[#cbc3d7]/70 truncate">
                      {t.role} • <span className="text-[#5de6ff]">{t.company}</span>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

