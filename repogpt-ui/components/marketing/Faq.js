"use client";

import { useState } from "react";
import Reveal from "./Reveal";
import { FAQ_ITEMS } from "@/lib/marketingContent";

export default function Faq() {
  // Store open state as a Set or single id; default open first FAQ
  const [openId, setOpenId] = useState(FAQ_ITEMS[0]?.id || null);

  const toggleItem = (id) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <section id="faq" className="relative py-20 sm:py-28 overflow-hidden">
      <div className="max-w-[880px] mx-auto px-4 sm:px-6">
        {/* Header */}
        <div className="text-center mb-16">
          <Reveal>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs font-mono uppercase tracking-wider text-[#cbc3d7] mb-4">
              <span>✦ Common Inquiries</span>
            </div>
          </Reveal>
          <Reveal delay={100}>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
              Frequently asked questions.
            </h2>
          </Reveal>
          <Reveal delay={200}>
            <p className="mt-4 text-base sm:text-lg text-[#cbc3d7]">
              Everything you need to know about RepoGPT indexing, privacy guarantees, and model safety.
            </p>
          </Reveal>
        </div>

        {/* Accordion list */}
        <div className="space-y-4">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openId === item.id;
            return (
              <Reveal key={item.id} delay={idx * 80}>
                <div className="marketing-glass-card rounded-2xl border border-white/[0.08] overflow-hidden transition-all duration-200">
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className="w-full px-6 py-5 flex items-center justify-between text-left gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    aria-expanded={isOpen}
                    aria-controls={`faq-answer-${item.id}`}
                    id={`faq-btn-${item.id}`}
                  >
                    <span className="text-base sm:text-lg font-semibold text-white tracking-tight">
                      {item.question}
                    </span>
                    <div
                      className={`w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180 bg-primary/20 text-primary border-primary/30" : "text-[#cbc3d7]"
                      }`}
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </div>
                  </button>

                  {isOpen && (
                    <div
                      id={`faq-answer-${item.id}`}
                      role="region"
                      aria-labelledby={`faq-btn-${item.id}`}
                      className="px-6 pb-6 pt-1 text-sm sm:text-base text-[#cbc3d7]/90 leading-relaxed border-t border-white/[0.04]"
                    >
                      {item.answer}
                    </div>
                  )}
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

