"use client";

import { useEffect, useRef } from "react";
import { Button, Container, Eyebrow, TabularNumber } from "@/components/brand";
import { getMotionCapabilities, registerGsap } from "@/lib/gsapSetup";
import { HERO_COPY } from "@/lib/marketingContent";
import HeroCodeField from "./HeroCodeField";
import HeroInspectPanel from "./HeroInspectPanel";
import MagneticCta from "./MagneticCta";

export default function Hero() {
  const sectionRef = useRef(null);
  const headlineLine1Ref = useRef(null);
  const headlineLine2Ref = useRef(null);
  const subRef = useRef(null);
  const actionsRef = useRef(null);

  useEffect(() => {
    const { reduced } = getMotionCapabilities();
    if (reduced) return undefined;

    const { gsap } = registerGsap();
    const ctx = gsap.context(() => {
      const targets = [
        headlineLine1Ref.current,
        headlineLine2Ref.current,
        subRef.current,
        actionsRef.current,
      ].filter(Boolean);

      gsap.from(targets, {
        y: 26,
        opacity: 0,
        duration: 0.72,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  const primaryStat = HERO_COPY.stats[0];
  const secondaryStat = HERO_COPY.stats[1];

  return (
    <section
      ref={sectionRef}
      className="relative min-h-[100dvh] bg-[#07080A] text-white border-b border-white/[0.10] flex items-center pt-24 pb-16 overflow-hidden"
    >
      {/* Dim source-code background spotlight masked cleanly behind foreground zones */}
      <HeroCodeField interactiveTargetRef={sectionRef} />

      <Container className="relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5.3fr)_minmax(0,6.1fr)] gap-10 lg:gap-8 items-center">
          {/* LEFT column (unchanged copy, size, animation, hierarchy #1) */}
          <div className="space-y-6">
            <Eyebrow tone="accent">{HERO_COPY.eyebrow}</Eyebrow>

            <h1
              aria-label={`${HERO_COPY.headlineBefore}${HERO_COPY.headlineAccent}${HERO_COPY.headlineAfter}`}
              className="brand-type-72 text-white max-w-[16ch]"
            >
              <span className="block overflow-hidden" aria-hidden="true">
                <span ref={headlineLine1Ref} className="block">
                  {HERO_COPY.headlineBefore.trim()}
                </span>
              </span>
              <span className="block overflow-hidden" aria-hidden="true">
                <span ref={headlineLine2Ref} className="block">
                  <span className="brand-serif-italic font-normal text-[#60A5FA]">
                    {HERO_COPY.headlineAccent}
                  </span>
                  {HERO_COPY.headlineAfter}
                </span>
              </span>
            </h1>

            <div ref={subRef} className="space-y-3 max-w-[54ch]">
              <p className="brand-type-20 text-[#F4F4F5]">{HERO_COPY.subline}</p>
              <p className="brand-type-13 text-[#A1A1AA]">{HERO_COPY.audience}</p>
            </div>

            <div
              ref={actionsRef}
              className="pt-2 flex flex-wrap items-center gap-4"
            >
              <MagneticCta>
                <Button
                  variant="primary"
                  surface="dark"
                  href="/app"
                  cursorLabel="Open"
                  className="w-full sm:w-auto"
                >
                  {HERO_COPY.primaryCta}
                </Button>
              </MagneticCta>
              <Button
                variant="text-link"
                surface="dark"
                href="#story"
                cursorLabel="Inspect"
              >
                {HERO_COPY.secondaryLink}
              </Button>
            </div>
          </div>

          {/* RIGHT column (~56.9% on desktop): Live inspect product window + crisp stat row below */}
          <div className="min-w-0 space-y-6 lg:pt-2">
            <HeroInspectPanel scrollExitRef={sectionRef} />

            {/* Clean two-column stats moved completely out of the code field */}
            <div
              data-testid="hero-eval-stats"
              className="pt-5 border-t border-white/[0.10] grid grid-cols-1 sm:grid-cols-2 gap-6"
            >
              <div className="space-y-1">
                <TabularNumber
                  value={primaryStat.value}
                  className="brand-type-32 font-semibold text-[#60A5FA] block"
                />
                <p className="brand-type-13 font-medium text-[#F4F4F5]">
                  {primaryStat.label}
                </p>
                <p className="font-brand-mono text-[12px] text-[#A1A1AA]">
                  measured on our eval set
                </p>
              </div>

              <div className="space-y-1">
                <TabularNumber
                  value={secondaryStat.value}
                  className="brand-type-32 font-semibold text-white block"
                />
                <p className="brand-type-13 font-medium text-[#F4F4F5]">
                  {secondaryStat.label}
                </p>
                <p className="font-brand-mono text-[12px] text-[#A1A1AA]">
                  measured on our eval set
                </p>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
