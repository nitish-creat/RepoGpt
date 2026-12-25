"use client";

import { LOGO_MARQUEE } from "@/lib/marketingContent";

export default function LogoMarquee() {
  return (
    <section className="relative py-10 sm:py-14 border-y border-white/[0.06] bg-[#07070D]/40 overflow-hidden">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 mb-6 text-center">
        <p className="text-xs uppercase tracking-widest font-mono text-[#cbc3d7]/60">
          Powered by open-source parsing, vector retrieval &amp; AI tools
        </p>
      </div>

      {/* Marquee Wrapper with left and right gradient fades */}
      <div className="relative w-full overflow-hidden mask-linear-gradient">
        {/* Left fade */}
        <div
          className="pointer-events-none absolute left-0 top-0 bottom-0 w-20 sm:w-36 bg-gradient-to-r from-[#07070D] to-transparent z-10"
          aria-hidden="true"
        />
        {/* Right fade */}
        <div
          className="pointer-events-none absolute right-0 top-0 bottom-0 w-20 sm:w-36 bg-gradient-to-l from-[#07070D] to-transparent z-10"
          aria-hidden="true"
        />

        {/* Scrolling track */}
        <div className="animate-marquee flex items-center gap-10 sm:gap-16 py-2">
          {/* Double the items for seamless infinite scroll */}
          {[...LOGO_MARQUEE, ...LOGO_MARQUEE, ...LOGO_MARQUEE].map((name, idx) => (
            <div
              key={`${name}-${idx}`}
              className="flex items-center gap-2.5 text-[#cbc3d7]/70 hover:text-white transition-colors duration-200 select-none cursor-default group"
            >
              <div className="w-2 h-2 rounded-full bg-primary/40 group-hover:bg-[#5de6ff] transition-colors" />
              <span className="text-sm sm:text-base font-medium tracking-tight whitespace-nowrap font-mono">
                {name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

