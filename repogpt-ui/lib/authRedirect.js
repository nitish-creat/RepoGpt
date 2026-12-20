const DEFAULT_REDIRECT = "/app";

/**
 * Sanitize an OAuth `next` redirect parameter so only safe same-origin
 * relative paths are allowed. External URLs, protocol-relative URLs,
 * backslashes, and control characters fall back to "/app".
 */
export function sanitizeRedirectPath(nextPath, fallback = DEFAULT_REDIRECT) {
  if (typeof nextPath !== "string") return fallback;
  const trimmed = nextPath.trim();
  if (!trimmed) return fallback;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (trimmed.includes("\\") || /[\r\n\t]/.test(trimmed)) return fallback;

  try {
    const parsed = new URL(trimmed, "https://example.invalid");
    if (parsed.origin !== "https://example.invalid") return fallback;
    const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (!normalized.startsWith("/") || normalized.startsWith("//")) {
      return fallback;
    }
    if (normalized.startsWith("/auth/")) return fallback;
    return normalized;
  } catch {
    return fallback;
  }
}
