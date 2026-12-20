import { createClient } from "@/lib/supabase/client";

/**
 * Thin wrapper around the RepoGPT backend API.
 * Kept in one file so the base URL, auth token injection, and error handling
 * live in one place.
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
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
      "This action conflicts with your current workspace limits. Please review and try again."
    );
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
    window.location.assign("/login");
  } else {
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
 * Auth-aware fetch wrapper for the authenticated v1 API.
 * Attaches Supabase Bearer access_token, parses JSON responses,
 * handles 401 by signing out and redirecting to /login, and maps
 * HTTP errors into ApiError { status, message }.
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

// ---------------------------------------------------------------------------
// Legacy Repo / Document Chat API Helpers (kept working on /legacy, /chat, /processing)
// ---------------------------------------------------------------------------

async function request(path, options = {}) {
  let res;
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers = isFormData
    ? { ...(options.headers || {}) }
    : { "Content-Type": "application/json", ...(options.headers || {}) };

  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      "Could not reach the backend. Is it running at " + API_BASE_URL + "?",
      0
    );
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const fallback = `Request failed (${res.status})`;
    const message = formatErrorDetail(data?.detail, fallback) || fallback;
    throw new ApiError(message, res.status);
  }

  return data;
}

/** Phase 1-6: clone, filter, parse, chunk, embed, store a repo. */
export function ingestRepo(repoUrl) {
  return request("/api/ingest/repo", {
    method: "POST",
    body: JSON.stringify({ repo_url: repoUrl }),
  });
}

/** Phase 7-11: embed the question, retrieve chunks, call the LLM, verify. */
export function queryRepo(repoId, question, topK = 8, history = []) {
  return request("/api/query", {
    method: "POST",
    body: JSON.stringify({ repo_id: repoId, question, top_k: topK, history }),
  });
}

/** Fetch raw content of a specific file in a repo. */
export function getFileContent(repoId, filePath) {
  return request(
    `/api/repo/${encodeURIComponent(repoId)}/file?path=${encodeURIComponent(filePath)}`,
    {
      method: "GET",
    }
  );
}

/** Delete a repo's backend data (ChromaDB collection + cloned files). */
export function deleteRepo(repoId) {
  return request(`/api/repo/${encodeURIComponent(repoId)}`, {
    method: "DELETE",
  });
}

/** Upload and ingest a document (PDF, DOCX, TXT, MD). */
export function uploadDocument(file) {
  const formData = new FormData();
  formData.append("file", file);
  return request("/api/documents/upload", {
    method: "POST",
    body: formData,
  });
}

export { ApiError };
