"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Container, Eyebrow, TabularNumber } from "@/components/brand";
import { getMotionCapabilities, registerGsap } from "@/lib/gsapSetup";
import { STORY_SCENES } from "@/lib/marketingContent";

const WorkspaceMockup = dynamic(() => import("./WorkspaceMockup"), {
  ssr: true,
});

export default function PinnedStory() {
  const pinSectionRef = useRef(null);
  const [desktopPinned, setDesktopPinned] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const syncLayout = () => {
      const { reduced, mobileWidth } = getMotionCapabilities();
      setDesktopPinned(!reduced && !mobileWidth);
    };
    syncLayout();

    const mReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    mReduce.addEventListener?.("change", syncLayout);
    window.addEventListener("resize", syncLayout, { passive: true });
    return () => {
      mReduce.removeEventListener?.("change", syncLayout);
      window.removeEventListener("resize", syncLayout);
    };
  }, []);

  useEffect(() => {
    if (!desktopPinned || !pinSectionRef.current) return undefined;

    const { gsap, ScrollTrigger } = registerGsap();
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: pinSectionRef.current,
        start: "top top",
        end: "+=3000",
        pin: true,
        scrub: 0.45,
        onUpdate: (self) => {
          const next = Math.min(
            STORY_SCENES.length - 1,
            Math.floor(self.progress * STORY_SCENES.length)
          );
          setActiveIndex((prev) => (prev === next ? prev : next));
        },
      });
    }, pinSectionRef);

    return () => ctx.revert();
  }, [desktopPinned]);

  // Mobile or reduced-motion: statically stacked clean sequence
  if (!desktopPinned) {
    return (
      <section
        id="story"
        data-story-mode="stacked"
        className="bg-[#07080A] text-white py-16 sm:py-24 border-b border-white/[0.10]"
      >
        <Container>
          <div className="mb-12 space-y-2">
            <Eyebrow tone="accent">Walkthrough</Eyebrow>
            <h2 className="brand-type-48 text-white">
              From sources to{" "}
              <span className="brand-serif-italic font-normal text-[#60A5FA]">
                verified
              </span>{" "}
              lines.
            </h2>
          </div>

          <div className="space-y-12">
            {STORY_SCENES.map((scene, idx) => (
              <article
                key={scene.id}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-[14px] border border-white/[0.10] bg-[#0E1013] p-5 sm:p-7"
              >
                <div className="lg:col-span-5 space-y-4">
                  <p className="font-brand-mono brand-type-13 text-[#A1A1AA]">
                    {scene.step} / 05
                  </p>
                  <h3 className="brand-type-32 text-white">{scene.headline}</h3>
                  <p className="brand-type-16 text-[#A1A1AA] max-w-[44ch]">
                    {scene.benefit}
                  </p>
                  <div className="pt-2 border-t border-white/[0.10] space-y-1">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <TabularNumber
                        value={scene.statValue}
                        className="brand-type-32 font-semibold text-[#60A5FA]"
                      />
                      {scene.measuredLocally && (
                        <span className="font-brand-mono brand-type-13 text-[#71717A]">
                          measured locally
                        </span>
                      )}
                    </div>
                    <p className="brand-type-13 text-[#A1A1AA]">
                      {scene.statLabel}
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <WorkspaceMockup activeScene={idx} interactiveTilt={false} />
                </div>
              </article>
            ))}
          </div>
        </Container>
      </section>
    );
  }

  const current = STORY_SCENES[activeIndex] || STORY_SCENES[0];

  return (
    <section
      id="story"
      ref={pinSectionRef}
      data-story-mode="pinned"
      className="bg-[#07080A] text-white min-h-[100dvh] flex items-center border-b border-white/[0.10] py-16"
    >
      <Container>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left column: active counter, headline, benefit, real blue stat + full accessible step switcher */}
          <div className="lg:col-span-5 space-y-6">
            <div className="flex items-center justify-between gap-4">
              <span className="font-brand-mono brand-type-13 text-[#60A5FA]">
                {current.step} / 05
              </span>
              <span className="font-brand-mono text-[12px] text-[#71717A]">
                Scroll or select a step
              </span>
            </div>

            <div className="space-y-4">
              <h2 className="brand-type-48 text-white">{current.headline}</h2>
              <p className="brand-type-16 text-[#A1A1AA] max-w-[42ch]">
                {current.benefit}
              </p>
            </div>

            <div className="pt-4 border-t border-white/[0.10] space-y-1">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <TabularNumber
                  value={current.statValue}
                  className="brand-type-32 font-semibold text-[#60A5FA]"
                />
                {current.measuredLocally && (
                  <span className="font-brand-mono brand-type-13 text-[#71717A]">
                    measured locally
                  </span>
                )}
              </div>
              <p className="brand-type-13 text-[#A1A1AA]">{current.statLabel}</p>
            </div>

            {/* Interactive step selector — keeps every scene accessible via click/keyboard */}
            <div className="pt-2 flex flex-wrap gap-2" role="tablist" aria-label="Story scenes">
              {STORY_SCENES.map((scene, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveIndex(idx)}
                    data-cursor-label="Inspect"
                    className={`min-h-[44px] px-3 rounded-[8px] border font-brand-mono text-[12px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] ${
                      isSelected
                        ? "border-[#60A5FA] bg-[rgba(37,99,235,0.14)] text-[#60A5FA]"
                        : "border-white/[0.10] bg-[#0E1013] text-[#A1A1AA] hover:border-white/[0.18] hover:text-white"
                    }`}
                  >
                    {scene.step}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right column: real-looking 3-pane product mockup with reticle cursor + subtle <=4deg tilt */}
          <div className="lg:col-span-7">
            <WorkspaceMockup activeScene={activeIndex} interactiveTilt />
          </div>
        </div>

        {/* Keep all 5 scene summaries present in DOM for screen readers & keyboard audits */}
        <ul className="sr-only">
          {STORY_SCENES.map((scene) => (
            <li key={scene.id}>
              {scene.step}: {scene.headline} — {scene.benefit} ({scene.statValue}{" "}
              {scene.statLabel})
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
