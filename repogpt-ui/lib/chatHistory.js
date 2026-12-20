/**
 * Centralised helpers for reading / writing chat history in localStorage.
 *
 * Storage layout:
 *   localStorage["repogpt_repo_history"]
 *       → JSON array of { repo_id, repo_url, label, last_active_at }
 *         sorted most-recent-first.
 *
 *   localStorage["repogpt_chat_messages_<repo_id>"]
 *       → JSON array of message objects for that specific repo.
 *
 * IMPORTANT — hydration safety (§5 point 3 in the handoff doc):
 *   Every function here accesses `localStorage` directly, so callers MUST
 *   only invoke them inside a `useEffect` (client-only, post-hydration).
 *   Never call these from a `useState` initializer or during render.
 */

const HISTORY_KEY = "repogpt_repo_history";
const MESSAGES_KEY_PREFIX = "repogpt_chat_messages_";

function safeSetItem(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // If quota exceeded, drop the oldest repo conversation to make room
    try {
      const history = getRepoHistory();
      if (history.length > 1) {
        const oldest = history[history.length - 1];
        deleteRepoHistory(oldest.repo_id);
        localStorage.setItem(key, value);
      }
    } catch {
      // Storage unavailable or full, fail safely without crashing
    }
  }
}

// ---------------------------------------------------------------------------
// Repo history list
// ---------------------------------------------------------------------------

/** Returns the full history array (most-recent-first). */
export function getRepoHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    // Entries without type (existing localStorage data) must be treated as "repo"
    return parsed.map((entry) => ({
      ...entry,
      type: entry.type || "repo",
    }));
  } catch {
    return [];
  }
}

/**
 * Add a new repo/document or bump an existing one to the top of the history list.
 *
 * @param {{ repo_id: string, repo_url?: string|null, type?: "repo"|"document", label?: string|null }} entry
 */
export function upsertRepoHistory({ repo_id, repo_url = null, type = "repo", label = null }) {
  const history = getRepoHistory();

  // Explicit label wins; deriveLabel only for repos
  const finalLabel = label || (repo_url ? deriveLabel(repo_url) : repo_id);

  // Remove any prior entry for this repo/document so we can re-insert at the top.
  const filtered = history.filter((h) => h.repo_id !== repo_id);

  filtered.unshift({
    repo_id,
    repo_url: repo_url || null,
    type: type || "repo",
    label: finalLabel,
    last_active_at: new Date().toISOString(),
  });

  safeSetItem(HISTORY_KEY, JSON.stringify(filtered));
}

/**
 * Update `last_active_at` for an existing repo without changing its position
 * (or add it if missing — defensive).
 */
export function touchRepoHistory(repo_id) {
  const history = getRepoHistory();
  const idx = history.findIndex((h) => h.repo_id === repo_id);
  if (idx >= 0) {
    history[idx].last_active_at = new Date().toISOString();
    // Move to the top so "most recently active" stays sorted.
    const [entry] = history.splice(idx, 1);
    history.unshift(entry);
    safeSetItem(HISTORY_KEY, JSON.stringify(history));
  }
}

/**
 * Remove a repo from the history list and delete its saved messages.
 * Returns the updated history array so the caller can set state
 * without a separate getRepoHistory() call.
 */
export function deleteRepoHistory(repo_id) {
  const history = getRepoHistory().filter((h) => h.repo_id !== repo_id);
  safeSetItem(HISTORY_KEY, JSON.stringify(history));
  clearRepoMessages(repo_id);
  return history;
}

// ---------------------------------------------------------------------------
// Per-repo chat messages
// ---------------------------------------------------------------------------

/** Get saved messages for a specific repo. */
export function getRepoMessages(repo_id) {
  try {
    const raw = localStorage.getItem(MESSAGES_KEY_PREFIX + repo_id);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/** Save messages for a specific repo. */
export function setRepoMessages(repo_id, messages) {
  safeSetItem(
    MESSAGES_KEY_PREFIX + repo_id,
    JSON.stringify(messages),
  );
}

/** Remove messages for a specific repo (used when clearing). */
export function clearRepoMessages(repo_id) {
  localStorage.removeItem(MESSAGES_KEY_PREFIX + repo_id);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function deriveLabel(repoUrl) {
  try {
    const url = new URL(repoUrl);
    // pathname is typically "/owner/repo" or "/owner/repo.git"
    const parts = url.pathname.replace(/\.git$/, "").split("/").filter(Boolean);
    if (parts.length >= 2) return `${parts[0]}/${parts[1]}`;
    if (parts.length === 1) return parts[0];
    return repoUrl;
  } catch {
    return repoUrl;
  }
}
