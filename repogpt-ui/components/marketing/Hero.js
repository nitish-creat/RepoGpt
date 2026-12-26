"use client";

import { useEffect, useRef } from "react";
import { Button, Container, Eyebrow, TabularNumber } from "@/components/brand";
import { getMotionCapabilities, registerGsap } from "@/lib/gsapSetup";
import { HERO_COPY } from "@/lib/marketingContent";
import HeroCodeField from "./HeroCodeField";
import MagneticCta from "./MagneticCta";

export default function Hero() {
  const sectionRef = useRef(null);
  const headlineLine1Ref = useRef(null);
  const headlineLine2Ref = useRef(null);
  const subRef = useRef(null);
  const actionsRef = useRef(null);
  const marginaliaRef = useRef(null);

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
        marginaliaRef.current,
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

  return (
    <section
      ref={sectionRef}
      className="relative min-h-[100dvh] bg-[#07080A] text-white border-b border-white/[0.10] flex items-center pt-24 pb-16 overflow-hidden"
    >
      {/* Dim real-source code field + cursor CSS spotlight */}
      <HeroCodeField interactiveTargetRef={sectionRef} />

      <Container className="relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-end">
          {/* Foreground copy hierarchy: Headline #1 -> Sentence -> Solid white CTA */}
          <div className="lg:col-span-8 space-y-6">
            <Eyebrow tone="accent">{HERO_COPY.eyebrow}</Eyebrow>

            <h1
              aria-label={`${HERO_COPY.headlineBefore}${HERO_COPY.headlineAccent}${HERO_COPY.headlineAfter}`}
              className="brand-type-72 text-white max-w-[14ch]"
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

            <div ref={subRef} className="space-y-3 max-w-[56ch]">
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

          {/* Right edge mono marginalia (not cards) */}
          <aside
            ref={marginaliaRef}
            aria-label="Evaluation benchmarks"
            className="lg:col-span-4 lg:pb-2 flex flex-col sm:flex-row lg:flex-col gap-6 lg:items-end lg:text-right border-l border-white/[0.12] pl-5 lg:border-l-0 lg:border-r lg:pr-5 lg:pl-0"
          >
            {HERO_COPY.stats.map((s) => (
              <div key={s.label} className="space-y-0.5">
                <TabularNumber
                  value={s.value}
                  className="brand-type-32 font-semibold text-[#60A5FA] block"
                />
                <p className="font-brand-mono brand-type-13 text-[#F4F4F5]">
                  {s.label}
                </p>
              </div>
            ))}
            <p className="font-brand-mono text-[12px] text-[#71717A]">
              measured on our eval set
            </p>
          </aside>
        </div>
      </Container>
    </section>
  );
}
