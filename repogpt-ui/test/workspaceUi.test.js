import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { access_token: "tok" } } }),
      getUser: async () => ({ data: { user: { email: "dev@example.com" } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));

import SourceStatusChip from "@/components/notebooks/SourceStatusChip";
import SourcesPane from "@/components/notebooks/SourcesPane";
import ChatPane from "@/components/notebooks/ChatPane";
import StudioPane from "@/components/notebooks/StudioPane";
import CitationDrawer, {
  computeDisplayWindow,
  extractDocumentPageSection,
} from "@/components/notebooks/CitationDrawer";

describe("SourceStatusChip", () => {
  it("renders every source lifecycle status with queue position and stage/progress", () => {
    for (const status of ["pending", "processing", "ready", "failed"]) {
      const html = renderToStaticMarkup(
        React.createElement(SourceStatusChip, { status })
      );
      expect(html).toContain(`data-status="${status}"`);
    }
    const queuedHtml = renderToStaticMarkup(
      React.createElement(SourceStatusChip, { status: "pending", queuedPosition: 2 })
    );
    expect(queuedHtml).toContain("Queued (#2)");

    const procHtml = renderToStaticMarkup(
      React.createElement(SourceStatusChip, {
        status: "processing",
        stage: "embedding",
        progress: 65,
      })
    );
    expect(procHtml).toContain("Processing (embedding, 65%)");
  });
});

describe("SourcesPane", () => {
  it("renders queued, processing stage, ready toggle, failed Remove & retry, and leaves add input enabled", () => {
    const html = renderToStaticMarkup(
      React.createElement(SourcesPane, {
        sources: [
          {
            id: "s-queue",
            type: "repo",
            title: "org/queued-repo",
            status: "pending",
            progress: 0,
            stage: "queued",
            queued_position: 1,
            enabled: true,
            stats: {},
          },
          {
            id: "s-proc",
            type: "repo",
            title: "psf/requests",
            status: "processing",
            progress: 45,
            stage: "embedding",
            enabled: true,
            stats: {},
          },
          {
            id: "s-ready",
            type: "document",
            title: "spec.pdf",
            status: "ready",
            progress: 100,
            enabled: true,
            stats: { pages: 3, chunks: 5 },
          },
          {
            id: "s-fail",
            type: "repo",
            title: "org/broken",
            status: "failed",
            progress: 10,
            error: "Clone timeout",
            enabled: true,
            stats: {},
          },
        ],
        loading: false,
        error: "",
        actionError: "",
        isVisibleOnMobile: true,
      })
    );

    expect(html).toContain("Queued (#1)");
    expect(html).toContain("psf/requests");
    expect(html).toContain("4 / 15");
    expect(html).toContain("Processing (embedding, 45%)");
    expect(html).toContain("Generating embeddings (45%)");
    expect(html).toContain("3 pages · 5 chunks");
    expect(html).toContain("Clone timeout");
    expect(html).toContain("Remove &amp; retry");
    // Input box must NOT carry a disabled attribute while other sources are active/queued
    const inputTag = html.match(/<input[^>]*id="add-repo-url"[^>]*>/)?.[0] || "";
    expect(inputTag).toBeTruthy();
    expect(inputTag).not.toMatch(/\sdisabled(?=[=\s/>])/);
  });

  it("renders dynamic source limit counter, account usage note, and scrolls cleanly with 15 sources", () => {
    const fifteen = Array.from({ length: 15 }, (_, i) => ({
      id: `s-${i}`,
      type: i % 2 === 0 ? "repo" : "document",
      title: `org/source-${i}`,
      status: "ready",
      progress: 100,
      enabled: true,
      stats: { files: 10, pages: 2, chunks: 12 },
    }));
    const html = renderToStaticMarkup(
      React.createElement(SourcesPane, {
        sources: fifteen,
        maxSources: 15,
        usage: {
          sources: 15,
          chunks: 180,
          maxSourcesPerUser: 60,
          maxChunksPerUser: 30000,
        },
        loading: false,
        error: "",
        actionError: "",
        isVisibleOnMobile: true,
      })
    );
    expect(html).toContain("15 / 15");
    expect(html).toContain("Account: 15/60 sources");
    expect(html).toContain("180/30,000 chunks");
    expect(html).toContain("overflow-y-auto");
  });

  it("renders chunk-cap truncation note when chunks_truncated is true", () => {
    const html = renderToStaticMarkup(
      React.createElement(SourcesPane, {
        sources: [
          {
            id: "s-cap",
            type: "repo",
            title: "org/huge",
            status: "ready",
            progress: 100,
            enabled: true,
            stats: {
              files: 1622,
              chunks: 2500,
              chunks_truncated: true,
              note: "Indexed 1622 of 2107 files, chunk cap reached (2500/3699 chunks)",
            },
          },
        ],
        loading: false,
        error: "",
        actionError: "",
        isVisibleOnMobile: true,
      })
    );
    expect(html).toContain("Indexed 1622 of 2107 files, chunk cap reached");
  });

  it("renders calm Found in repo badge for tier=exists citations", () => {
    const html = renderToStaticMarkup(
      React.createElement(ChatPane, {
        messages: [
          {
            id: "m-exists",
            role: "assistant",
            content: "Also see Graph/BFS.cpp.",
            verification: { verified: false, tier: "exists", reason: "found_in_repo" },
            citations: [
              {
                source_id: "s-1",
                source_title: "org/huge",
                source_type: "repo",
                file_path: "Graph/BFS.cpp",
                start_line: 1,
                end_line: 15,
                verified: false,
                tier: "exists",
              },
            ],
          },
        ],
        loading: false,
        error: "",
        chatError: null,
        sending: false,
        hasActiveSources: true,
        multiSourceEnabled: false,
        isVisibleOnMobile: true,
      })
    );
    expect(html).toContain("Found in repo");
    expect(html).not.toContain("Unverified citations");
    expect(html).toContain("Graph/BFS.cpp:1-15");
  });
});

describe("ChatPane", () => {
  it("disables composer with Add and enable a source first when no active sources", () => {
    const html = renderToStaticMarkup(
      React.createElement(ChatPane, {
        messages: [],
        loading: false,
        error: "",
        chatError: null,
        sending: false,
        hasActiveSources: false,
        multiSourceEnabled: false,
        isVisibleOnMobile: true,
      })
    );

    expect(html).toContain("Add and enable a source first");
    expect(html).toContain("Give me an overview");
  });

  it("renders optimistic user bubble, thinking indicator, verification badge, citations, and 429 error", () => {
    const html = renderToStaticMarkup(
      React.createElement(ChatPane, {
        messages: [
          {
            id: "m-1",
            role: "user",
            content: "Where is auth handled?",
            _optimistic: true,
          },
          {
            id: "m-2",
            role: "assistant",
            content: "Handled in `auth.py`.",
            verification: { verified: true, reason: "ok" },
            citations: [
              {
                source_id: "s-1",
                source_title: "psf/requests",
                source_type: "repo",
                file_path: "auth.py",
                start_line: 10,
                end_line: 25,
                verified: true,
              },
              {
                source_id: "s-2",
                source_title: "spec.pdf",
                source_type: "document",
                file_path: "spec.pdf",
                page: 3,
                start_line: 3,
                end_line: 3,
                verified: true,
              },
            ],
          },
        ],
        loading: false,
        error: "",
        chatError: {
          message: "Daily limit reached, try again tomorrow",
          retryable: false,
        },
        sending: true,
        hasActiveSources: true,
        multiSourceEnabled: true,
        isVisibleOnMobile: true,
      })
    );

    expect(html).toContain("Where is auth handled?");
    expect(html).toContain("Verified");
    expect(html).toContain("psf/requests · auth.py:10-25");
    expect(html).toContain("spec.pdf · p.3");
    expect(html).toContain("Thinking and verifying citations");
    expect(html).toContain("Daily limit reached, try again tomorrow");
  });
});

describe("CitationDrawer & helpers", () => {
  it("computes bounded display windows around cited range for huge files", () => {
    const win = computeDisplayWindow(5000, 1200, 1225, false);
    expect(win.truncated).toBe(true);
    expect(win.sliceStart).toBeLessThanOrEqual(1199);
    expect(win.sliceEnd).toBeGreaterThanOrEqual(1225);
    expect(win.sliceEnd - win.sliceStart).toBeLessThanOrEqual(450);
  });

  it("extracts exact page/section text for document citations", () => {
    const text = "--- Page 1 ---\nIntro here\n\n--- Page 2 ---\nTarget details";
    expect(extractDocumentPageSection(text, 2)).toEqual({
      pageNumber: 2,
      text: "Target details",
    });
  });

  it("renders open drawer metadata for a selected citation", () => {
    const html = renderToStaticMarkup(
      React.createElement(CitationDrawer, {
        citation: {
          source_id: "src-1",
          source_title: "nitish/repo",
          source_type: "repo",
          file_path: "app/auth.py",
          start_line: 12,
          end_line: 24,
        },
        onClose: () => {},
      })
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain("app/auth.py");
    expect(html).toContain("L12-L24");
    expect(html).toContain("nitish/repo");
  });
});

describe("StudioPane & Day 6 ChatPane controls", () => {
  it("renders empty states for Mind map and Architecture without Coming soon placeholders", () => {
    const html = renderToStaticMarkup(
      React.createElement(StudioPane, {
        hasActiveSources: false,
        overviewArtifact: { status: "none" },
        questionsArtifact: { status: "none" },
        briefingArtifact: { status: "none" },
        notes: [],
        notesLoading: false,
        notesError: "",
        noteActionError: "",
        noteDraft: "",
        addingNote: false,
        isVisibleOnMobile: true,
      })
    );
    expect(html).toContain("auto-generate an overview and suggested questions");
    expect(html).toContain("Mind map");
    expect(html).toContain("Architecture");
    expect(html).toContain("Add a GitHub repo to see its architecture.");
    expect(html).not.toContain("Coming soon");
    expect(html).toContain("No notes yet");
  });

  it("renders ready overview with stale banner, suggested questions, note checkboxes, and briefing card", () => {
    const html = renderToStaticMarkup(
      React.createElement(StudioPane, {
        hasActiveSources: true,
        overviewArtifact: {
          status: "ready",
          stale: true,
          generated_at: new Date().toISOString(),
          content: { markdown: "Summary text.\n\n## Key topics\n- Retrieval" },
        },
        questionsArtifact: {
          status: "ready",
          content: { questions: ["Where is retrieval defined?"] },
        },
        briefingArtifact: {
          status: "ready",
          content: { markdown: "## Summary\nBrief notes recap." },
        },
        notes: [
          { id: "n-1", content: "First note" },
          { id: "n-2", content: "Second note" },
        ],
        notesLoading: false,
        notesError: "",
        noteActionError: "",
        noteDraft: "",
        addingNote: false,
        isVisibleOnMobile: true,
      })
    );
    expect(html).toContain("Sources changed — Regenerate");
    expect(html).toContain("Generated just now");
    expect(html).toContain("Where is retrieval defined?");
    expect(html).toContain("Refresh");
    expect(html).toContain("Generate briefing");
    expect(html).toContain("Brief notes recap.");
    expect(html).toContain("Copy");
    expect(html).toContain("Save as note");
    expect(html).toContain("Include note in briefing");
  });

  it("renders pending skeleton and failed Retry states for overview", () => {
    const pendingHtml = renderToStaticMarkup(
      React.createElement(StudioPane, {
        hasActiveSources: true,
        overviewArtifact: { status: "pending" },
        questionsArtifact: { status: "pending" },
        briefingArtifact: { status: "pending" },
        notes: [{ id: "n-1", content: "Note" }],
        notesLoading: false,
        notesError: "",
        noteActionError: "",
        noteDraft: "",
        addingNote: false,
        isVisibleOnMobile: true,
      })
    );
    expect(pendingHtml).toContain("Generating overview");
    expect(pendingHtml).toContain("Generating briefing");

    const failedHtml = renderToStaticMarkup(
      React.createElement(StudioPane, {
        hasActiveSources: true,
        overviewArtifact: { status: "failed", error: "LLM rate limit reached." },
        questionsArtifact: { status: "failed", error: "Could not refresh." },
        briefingArtifact: { status: "failed", error: "Briefing failed." },
        notes: [{ id: "n-1", content: "Note" }],
        notesLoading: false,
        notesError: "",
        noteActionError: "",
        noteDraft: "",
        addingNote: false,
        isVisibleOnMobile: true,
      })
    );
    expect(failedHtml).toContain("LLM rate limit reached.");
    expect(failedHtml).toContain("Retry");
    expect(failedHtml).toContain("Briefing failed.");
  });

  it("renders dynamic suggested questions in ChatPane empty state plus Save to notes & Clear chat", () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(ChatPane, {
        messages: [],
        loading: false,
        error: "",
        chatError: null,
        sending: false,
        hasActiveSources: true,
        multiSourceEnabled: false,
        suggestedQuestions: ["How does sparse clone work?"],
        isVisibleOnMobile: true,
      })
    );
    expect(emptyHtml).toContain("How does sparse clone work?");
    expect(emptyHtml).not.toContain("Give me an overview");

    const msgHtml = renderToStaticMarkup(
      React.createElement(ChatPane, {
        messages: [
          { id: "m-1", role: "assistant", content: "Sparse clone skips blobs." },
        ],
        loading: false,
        error: "",
        chatError: null,
        sending: false,
        hasActiveSources: true,
        multiSourceEnabled: false,
        onSaveMessageToNotes: () => {},
        onClearChat: () => {},
        isVisibleOnMobile: true,
      })
    );
    expect(msgHtml).toContain("Save to notes");
    expect(msgHtml).toContain("Clear chat");
  });
});
