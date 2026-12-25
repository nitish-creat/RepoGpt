"use client";

import "./globals.css";
import Link from "next/link";

export default function GlobalError({ error, reset }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen flex flex-col items-center justify-center bg-[#07070D] text-[#dfe2f3] p-6 antialiased">
        <div className="w-full max-w-[28rem] rounded-2xl border border-white/10 bg-[#121524]/90 p-8 text-center shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
          <p className="text-xs font-mono uppercase tracking-wider text-error mb-2">
            Application Error
          </p>
          <h1 className="text-2xl font-bold text-white mb-3">
            RepoGPT ran into an issue
          </h1>
          <p className="text-sm text-[#cbc3d7] mb-6 leading-relaxed">
            {error?.message || "An unexpected error occurred."}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white text-[#07070D] text-sm font-semibold hover:bg-white/90 transition-colors cursor-pointer"
            >
              Try again
            </button>
            <Link
              href="/"
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-white/15 text-sm font-medium text-[#cbc3d7] hover:text-white transition-colors"
            >
              Go home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
