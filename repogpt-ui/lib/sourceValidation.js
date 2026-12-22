const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

export const ALLOWED_DOCUMENT_EXTENSIONS = [".pdf", ".docx", ".txt", ".md"];
export const MAX_DOCUMENT_UPLOAD_MB = 10;

/**
 * Validates that rawUrl points strictly to https://github.com/<owner>/<repo>.
 * Strips optional trailing slashes and ".git".
 */
export function validateGitHubRepoUrl(rawUrl) {
  if (typeof rawUrl !== "string") {
    return { valid: false, error: "Enter a GitHub repository URL." };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: "Enter a GitHub repository URL." };
  }
  if (/\s/.test(trimmed)) {
    return { valid: false, error: "URL must not contain spaces." };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: "Use format https://github.com/<owner>/<repo>.",
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      valid: false,
      error: "Only https://github.com/<owner>/<repo> URLs are allowed.",
    };
  }
  if (parsed.username || parsed.password || parsed.port) {
    return {
      valid: false,
      error: "URL must not include credentials or a custom port.",
    };
  }
  if (parsed.hostname.toLowerCase() !== "github.com") {
    return {
      valid: false,
      error: "Only public github.com repositories are supported.",
    };
  }
  if (parsed.search || parsed.hash) {
    return {
      valid: false,
      error: "Remove query parameters or #fragments from the GitHub URL.",
    };
  }

  let path = parsed.pathname.replace(/\/+$/, "");
  if (path.endsWith(".git")) {
    path = path.slice(0, -4).replace(/\/+$/, "");
  }

  const parts = path.split("/").filter(Boolean);
  if (parts.length !== 2) {
    return {
      valid: false,
      error: "Use format https://github.com/<owner>/<repo>.",
    };
  }

  const [owner, repo] = parts;
  if (
    owner === "." ||
    owner === ".." ||
    repo === "." ||
    repo === ".." ||
    repo.includes("..") ||
    !OWNER_RE.test(owner) ||
    !REPO_RE.test(repo)
  ) {
    return {
      valid: false,
      error: "Invalid GitHub owner or repository name.",
    };
  }

  return {
    valid: true,
    normalizedUrl: `https://github.com/${owner}/${repo}`,
  };
}

/**
 * Validates extension, non-empty size, and client 10 MB cap before uploading.
 */
export function validateDocumentFile(file, maxMb = MAX_DOCUMENT_UPLOAD_MB) {
  if (!file || typeof file.name !== "string") {
    return { valid: false, error: "Select a document file to upload." };
  }
  const dotIdx = file.name.lastIndexOf(".");
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : "";
  if (!ALLOWED_DOCUMENT_EXTENSIONS.includes(ext)) {
    return {
      valid: false,
      error: "Unsupported file format. Choose .pdf, .docx, .txt, or .md.",
    };
  }
  if (file.size === 0) {
    return { valid: false, error: "Uploaded file is empty." };
  }
  const maxBytes = maxMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `File exceeds the ${maxMb} MB maximum upload limit.`,
    };
  }
  return { valid: true };
}

/**
 * Maps ingestion API status codes to friendly workspace error messages.
 */
export function formatIngestError(err) {
  if (!err) return "Failed to add source. Please try again.";
  const status = err.status;
  if (status === 409) {
    return (
      err.message ||
      "Notebook limit reached (max 5 sources) or this repository is already added."
    );
  }
  if (status === 429) {
    return (
      err.message ||
      "Too many concurrent ingestion jobs right now. Please try again shortly."
    );
  }
  if (status === 413) {
    return `File exceeds the ${MAX_DOCUMENT_UPLOAD_MB} MB upload limit.`;
  }
  if (status === 422) {
    return err.message || "Could not process this source. Check format or URL.";
  }
  if (status === 503) {
    return "Backend service is temporarily unavailable. Please try again shortly.";
  }
  if (status === 0) {
    return err.message || "Network error reaching backend.";
  }
  return err.message || "Could not add source. Please try again.";
}

/**
 * Maps notebook chat API errors to friendly in-chat error banners.
 */
export function formatChatError(err) {
  if (!err) return { message: "Could not send message.", retryable: true };
  const status = err.status;
  if (status === 409) {
    return { message: "Add and enable a source first", retryable: false };
  }
  if (status === 429) {
    return {
      message: "Daily limit reached, try again tomorrow",
      retryable: false,
    };
  }
  if (status === 503) {
    return {
      message:
        err.message ||
        "LLM service is temporarily unavailable or misconfigured. Please try again shortly.",
      retryable: true,
    };
  }
  if (status === 0) {
    return {
      message: err.message || "Network error reaching backend.",
      retryable: true,
    };
  }
  return {
    message: err.message || "Something went wrong generating the answer.",
    retryable: true,
  };
}
