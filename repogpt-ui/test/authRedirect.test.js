import { describe, expect, it } from "vitest";
import { sanitizeRedirectPath } from "@/lib/authRedirect";

describe("sanitizeRedirectPath", () => {
  it("allows safe same-origin relative paths", () => {
    expect(sanitizeRedirectPath("/app")).toBe("/app");
    expect(sanitizeRedirectPath("/app/notebooks/123?tab=notes")).toBe(
      "/app/notebooks/123?tab=notes"
    );
    expect(sanitizeRedirectPath("/chat?repo_id=abc")).toBe("/chat?repo_id=abc");
  });

  it("rejects external URLs and protocol-relative redirects", () => {
    expect(sanitizeRedirectPath("https://evil.com/steal")).toBe("/app");
    expect(sanitizeRedirectPath("http://evil.com")).toBe("/app");
    expect(sanitizeRedirectPath("//evil.com/phish")).toBe("/app");
    expect(sanitizeRedirectPath("///evil.com")).toBe("/app");
  });

  it("rejects backslash, javascript, auth loop, and empty inputs", () => {
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/app");
    expect(sanitizeRedirectPath("javascript:alert(1)")).toBe("/app");
    expect(sanitizeRedirectPath("/auth/callback?code=123")).toBe("/app");
    expect(sanitizeRedirectPath("")).toBe("/app");
    expect(sanitizeRedirectPath(null)).toBe("/app");
    expect(sanitizeRedirectPath(undefined)).toBe("/app");
  });
});
