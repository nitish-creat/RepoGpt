"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  LayoutGrid,
  LogOut,
  Plus,
  Search,
  ShieldAlert,
} from "lucide-react";
import { formatRelativeTime, getNotebookActivityIso } from "@/lib/dashboardUtils";

function fuzzyScore(text, query) {
  if (!query) return 1;
  const target = String(text || "").toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  if (target.includes(q)) return 100 - target.indexOf(q);

  let ti = 0;
  let score = 0;
  for (let qi = 0; qi < q.length; qi += 1) {
    const ch = q[qi];
    const found = target.indexOf(ch, ti);
    if (found === -1) return 0;
    score += found === ti ? 3 : 1;
    ti = found + 1;
  }
  return score;
}

export default function CommandPalette({
  open,
  onClose,
  notebooks = [],
  viewMode = "grid",
  onNewNotebook,
  onToggleViewMode,
  onOpenPrivacy,
  onSignOut,
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);
  const dialogRef = useRef(null);

  const items = useMemo(() => {
    const sortedRecent = [...(Array.isArray(notebooks) ? notebooks : [])].sort(
      (a, b) =>
        (Date.parse(getNotebookActivityIso(b)) || 0) -
        (Date.parse(getNotebookActivityIso(a)) || 0)
    );

    const nbItems = sortedRecent.map((nb) => ({
      id: `nb-${nb.id}`,
      group: "Notebooks",
      label: nb.title,
      hint: formatRelativeTime(getNotebookActivityIso(nb)),
      Icon: BookOpen,
      onRun: () => {
        onClose();
        router.push(`/app/notebooks/${encodeURIComponent(nb.id)}`);
      },
    }));

    const actions = [
      {
        id: "act-new",
        group: "Actions",
        label: "New notebook",
        shortcut: "N",
        Icon: Plus,
        onRun: () => {
          onClose();
          onNewNotebook?.();
        },
      },
      {
        id: "act-view",
        group: "Actions",
        label: `Switch to ${viewMode === "grid" ? "list" : "grid"} view`,
        Icon: LayoutGrid,
        onRun: () => {
          onClose();
          onToggleViewMode?.();
        },
      },
      {
        id: "act-privacy",
        group: "Actions",
        label: "Data & privacy",
        Icon: ShieldAlert,
        onRun: () => {
          onClose();
          onOpenPrivacy?.();
        },
      },
      {
        id: "act-signout",
        group: "Actions",
        label: "Sign out",
        Icon: LogOut,
        onRun: () => {
          onClose();
          onSignOut?.();
        },
      },
    ];

    const all = [...nbItems, ...actions];
    if (!query.trim()) return all;

    return all
      .map((item) => ({
        item,
        score: Math.max(
          fuzzyScore(item.label, query),
          fuzzyScore(item.group, query)
        ),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item);
  }, [
    notebooks,
    query,
    viewMode,
    onClose,
    router,
    onNewNotebook,
    onToggleViewMode,
    onOpenPrivacy,
    onSignOut,
  ]);

  const safeIdx = items.length > 0 ? Math.min(activeIdx, items.length - 1) : -1;

  useEffect(() => {
    if (!open) return undefined;
    const raf = requestAnimationFrame(() => {
      setQuery("");
      setActiveIdx(0);
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  if (!open) return null;

  function handleKeyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (items.length > 0) {
        setActiveIdx((i) => (i + 1) % items.length);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (items.length > 0) {
        setActiveIdx((i) => (i - 1 + items.length) % items.length);
      }
      return;
    }
    if (e.key === "Enter" && safeIdx >= 0 && items[safeIdx]) {
      e.preventDefault();
      items[safeIdx].onRun();
      return;
    }
    if (e.key === "Tab" && dialogRef.current) {
      const focusables = Array.from(
        dialogRef.current.querySelectorAll(
          'input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        onKeyDown={handleKeyDown}
        className="w-full max-w-[560px] rounded-[14px] border border-white/[0.14] bg-[#0E1013] shadow-[0_28px_80px_rgba(0,0,0,0.8)] overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-white/[0.10] flex items-center gap-3">
          <Search size={16} className="text-[#A1A1AA] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-listbox"
            aria-activedescendant={
              safeIdx >= 0 && items[safeIdx] ? items[safeIdx].id : undefined
            }
            aria-label="Search notebooks or run an action"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            placeholder="Search notebooks or run a command..."
            className="flex-1 bg-transparent text-[14px] text-white placeholder:text-[#71717A] focus:outline-none"
          />
          <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded-[4px] border border-white/[0.10] bg-[#15181D] text-[#A1A1AA]">
            Esc
          </kbd>
        </div>

        <ul
          id="command-palette-listbox"
          role="listbox"
          className="max-h-[340px] overflow-y-auto p-2 space-y-1"
        >
          {items.length === 0 ? (
            <li className="px-3 py-8 text-center text-[13px] text-[#A1A1AA]">
              No matching notebooks or actions.
            </li>
          ) : (
            items.map((item, idx) => {
              const Icon = item.Icon;
              const isSelected = idx === safeIdx;
              return (
                <li
                  key={item.id}
                  id={item.id}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => item.onRun()}
                  className={`min-h-[44px] px-3 py-2 rounded-[10px] flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-[rgba(37,99,235,0.14)] text-white border border-[#60A5FA]/50"
                      : "text-[#F4F4F5] hover:bg-[#15181D] border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      size={15}
                      aria-hidden="true"
                      className={isSelected ? "text-[#60A5FA]" : "text-[#A1A1AA]"}
                    />
                    <span className="text-[14px] truncate">{item.label}</span>
                    <span className="text-[11px] font-mono text-[#71717A] shrink-0">
                      {item.group}
                    </span>
                  </div>

                  {item.shortcut ? (
                    <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded-[4px] border border-white/[0.10] bg-[#15181D] text-[#A1A1AA] shrink-0">
                      {item.shortcut}
                    </kbd>
                  ) : item.hint ? (
                    <span className="font-mono text-[11px] text-[#A1A1AA] shrink-0">
                      {item.hint}
                    </span>
                  ) : null}
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
