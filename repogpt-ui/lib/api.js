/**
 * Thin wrapper around the RepoGPT backend API.
 * Kept in one file so the base URL and error handling logic live in
 * exactly one place — every page imports from here instead of calling
 * fetch() directly, so a backend URL change or auth header only needs
 * to be added once.
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

class ApiError extends Error {
  constructor(message, status) {
    super(message);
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

async function request(path, options = {}) {
  let res;
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers = isFormData
    ? { ...(options.headers || {}) }
    : { "Content-Type": "application/json", ...(options.headers || {}) };

  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    // fetch() throws on network failure (backend not running, CORS block, etc.)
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
