"use client";

import Link from "next/link";
import { AlertCircle, Home, RotateCcw } from "lucide-react";

export default function Error({ error, reset }) {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center bg-[#07070D] text-[#dfe2f3] p-6">
      <div className="w-full max-w-[28rem] rounded-2xl border border-white/10 bg-[#121524]/85 backdrop-blur-xl p-8 text-center shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
        <div className="w-12 h-12 rounded-2xl bg-error/15 border border-error/30 flex items-center justify-center mx-auto mb-4 text-error">
          <AlertCircle size={24} aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">
          Something went wrong
        </h2>
        <p className="text-sm text-[#cbc3d7] mb-6 leading-relaxed">
          {error?.message || "An unexpected error occurred while rendering this view."}
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="btn-primary-gradient w-full sm:w-auto px-4 py-2.5 rounded-xl text-sm font-medium text-white inline-flex items-center justify-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            <RotateCcw size={15} aria-hidden="true" />
            <span>Try again</span>
          </button>
          <Link
            href="/"
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-white/15 text-sm font-medium text-[#cbc3d7] hover:text-white hover:bg-white/[0.06] inline-flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Home size={15} aria-hidden="true" />
            <span>Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
