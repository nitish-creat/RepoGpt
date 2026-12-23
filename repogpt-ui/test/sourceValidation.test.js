import { describe, expect, it } from "vitest";
import {
  buildChatHistoryTurns,
  formatChatError,
  formatIngestError,
  validateDocumentFile,
  validateGitHubRepoUrl,
} from "@/lib/sourceValidation";

describe("validateGitHubRepoUrl", () => {
  it("normalizes valid https github.com URLs", () => {
    expect(validateGitHubRepoUrl("https://github.com/psf/requests")).toEqual({
      valid: true,
      normalizedUrl: "https://github.com/psf/requests",
    });
    expect(validateGitHubRepoUrl(" https://github.com/psf/requests.git/ ")).toEqual({
      valid: true,
      normalizedUrl: "https://github.com/psf/requests",
    });
  });

  it("rejects http, non-github hosts, credentials, ports, and deep paths", () => {
    for (const bad of [
      "",
      "http://github.com/psf/requests",
      "https://gitlab.com/psf/requests",
      "https://user:pass@github.com/psf/requests",
      "https://github.com:8443/psf/requests",
      "https://github.com/psf",
      "https://github.com/psf/requests/tree/main",
      "https://github.com/psf/requests?tab=readme",
    ]) {
      const res = validateGitHubRepoUrl(bad);
      expect(res.valid).toBe(false);
    }
  });
});

describe("validateDocumentFile", () => {
  it("accepts allowed formats under 10 MB", () => {
    expect(validateDocumentFile({ name: "spec.pdf", size: 2048 }).valid).toBe(true);
    expect(validateDocumentFile({ name: "notes.md", size: 128 }).valid).toBe(true);
  });

  it("rejects unsupported formats, empty files, and >10 MB files", () => {
    expect(validateDocumentFile({ name: "payload.exe", size: 500 }).valid).toBe(false);
    expect(validateDocumentFile({ name: "empty.txt", size: 0 }).valid).toBe(false);
    expect(validateDocumentFile({ name: "huge.pdf", size: 11 * 1024 * 1024 }).valid).toBe(false);
  });
});

describe("error mappers", () => {
  it("maps chat status codes (409, 429, 503, network) accurately", () => {
    expect(formatChatError({ status: 409 })).toEqual({
      message: "Add and enable a source first",
      retryable: false,
    });
    expect(formatChatError({ status: 429 })).toEqual({
      message: "Daily limit reached, try again tomorrow",
      retryable: false,
    });
    expect(formatChatError({ status: 503, message: "LLM offline" }).retryable).toBe(true);
    expect(formatChatError({ status: 0, message: "Offline" }).retryable).toBe(true);
  });

  it("maps ingest status codes (409, 429, 413, 422, 503)", () => {
    expect(formatIngestError({ status: 429 })).toContain("Too many concurrent ingestion jobs");
    expect(formatIngestError({ status: 429 })).not.toContain("Wait for it to finish");
    expect(formatIngestError({ status: 413 })).toContain("10 MB");
    expect(formatIngestError({ status: 503 })).toContain("temporarily unavailable");
    expect(formatIngestError({ status: 409, message: "Duplicate repo" })).toContain("Duplicate repo");
    expect(formatIngestError({ status: 409 })).not.toContain("max 5");
    expect(formatIngestError({ status: 409 }, { maxSourcesPerNotebook: 15 })).toContain("max 15 sources");
  });
});

describe("buildChatHistoryTurns", () => {
  it("strips fenced code blocks and [source: ...] markers and truncates assistant/user turns", () => {
    const longProse = "Explain auth flow. ".repeat(160);
    const assistantMsg = `${longProse}[source: auth.py:1-12] \`\`\`py\ndef secret():\n  return 1\n\`\`\`\nTail note [source: api.js:4-9].`;
    const longUser = "U".repeat(1500);

    const turns = buildChatHistoryTurns([
      { role: "user", content: longUser },
      { role: "assistant", content: assistantMsg },
      { role: "user", content: "Optimistic draft", _optimistic: true },
    ]);

    expect(turns).toHaveLength(2);
    expect(turns[0].role).toBe("user");
    expect(turns[0].content.length).toBeLessThanOrEqual(1000);
    expect(turns[0].content.endsWith("…")).toBe(true);

    expect(turns[1].role).toBe("assistant");
    expect(turns[1].content.length).toBeLessThanOrEqual(1500);
    expect(turns[1].content.endsWith("…")).toBe(true);
    expect(turns[1].content).not.toContain("def secret()");
    expect(turns[1].content).not.toContain("[source:");
  });

  it("strips unclosed fences and citations even in short assistant replies and drops empty turns", () => {
    const turns = buildChatHistoryTurns([
      { role: "assistant", content: "Handled in auth [source: auth.py:10-20].\n```js\nconst x = 1;" },
      { role: "assistant", content: "```py\nonly_code()\n``` [source: only.py:1-1]" },
    ]);

    expect(turns).toEqual([
      { role: "assistant", content: "Handled in auth." },
    ]);
  });

  it("sends at most the last 6 non-optimistic turns", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      content: `Turn ${i}`,
    }));
    const turns = buildChatHistoryTurns(many);
    expect(turns).toHaveLength(6);
    expect(turns.map((t) => t.content)).toEqual([
      "Turn 4",
      "Turn 5",
      "Turn 6",
      "Turn 7",
      "Turn 8",
      "Turn 9",
    ]);
  });
});
