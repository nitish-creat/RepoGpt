"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  MessageSquare,
  FileText,
  MoreVertical,
  Trash2,
  BookOpen,
} from "lucide-react";
import { getRepoHistory, deleteRepoHistory } from "@/lib/chatHistory";
import { deleteRepo } from "@/lib/api";
import UserMenu from "@/components/UserMenu";

const NAV_ITEMS = [
  { href: "/app", label: "Notebooks", icon: BookOpen },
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

export default function Sidebar({ activeHref, currentRepoId }) {
  // Hydration-safe: initialise empty, populate from localStorage in a
  // client-only useEffect — never read browser storage during render
  // (§5 point 3 in the handoff doc).
  const [repoHistory, setRepoHistory] = useState([]);
  const router = useRouter();

  // Which item's kebab menu is open (repo_id or null).
  const [menuOpen, setMenuOpen] = useState(null);
  // Position for the portaled dropdown menu { top, right }.
  const [menuPos, setMenuPos] = useState(null);
  // Which item is in "confirm delete?" state (repo_id or null).
  const [confirmId, setConfirmId] = useState(null);
  // Ref for the dropdown so we can detect outside clicks.
  const dropdownRef = useRef(null);
  // Timer ref for auto-resetting the confirm state.
  const confirmTimerRef = useRef(null);

  useEffect(() => {
    setRepoHistory(getRepoHistory());
  }, []);

  // Re-sync when the sidebar remounts or when the active page changes
  // (e.g. user navigates back from processing → chat → sidebar is
  // already mounted but activeHref changed).
  useEffect(() => {
    setRepoHistory(getRepoHistory());
  }, [activeHref]);

  // Close dropdown on outside click.
  useEffect(() => {
    if (!menuOpen) return;
    function handleClickOutside(e) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target) &&
        !e.target.closest('[data-kebab="true"]')
      ) {
        setMenuOpen(null);
        setConfirmId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  // Clean up confirm timer on unmount.
  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const handleDeleteClick = useCallback(
    (repoId) => {
      if (confirmId === repoId) {
        // Second click — actually delete.
        if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);

        // Delete backend data (ChromaDB collection + cloned files) so
        // re-ingesting the same repo later starts completely fresh.
        // Fire-and-forget — don't block the UI on this network call.
        deleteRepo(repoId).catch(() => {
          // Backend might be down or the repo was already cleaned up;
          // either way the localStorage cleanup below still proceeds.
        });

        const updatedHistory = deleteRepoHistory(repoId);
        setRepoHistory(updatedHistory);
        setMenuOpen(null);
        setConfirmId(null);

        // If we just deleted the chat the user is currently viewing,
        // redirect to the next most recent chat, or to the landing
        // page if nothing remains.
        if (repoId === currentRepoId) {
          if (updatedHistory.length > 0) {
            router.replace(
              `/chat?repo_id=${encodeURIComponent(updatedHistory[0].repo_id)}`
            );
          } else {
            router.replace("/legacy?new=true");
          }
        }
      } else {
        // First click — enter confirm state.
        setConfirmId(repoId);
        // Auto-reset after 3 seconds if the user doesn't confirm.
        if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = setTimeout(() => {
          setConfirmId(null);
        }, 3000);
      }
    },
    [confirmId, currentRepoId, router]
  );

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

      {/* CTA — navigates to "/legacy?new=true" (force legacy landing page) */}
      <div className="p-sm">
        <button
          onClick={() => router.push("/legacy?new=true")}
          className="w-full py-2 px-sm rounded-lg bg-gradient-to-r from-primary-container to-inverse-primary text-white font-mono text-xs tracking-wide flex items-center justify-center gap-xs hover:brightness-110 transition-all shadow-[0_0_15px_rgba(160,120,255,0.2)]"
        >
          <Plus size={16} />
          New Branch
        </button>
      </div>

      {/* Previous Chats */}
      {repoHistory.length > 0 && (
        <div className="px-xs pb-sm border-b border-white/5">
          <span className="px-sm font-mono text-[10px] text-on-surface-variant/60 uppercase tracking-widest">
            Previous Chats
          </span>
          <ul className="mt-1 space-y-0.5 max-h-[180px] overflow-y-auto">
            {repoHistory.map((entry) => (
              <li
                key={entry.repo_id}
                className="group relative"
              >
                <Link
                  href={`/chat?repo_id=${encodeURIComponent(entry.repo_id)}`}
                  className="flex items-center gap-sm px-sm py-1.5 rounded-lg text-sm text-on-surface-variant hover:bg-surface-container-high transition-colors"
                  title={entry.repo_url || entry.label || entry.repo_id}
                >
                  {entry.type === "document" ? (
                    <FileText size={14} className="flex-shrink-0 text-secondary/70" />
                  ) : (
                    <MessageSquare size={14} className="flex-shrink-0 text-secondary/70" />
                  )}
                  <span className="truncate flex-1 min-w-0">{entry.label}</span>
                </Link>

                {/* Kebab button — hidden by default, visible on hover */}
                <button
                  data-kebab="true"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (menuOpen === entry.repo_id) {
                      setMenuOpen(null);
                      setConfirmId(null);
                    } else {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setMenuPos({
                        top: rect.bottom + 4,
                        right: window.innerWidth - rect.right,
                      });
                      setMenuOpen(entry.repo_id);
                      setConfirmId(null);
                    }
                  }}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-on-surface-variant/40 hover:text-on-surface-variant hover:bg-surface-container-high transition-all opacity-0 group-hover:opacity-100"
                  title="More options"
                >
                  <MoreVertical size={14} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Portaled Delete Dropdown */}
      {menuOpen && menuPos && typeof document !== "undefined" && createPortal(
        <div
          ref={dropdownRef}
          style={{ position: "fixed", top: `${menuPos.top}px`, right: `${menuPos.right}px` }}
          className="z-[9999] min-w-[140px] rounded-lg border border-white/10 bg-surface-container-high/95 backdrop-blur-xl shadow-[0_4px_20px_rgba(0,0,0,0.4)] py-1"
        >
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleDeleteClick(menuOpen);
            }}
            className={`w-full flex items-center gap-sm px-sm py-1.5 text-xs font-mono transition-colors ${
              confirmId === menuOpen
                ? "text-error bg-error/10"
                : "text-error/70 hover:text-error hover:bg-error/5"
            }`}
          >
            <Trash2 size={13} />
            {confirmId === menuOpen ? "Confirm delete?" : "Delete"}
          </button>
        </div>,
        document.body
      )}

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
        <UserMenu variant="sidebar" />
      </div>
    </nav>
  );
}

