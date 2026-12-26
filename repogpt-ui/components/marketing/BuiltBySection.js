"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Container, Eyebrow } from "@/components/brand";
import { getMotionCapabilities, registerGsap } from "@/lib/gsapSetup";
import { FOUNDER_NOTE, LINKS, SHIPPED_TIMELINE } from "@/lib/marketingContent";

export default function BuiltBySection() {
  const sectionRef = useRef(null);
  const trackRef = useRef(null);
  const [desktopHorizontal, setDesktopHorizontal] = useState(false);

  useEffect(() => {
    const sync = () => {
      const { reduced, mobileWidth } = getMotionCapabilities();
      setDesktopHorizontal(!reduced && !mobileWidth);
    };
    sync();

    const mReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    mReduce.addEventListener?.("change", sync);
    window.addEventListener("resize", sync, { passive: true });
    return () => {
      mReduce.removeEventListener?.("change", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  useEffect(() => {
    if (!desktopHorizontal || !sectionRef.current || !trackRef.current) {
      return undefined;
    }

    const { gsap } = registerGsap();
    const ctx = gsap.context(() => {
      const track = trackRef.current;
      const overflowWidth = Math.max(0, track.scrollWidth - track.parentElement.clientWidth);
      if (overflowWidth <= 12) return;

      gsap.to(track, {
        x: -overflowWidth,
        ease: "none",
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 65%",
          end: "bottom 25%",
          scrub: 0.6,
        },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [desktopHorizontal]);

  return (
    <section
      ref={sectionRef}
      className="bg-[#07080A] text-white py-20 sm:py-28 border-b border-white/[0.10] overflow-hidden"
    >
      <Container>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-4">
            <Eyebrow tone="accent">{FOUNDER_NOTE.eyebrow}</Eyebrow>
            <h2 className="brand-type-32 text-white">{FOUNDER_NOTE.headline}</h2>
            <div className="flex flex-wrap gap-2">
              {FOUNDER_NOTE.tags.map((tag) => (
                <span
                  key={tag}
                  className="font-brand-mono text-[12px] px-2.5 py-1 rounded-[6px] border border-white/[0.10] bg-[#0E1013] text-[#A1A1AA]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {FOUNDER_NOTE.paragraphs.map((p) => (
              <p key={p} className="brand-type-16 text-[#F4F4F5] max-w-[60ch]">
                {p}
              </p>
            ))}

            <div className="pt-2 flex flex-wrap items-center gap-5">
              <a
                href={LINKS.githubRepo}
                target="_blank"
                rel="noopener noreferrer"
                data-cursor-label="Open"
                className="inline-flex items-center gap-1.5 min-h-[44px] text-[14px] font-medium text-[#60A5FA] hover:text-white hover:underline rounded-[6px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
              >
                <span>View source on GitHub</span>
                <ExternalLink size={14} aria-hidden="true" />
              </a>

              {LINKS.linkedin && (
                <a
                  href={LINKS.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[44px] text-[14px] font-medium text-[#A1A1AA] hover:text-white hover:underline rounded-[6px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
                >
                  <span>LinkedIn</span>
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Real git merge commit log ("What shipped") */}
        <div className="mt-14 pt-10 border-t border-white/[0.10]">
          <div className="flex items-center justify-between gap-4 mb-6">
            <Eyebrow>What shipped</Eyebrow>
            <span className="font-brand-mono text-[12px] text-[#71717A]">
              From merged branches on origin/main
            </span>
          </div>

          <div className="overflow-hidden">
            <ol
              ref={trackRef}
              className={
                desktopHorizontal
                  ? "flex gap-4 will-change-transform"
                  : "grid grid-cols-1 md:grid-cols-2 gap-4"
              }
            >
              {SHIPPED_TIMELINE.map((item) => (
                <li
                  key={`${item.date}-${item.title}`}
                  className={
                    desktopHorizontal
                      ? "w-[310px] shrink-0 rounded-[10px] border border-white/[0.10] bg-[#0E1013] p-4 space-y-2"
                      : "rounded-[10px] border border-white/[0.10] bg-[#0E1013] p-4 space-y-2"
                  }
                >
                  <span className="font-brand-mono text-[12px] text-[#60A5FA] block">
                    {item.date}
                  </span>
                  <p className="text-[14px] text-[#F4F4F5] leading-snug">
                    {item.title}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Container>
    </section>
  );
}
