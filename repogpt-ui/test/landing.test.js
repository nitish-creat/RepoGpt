import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => ({
  Geist: () => ({ variable: "--font-next-brand-sans" }),
  Geist_Mono: () => ({ variable: "--font-next-brand-mono" }),
  Instrument_Serif: () => ({ variable: "--font-next-brand-serif" }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }) =>
    React.createElement("a", { href, ...props }, children),
}));

import HomePage from "@/app/page";
import NotFound from "@/app/not-found";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";
import Hero from "@/components/marketing/Hero";
import HeroCodeField from "@/components/marketing/HeroCodeField";
import HeroInspectPanel, {
  getHeroPanelStaticMode,
} from "@/components/marketing/HeroInspectPanel";
import PinnedStory from "@/components/marketing/PinnedStory";
import { HERO_PANEL_DATA } from "@/lib/heroPanelData";
import {
  HERO_INSPECT_SNIPPETS,
  LOGIN_INSPECT_SNIPPET,
} from "@/lib/inspectSnippets";
import { HERO_COPY, STORY_SCENES } from "@/lib/marketingContent";

const BANNED_WORDS =
  /\b(seamless|seamlessly|unlock|revolutionize|supercharge|empower|next-gen)\b/i;
const FAKE_TRUST_WORDS =
  /\b(testimonial|testimonials|trusted\s+by|users|customers)\b/i;

const escapeHtml = (s) => s.replace(/'/g, "&#x27;");

describe("UI3 Dark Scroll Story landing checks", () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  });

  it("removes obsolete UI1/UI2 files and keeps three/xyflow out of landing", () => {
    const removed = [
      "components/marketing/MascotCanvas.js",
      "components/marketing/MascotFallback.js",
      "components/marketing/HeroVisual.js",
      "components/marketing/StoryChapters.js",
      "components/marketing/ChapterVisuals.js",
      "components/marketing/TiltCard.js",
      "components/marketing/ResultsSection.js",
      "components/marketing/Reveal.js",
      "components/marketing/ChatMockup.js",
      "components/marketing/Features.js",
    ];
    for (const rel of removed) {
      expect(
        fs.existsSync(path.resolve(process.cwd(), rel)),
        `${rel} should be removed`
      ).toBe(false);
    }

    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "package.json"), "utf-8")
    );
    expect(pkg.dependencies.three).toBeUndefined();
    expect(pkg.dependencies.gsap).toBe("3.15.1");
    expect(pkg.dependencies.lenis).toBe("1.3.30");

    const marketingDir = path.resolve(process.cwd(), "components/marketing");
    for (const file of fs.readdirSync(marketingDir)) {
      if (!file.endsWith(".js")) continue;
      const src = fs.readFileSync(path.join(marketingDir, file), "utf-8");
      expect(src).not.toMatch(/@xyflow\/react/);
      expect(src).not.toMatch(/@dagrejs\/dagre/);
      expect(src).not.toMatch(/from\s+["']three["']/);
    }
  });

  it("verifies inspectSnippets.js lines match actual repository files on disk", () => {
    const repoRoot = path.resolve(process.cwd(), "..");
    let totalLines = 0;

    for (const snippet of HERO_INSPECT_SNIPPETS) {
      const fullPath = path.join(repoRoot, snippet.path);
      expect(fs.existsSync(fullPath), `${snippet.path} should exist`).toBe(true);
      const diskLines = fs
        .readFileSync(fullPath, "utf-8")
        .replace(/\r\n/g, "\n")
        .split("\n");

      snippet.lines.forEach((lineText, idx) => {
        const oneBasedLine = snippet.startLine + idx;
        expect(
          diskLines[oneBasedLine - 1],
          `${snippet.path}:${oneBasedLine} mismatch`
        ).toBe(lineText);
      });
      totalLines += snippet.lines.length;
    }

    expect(totalLines).toBeGreaterThanOrEqual(25);
    expect(totalLines).toBeLessThanOrEqual(45);
    expect(LOGIN_INSPECT_SNIPPET.lines.length).toBeGreaterThanOrEqual(5);

    // Also verify UI3b HeroInspectPanel source lines against disk
    const panelPath = path.join(repoRoot, HERO_PANEL_DATA.source.path);
    expect(fs.existsSync(panelPath)).toBe(true);
    const panelDiskLines = fs
      .readFileSync(panelPath, "utf-8")
      .replace(/\r\n/g, "\n")
      .split("\n");
    HERO_PANEL_DATA.source.lines.forEach((lineText, idx) => {
      const lineNo = HERO_PANEL_DATA.source.startLine + idx;
      expect(
        panelDiskLines[lineNo - 1],
        `${HERO_PANEL_DATA.source.path}:${lineNo} mismatch`
      ).toBe(lineText);
    });
  });

  it("keeps marketing copy free of banned hype buzzwords and fake-trust phrases", () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), "lib/marketingContent.js"),
      "utf-8"
    );
    expect(src).not.toMatch(BANNED_WORDS);
    expect(src).not.toMatch(FAKE_TRUST_WORDS);
  });

  it("renders Hero with one H1, live inspect panel, one solid primary button, and stats outside code field", () => {
    const codeFieldHtml = renderToStaticMarkup(React.createElement(HeroCodeField));
    expect(codeFieldHtml).toContain('data-testid="hero-code-field"');
    expect(codeFieldHtml).not.toContain("measured on our eval set");
    expect(codeFieldHtml).not.toContain("citations verified");
    expect(codeFieldHtml).not.toContain("right file in top 3");

    const html = renderToStaticMarkup(React.createElement(Hero));
    const h1s = html.match(/<h1\b/g) || [];
    expect(h1s).toHaveLength(1);
    expect(html).toContain(HERO_COPY.headlineBefore.trim());
    expect(html).toContain(HERO_COPY.headlineAccent);
    expect(html).toContain(HERO_COPY.primaryCta);
    expect(html).toContain('href="/app"');
    expect(html).toContain(HERO_COPY.secondaryLink);
    expect(html).toContain('href="#story"');

    // Only one solid white primary button in Hero
    const primaryMatches = html.match(/bg-white text-\[#07080A\]/g) || [];
    expect(primaryMatches).toHaveLength(1);

    // Hero panel starts statically in verified state on SSR / reduced-motion and holds real Q&A + source
    expect(html).toContain('data-testid="hero-inspect-panel"');
    expect(html).toContain('data-panel-phase="verified"');
    expect(html).toContain(HERO_PANEL_DATA.question);
    expect(html).toContain(HERO_PANEL_DATA.citationTag);
    expect(html).toContain("Citation verified");

    // Stats live in hero-eval-stats container below panel, 99.5% blue + 88.6% white
    expect(html).toContain('data-testid="hero-eval-stats"');
    expect(html).toContain("99");
    expect(html).toContain("5%");
    expect(html).toContain("88");
    expect(html).toContain("6%");
    expect(html).toContain("measured on our eval set");

    globalThis.window = {
      matchMedia: (q) => ({ matches: q.includes("prefers-reduced-motion") }),
    };
    expect(getHeroPanelStaticMode()).toBe(true);
    const reducedPanelHtml = renderToStaticMarkup(React.createElement(HeroInspectPanel));
    expect(reducedPanelHtml).toContain('data-panel-phase="verified"');

    globalThis.window = {
      innerWidth: 1440,
      matchMedia: (q) => ({ matches: q.includes("pointer: fine") }),
    };
    expect(getHeroPanelStaticMode()).toBe(false);
  });

  it("renders all 5 scenes statically stacked when SSR / reduced-motion is active", () => {
    globalThis.window = {
      innerWidth: 1440,
      matchMedia: (q) => ({
        matches: q.includes("prefers-reduced-motion"),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    const html = renderToStaticMarkup(React.createElement(PinnedStory));
    expect(html).toContain('data-story-mode="stacked"');
    for (const scene of STORY_SCENES) {
      expect(html).toContain(escapeHtml(scene.headline));
      expect(html).toContain(escapeHtml(scene.benefit));
    }
    expect(html).toContain("measured locally");
  });

  it("renders full dark landing, Privacy, Terms, and NotFound cleanly without buzzwords", () => {
    delete globalThis.window;
    const homeHtml = renderToStaticMarkup(React.createElement(HomePage));
    expect((homeHtml.match(/<h1\b/g) || [])).toHaveLength(1);
    expect(homeHtml).toContain('id="main-content"');
    expect(homeHtml).toContain("Measured, not");
    expect(homeHtml).toContain("Built by Nitish");
    expect(homeHtml).toContain("Show every number");
    expect(homeHtml).toContain("Inspect your first");
    expect(homeHtml).toContain('href="/privacy"');
    expect(homeHtml).toContain('href="/terms"');
    expect(homeHtml).not.toMatch(BANNED_WORDS);
    expect(homeHtml).not.toMatch(FAKE_TRUST_WORDS);

    const privacyHtml = renderToStaticMarkup(React.createElement(PrivacyPage));
    expect(privacyHtml).toContain("Privacy Policy");
    expect(privacyHtml).toContain("bg-[#07080A]");

    const termsHtml = renderToStaticMarkup(React.createElement(TermsPage));
    expect(termsHtml).toContain("Terms of Service");
    expect(termsHtml).toContain("bg-[#07080A]");

    const notFoundHtml = renderToStaticMarkup(React.createElement(NotFound));
    expect(notFoundHtml).toContain("This page could not be found");
    expect(notFoundHtml).toContain("bg-[#07080A]");
  });
});
