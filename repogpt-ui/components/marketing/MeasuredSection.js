"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { Container, Eyebrow, TabularNumber } from "@/components/brand";
import { getMotionCapabilities, registerGsap } from "@/lib/gsapSetup";
import {
  EVAL_TABLE_ROWS,
  LINKS,
  MEASURED_HIGHLIGHTS,
} from "@/lib/marketingContent";

function formatCount(val, decimals) {
  return Number(val).toFixed(decimals);
}

export default function MeasuredSection() {
  const sectionRef = useRef(null);
  const [focusedId, setFocusedId] = useState(MEASURED_HIGHLIGHTS[0].id);
  const [showAll, setShowAll] = useState(false);
  const [counts, setCounts] = useState(() =>
    MEASURED_HIGHLIGHTS.map((m) => m.target)
  );

  useEffect(() => {
    const { reduced } = getMotionCapabilities();
    if (reduced || !sectionRef.current) return undefined;

    const { gsap, ScrollTrigger } = registerGsap();
    let trigger = null;

    const ctx = gsap.context(() => {
      const state = { t: 0 };
      trigger = ScrollTrigger.create({
        trigger: sectionRef.current,
        start: "top 78%",
        once: true,
        onEnter: () => {
          setCounts(MEASURED_HIGHLIGHTS.map(() => 0));
          gsap.to(state, {
            t: 1,
            duration: 1.0,
            ease: "power3.out",
            onUpdate: () => {
              setCounts(
                MEASURED_HIGHLIGHTS.map((m) => m.target * state.t)
              );
            },
            onComplete: () => {
              setCounts(MEASURED_HIGHLIGHTS.map((m) => m.target));
            },
          });
        },
      });
    }, sectionRef);

    return () => {
      trigger?.kill();
      ctx.revert();
    };
  }, []);

  return (
    <section
      id="measured"
      ref={sectionRef}
      className="bg-[#0E1013] text-white py-20 sm:py-28 border-b border-white/[0.10]"
    >
      <Container>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end mb-14">
          <div className="lg:col-span-7 space-y-3">
            <Eyebrow tone="accent">Evaluation</Eyebrow>
            <h2 className="brand-type-48 text-white">
              Measured, not{" "}
              <span className="brand-serif-italic font-normal text-[#60A5FA]">
                claimed
              </span>
              .
            </h2>
          </div>

          <p className="lg:col-span-5 brand-type-16 text-[#A1A1AA]">
            Every number comes from the committed evaluation dataset or local
            timing runs — including the weaker scores.
          </p>
        </div>

        {/* Asymmetric 4-metric layout: blue highlight strictly on the focused card */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {MEASURED_HIGHLIGHTS.map((item, idx) => {
            const active = item.id === focusedId;
            const colSpan =
              idx === 0 || idx === 3 ? "md:col-span-7" : "md:col-span-5";
            const displayedValue = `${formatCount(counts[idx], item.decimals)}${
              item.suffix
            }`;

            return (
              <div
                key={item.id}
                onMouseEnter={() => setFocusedId(item.id)}
                onFocus={() => setFocusedId(item.id)}
                tabIndex={0}
                data-cursor-label="Inspect"
                className={`${colSpan} rounded-[12px] border p-6 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] ${
                  active
                    ? "bg-[#15181D] border-[#60A5FA]/70"
                    : "bg-[#07080A] border-white/[0.10] hover:border-white/[0.18]"
                }`}
              >
                <div className="flex items-start justify-between gap-4 mb-4">
                  <TabularNumber
                    value={displayedValue}
                    className={`brand-type-48 font-semibold ${
                      active ? "text-[#60A5FA]" : "text-white"
                    }`}
                  />
                  <span className="font-brand-mono text-[11px] px-2 py-0.5 rounded-[4px] border border-white/[0.10] bg-[#15181D] text-[#A1A1AA] shrink-0">
                    {item.tag}
                  </span>
                </div>

                <h3 className="brand-type-20 font-medium text-white mb-1.5">
                  {item.label}
                </h3>
                <p className="brand-type-13 text-[#A1A1AA] max-w-[48ch]">
                  {item.meaning}
                </p>
              </div>
            );
          })}
        </div>

        {/* Disclosure: unfold full honest metrics table + link to docs/EVAL.md */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            id="eval-table-toggle"
            aria-expanded={showAll}
            aria-controls="eval-full-table"
            onClick={() => setShowAll((v) => !v)}
            data-cursor-label="Inspect"
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-[10px] border border-white/[0.14] bg-[#07080A] text-[14px] font-medium text-[#F4F4F5] hover:border-white/[0.24] hover:bg-[#15181D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
          >
            <span>{showAll ? "Hide every number" : "Show every number"}</span>
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={`transition-transform duration-200 ${
                showAll ? "rotate-180" : ""
              }`}
            />
          </button>

          <a
            href={LINKS.evalReport}
            target="_blank"
            rel="noopener noreferrer"
            data-cursor-label="Open"
            className="inline-flex items-center gap-1.5 min-h-[44px] brand-type-13 font-brand-mono text-[#60A5FA] hover:text-white hover:underline rounded-[6px] px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
          >
            <span>docs/EVAL.md</span>
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>

        {showAll && (
          <div
            id="eval-full-table"
            role="region"
            aria-labelledby="eval-table-toggle"
            className="mt-6 rounded-[12px] border border-white/[0.10] bg-[#07080A] overflow-x-auto"
          >
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-white/[0.10] bg-[#15181D]">
                  <th className="py-3.5 px-5 font-brand-mono brand-type-13 font-medium text-[#A1A1AA]">
                    Metric
                  </th>
                  <th className="py-3.5 px-5 font-brand-mono brand-type-13 font-medium text-[#A1A1AA]">
                    Measured
                  </th>
                  <th className="py-3.5 px-5 font-brand-mono brand-type-13 font-medium text-[#A1A1AA]">
                    Scope
                  </th>
                  <th className="py-3.5 px-5 font-brand-mono brand-type-13 font-medium text-[#A1A1AA]">
                    What it tests
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08]">
                {EVAL_TABLE_ROWS.map((row) => (
                  <tr key={row.metric} className="hover:bg-[#15181D]/60">
                    <td className="py-3.5 px-5 text-[14px] font-medium text-white">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span>{row.metric}</span>
                        <span className="font-brand-mono text-[11px] px-1.5 py-0.5 rounded-[4px] border border-white/[0.10] text-[#71717A]">
                          {row.tag}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-5">
                      <TabularNumber
                        value={row.value}
                        className="text-[15px] font-semibold text-[#60A5FA]"
                      />
                    </td>
                    <td className="py-3.5 px-5 font-brand-mono brand-type-13 text-[#A1A1AA]">
                      {row.scope}
                    </td>
                    <td className="py-3.5 px-5 brand-type-13 text-[#A1A1AA]">
                      {row.meaning}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Container>
    </section>
  );
}
