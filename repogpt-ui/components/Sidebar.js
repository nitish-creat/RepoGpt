"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  MoreVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Trash2,
  X,
} from "lucide-react";
import UserMenu from "@/components/UserMenu";
import { deleteNotebook, listNotebooks } from "@/lib/api";
import { MAX_NOTEBOOKS } from "@/lib/dashboardUtils";

function getStatusDotInfo(nb) {
  const stats = nb?.stats;
  if (!stats) return { color: "bg-[#71717A]", label: "Ready" };
  if (stats.active_jobs > 0) {
    return { color: "bg-[#60A5FA] pulse-dot", label: "Indexing" };
  }
  if (stats.failed_sources > 0) {
    return { color: "bg-[#F87171]", label: "Source error" };
  }
  if (stats.source_count > 0) {
    return { color: "bg-[#22C55E]", label: "Ready" };
  }
  return { color: "bg-[#71717A]", label: "Empty" };
}

export default function Sidebar({
  activeHref = "/app",
  currentNotebookId = null,
  notebooksOverride = null,
  collapsed = false,
  onToggleCollapse = null,
  mobileOpen = false,
  onCloseMobile = null,
  onRequestDelete = null,
  onNotebookDeleted = null,
  usage = null,
  refreshKey = 0,
}) {
  const [fetchedNotebooks, setFetchedNotebooks] = useState([]);
  const [menuOpen, setMenuOpen] = useState(null);
  const [menuPos, setMenuPos] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const dropdownRef = useRef(null);
  const drawerRef = useRef(null);
  const confirmTimerRef = useRef(null);
  const router = useRouter();

  const notebooks = notebooksOverride ?? fetchedNotebooks;

  const fetchList = useCallback(async () => {
    if (notebooksOverride !== null) return;
    try {
      const data = await listNotebooks();
      setFetchedNotebooks(Array.isArray(data) ? data : []);
    } catch {
      // Main view handles and displays API fetch errors
    }
  }, [notebooksOverride]);

  useEffect(() => {
    if (notebooksOverride !== null) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchList();
    });
    return () => {
      active = false;
    };
  }, [fetchList, activeHref, refreshKey, notebooksOverride]);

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

  // Mobile drawer focus trap + Escape
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const panel = drawerRef.current;
    const first = panel?.querySelector("a[href], button:not([disabled])");
    first?.focus();

    function onKeyDown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseMobile?.();
        return;
      }
      if (e.key === "Tab" && panel) {
        const focusables = Array.from(
          panel.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')
        );
        if (focusables.length === 0) return;
        const firstEl = focusables[0];
        const lastEl = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const handleDeleteClick = useCallback(
    async (notebookId) => {
      const targetNb = notebooks.find((n) => n.id === notebookId);
      if (onRequestDelete && targetNb) {
        setMenuOpen(null);
        setConfirmId(null);
        onRequestDelete(targetNb);
        return;
      }

      if (confirmId === notebookId) {
        if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
        try {
          await deleteNotebook(notebookId);
          setFetchedNotebooks((prev) => prev.filter((nb) => nb.id !== notebookId));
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
    [confirmId, currentNotebookId, notebooks, onNotebookDeleted, onRequestDelete, router]
  );

  const nbCount = notebooks.length;
  const maxNb = usage?.maxNotebooks ?? MAX_NOTEBOOKS;
  const quotaPct = Math.min(100, Math.round((nbCount / Math.max(1, maxNb)) * 100));

  function renderNavBody({ isMobileDrawer = false } = {}) {
    const isMini = !isMobileDrawer && collapsed;

    return (
      <>
        {/* Header */}
        <div
          className={`px-4 h-16 flex items-center ${
            isMini ? "justify-center" : "justify-between"
          } gap-2 border-b border-white/[0.10] shrink-0`}
        >
          {!isMini && (
            <Link
              href="/"
              onClick={() => isMobileDrawer && onCloseMobile?.()}
              className="flex items-center gap-2.5 hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] rounded-[8px]"
            >
              <span
                className="w-7 h-7 rounded-[6px] border border-white/[0.14] bg-[#15181D] text-[#60A5FA] flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <svg
                  className="w-3.5 h-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M8 6h12" />
                  <path d="M8 12h8" />
                  <path d="M8 18h10" />
                  <path d="M4 6h.01" />
                  <path d="M4 12h.01" />
                  <path d="M4 18h.01" />
                </svg>
              </span>
              <span className="font-semibold text-[16px] tracking-tight text-white">
                RepoGPT
              </span>
            </Link>
          )}

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[10px] text-[#A1A1AA] hover:text-white hover:bg-[#15181D] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              <X size={18} aria-hidden="true" />
            </button>
          ) : (
            onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={isMini ? "Expand sidebar" : "Collapse sidebar"}
                title={isMini ? "Expand sidebar" : "Collapse sidebar"}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-[#A1A1AA] hover:text-white hover:bg-[#15181D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
              >
                {isMini ? (
                  <PanelLeftOpen size={17} aria-hidden="true" />
                ) : (
                  <PanelLeftClose size={17} aria-hidden="true" />
                )}
              </button>
            )
          )}
        </div>

        {/* Main Nav with active sliding indicator */}
        <div className="px-2.5 py-3 border-b border-white/[0.08]">
          <Link
            href="/app"
            onClick={() => isMobileDrawer && onCloseMobile?.()}
            className={`relative flex items-center ${
              isMini ? "justify-center px-2" : "gap-2.5 px-3"
            } min-h-[40px] rounded-[10px] transition-colors text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] ${
              activeHref === "/app" && !currentNotebookId
                ? "bg-[rgba(37,99,235,0.14)] text-white"
                : "text-[#A1A1AA] hover:text-white hover:bg-[#15181D]"
            }`}
            title={isMini ? "All Notebooks" : undefined}
          >
            {activeHref === "/app" && !currentNotebookId && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[#60A5FA] transition-all duration-200"
              />
            )}
            <BookOpen
              size={16}
              className={
                activeHref === "/app" && !currentNotebookId
                  ? "text-[#60A5FA]"
                  : "text-[#A1A1AA]"
              }
              aria-hidden="true"
            />
            {!isMini && <span>All Notebooks</span>}
          </Link>
        </div>

        {/* Recent Notebooks */}
        <div className="flex-1 px-2.5 py-3 overflow-y-auto">
          {!isMini && (
            <span className="px-2.5 font-mono text-[11px] text-[#71717A] uppercase tracking-[0.08em]">
              Recent Notebooks
            </span>
          )}
          {notebooks.length === 0 ? (
            !isMini && (
              <p className="px-2.5 py-3 text-[13px] text-[#71717A]">
                No notebooks yet.
              </p>
            )
          ) : (
            <ul className="mt-2 space-y-1">
              {notebooks.map((nb) => {
                const isCurrent = nb.id === currentNotebookId;
                const dot = getStatusDotInfo(nb);
                return (
                  <li key={nb.id} className="group relative">
                    <Link
                      href={`/app/notebooks/${encodeURIComponent(nb.id)}`}
                      onClick={() => isMobileDrawer && onCloseMobile?.()}
                      title={nb.title}
                      className={`relative flex items-center ${
                        isMini ? "justify-center px-2" : "gap-2.5 px-2.5 pr-8"
                      } min-h-[38px] rounded-[8px] text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] ${
                        isCurrent
                          ? "bg-[#1C2027] text-white font-medium"
                          : "text-[#A1A1AA] hover:text-white hover:bg-[#15181D]"
                      }`}
                    >
                      {isCurrent && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[#60A5FA] transition-all duration-200"
                        />
                      )}
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${dot.color}`}
                        title={dot.label}
                        aria-hidden="true"
                      />
                      {!isMini && (
                        <span className="truncate flex-1 min-w-0">{nb.title}</span>
                      )}
                    </Link>

                    {!isMini && (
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
                              left: Math.min(rect.right - 148, window.innerWidth - 160),
                            });
                            setMenuOpen(nb.id);
                            setConfirmId(null);
                          }
                        }}
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6 rounded-[6px] flex items-center justify-center text-[#71717A] hover:text-white hover:bg-[#1C2027] transition-opacity opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                      >
                        <MoreVertical size={14} aria-hidden="true" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Compact Quota Meter + Bottom User Block */}
        <div className="p-3 border-t border-white/[0.10] shrink-0 space-y-2">
          {!isMini && (
            <div className="px-2 py-2 rounded-[8px] border border-white/[0.08] bg-[#15181D]">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#A1A1AA] mb-1.5">
                <span>Notebooks</span>
                <span className="tabular-nums text-[#F4F4F5]">
                  {nbCount} / {maxNb}
                </span>
              </div>
              <div className="h-1 rounded-full bg-[#07080A] overflow-hidden">
                <div
                  className="h-full bg-[#3B82F6] transition-all duration-300"
                  style={{ width: `${quotaPct}%` }}
                />
              </div>
            </div>
          )}

          {!isMini && <UserMenu variant="sidebar" />}
        </div>
      </>
    );
  }

  return (
    <>
      <aside
        aria-label="Notebook navigation"
        data-collapsed={collapsed ? "true" : "false"}
        className={`hidden lg:flex ${
          collapsed ? "w-[68px]" : "w-[240px]"
        } h-screen sticky top-0 shrink-0 bg-[#0E1013] border-r border-white/[0.10] flex-col z-40 transition-[width] duration-200 ease-out motion-reduce:transition-none`}
      >
        {renderNavBody({ isMobileDrawer: false })}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/75 flex"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseMobile?.();
          }}
        >
          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Mobile notebook navigation"
            className="w-[268px] max-w-[85vw] h-full bg-[#0E1013] border-r border-white/[0.12] flex flex-col"
          >
            {renderNavBody({ isMobileDrawer: true })}
          </aside>
        </div>
      )}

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
              left: `${Math.max(12, menuPos.left)}px`,
            }}
            className="z-[9999] min-w-[148px] rounded-[10px] border border-white/[0.14] bg-[#15181D] shadow-[0_12px_36px_rgba(0,0,0,0.72)] py-1"
          >
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleDeleteClick(menuOpen);
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 text-[13px] transition-colors cursor-pointer ${
                confirmId === menuOpen
                  ? "text-[#F87171] bg-[#F87171]/15 font-medium"
                  : "text-[#F87171]/90 hover:text-[#F87171] hover:bg-[#F87171]/10"
              }`}
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>{confirmId === menuOpen ? "Confirm delete?" : "Delete"}</span>
            </button>
          </div>,
          document.body
        )}
    </>
  );
}
