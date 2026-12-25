import { createClient } from "@/lib/supabase/client";

/**
 * Auth-aware API wrapper for the RepoGPT v1 backend.
 * Attaches Supabase Bearer access_token from the SSR session cookie, handles
 * 401 by signing out and redirecting to /login, and maps HTTP errors cleanly.
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function isBackendWakingError(err) {
  if (!err) return false;
  if (err instanceof ApiError) {
    return err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504;
  }
  return false;
}

export async function checkBackendHealth(timeoutMs = 5000) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(`${API_BASE_URL}/health`, {
      method: "GET",
      signal: controller?.signal,
    });
    return { ok: Boolean(res?.ok), status: res?.status || 0 };
  } catch {
    return { ok: false, status: 0 };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function formatErrorDetail(detail, fallback) {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail.map((e) => (e && e.msg ? e.msg : String(e))).join("; ");
  }
  if (typeof detail === "object" && detail !== null) {
    try {
      return JSON.stringify(detail);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function getFriendlyStatusMessage(status, detail) {
  const parsedDetail = formatErrorDetail(detail, "").trim();

  if (status === 401) {
    return "Your session has expired. Please sign in again.";
  }
  if (status === 404) {
    if (!parsedDetail || parsedDetail.toLowerCase() === "not found") {
      return "The requested item was not found.";
    }
    return parsedDetail;
  }
  if (status === 409) {
    return (
      parsedDetail ||
      "This action conflicts with workspace rules or limits. Please review and try again."
    );
  }
  if (status === 413) {
    return parsedDetail || "File exceeds the maximum upload limit.";
  }
  if (status === 422) {
    return parsedDetail || "Invalid input or unreadable document.";
  }
  if (status === 429) {
    return parsedDetail || "Rate limit reached. Please try again shortly.";
  }
  if (status === 503) {
    return (
      parsedDetail ||
      "The service is temporarily unavailable. Please try again in a moment."
    );
  }

  return parsedDetail || `Request failed (${status})`;
}

function redirectToLogin() {
  if (typeof window === "undefined" || !window.location) return;
  if (typeof window.location.assign === "function") {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  } else {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login";
  }
}

async function getAccessToken() {
  try {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch {
    return null;
  }
}

async function signOutOnUnauthorized() {
  try {
    const supabase = createClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore sign-out errors during forced 401 cleanup
  }
  redirectToLogin();
}

/**
 * Authenticated fetch wrapper for `/api/v1/*`.
 * Sends JSON by default unless body is FormData.
 */
export async function apiFetch(path, opts = {}) {
  const { headers: optHeaders, token: explicitToken, ...restOpts } = opts;
  const isFormData =
    typeof FormData !== "undefined" && restOpts.body instanceof FormData;

  const headers = isFormData
    ? { ...(optHeaders || {}) }
    : { "Content-Type": "application/json", ...(optHeaders || {}) };

  const token = explicitToken !== undefined ? explicitToken : await getAccessToken();
  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...restOpts,
      headers,
    });
  } catch {
    throw new ApiError(
      "Could not reach the backend. Is it running at " + API_BASE_URL + "?",
      0
    );
  }

  if (res.status === 401) {
    await signOutOnUnauthorized();
    throw new ApiError(getFriendlyStatusMessage(401, null), 401);
  }

  let data = null;
  if (res.status !== 204) {
    data = await res.json().catch(() => null);
  }

  if (!res.ok) {
    const message = getFriendlyStatusMessage(res.status, data?.detail);
    throw new ApiError(message, res.status);
  }

  return data;
}

// ---------------------------------------------------------------------------
// v1 Authenticated Workspace API Helpers
// ---------------------------------------------------------------------------

export function getMe() {
  return apiFetch("/api/v1/me", { method: "GET" });
}

export function deleteMyData() {
  return apiFetch("/api/v1/me/data", { method: "DELETE" });
}

export function listNotebooks() {
  return apiFetch("/api/v1/notebooks", { method: "GET" });
}

export function createNotebook({ title, description = null }) {
  return apiFetch("/api/v1/notebooks", {
    method: "POST",
    body: JSON.stringify({ title, description }),
  });
}

export function getNotebook(notebookId) {
  return apiFetch(`/api/v1/notebooks/${encodeURIComponent(notebookId)}`, {
    method: "GET",
  });
}

export function updateNotebook(notebookId, { title, description }) {
  const payload = {};
  if (title !== undefined) payload.title = title;
  if (description !== undefined) payload.description = description;
  return apiFetch(`/api/v1/notebooks/${encodeURIComponent(notebookId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteNotebook(notebookId) {
  return apiFetch(`/api/v1/notebooks/${encodeURIComponent(notebookId)}`, {
    method: "DELETE",
  });
}

export function listSources(notebookId) {
  return apiFetch(
    `/api/v1/notebooks/${encodeURIComponent(notebookId)}/sources`,
    { method: "GET" }
  );
}

export function ingestRepoSource(notebookId, githubUrl) {
  return apiFetch(
    `/api/v1/notebooks/${encodeURIComponent(notebookId)}/sources/repo`,
    {
      method: "POST",
      body: JSON.stringify({ github_url: githubUrl }),
    }
  );
}

export function ingestDocumentSource(notebookId, file) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch(
    `/api/v1/notebooks/${encodeURIComponent(notebookId)}/sources/document`,
    {
      method: "POST",
      body: formData,
    }
  );
}

export function getSourceStatus(sourceId) {
  return apiFetch(`/api/v1/sources/${encodeURIComponent(sourceId)}/status`, {
    method: "GET",
  });
}

export function getSourceFile(sourceId, path) {
  return apiFetch(
    `/api/v1/sources/${encodeURIComponent(sourceId)}/file?path=${encodeURIComponent(path)}`,
    { method: "GET" }
  );
}

export function updateSource(sourceId, { enabled, title }) {
  const payload = {};
  if (enabled !== undefined) payload.enabled = enabled;
  if (title !== undefined) payload.title = title;
  return apiFetch(`/api/v1/sources/${encodeURIComponent(sourceId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteSource(sourceId) {
  return apiFetch(`/api/v1/sources/${encodeURIComponent(sourceId)}`, {
    method: "DELETE",
  });
}

export function listMessages(notebookId) {
  return apiFetch(
    `/api/v1/notebooks/${encodeURIComponent(notebookId)}/messages`,
    { method: "GET" }
  );
}

export function chatNotebook(notebookId, { question, history = [], topK = 8 }) {
  return apiFetch(
    `/api/v1/notebooks/${encodeURIComponent(notebookId)}/chat`,
    {
      method: "POST",
      body: JSON.stringify({ question, history, top_k: topK }),
    }
  );
}

export function listNotes(notebookId) {
  return apiFetch(
    `/api/v1/notebooks/${encodeURIComponent(notebookId)}/notes`,
    { method: "GET" }
  );
}

export function createNote(notebookId, { content, origin_message_id = null }) {
  return apiFetch(
    `/api/v1/notebooks/${encodeURIComponent(notebookId)}/notes`,
    {
      method: "POST",
      body: JSON.stringify({ content, origin_message_id }),
    }
  );
}

export function deleteNote(noteId) {
  return apiFetch(`/api/v1/notes/${encodeURIComponent(noteId)}`, {
    method: "DELETE",
  });
}

export function clearMessages(notebookId) {
  return apiFetch(
    `/api/v1/notebooks/${encodeURIComponent(notebookId)}/messages`,
    { method: "DELETE" }
  );
}

export function getArtifact(notebookId, kind, sourceId = null) {
  const query = sourceId ? `?source_id=${encodeURIComponent(sourceId)}` : "";
  return apiFetch(
    `/api/v1/notebooks/${encodeURIComponent(notebookId)}/artifacts/${encodeURIComponent(kind)}${query}`,
    { method: "GET" }
  );
}

export function generateArtifact(notebookId, kind, body = null) {
  const opts = { method: "POST" };
  if (body && typeof body === "object") {
    opts.body = JSON.stringify(body);
  }
  return apiFetch(
    `/api/v1/notebooks/${encodeURIComponent(notebookId)}/artifacts/${encodeURIComponent(kind)}`,
    opts
  );
}

export function getMindMap(notebookId) {
  return getArtifact(notebookId, "mindmap");
}

export function generateMindMap(notebookId) {
  return generateArtifact(notebookId, "mindmap");
}

export function getArchitecture(notebookId, sourceId = null) {
  return getArtifact(notebookId, "architecture", sourceId);
}

export function generateArchitecture(notebookId, sourceId = null) {
  return generateArtifact(
    notebookId,
    "architecture",
    sourceId ? { source_id: sourceId } : null
  );
}
