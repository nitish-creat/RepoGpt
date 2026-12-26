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
      className="bg-[#F5F3EF] text-[#0A0A0A] py-16 sm:py-24 border-b border-[#E5E2DC]"
    >
      <Container size="narrow">
        {/* Straight privacy notice */}
        <div className="mb-16 rounded-[16px] border border-[#FCD34D] bg-[#FFFBEB] p-6 sm:p-7 space-y-2.5">
          <Eyebrow tone="default">Privacy note</Eyebrow>
          <h2 className="brand-type-20 font-semibold text-[#0A0A0A]">
            {PRIVACY_NOTICE.headline}
          </h2>
          <p className="brand-type-16 text-[#404040]">{PRIVACY_NOTICE.body}</p>
          <div className="flex flex-wrap gap-5 pt-1">
            <Link
              href="/privacy"
              className="inline-flex items-center min-h-[44px] brand-type-13 font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-[4px]"
            >
              Read Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="inline-flex items-center min-h-[44px] brand-type-13 font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-[4px]"
            >
              Read Terms
            </Link>
          </div>
        </div>

        {/* Short FAQ accordion */}
        <div className="mb-8 space-y-2">
          <Eyebrow tone="default">FAQ</Eyebrow>
          <h2 className="brand-type-32 text-[#0A0A0A]">Common questions</h2>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div
                key={item.id}
                className="bg-white border border-[#E5E2DC] rounded-[10px] overflow-hidden"
              >
                <button
                  type="button"
                  id={`faq-btn-${item.id}`}
                  aria-expanded={isOpen}
                  aria-controls={`faq-panel-${item.id}`}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="w-full min-h-[52px] px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  <span className="text-[16px] font-medium text-[#0A0A0A]">
                    {item.question}
                  </span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={`shrink-0 text-[#6B6B6B] transition-transform duration-150 ${
                      isOpen ? "rotate-180 text-[#0A0A0A]" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div
                    id={`faq-panel-${item.id}`}
                    role="region"
                    aria-labelledby={`faq-btn-${item.id}`}
                    className="px-5 pb-5 pt-2 border-t border-[#F0EDE6] brand-type-16 brand-text-secondary"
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
