"use client";

import { AlertCircle, Home, RotateCcw } from "lucide-react";
import { BrandShell, Button, Eyebrow } from "@/components/brand";

export default function Error({ error, reset }) {
  return (
    <BrandShell>
      <main className="min-h-screen flex flex-col items-center justify-center bg-[#07080A] text-[#F4F4F5] p-6">
        <div className="w-full max-w-[440px] rounded-[14px] border border-white/[0.10] bg-[#0E1013] p-8 text-center">
          <div className="w-12 h-12 rounded-[10px] bg-[#15181D] border border-[#F87171]/40 flex items-center justify-center mx-auto mb-4 text-[#F87171]">
            <AlertCircle size={22} aria-hidden="true" />
          </div>
          <Eyebrow tone="muted" className="mb-2">
            Unexpected error
          </Eyebrow>
          <h1 className="brand-type-20 font-semibold text-white mb-2">
            Something went wrong
          </h1>
          <p className="brand-type-13 text-[#A1A1AA] mb-7">
            {error?.message ||
              "An unexpected error occurred while rendering this view."}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button
              type="button"
              variant="primary"
              surface="dark"
              onClick={() => reset()}
              icon={<RotateCcw size={15} aria-hidden="true" />}
              fullWidth
            >
              Try again
            </Button>
            <Button
              variant="ghost"
              surface="dark"
              href="/"
              icon={<Home size={15} aria-hidden="true" />}
              fullWidth
            >
              Home
            </Button>
          </div>
        </div>
      </main>
    </BrandShell>
  );
}
