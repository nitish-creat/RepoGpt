"use client";

import Link from "next/link";
import {
  Boxes,
  Plus,
  FolderOpen,
  Search,
  GitBranch,
  Puzzle,
  Settings,
  History,
  HelpCircle,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/explorer", label: "Explorer", icon: FolderOpen },
  { href: "/chat", label: "Search", icon: Search },
  { href: "/pr-review", label: "Source Control", icon: GitBranch },
  { href: "/architecture", label: "Extensions", icon: Puzzle },
  { href: "#", label: "Settings", icon: Settings },
];

const FOOTER_ITEMS = [
  { href: "#", label: "Activity", icon: History },
  { href: "#", label: "Help", icon: HelpCircle },
];

export default function Sidebar({ activeHref }) {
  return (
    <nav className="w-[240px] h-screen fixed left-0 top-0 bg-surface-container-low/80 backdrop-blur-xl border-r border-white/10 flex flex-col z-50">
      {/* Header */}
      <div className="p-md flex items-center gap-xs border-b border-white/5">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-[0_0_15px_rgba(208,188,255,0.3)]">
          <Boxes size={18} className="text-surface-container-lowest" />
        </div>
        <div>
          <h1 className="font-bold text-primary leading-none text-lg tracking-tight">
            RepoGPT
          </h1>
          <p className="font-mono text-[10px] text-on-surface-variant tracking-wide">
            v1.0.4-beta
          </p>
        </div>
      </div>

      {/* CTA */}
      <div className="p-sm">
        <button className="w-full py-2 px-sm rounded-lg bg-gradient-to-r from-primary-container to-inverse-primary text-white font-mono text-xs tracking-wide flex items-center justify-center gap-xs hover:brightness-110 transition-all shadow-[0_0_15px_rgba(160,120,255,0.2)]">
          <Plus size={16} />
          New Branch
        </button>
      </div>

      {/* Main Nav */}
      <ul className="flex-1 px-xs py-sm space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = href === activeHref;
          return (
            <li key={label}>
              <Link
                href={href}
                className={`flex items-center gap-sm px-sm py-2 rounded-lg transition-colors text-sm ${
                  active
                    ? "text-secondary border-l-2 border-secondary bg-secondary-container/10"
                    : "text-on-surface-variant hover:bg-surface-container-high"
                }`}
              >
                <Icon size={18} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Footer */}
      <div className="p-sm border-t border-white/5 space-y-1">
        {FOOTER_ITEMS.map(({ href, label, icon: Icon }) => (
          <Link
            key={label}
            href={href}
            className="flex items-center gap-sm px-sm py-2 rounded-lg text-on-surface-variant hover:bg-surface-container-high transition-colors text-sm"
          >
            <Icon size={18} />
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
