"use client";

import { useEffect, useRef } from "react";
import Lenis from "lenis";
import { getMotionCapabilities, registerGsap } from "@/lib/gsapSetup";

export default function SmoothScroll() {
  const progressRef = useRef(null);

  useEffect(() => {
    const { reduced } = getMotionCapabilities();
    const progressEl = progressRef.current;

    if (reduced) {
      if (progressEl) {
        progressEl.style.transform = "scaleX(0)";
      }
      return undefined;
    }

    const { gsap, ScrollTrigger } = registerGsap();
    const lenis = new Lenis({
      lerp: 0.1,
      smoothWheel: true,
      autoRaf: false,
    });

    const updateProgress = () => {
      if (!progressEl) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      progressEl.style.transform = `scaleX(${ratio})`;
    };

    const onLenisScroll = () => {
      ScrollTrigger.update();
      updateProgress();
    };

    lenis.on("scroll", onLenisScroll);

    const onTicker = (time) => {
      if (document.hidden) return;
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(onTicker);
    gsap.ticker.lagSmoothing(0);
    updateProgress();

    const onResize = () => {
      ScrollTrigger.refresh();
      updateProgress();
    };
    window.addEventListener("resize", onResize, { passive: true });

    // Expose safe helper for hash anchor scrolling without mutating globals carelessly
    const onAnchorClick = (e) => {
      const anchor = e.target?.closest?.('a[href^="#"]');
      if (!anchor) return;
      const hash = anchor.getAttribute("href");
      if (!hash || hash === "#") return;
      const target = document.querySelector(hash);
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target, { offset: -64, duration: 1.0 });
      window.history.replaceState(null, "", hash);
    };
    document.addEventListener("click", onAnchorClick);

    return () => {
      document.removeEventListener("click", onAnchorClick);
      window.removeEventListener("resize", onResize);
      lenis.off("scroll", onLenisScroll);
      gsap.ticker.remove(onTicker);
      lenis.destroy();
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-[70] h-[2px] bg-transparent pointer-events-none"
    >
      <div
        ref={progressRef}
        className="h-full w-full bg-[#3B82F6] origin-left transition-none will-change-transform"
        style={{ transform: "scaleX(0)" }}
      />
    </div>
  );
}
