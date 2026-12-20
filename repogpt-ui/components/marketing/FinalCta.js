"use client";

import GlassButton from "./GlassButton";
import Reveal from "./Reveal";

export default function FinalCta() {
  return (
    <section className="relative py-20 sm:py-32 overflow-hidden">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6">
        <Reveal>
          <div className="relative rounded-3xl p-8 sm:p-14 lg:p-16 overflow-hidden border border-white/[0.12] bg-gradient-to-b from-[#13131d] to-[#0e0e14] shadow-[0_30px_70px_rgba(0,0,0,0.8),0_0_80px_rgba(124,92,255,0.2)] text-center">
            {/* Ambient inner glow circles */}
            <div
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-gradient-to-b from-[#a078ff]/30 to-transparent blur-[90px] rounded-full"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-24 right-10 w-[400px] h-[250px] bg-[#5de6ff]/20 blur-[90px] rounded-full"
              aria-hidden="true"
            />

            <div className="relative z-10 max-w-[760px] mx-auto">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-xs font-mono uppercase tracking-wider text-white mb-6">
                <span>✦ Instant Onboarding</span>
              </div>

              <h2 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white leading-tight mb-6">
                Ready to talk to your codebase?
              </h2>

              <p className="text-base sm:text-lg text-[#cbc3d7] leading-relaxed mb-10 max-w-[620px] mx-auto font-normal">
                Paste any GitHub repository or drag an architectural PDF spec to experience deterministic, AST-verified answers in under a minute.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <GlassButton
                  href="/app"
                  variant="primary"
                  size="lg"
                  className="w-full sm:w-auto"
                  icon={
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  }
                >
                  Start indexing for free
                </GlassButton>
              </div>

              {/* Trust Badges */}
              <div className="mt-10 pt-8 border-t border-white/[0.08] flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-mono text-[#cbc3d7]/60">
                <span className="flex items-center gap-1.5">
                  <span className="text-emerald-400">✓</span> No credit card required
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="text-emerald-400">✓</span> Public repo sync in 30s
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="text-emerald-400">✓</span> Zero telemetry retention
                </span>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

