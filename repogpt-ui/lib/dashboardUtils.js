export const MAX_NOTEBOOKS = 10;

export const DEFAULT_ACCOUNT_LIMITS = {
  max_notebooks_per_user: 10,
  max_queries_per_day: 50,
  max_sources_per_notebook: 15,
  max_sources_per_user: 60,
  max_chunks_per_user: 30000,
  max_active_jobs_per_user: 8,
  max_artifacts_per_day: 20,
};

const DASHBOARD_PREFS_KEY = "repogpt_dashboard_prefs_v1";
const SIDEBAR_COLLAPSED_KEY = "repogpt_sidebar_collapsed_v1";
const NUMBER_FMT = new Intl.NumberFormat("en-US");

export function getNotebookActivityIso(nb) {
  return nb?.stats?.last_activity_at || nb?.updated_at || nb?.created_at || "";
}

export function formatExactTimestamp(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

export function formatRelativeTime(isoString, nowMs = Date.now()) {
  if (!isoString) return "Recently";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "Recently";

  const diffSec = Math.floor((nowMs - d.getTime()) / 1000);
  if (diffSec < 60) return "just now";

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;

  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return "yesterday";
  if (diffDays < 30) return `${diffDays}d ago`;

  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function getCardSubtitle(nb) {
  const desc = typeof nb?.description === "string" ? nb.description.trim() : "";
  if (desc) return desc;

  const snippet =
    typeof nb?.stats?.overview_snippet === "string"
      ? nb.stats.overview_snippet.trim()
      : "";
  if (snippet) return snippet;

  return "Add a repository or document to start grounded Q&A.";
}

export function formatSourceSummary(nb) {
  const stats = nb?.stats || {};
  const repoCount = Number(
    stats.repo_count ?? 0
  );
  const docCount = Number(
    stats.document_count ?? 0
  );
  const totalSources = Number(
    stats.source_count ?? nb?.source_count ?? repoCount + docCount
  );
  const chunkCount = Number(stats.chunk_count ?? 0);

  const parts = [];
  if (repoCount > 0) {
    parts.push(`${repoCount} ${repoCount === 1 ? "repo" : "repos"}`);
  }
  if (docCount > 0) {
    parts.push(`${docCount} ${docCount === 1 ? "doc" : "docs"}`);
  }
  if (parts.length === 0 && totalSources > 0) {
    parts.push(`${totalSources} ${totalSources === 1 ? "source" : "sources"}`);
  }
  if (parts.length === 0) {
    parts.push("0 sources");
  }
  if (chunkCount > 0) {
    parts.push(`${NUMBER_FMT.format(chunkCount)} chunks`);
  }
  return parts.join(" · ");
}

export function selectContinueNotebook(notebooks) {
  if (!Array.isArray(notebooks) || notebooks.length === 0) return null;
  let best = notebooks[0];
  let bestMs = Date.parse(getNotebookActivityIso(best)) || 0;

  for (let i = 1; i < notebooks.length; i += 1) {
    const candidate = notebooks[i];
    const ms = Date.parse(getNotebookActivityIso(candidate)) || 0;
    if (ms > bestMs) {
      best = candidate;
      bestMs = ms;
    }
  }
  return best;
}

export function filterAndSortNotebooks(
  notebooks,
  { searchQuery = "", sortBy = "recent", excludeId = null } = {}
) {
  if (!Array.isArray(notebooks)) return [];
  const q = String(searchQuery || "").trim().toLowerCase();

  const filtered = notebooks.filter((nb) => {
    if (!nb) return false;
    if (excludeId && nb.id === excludeId) return false;
    if (!q) return true;
    const title = String(nb.title || "").toLowerCase();
    const desc = String(nb.description || "").toLowerCase();
    const snippet = String(nb.stats?.overview_snippet || "").toLowerCase();
    return title.includes(q) || desc.includes(q) || snippet.includes(q);
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortBy === "name") {
      return String(a.title || "").localeCompare(String(b.title || ""));
    }
    if (sortBy === "sources") {
      const sa = Number(a.stats?.source_count ?? a.source_count ?? 0);
      const sb = Number(b.stats?.source_count ?? b.source_count ?? 0);
      if (sb !== sa) return sb - sa;
    }
    const ta = Date.parse(getNotebookActivityIso(a)) || 0;
    const tb = Date.parse(getNotebookActivityIso(b)) || 0;
    return tb - ta;
  });
  return sorted;
}

export function suggestTitleFromInput({ mode, repoUrl = "", fileName = "" }) {
  if (mode === "repo") {
    const clean = String(repoUrl || "")
      .trim()
      .replace(/\/+$/, "")
      .replace(/\.git$/i, "");
    const parts = clean.split("/").filter(Boolean);
    if (parts.length >= 2) {
      return parts[parts.length - 1].slice(0, 80);
    }
    return "";
  }
  if (mode === "document" && fileName) {
    return String(fileName)
      .replace(/\.[A-Za-z0-9]{1,8}$/, "")
      .replace(/[_-]+/g, " ")
      .trim()
      .slice(0, 80);
  }
  return "";
}

export function pickClosestMeterKey(meters) {
  if (!Array.isArray(meters) || meters.length === 0) return null;
  let bestKey = meters[0].key;
  let bestRatio = -1;
  for (const m of meters) {
    const limit = Math.max(1, Number(m.limit || 1));
    const used = Math.max(0, Number(m.used || 0));
    const ratio = used / limit;
    if (ratio > bestRatio) {
      bestRatio = ratio;
      bestKey = m.key;
    }
  }
  return bestKey;
}

export function readDashboardPrefs() {
  if (typeof window === "undefined") {
    return { sortBy: "recent", viewMode: "grid" };
  }
  try {
    const raw = window.localStorage.getItem(DASHBOARD_PREFS_KEY);
    if (!raw) return { sortBy: "recent", viewMode: "grid" };
    const parsed = JSON.parse(raw);
    const sortBy = ["recent", "name", "sources"].includes(parsed?.sortBy)
      ? parsed.sortBy
      : "recent";
    const viewMode = ["grid", "list"].includes(parsed?.viewMode)
      ? parsed.viewMode
      : "grid";
    return { sortBy, viewMode };
  } catch {
    return { sortBy: "recent", viewMode: "grid" };
  }
}

export function writeDashboardPrefs(prefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DASHBOARD_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function readSidebarCollapsed() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(collapsed) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
  } catch {
    // Ignore storage errors
  }
}
