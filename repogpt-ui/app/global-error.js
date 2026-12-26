"use client";

import "./globals.css";
import Link from "next/link";

export default function GlobalError({ error, reset }) {
  return (
    <html lang="en" className="dark">
      <body className="brand min-h-screen flex flex-col items-center justify-center bg-[#07080A] text-[#F4F4F5] p-6 antialiased">
        <div className="w-full max-w-[440px] rounded-[14px] border border-white/[0.10] bg-[#0E1013] p-8 text-center">
          <p className="font-brand-mono brand-type-13 uppercase tracking-[0.08em] text-[#F87171] mb-2">
            Application Error
          </p>
          <h1 className="brand-type-32 text-white mb-3">
            RepoGPT ran into an issue
          </h1>
          <p className="brand-type-16 text-[#A1A1AA] mb-7">
            {error?.message || "An unexpected error occurred."}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-[10px] bg-white text-[#07080A] text-[15px] font-medium hover:bg-[#F4F4F5] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              Try again
            </button>
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-[10px] border border-white/[0.14] text-[15px] font-medium text-[#F4F4F5] hover:bg-[#15181D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              Go home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
