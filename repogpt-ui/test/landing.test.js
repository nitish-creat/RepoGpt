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

vi.mock("next/dynamic", () => ({
  default: (_loader, opts) => {
    const Loading = opts?.loading;
    return function MockDynamic(props) {
      return Loading ? React.createElement(Loading, props) : null;
    };
  },
}));

import HomePage from "@/app/page";
import Hero from "@/components/marketing/Hero";
import HeroVisual, { getHeroVisualMode } from "@/components/marketing/HeroVisual";
import StoryChapters from "@/components/marketing/StoryChapters";
import { HERO_COPY, REAL_NUMBERS, STORY_CHAPTERS } from "@/lib/marketingContent";

const BANNED_WORDS = /\b(seamless|seamlessly|unlock|revolutionize|supercharge)\b/i;
const escapeHtml = (s) => s.replace(/'/g, "&#x27;");

describe("UI2 Landing page & cleanup checks", () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  });

  it("removes obsolete Stitch components and keeps Flow libraries out of marketing", () => {
    const deletedFiles = [
      "components/marketing/ChatMockup.js",
      "components/marketing/Features.js",
      "components/marketing/GlassButton.js",
      "components/marketing/HowItWorks.js",
      "components/marketing/LogoMarquee.js",
      "components/marketing/StatsRow.js",
      "components/marketing/Testimonials.js",
    ];
    for (const rel of deletedFiles) {
      expect(
        fs.existsSync(path.resolve(process.cwd(), rel)),
        `${rel} should be deleted`
      ).toBe(false);
    }

    const marketingDir = path.resolve(process.cwd(), "components/marketing");
    for (const file of fs.readdirSync(marketingDir)) {
      if (!file.endsWith(".js")) continue;
      const src = fs.readFileSync(path.join(marketingDir, file), "utf-8");
      expect(src).not.toMatch(/@xyflow\/react/);
      expect(src).not.toMatch(/@dagrejs\/dagre/);
    }
  });

  it("contains none of the banned hype buzzwords in copy", () => {
    const contentSource = fs.readFileSync(
      path.resolve(process.cwd(), "lib/marketingContent.js"),
      "utf-8"
    );
    expect(contentSource).not.toMatch(BANNED_WORDS);
  });

  it("renders Hero with exact H1, CTAs, and verified stats", () => {
    const html = renderToStaticMarkup(React.createElement(Hero));
    expect(html).toContain(HERO_COPY.headlineBefore);
    expect(html).toContain(HERO_COPY.headlineAccent);
    expect(html).toContain("Get started");
    expect(html).toContain('href="/app"');
    expect(html).toContain("See how it works");
    expect(html).toContain('href="#chapters"');
    expect(html).toContain(REAL_NUMBERS.citationsVerified.formatted);
    expect(html).toContain(REAL_NUMBERS.retrievalHitAt3.formatted);
  });

  it("renders all 5 StoryChapters with verified stats and measured-locally disclosure", () => {
    expect(STORY_CHAPTERS).toHaveLength(5);
    const html = renderToStaticMarkup(React.createElement(StoryChapters));
    for (const chapter of STORY_CHAPTERS) {
      expect(html).toContain(escapeHtml(chapter.headline));
      expect(html).toContain(chapter.statValue);
    }
    expect(html).toContain("measured locally");
  });

  it("respects prefers-reduced-motion and coarse pointers for mascot fallback", () => {
    delete globalThis.window;
    expect(getHeroVisualMode()).toBe("static");

    const fallbackHtml = renderToStaticMarkup(React.createElement(HeroVisual));
    expect(fallbackHtml).toContain('data-mascot-mode="static"');
    expect(fallbackHtml).toContain('data-testid="mascot-fallback"');

    globalThis.window = {
      matchMedia: (query) => ({
        matches: query.includes("prefers-reduced-motion"),
      }),
    };
    expect(getHeroVisualMode()).toBe("static");

    globalThis.window = {
      matchMedia: (query) => ({
        matches: query.includes("pointer: coarse"),
      }),
    };
    expect(getHeroVisualMode()).toBe("static");

    globalThis.window = {
      matchMedia: () => ({ matches: false }),
    };
    expect(getHeroVisualMode()).toBe("interactive");
  });

  it("renders the full HomePage with landmarks, Privacy/Terms links, and no buzzwords", () => {
    const html = renderToStaticMarkup(React.createElement(HomePage));
    const h1Matches = html.match(/<h1\b/g) || [];
    expect(h1Matches).toHaveLength(1);
    expect(html).toContain('id="main-content"');
    expect(html).toContain("Skip to content");
    expect(html).toContain("How we measured");
    expect(html).toContain("Built by Nitish");
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
    expect(html).toContain('aria-expanded="');
    expect(html).not.toMatch(BANNED_WORDS);
  });
});
