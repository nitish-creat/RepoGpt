"use client";

import Reveal from "./Reveal";
import { HOW_IT_WORKS_STEPS } from "@/lib/marketingContent";

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="relative py-20 sm:py-28 overflow-hidden bg-[#07070D]/40 border-y border-white/[0.04]">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6">
        {/* Section Header */}
        <div className="text-center max-w-[700px] mx-auto mb-16 sm:mb-20">
          <Reveal>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#5de6ff]/10 border border-[#5de6ff]/20 text-xs font-mono uppercase tracking-wider text-[#5de6ff] mb-4">
              <span>✦ Workflow Pipeline</span>
            </div>
          </Reveal>
          <Reveal delay={100}>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
              From URL to grounded answers in seconds.
            </h2>
          </Reveal>
          <Reveal delay={200}>
            <p className="mt-4 text-base sm:text-lg text-[#cbc3d7]">
              Three simple steps to unlock complete semantic transparency across any codebase.
            </p>
          </Reveal>
        </div>

        {/* 3 Step Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
          {HOW_IT_WORKS_STEPS.map((step, idx) => (
            <Reveal key={step.step} delay={idx * 150} className="h-full">
              <div className="marketing-glass-card rounded-2xl p-7 flex flex-col justify-between h-full relative">
                <div>
                  {/* Step Number Badge */}
                  <div className="flex items-center justify-between mb-6">
                    <span className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/[0.1] flex items-center justify-center font-mono text-base font-bold text-white shadow-inner">
                      0{step.step}
                    </span>
                    <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-white/[0.03] border border-white/[0.06] text-[#cbc3d7]/70">
                      Step {step.step} of 3
                    </span>
                  </div>

                  {/* Title */}
                  <h3 className="text-xl font-semibold text-white tracking-tight mb-3">
                    {step.title}
                  </h3>

                  {/* Description */}
                  <p className="text-sm text-[#cbc3d7]/80 leading-relaxed font-normal mb-6">
                    {step.description}
                  </p>
                </div>

                {/* Step Visual Preview Card */}
                <div className="rounded-xl bg-[#0e0e14] border border-white/[0.08] p-4 text-xs font-mono">
                  {step.step === 1 && (
                    <div className="space-y-2">
                      <div className="text-[10px] uppercase text-[#cbc3d7]/60 tracking-wider">Repository Source</div>
                      <div className="px-3 py-2 rounded-lg bg-[#171b28] border border-white/10 text-white flex items-center gap-2 truncate">
                        <svg className="w-3.5 h-3.5 text-[#5de6ff] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
                        </svg>
                        <span className="text-xs truncate">{step.badge}</span>
                      </div>
                    </div>
                  )}

                  {step.step === 2 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[10px] text-[#cbc3d7]/60">
                        <span>Semantic Indexing</span>
                        <span className="text-primary">100%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-primary to-[#5de6ff] rounded-full w-full animate-pulse" />
                      </div>
                      <div className="text-[11px] text-emerald-400 flex items-center gap-1.5 pt-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span>AST symbols generated</span>
                      </div>
                    </div>
                  )}

                  {step.step === 3 && (
                    <div className="space-y-2">
                      <div className="text-[10px] uppercase text-[#cbc3d7]/60 tracking-wider">Provenance Guarantee</div>
                      <div className="flex items-center gap-2 text-xs text-white">
                        <div className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                          ✓
                        </div>
                        <span className="text-xs">{step.badge}</span>
                      </div>
                      <div className="text-[10px] text-[#cbc3d7]/60 pt-1">
                        Clickable line coordinates in responses
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

