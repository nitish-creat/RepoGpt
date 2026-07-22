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

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      headers: { "Content-Type": "application/json" },
      ...options,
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
    throw new ApiError(data?.detail || `Request failed (${res.status})`, res.status);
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
export function queryRepo(repoId, question, topK = 5) {
  return request("/api/query", {
    method: "POST",
    body: JSON.stringify({ repo_id: repoId, question, top_k: topK }),
  });
}

export { ApiError };
