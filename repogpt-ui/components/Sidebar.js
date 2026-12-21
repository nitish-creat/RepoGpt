"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Boxes,
  FileCode2,
  MoreVertical,
  Plus,
  Trash2,
} from "lucide-react";
import UserMenu from "@/components/UserMenu";
import { deleteNotebook, listNotebooks } from "@/lib/api";

export default function Sidebar({
  activeHref = "/app",
  currentNotebookId = null,
  onNewNotebook = null,
  onNotebookDeleted = null,
  refreshKey = 0,
}) {
  const [notebooks, setNotebooks] = useState([]);
  const [menuOpen, setMenuOpen] = useState(null);
  const [menuPos, setMenuPos] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const dropdownRef = useRef(null);
  const confirmTimerRef = useRef(null);
  const router = useRouter();

  const fetchList = useCallback(async () => {
    try {
      const data = await listNotebooks();
      setNotebooks(Array.isArray(data) ? data : []);
    } catch {
      // Main view handles and displays API fetch errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchList();
    });
    return () => {
      active = false;
    };
  }, [fetchList, activeHref, refreshKey]);

  useEffect(() => {
    if (!menuOpen) return undefined;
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

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const handleDeleteClick = useCallback(
    async (notebookId) => {
      if (confirmId === notebookId) {
        if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
        try {
          await deleteNotebook(notebookId);
          setNotebooks((prev) => prev.filter((nb) => nb.id !== notebookId));
          onNotebookDeleted?.(notebookId);
          if (notebookId === currentNotebookId) {
            router.replace("/app");
          }
        } catch {
          // Leave list intact if delete failed
        } finally {
          setMenuOpen(null);
          setConfirmId(null);
        }
      } else {
        setConfirmId(notebookId);
        if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = setTimeout(() => {
          setConfirmId(null);
        }, 3000);
      }
    },
    [confirmId, currentNotebookId, onNotebookDeleted, router]
  );

  return (
    <aside
      aria-label="Notebook navigation"
      className="hidden lg:flex w-[240px] h-screen fixed left-0 top-0 bg-surface-container-low/80 backdrop-blur-xl border-r border-white/10 flex-col z-40"
    >
      {/* Header */}
      <div className="p-md flex items-center gap-xs border-b border-white/5">
        <Link
          href="/"
          className="flex items-center gap-xs hover:opacity-90 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-[0_0_15px_rgba(208,188,255,0.3)]">
            <Boxes size={18} className="text-surface-container-lowest" aria-hidden="true" />
          </div>
          <div>
            <span className="block font-bold text-primary leading-none text-lg tracking-tight">
              RepoGPT
            </span>
            <span className="block font-mono text-[10px] text-on-surface-variant tracking-wide mt-0.5">
              Workspace
            </span>
          </div>
        </Link>
      </div>

      {/* New notebook CTA */}
      <div className="p-sm">
        <button
          type="button"
          onClick={() => {
            if (onNewNotebook) {
              onNewNotebook();
            } else {
              router.push("/app?create=1");
            }
          }}
          className="w-full py-2 px-sm rounded-lg bg-gradient-to-r from-primary-container to-inverse-primary text-white text-sm font-medium flex items-center justify-center gap-xs hover:brightness-110 transition-all shadow-[0_0_15px_rgba(160,120,255,0.2)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
        >
          <Plus size={16} aria-hidden="true" />
          <span>New notebook</span>
        </button>
      </div>

      {/* Main Nav */}
      <div className="px-xs pb-sm border-b border-white/5">
        <Link
          href="/app"
          className={`flex items-center gap-sm px-sm py-2 rounded-lg transition-colors text-sm ${
            activeHref === "/app"
              ? "text-secondary border-l-2 border-secondary bg-secondary-container/10"
              : "text-on-surface-variant hover:bg-surface-container-high"
          }`}
        >
          <BookOpen size={17} aria-hidden="true" />
          <span>All Notebooks</span>
        </Link>
      </div>

      {/* Notebooks from API (recent first) */}
      <div className="flex-1 px-xs py-sm overflow-y-auto">
        <span className="px-sm font-mono text-xs text-on-surface-variant/70 uppercase tracking-wider">
          Recent Notebooks
        </span>
        {notebooks.length === 0 ? (
          <p className="px-sm py-3 text-sm text-on-surface-variant/60">
            No notebooks yet.
          </p>
        ) : (
          <ul className="mt-2 space-y-1">
            {notebooks.map((nb) => {
              const isCurrent = nb.id === currentNotebookId;
              return (
                <li key={nb.id} className="group relative">
                  <Link
                    href={`/app/notebooks/${encodeURIComponent(nb.id)}`}
                    className={`flex items-center gap-sm px-sm py-2 pr-8 rounded-lg text-sm transition-colors ${
                      isCurrent
                        ? "bg-surface-container-high text-white"
                        : "text-on-surface-variant hover:bg-surface-container-high"
                    }`}
                    title={nb.title}
                  >
                    <FileCode2
                      size={15}
                      className="flex-shrink-0 text-secondary/75"
                      aria-hidden="true"
                    />
                    <span className="truncate flex-1 min-w-0">{nb.title}</span>
                  </Link>

                  <button
                    type="button"
                    data-kebab="true"
                    aria-label={`Options for ${nb.title}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (menuOpen === nb.id) {
                        setMenuOpen(null);
                        setConfirmId(null);
                      } else {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setMenuPos({
                          top: rect.bottom + 4,
                          right: window.innerWidth - rect.right,
                        });
                        setMenuOpen(nb.id);
                        setConfirmId(null);
                      }
                    }}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-on-surface-variant/50 hover:text-on-surface-variant hover:bg-surface-container-high transition-all opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                  >
                    <MoreVertical size={14} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Portaled Delete Dropdown */}
      {menuOpen &&
        menuPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: "fixed",
              top: `${menuPos.top}px`,
              right: `${menuPos.right}px`,
            }}
            className="z-[9999] min-w-[148px] rounded-lg border border-white/10 bg-surface-container-high/95 backdrop-blur-xl shadow-[0_4px_20px_rgba(0,0,0,0.45)] py-1"
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleDeleteClick(menuOpen);
              }}
              className={`w-full flex items-center gap-sm px-sm py-2 text-sm transition-colors cursor-pointer ${
                confirmId === menuOpen
                  ? "text-error bg-error/15 font-medium"
                  : "text-error/80 hover:text-error hover:bg-error/10"
              }`}
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>{confirmId === menuOpen ? "Confirm delete?" : "Delete"}</span>
            </button>
          </div>,
          document.body
        )}

      {/* Footer user menu */}
      <div className="p-sm border-t border-white/5">
        <UserMenu variant="sidebar" />
      </div>
    </aside>
  );
}
