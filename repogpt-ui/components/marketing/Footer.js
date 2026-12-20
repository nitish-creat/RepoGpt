"use client";

import Link from "next/link";

export default function Footer() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const isDev = process.env.NODE_ENV !== "production";

  return (
    <footer className="relative border-t border-white/[0.08] bg-[#07070D] pt-16 pb-12 overflow-hidden">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-12 pb-12 border-b border-white/[0.06]">
          {/* Brand info (5 cols) */}
          <div className="md:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/30 shadow-[0_0_12px_rgba(208,188,255,0.2)]">
                <svg
                  className="w-4 h-4 text-primary"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M16.5 9.4 7.55 4.24a1.78 1.78 0 0 0-2.5 1.55v12.42a1.78 1.78 0 0 0 2.5 1.55L16.5 14.6a1.78 1.78 0 0 0 0-3.2z" />
                </svg>
              </div>
              <span className="font-semibold text-lg tracking-tight text-white">
                RepoGPT
              </span>
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 font-bold">
                BETA
              </span>
            </Link>

            <p className="text-sm text-[#cbc3d7]/70 leading-relaxed max-w-[360px]">
              Deterministic AI co-pilot for large codebases. Grounded in AST syntax, interactive symbol graphs, and document intelligence.
            </p>

            <div className="flex items-center gap-3 pt-2">
              <a
                href="https://github.com/nitish-creat/RepoGPT"
                target="_blank"
                rel="noopener noreferrer"
                className="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center text-[#cbc3d7] hover:text-white hover:border-white/20 transition-colors"
                aria-label="GitHub"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                  />
                </svg>
              </a>
            </div>
          </div>

          {/* Links Column 1: Product (2 cols) */}
          <div className="md:col-span-2 space-y-3">
            <h4 className="text-xs font-mono uppercase tracking-wider text-white font-semibold">
              Product
            </h4>
            <ul className="space-y-2 text-sm text-[#cbc3d7]/70">
              <li>
                <a href="#features" className="hover:text-white transition-colors">
                  Features
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-white transition-colors">
                  How it Works
                </a>
              </li>
              <li>
                <Link href="/app" className="hover:text-white transition-colors">
                  Web App
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-white transition-colors">
                  Sign in
                </Link>
              </li>
            </ul>
          </div>

          {/* Links Column 2: Resources (2 cols) */}
          <div className="md:col-span-2 space-y-3">
            <h4 className="text-xs font-mono uppercase tracking-wider text-white font-semibold">
              Resources
            </h4>
            <ul className="space-y-2 text-sm text-[#cbc3d7]/70">
              <li>
                <a
                  href="https://github.com/nitish-creat/RepoGPT"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  GitHub Repo
                </a>
              </li>
              <li>
                <span className="text-[#cbc3d7]/40 cursor-not-allowed">AST Specs</span>
              </li>
              <li>
                <span className="text-[#cbc3d7]/40 cursor-not-allowed">API Docs</span>
              </li>
              <li>
                <span className="text-emerald-400/80 text-xs flex items-center gap-1.5 pt-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Systems Operational
                </span>
              </li>
            </ul>
          </div>

          {/* Links Column 3: Trust & Legal (3 cols) */}
          <div className="md:col-span-3 space-y-3">
            <h4 className="text-xs font-mono uppercase tracking-wider text-white font-semibold">
              Security & Legal
            </h4>
            <ul className="space-y-2 text-sm text-[#cbc3d7]/70">
              <li>
                <span className="text-[#cbc3d7]/80">Zero-Retention Policy</span>
              </li>
              <li>
                <span className="text-[#cbc3d7]/80">SOC-2 Type II Controls</span>
              </li>
              <li>
                <span className="text-[#cbc3d7]/80">MIT / Apache 2.0 Open Core</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom copyright row */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-[#cbc3d7]/60">
          <div className="flex items-center gap-3">
            <span>© 2026 RepoGPT Inc. All rights reserved.</span>
            {isDev && (
              <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[10px]">
                SAMPLE DATA (DEV)
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={scrollToTop}
            className="flex items-center gap-1.5 hover:text-white transition-colors group cursor-pointer"
          >
            <span>Back to top</span>
            <svg
              className="w-3.5 h-3.5 transform group-hover:-translate-y-0.5 transition-transform"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <polyline points="18 15 12 9 6 15" />
            </svg>
          </button>
        </div>
      </div>
    </footer>
  );
}

