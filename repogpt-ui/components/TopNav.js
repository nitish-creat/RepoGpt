"use client";

import { Search, Bell, Settings } from "lucide-react";

const LINKS = ["Repositories", "Insights", "Security"];

export default function TopNav({
  active = "Repositories",
  searchPlaceholder = "Search RepoGPT...",
  extraContent = null,
}) {
  return (
    <header className="fixed top-0 right-0 left-[240px] z-40 flex justify-between items-center px-md h-16 bg-surface/50 backdrop-blur-md border-b border-white/5 shadow-sm">
      <nav className="flex gap-md h-full">
        {LINKS.map((link) => (
          <a
            key={link}
            href="#"
            className={`h-full flex items-center font-mono text-xs tracking-wide transition-all ${
              link === active
                ? "text-primary border-b-2 border-primary"
                : "text-on-surface-variant hover:text-secondary"
            }`}
          >
            {link}
          </a>
        ))}
      </nav>
      <div className="flex items-center gap-md">
        {extraContent}
        <div className="relative hidden lg:block">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
          />
          <input
            type="text"
            placeholder={searchPlaceholder}
            className="bg-surface-container-high border border-white/10 rounded-full py-1.5 pl-9 pr-4 font-mono text-xs text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-secondary w-64 transition-all focus:w-72"
          />
        </div>
        <div className="flex items-center gap-xs border-l border-white/10 pl-md">
          <button className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-secondary hover:bg-surface-container-high transition-all">
            <Bell size={18} />
          </button>
          <button className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-secondary hover:bg-surface-container-high transition-all">
            <Settings size={18} />
          </button>
        </div>
        <div className="w-8 h-8 rounded-full border border-white/20 bg-gradient-to-br from-primary to-secondary cursor-pointer hover:border-primary transition-colors" />
      </div>
    </header>
  );
}
