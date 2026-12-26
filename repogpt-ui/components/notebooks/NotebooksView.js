"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ExternalLink,
  FolderGit2,
  LayoutGrid,
  List,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import BackendWakeBanner, {
  useBackendWakeMonitor,
} from "@/components/BackendWakeBanner";
import CommandPalette from "@/components/app/CommandPalette";
import DataPrivacyDialog from "@/components/app/DataPrivacyDialog";
import CreateFromSourceDialog from "@/components/notebooks/CreateFromSourceDialog";
import EmptyDashboardState from "@/components/notebooks/EmptyDashboardState";
import NotebookCard from "@/components/notebooks/NotebookCard";
import {
  DeleteNotebookDialog,
  EditNotebookDialog,
} from "@/components/notebooks/NotebookDialogs";
import Sidebar from "@/components/Sidebar";
import UserMenu, { signOutAccount } from "@/components/UserMenu";
import {
  ApiError,
  deleteNotebook,
  getMe,
  isBackendWakingError,
  listNotebooks,
  updateNotebook,
} from "@/lib/api";
import {
  DEFAULT_ACCOUNT_LIMITS,
  filterAndSortNotebooks,
  pickClosestMeterKey,
  readDashboardPrefs,
  readSidebarCollapsed,
  selectContinueNotebook,
  writeDashboardPrefs,
  writeSidebarCollapsed,
} from "@/lib/dashboardUtils";

const ACTIVE_JOB_POLL_MS = 4000;
const INT_FORMAT = new Intl.NumberFormat("en-US");

function DashboardSkeleton({ viewMode }) {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading notebooks">
      <div className="space-y-3">
        <div className="h-3 w-20 rounded bg-white/[0.08] animate-pulse" />
        <div className="rounded-[14px] border border-white/[0.10] bg-[#0E1013] p-6 grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-7 space-y-3">
            <div className="h-4 w-28 rounded bg-white/[0.07] animate-pulse" />
            <div className="h-7 w-3/4 rounded bg-white/[0.10] animate-pulse" />
            <div className="h-4 w-full rounded bg-white/[0.06] animate-pulse" />
            <div className="h-4 w-2/3 rounded bg-white/[0.06] animate-pulse" />
          </div>
          <div className="md:col-span-5 space-y-3">
            <div className="h-24 w-full rounded-[10px] bg-white/[0.05] animate-pulse" />
            <div className="h-4 w-1/2 rounded bg-white/[0.06] animate-pulse" />
          </div>
        </div>
      </div>

      <div
        className={
          viewMode === "list"
            ? "flex flex-col gap-3"
            : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        }
      >
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="rounded-[14px] border border-white/[0.10] bg-[#0E1013] p-5 space-y-4"
          >
            <div className="h-3.5 w-20 rounded bg-white/[0.07] animate-pulse" />
            <div className="h-5 w-2/3 rounded bg-white/[0.10] animate-pulse" />
            <div className="h-4 w-full rounded bg-white/[0.06] animate-pulse" />
            <div className="h-20 w-full rounded-[10px] bg-white/[0.05] animate-pulse" />
            <div className="h-3.5 w-1/2 rounded bg-white/[0.06] animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

function QuotaStrip({ notebooks, me, loading, animateWidths }) {
  const usage = me?.usage || {};
  const limits = { ...DEFAULT_ACCOUNT_LIMITS, ...(me?.limits || {}) };

  const nbUsed =
    typeof usage.notebooks === "number" ? usage.notebooks : notebooks.length;
  const nbLimit = Math.max(1, Number(limits.max_notebooks_per_user || 10));

  const queriesUsed = Number(usage.queries_today ?? 0);
  const queriesLimit = Math.max(1, Number(limits.max_queries_per_day || 50));

  const closestKey = pickClosestMeterKey([
    { key: "notebooks", used: nbUsed, limit: nbLimit },
    { key: "queries", used: queriesUsed, limit: queriesLimit },
  ]);

  const nbPct = Math.min(100, Math.round((nbUsed / nbLimit) * 100));
  const queryPct = Math.min(
    100,
    Math.round((queriesUsed / queriesLimit) * 100)
  );
  const chunksUsed =
    typeof usage.chunks === "number" ? INT_FORMAT.format(usage.chunks) : null;

  return (
    <div
      data-testid="quota-strip"
      className="flex flex-wrap items-center gap-4 rounded-[12px] border border-white/[0.10] bg-[#0E1013] px-4 py-3"
    >
      <div className="min-w-[148px] flex-1 sm:flex-initial space-y-1.5">
        <div className="flex items-center justify-between gap-4 text-[12px]">
          <span className="text-[#A1A1AA]">Notebooks</span>
          <span className="font-mono tabular-nums text-[#F4F4F5]">
            {nbUsed} / {nbLimit}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${
              closestKey === "notebooks" ? "bg-[#2563EB]" : "bg-white/35"
            }`}
            style={{ width: `${animateWidths ? nbPct : 0}%` }}
          />
        </div>
      </div>

      <div
        className="hidden sm:block w-px h-7 bg-white/[0.10]"
        aria-hidden="true"
      />

      <div className="min-w-[148px] flex-1 sm:flex-initial space-y-1.5">
        <div className="flex items-center justify-between gap-4 text-[12px]">
          <span className="text-[#A1A1AA]">Queries today</span>
          <span className="font-mono tabular-nums text-[#F4F4F5]">
            {me ? `${queriesUsed} / ${queriesLimit}` : loading ? "—" : `0 / ${queriesLimit}`}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${
              closestKey === "queries" ? "bg-[#2563EB]" : "bg-white/35"
            }`}
            style={{ width: `${animateWidths ? queryPct : 0}%` }}
          />
        </div>
      </div>

      {chunksUsed !== null && (
        <>
          <div
            className="hidden lg:block w-px h-7 bg-white/[0.10]"
            aria-hidden="true"
          />
          <div className="hidden lg:block text-[12px] font-mono tabular-nums text-[#A1A1AA]">
            {chunksUsed} chunks indexed
          </div>
        </>
      )}
    </div>
  );
}

export default function NotebooksView({
  initialNotebooks = null,
  initialLoading = null,
  initialError = "",
  initialOpenCreate = false,
  initialMe = null,
}) {
  const router = useRouter();
  const hasInitialList = Array.isArray(initialNotebooks);

  const [notebooks, setNotebooks] = useState(
    hasInitialList ? initialNotebooks : []
  );
  const [me, setMe] = useState(initialMe);
  const [loading, setLoading] = useState(
    initialLoading !== null ? initialLoading : !hasInitialList
  );
  const [fetchError, setFetchError] = useState(initialError || "");
  const [fetchErrorObj, setFetchErrorObj] = useState(null);
  const [notice, setNotice] = useState(null); // { tone: "info" | "error", text }

  const [prefs, setPrefs] = useState({ sortBy: "recent", viewMode: "grid" });
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [metersReady, setMetersReady] = useState(Boolean(hasInitialList || initialMe));

  const [createOpen, setCreateOpen] = useState(Boolean(initialOpenCreate));
  const [createMode, setCreateMode] = useState("repo");
  const [droppedFile, setDroppedFile] = useState(null);
  const [createDialogKey, setCreateDialogKey] = useState(0);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const [menuState, setMenuState] = useState(null); // { nb, top, left }
  const [editTarget, setEditTarget] = useState(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [dragOverlayVisible, setDragOverlayVisible] = useState(false);

  const canvasRef = useRef(null);
  const gridContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const menuRef = useRef(null);
  const flipStateRef = useRef(null);
  const hasAnimatedEntranceRef = useRef(false);
  const dragDepthRef = useRef(0);

  // Restore local preferences and reduced-motion preference post-mount cleanly
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setPrefs(readDashboardPrefs());
      setSidebarCollapsed(readSidebarCollapsed());
      setMetersReady(true);
      if (typeof window !== "undefined" && window.matchMedia) {
        setReducedMotion(
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
        );
      }
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setFetchError("");
      setFetchErrorObj(null);
    }
    try {
      const [nbResult, meResult] = await Promise.allSettled([
        listNotebooks(),
        getMe(),
      ]);

      if (nbResult.status === "fulfilled") {
        setNotebooks(Array.isArray(nbResult.value) ? nbResult.value : []);
        setFetchError("");
        setFetchErrorObj(null);
      } else {
        const err = nbResult.reason;
        setFetchErrorObj(err);
        if (!silent) {
          setFetchError(
            err instanceof ApiError
              ? err.message
              : "Could not load your notebooks."
          );
        }
      }

      if (meResult.status === "fulfilled" && meResult.value) {
        setMe(meResult.value);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasInitialList || initialLoading !== null) return undefined;
    const raf = requestAnimationFrame(() => {
      loadDashboard();
    });
    return () => cancelAnimationFrame(raf);
  }, [hasInitialList, initialLoading, loadDashboard]);

  const wakeMonitor = useBackendWakeMonitor({
    activeFailure: Boolean(
      (fetchError && isBackendWakingError(fetchErrorObj)) ||
        (fetchError && !fetchErrorObj)
    ),
    isLoading: loading,
    onWake: () => loadDashboard(),
  });

  // Active job polling every 4s while any source is pending/processing and tab is visible
  const hasActiveJobs = useMemo(
    () => notebooks.some((nb) => Number(nb?.stats?.active_jobs || 0) > 0),
    [notebooks]
  );

  useEffect(() => {
    if (!hasActiveJobs) return undefined;
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      loadDashboard({ silent: true });
    }, ACTIVE_JOB_POLL_MS);
    return () => clearInterval(id);
  }, [hasActiveJobs, loadDashboard]);

  // Cursor radial spotlight on background dot-grid (paused when hidden or reduced motion)
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || reducedMotion || typeof window === "undefined") return undefined;

    function handleMove(e) {
      if (document.hidden) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--grid-mx", `${e.clientX - rect.left}px`);
      el.style.setProperty("--grid-my", `${e.clientY - rect.top}px`);
    }

    el.addEventListener("pointermove", handleMove, { passive: true });
    return () => el.removeEventListener("pointermove", handleMove);
  }, [reducedMotion]);

  // First-load GSAP stagger entrance (<= 40ms) when motion is allowed
  useEffect(() => {
    if (loading || notebooks.length === 0 || hasAnimatedEntranceRef.current) {
      return undefined;
    }
    hasAnimatedEntranceRef.current = true;
    if (reducedMotion || !gridContainerRef.current) return undefined;

    let cancelled = false;
    let ctx = null;
    import("gsap")
      .then(({ default: gsap }) => {
        if (cancelled || !gridContainerRef.current) return;
        const cards = gridContainerRef.current.querySelectorAll(
          "[data-notebook-card]"
        );
        if (cards.length === 0) return;
        ctx = gsap.context(() => {
          gsap.from(cards, {
            opacity: 0,
            y: 12,
            duration: 0.32,
            stagger: 0.04,
            ease: "power2.out",
            clearProps: "transform,opacity",
          });
        }, gridContainerRef);
      })
      .catch(() => {
        // Fallback silently if gsap is unavailable
      });

    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, [loading, notebooks.length, reducedMotion]);

  // Flip layout animation right after viewMode transitions
  useEffect(() => {
    const state = flipStateRef.current;
    if (!state || reducedMotion) {
      flipStateRef.current = null;
      return undefined;
    }
    flipStateRef.current = null;
    let alive = true;
    Promise.all([import("gsap"), import("gsap/Flip")])
      .then(([{ default: gsap }, { Flip }]) => {
        if (!alive) return;
        gsap.registerPlugin(Flip);
        Flip.from(state, {
          duration: 0.28,
          ease: "power2.out",
          stagger: 0.02,
          prune: true,
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [prefs.viewMode, reducedMotion]);

  const openCreateDialog = useCallback((mode = "repo", file = null) => {
    setCreateMode(mode);
    setDroppedFile(file);
    setCreateDialogKey((k) => k + 1);
    setCreateOpen(true);
  }, []);

  // Global keyboard shortcuts: Ctrl/Cmd+K, N, /, Escape for menu
  useEffect(() => {
    function onKeyDown(e) {
      const target = e.target;
      const inInput =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      const modalOpen =
        createOpen ||
        Boolean(editTarget) ||
        Boolean(deleteTarget) ||
        privacyOpen;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMenuState(null);
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (e.key === "Escape" && menuState) {
        setMenuState(null);
        return;
      }

      if (inInput || modalOpen || paletteOpen) return;

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key.toLowerCase() === "n" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        e.preventDefault();
        openCreateDialog("repo", null);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [createOpen, deleteTarget, editTarget, menuState, openCreateDialog, paletteOpen, privacyOpen]);

  // Global drag-and-drop file handler to launch document notebook creation
  useEffect(() => {
    function hasFiles(e) {
      return Array.from(e.dataTransfer?.types || []).includes("Files");
    }

    function onDragEnter(e) {
      if (!hasFiles(e) || createOpen || privacyOpen || paletteOpen) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDragOverlayVisible(true);
    }

    function onDragOver(e) {
      if (!hasFiles(e) || createOpen || privacyOpen || paletteOpen) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    }

    function onDragLeave(e) {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setDragOverlayVisible(false);
      }
    }

    function onDrop(e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragOverlayVisible(false);
      const file = e.dataTransfer?.files?.[0] || null;
      if (file) {
        openCreateDialog("document", file);
      }
    }

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [createOpen, openCreateDialog, paletteOpen, privacyOpen]);

  // Close floating card kebab menu on outside pointerdown or scroll
  useEffect(() => {
    if (!menuState) return undefined;
    function handleOutside(e) {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        !e.target.closest?.('[data-kebab="true"]')
      ) {
        setMenuState(null);
      }
    }
    function handleScroll() {
      setMenuState(null);
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [menuState]);

  const limits = useMemo(
    () => ({ ...DEFAULT_ACCOUNT_LIMITS, ...(me?.limits || {}) }),
    [me]
  );
  const maxNotebooks = Number(limits.max_notebooks_per_user || 10);

  const showContinue =
    !searchQuery.trim() && prefs.sortBy === "recent" && notebooks.length > 0;
  const continueNotebook = useMemo(
    () => (showContinue ? selectContinueNotebook(notebooks) : null),
    [notebooks, showContinue]
  );
  const visibleNotebooks = useMemo(
    () =>
      filterAndSortNotebooks(notebooks, {
        searchQuery,
        sortBy: prefs.sortBy,
        excludeId: continueNotebook?.id || null,
      }),
    [continueNotebook, notebooks, prefs.sortBy, searchQuery]
  );

  function handleToggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeSidebarCollapsed(next);
      return next;
    });
  }

  function handleChangeSort(nextSort) {
    const nextPrefs = { ...prefs, sortBy: nextSort };
    setPrefs(nextPrefs);
    writeDashboardPrefs(nextPrefs);
  }

  async function handleSetViewMode(nextMode) {
    if (nextMode === prefs.viewMode) return;
    if (!reducedMotion && gridContainerRef.current) {
      try {
        const [{ default: gsap }, { Flip }] = await Promise.all([
          import("gsap"),
          import("gsap/Flip"),
        ]);
        gsap.registerPlugin(Flip);
        const cards = gridContainerRef.current.querySelectorAll(
          "[data-notebook-card='standard']"
        );
        if (cards.length > 0) {
          flipStateRef.current = Flip.getState(cards);
        }
      } catch {
        flipStateRef.current = null;
      }
    }
    const nextPrefs = { ...prefs, viewMode: nextMode };
    setPrefs(nextPrefs);
    writeDashboardPrefs(nextPrefs);
  }

  function handleOpenCardMenu(nb, rect) {
    if (menuState?.nb?.id === nb.id) {
      setMenuState(null);
      return;
    }
    const menuWidth = 188;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const left = Math.min(Math.max(12, rect.right - menuWidth), vw - menuWidth - 12);
    const top = Math.min(rect.bottom + 6, vh - 148);
    setMenuState({ nb, top, left });
  }

  async function handleSaveEdit({ title, description }) {
    if (!editTarget || editSubmitting) return;
    setEditSubmitting(true);
    setEditError("");
    try {
      const updated = await updateNotebook(editTarget.id, {
        title,
        description,
      });
      setNotebooks((prev) =>
        prev.map((nb) =>
          nb.id === editTarget.id
            ? { ...nb, ...updated, stats: updated.stats || nb.stats }
            : nb
        )
      );
      setEditTarget(null);
      setNotice({ tone: "info", text: `Updated "${title}".` });
    } catch (err) {
      setEditError(
        err instanceof ApiError ? err.message : "Could not update notebook."
      );
    } finally {
      setEditSubmitting(false);
    }
  }

  async function handleConfirmDelete(target) {
    if (!target || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteNotebook(target.id);
      setNotebooks((prev) => prev.filter((nb) => nb.id !== target.id));
      setDeleteTarget(null);
      setNotice({ tone: "info", text: `Deleted "${target.title}".` });
      loadDashboard({ silent: true });
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : "Could not delete notebook."
      );
    } finally {
      setDeleting(false);
    }
  }

  function handleDataDeleted(_deleted, summary) {
    setNotebooks([]);
    setNotice({ tone: "info", text: summary });
    loadDashboard({ silent: true });
  }

  function handleCreatedNotebook(created) {
    if (created) {
      setNotebooks((prev) => [created, ...prev]);
    }
    loadDashboard({ silent: true });
  }

  return (
    <div className="min-h-screen flex bg-[#07080A] text-[#F4F4F5] overflow-x-hidden">
      <Sidebar
        activeHref="/app"
        notebooksOverride={notebooks}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebar}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onRequestDelete={(nb) => {
          setMenuState(null);
          setDeleteError("");
          setDeleteTarget(nb);
        }}
        usage={{ maxNotebooks }}
      />

      <div
        ref={canvasRef}
        className="flex-1 min-w-0 flex flex-col relative app-dot-grid"
      >
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 border-b border-white/[0.10] bg-[#07080A]/90 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-[10px] text-[#A1A1AA] hover:text-white hover:bg-[#15181D] cursor-pointer"
            >
              <Menu size={19} aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-[14px] min-w-0">
              <FolderGit2
                size={16}
                className="text-[#60A5FA] shrink-0 lg:hidden"
                aria-hidden="true"
              />
              <span className="font-semibold text-white truncate">Notebooks</span>
              {notebooks.length > 0 && (
                <span className="hidden sm:inline font-mono text-[12px] text-[#A1A1AA]">
                  / {notebooks.length}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="min-h-[40px] px-3 py-1.5 rounded-[10px] border border-white/[0.10] bg-[#0E1013] hover:border-white/[0.18] hover:bg-[#15181D] text-[13px] text-[#A1A1AA] hover:text-white inline-flex items-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              <Search size={14} aria-hidden="true" />
              <span className="hidden sm:inline">Search…</span>
              <kbd className="hidden md:inline-flex items-center gap-0.5 font-mono text-[11px] text-[#A1A1AA] bg-[#15181D] border border-white/[0.10] rounded px-1.5 py-0.5">
                Ctrl K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => openCreateDialog("repo", null)}
              className="min-h-[40px] px-3.5 sm:px-4 py-1.5 rounded-[10px] bg-white text-[#07080A] hover:bg-[#E4E4E7] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              <Plus size={15} aria-hidden="true" />
              <span>New notebook</span>
            </button>

            <UserMenu
              variant="header"
              onOpenPrivacy={() => setPrivacyOpen(true)}
              onDataDeleted={handleDataDeleted}
            />
          </div>
        </header>

        {/* Main workspace content */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          <BackendWakeBanner
            visible={wakeMonitor.visible}
            checking={wakeMonitor.checking}
            timedOut={wakeMonitor.timedOut}
            onRetry={wakeMonitor.retryNow}
          />

          {notice && (
            <div
              role={notice.tone === "error" ? "alert" : "status"}
              className={`rounded-[12px] border px-4 py-3 text-[13px] flex items-center justify-between gap-3 ${
                notice.tone === "error"
                  ? "border-[#F87171]/40 bg-[#F87171]/10 text-[#F87171]"
                  : "border-[#60A5FA]/35 bg-[#2563EB]/10 text-[#F4F4F5]"
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notification"
                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-[8px] text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Header strip + quota telemetry */}
          <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-1">
              <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-white">
                Your notebooks
              </h1>
              <p className="text-[14px] text-[#A1A1AA]">
                Source-grounded workspaces for GitHub repositories and technical
                documents.
              </p>
            </div>

            <QuotaStrip
              notebooks={notebooks}
              me={me}
              loading={loading}
              animateWidths={metersReady}
            />
          </section>

          {/* Filter, sort, and view mode toolbar */}
          {!loading && notebooks.length > 0 && (
            <section
              aria-label="Notebook filters"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="relative flex-1 sm:max-w-[340px]">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A1A1AA]"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  aria-label="Filter notebooks"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter notebooks… (/)"
                  className="w-full min-h-[40px] rounded-[10px] border border-white/[0.10] bg-[#0E1013] pl-9 pr-8 py-2 text-[13px] text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#60A5FA]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear filter"
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-[6px] text-[#A1A1AA] hover:text-white cursor-pointer"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <label className="sr-only" htmlFor="dashboard-sort-select">
                  Sort notebooks
                </label>
                <select
                  id="dashboard-sort-select"
                  value={prefs.sortBy}
                  onChange={(e) => handleChangeSort(e.target.value)}
                  className="min-h-[40px] rounded-[10px] border border-white/[0.10] bg-[#0E1013] px-3 py-1.5 text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#60A5FA] cursor-pointer"
                >
                  <option value="recent">Last activity</option>
                  <option value="name">Name (A–Z)</option>
                  <option value="sources">Most sources</option>
                </select>

                <div
                  role="group"
                  aria-label="View mode"
                  className="inline-flex rounded-[10px] border border-white/[0.10] bg-[#0E1013] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => handleSetViewMode("grid")}
                    aria-label="Grid view"
                    aria-pressed={prefs.viewMode === "grid"}
                    className={`min-w-[38px] min-h-[36px] rounded-[8px] flex items-center justify-center transition-colors cursor-pointer ${
                      prefs.viewMode === "grid"
                        ? "bg-[#1C2027] text-white"
                        : "text-[#A1A1AA] hover:text-white"
                    }`}
                  >
                    <LayoutGrid size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetViewMode("list")}
                    aria-label="List view"
                    aria-pressed={prefs.viewMode === "list"}
                    className={`min-w-[38px] min-h-[36px] rounded-[8px] flex items-center justify-center transition-colors cursor-pointer ${
                      prefs.viewMode === "list"
                        ? "bg-[#1C2027] text-white"
                        : "text-[#A1A1AA] hover:text-white"
                    }`}
                  >
                    <List size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* States: Loading / Error / Empty / Notebooks */}
          {loading ? (
            <DashboardSkeleton viewMode={prefs.viewMode} />
          ) : fetchError && notebooks.length === 0 ? (
            <div
              role="alert"
              className="rounded-[14px] border border-[#F87171]/35 bg-[#0E1013] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlertCircle
                  size={20}
                  className="text-[#F87171] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-[16px] font-semibold text-white">
                    Could not load notebooks
                  </h2>
                  <p className="text-[13px] text-[#A1A1AA] mt-1">{fetchError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loadDashboard()}
                className="min-h-[42px] px-4 py-2 rounded-[10px] border border-white/[0.16] bg-[#15181D] hover:bg-[#1C2027] text-[13px] font-medium text-white inline-flex items-center gap-2 self-start sm:self-center cursor-pointer"
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : notebooks.length === 0 ? (
            <EmptyDashboardState
              onStartRepo={() => openCreateDialog("repo", null)}
              onStartDocument={() => openCreateDialog("document", null)}
              onStartEmpty={() => openCreateDialog("empty", null)}
            />
          ) : (
            <div ref={gridContainerRef} className="space-y-8">
              {continueNotebook && (
                <section aria-label="Continue where you left off" className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#A1A1AA]">
                      Continue
                    </span>
                    <span className="hidden sm:inline font-mono text-[11px] text-[#71717A]">
                      Drop a PDF, DOCX, or MD anywhere to start a notebook
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2">
                    <NotebookCard
                      nb={continueNotebook}
                      variant="continue"
                      viewMode="grid"
                      menuOpen={menuState?.nb?.id === continueNotebook.id}
                      onOpenMenu={handleOpenCardMenu}
                    />
                  </div>
                </section>
              )}

              {visibleNotebooks.length > 0 ? (
                <section aria-label="All notebooks" className="space-y-3">
                  {continueNotebook && (
                    <span className="block font-mono text-[11px] uppercase tracking-[0.08em] text-[#A1A1AA]">
                      All notebooks
                    </span>
                  )}
                  <div
                    className={
                      prefs.viewMode === "list"
                        ? "flex flex-col gap-3"
                        : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
                    }
                  >
                    {visibleNotebooks.map((nb) => (
                      <NotebookCard
                        key={nb.id}
                        nb={nb}
                        variant="standard"
                        viewMode={prefs.viewMode}
                        menuOpen={menuState?.nb?.id === nb.id}
                        onOpenMenu={handleOpenCardMenu}
                      />
                    ))}
                  </div>
                </section>
              ) : searchQuery.trim() ? (
                <div className="rounded-[14px] border border-white/[0.10] bg-[#0E1013] p-8 text-center space-y-3">
                  <p className="text-[14px] text-[#F4F4F5]">
                    No notebooks match{" "}
                    <span className="font-mono text-[#60A5FA]">
                      “{searchQuery.trim()}”
                    </span>
                    .
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="min-h-[40px] px-4 py-1.5 rounded-[10px] border border-white/[0.14] text-[13px] text-[#F4F4F5] hover:bg-[#1C2027] cursor-pointer"
                  >
                    Clear search
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </main>

        {/* Slim 1-line footer */}
        <footer className="mt-auto border-t border-white/[0.08] px-4 sm:px-6 lg:px-8 py-4 text-[12px] text-[#71717A] flex flex-wrap items-center justify-between gap-4">
          <span>RepoGPT · Source-grounded workspace</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
            >
              Privacy &amp; Data
            </button>
            <Link
              href="/"
              className="text-[#A1A1AA] hover:text-white transition-colors"
            >
              Home
            </Link>
            <a
              href="https://github.com/nitish-creat/RepoGpt"
              target="_blank"
              rel="noreferrer"
              className="text-[#A1A1AA] hover:text-white transition-colors inline-flex items-center gap-1"
            >
              <span>GitHub</span>
              <ExternalLink size={11} aria-hidden="true" />
            </a>
          </div>
        </footer>
      </div>

      {/* Full-page drag-and-drop overlay */}
      {dragOverlayVisible && (
        <div
          aria-live="polite"
          className="fixed inset-0 z-50 bg-[#07080A]/85 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none"
        >
          <div className="w-full max-w-[460px] rounded-[16px] border-2 border-dashed border-[#60A5FA] bg-[#0E1013] p-8 text-center space-y-3 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
            <div className="w-12 h-12 rounded-[12px] bg-[#2563EB]/15 border border-[#60A5FA]/40 text-[#60A5FA] flex items-center justify-center mx-auto">
              <UploadCloud size={24} aria-hidden="true" />
            </div>
            <h2 className="text-[18px] font-semibold text-white">
              Drop file to create a notebook
            </h2>
            <p className="text-[13px] text-[#A1A1AA]">
              PDF, DOCX, TXT, or Markdown will be uploaded and indexed automatically.
            </p>
          </div>
        </div>
      )}

      {/* Card floating overflow menu */}
      {menuState && (
        <div
          ref={menuRef}
          role="menu"
          style={{ top: `${menuState.top}px`, left: `${menuState.left}px` }}
          className="fixed z-50 w-[188px] rounded-[12px] border border-white/[0.14] bg-[#0E1013] shadow-[0_18px_48px_rgba(0,0,0,0.8)] py-1.5"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = menuState.nb;
              setMenuState(null);
              router.push(`/app/notebooks/${encodeURIComponent(target.id)}`);
            }}
            className="w-full px-3.5 py-2.5 text-left text-[13px] text-[#F4F4F5] hover:bg-[#1C2027] flex items-center gap-2.5 cursor-pointer"
          >
            <ExternalLink size={14} className="text-[#A1A1AA]" aria-hidden="true" />
            <span>Open notebook</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = menuState.nb;
              setMenuState(null);
              setEditError("");
              setEditTarget(target);
            }}
            className="w-full px-3.5 py-2.5 text-left text-[13px] text-[#F4F4F5] hover:bg-[#1C2027] flex items-center gap-2.5 cursor-pointer"
          >
            <Pencil size={14} className="text-[#A1A1AA]" aria-hidden="true" />
            <span>Rename &amp; edit</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = menuState.nb;
              setMenuState(null);
              setDeleteError("");
              setDeleteTarget(target);
            }}
            className="w-full px-3.5 py-2.5 text-left text-[13px] text-[#F87171] hover:bg-[#F87171]/10 flex items-center gap-2.5 cursor-pointer"
          >
            <Trash2 size={14} aria-hidden="true" />
            <span>Delete notebook</span>
          </button>
        </div>
      )}

      {/* Modals & Command Palette */}
      <CreateFromSourceDialog
        key={createDialogKey}
        open={createOpen}
        initialMode={createMode}
        initialFile={droppedFile}
        onClose={() => {
          setCreateOpen(false);
          setDroppedFile(null);
        }}
        onCreated={handleCreatedNotebook}
      />

      {editTarget && (
        <EditNotebookDialog
          key={editTarget.id}
          notebook={editTarget}
          submitting={editSubmitting}
          error={editError}
          onClose={() => {
            if (!editSubmitting) {
              setEditTarget(null);
              setEditError("");
            }
          }}
          onSubmit={handleSaveEdit}
        />
      )}

      {deleteTarget && (
        <DeleteNotebookDialog
          key={deleteTarget.id}
          notebook={deleteTarget}
          deleting={deleting}
          error={deleteError}
          onClose={() => {
            if (!deleting) {
              setDeleteTarget(null);
              setDeleteError("");
            }
          }}
          onConfirm={handleConfirmDelete}
        />
      )}

      <DataPrivacyDialog
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        onDataDeleted={handleDataDeleted}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        notebooks={notebooks}
        viewMode={prefs.viewMode}
        onNewNotebook={() => openCreateDialog("repo", null)}
        onToggleViewMode={() =>
          handleSetViewMode(prefs.viewMode === "grid" ? "list" : "grid")
        }
        onOpenPrivacy={() => setPrivacyOpen(true)}
        onSignOut={() => signOutAccount(router)}
      />
    </div>
  );
}
