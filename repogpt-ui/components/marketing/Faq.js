"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Container, Eyebrow } from "@/components/brand";
import { FAQ_ITEMS, PRIVACY_NOTICE } from "@/lib/marketingContent";

export default function Faq() {
  const [openId, setOpenId] = useState(FAQ_ITEMS[0]?.id || null);

  return (
    <section
      id="faq"
      className="bg-[#0E1013] text-white py-20 sm:py-28 border-b border-white/[0.10]"
    >
      <Container size="narrow">
        {/* Straight privacy notice */}
        <div className="mb-16 rounded-[12px] border border-[#F59E0B]/40 bg-[#15181D] p-6 sm:p-7 space-y-3">
          <Eyebrow tone="default" className="text-[#F59E0B]">
            Privacy note
          </Eyebrow>
          <h2 className="brand-type-20 font-semibold text-white">
            {PRIVACY_NOTICE.headline}
          </h2>
          <p className="brand-type-16 text-[#A1A1AA]">{PRIVACY_NOTICE.body}</p>
          <div className="flex flex-wrap gap-5 pt-1">
            <Link
              href="/privacy"
              data-cursor-label="Open"
              className="inline-flex items-center min-h-[44px] brand-type-13 font-medium text-[#60A5FA] hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] rounded-[4px]"
            >
              Read Privacy Policy
            </Link>
            <Link
              href="/terms"
              data-cursor-label="Open"
              className="inline-flex items-center min-h-[44px] brand-type-13 font-medium text-[#60A5FA] hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] rounded-[4px]"
            >
              Read Terms
            </Link>
          </div>
        </div>

        {/* Short FAQ accordion */}
        <div className="mb-8 space-y-2">
          <Eyebrow tone="accent">FAQ</Eyebrow>
          <h2 className="brand-type-32 text-white">Common questions</h2>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div
                key={item.id}
                className="bg-[#07080A] border border-white/[0.10] rounded-[10px] overflow-hidden"
              >
                <button
                  type="button"
                  id={`faq-btn-${item.id}`}
                  aria-expanded={isOpen}
                  aria-controls={`faq-panel-${item.id}`}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  data-cursor-label="Inspect"
                  className="w-full min-h-[52px] px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-[#15181D]/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
                >
                  <span className="text-[16px] font-medium text-white">
                    {item.question}
                  </span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={`shrink-0 text-[#A1A1AA] transition-transform duration-150 ${
                      isOpen ? "rotate-180 text-[#60A5FA]" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div
                    id={`faq-panel-${item.id}`}
                    role="region"
                    aria-labelledby={`faq-btn-${item.id}`}
                    className="px-5 pb-5 pt-3 border-t border-white/[0.08] brand-type-16 text-[#A1A1AA]"
                  >
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
