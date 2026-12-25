"use client";

import { useEffect, useRef, useState } from "react";
import Reveal from "./Reveal";
import { STATS } from "@/lib/marketingContent";

function StatItem({ stat }) {
  const [count, setCount] = useState(0);
  const [hasAnimated, setHasAnimated] = useState(false);
  const [completed, setCompleted] = useState(false);
  const itemRef = useRef(null);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const raf = requestAnimationFrame(() => {
        setHasAnimated(true);
        setCompleted(true);
      });
      return () => cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated) {
          setHasAnimated(true);

          const duration = 1200;
          const startTimestamp = performance.now();
          const target = stat.target;

          const step = (timestamp) => {
            const elapsed = timestamp - startTimestamp;
            const progress = Math.min(elapsed / duration, 1);
            const easeOut = 1 - Math.pow(1 - progress, 3);
            setCount(target * easeOut);

            if (progress < 1) {
              requestAnimationFrame(step);
            } else {
              setCompleted(true);
            }
          };

          requestAnimationFrame(step);
          if (itemRef.current) observer.unobserve(itemRef.current);
        }
      },
      { threshold: 0.3 }
    );

    const el = itemRef.current;
    if (el) observer.observe(el);

    return () => {
      if (el) observer.unobserve(el);
    };
  }, [hasAnimated, stat.target]);

  const displayValue = !hasAnimated || completed ? stat.display : `${count.toFixed(1)}${stat.suffix || "%"}`;

  return (
    <div
      ref={itemRef}
      className="marketing-glass-card rounded-2xl p-6 sm:p-8 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs uppercase font-mono tracking-wider text-[#cbc3d7]/70">
            {stat.label}
          </span>
          <div className="w-2 h-2 rounded-full bg-primary/50" />
        </div>
        <div className="text-4xl sm:text-5xl font-bold tracking-tight text-white mb-2">
          {displayValue}
        </div>
      </div>
      <p className="text-xs sm:text-sm text-[#cbc3d7]/80 leading-relaxed font-normal">
        {stat.description}
      </p>
    </div>
  );
}

export default function StatsRow() {
  return (
    <section className="relative py-12 sm:py-16">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6">
        <div className="text-center mb-6">
          <p className="text-xs font-mono uppercase tracking-widest text-[#958ea0]">
            Measured on our eval set (35 answerable + 8 unanswerable queries)
          </p>
        </div>
        <Reveal>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
            {STATS.map((stat, idx) => (
              <StatItem key={stat.label} stat={stat} index={idx} />
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
