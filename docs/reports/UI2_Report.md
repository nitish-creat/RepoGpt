# UI2 Report — Landing Page (`/`) Editorial Storybook Overhaul

- **Branch:** `feat/ui-landing` (branched from `feat/ui-brand-login`)
- **Scope:** Public landing page `/` only (`repogpt-ui/app/page.js`, `repogpt-ui/components/marketing/*`, `repogpt-ui/lib/marketingContent.js`, `repogpt-ui/app/globals.css`, minimal dark-surface variant in `repogpt-ui/components/brand/Button.js`). No `/app/*` workspace pages restyled.

---

## 1. Sections Built (in Page Order)

1. **Sticky Dark Navigation (`components/marketing/Navbar.js`)**
   - `#0A0A0A` surface, subtle `#262626` border on scroll, `Features` (`#chapters`), `Results` (`#results`), `GitHub` (`https://github.com/nitish-creat/RepoGpt`), ghost `"Sign in"` (`/login`), primary `"Get started"` (`/app`).
   - Accessible mobile menu (`>= 44px` tap targets, focus trap on `Tab` / `Shift+Tab`, `Esc` closes and restores focus to toggle button).
2. **Dark Editorial Hero (`components/marketing/Hero.js` + `HeroVisual.js` + `MascotCanvas.js` + `MascotFallback.js`)**
   - Exact headline: `Ask your code and documents anything. Get answers you can verify.` with italic Instrument Serif `#60A5FA` accent on `verify`.
   - Single primary white `"Get started"` button (`/app`), secondary `#chapters` `"See how it works"` text link, and two verified metrics (`99.5% citations verified`, `88.6% right file in top 3`).
   - Right stage: plain `three` procedural notebook-bot mascot (`MascotCanvas`, DPR capped at 2, pauses RAF when scrolled off-screen or hidden, cleans up GPU resources) with 1 restrained blue radial glow behind it and 3 dimmer floating sample cards explicitly tagged `Sample`. Renders static SVG `<MascotFallback />` on SSR, touch (`pointer: coarse`), `prefers-reduced-motion: reduce`, or WebGL failure.
3. **Warm-White Storybook Chapters (`components/marketing/StoryChapters.js` + `ChapterVisuals.js` + `TiltCard.js`)**
   - 5 alternating editorial chapters on `#F5F3EF` with mobile visual-first stacking (`order-1`) and subtle desktop-only `TiltCard` glare:
     1. `Bring repos and documents together` (`7.8 MB in 4.8 s` sparse clone from `970 MB` repo) — interactive source mix preview
     2. `Ask, then inspect the line` (`88.6%` hit@3) — interactive blue-accent cited line card
     3. `See a document's shape` (`3 sources in 6.5 s` mind map) — interactive SVG mind map node highlighting (zero `@xyflow/react`)
     4. `See how a repo fits together` (`19 modules, 30 links in 8 s` architecture) — interactive static-import graph highlighting (zero `@xyflow/react`)
     5. `Never face a blank chat` (`4.6 s` median answer, `p95 12.8 s`) — selectable starter prompts + stateful `"Save to notes"` briefing toggle
4. **How We Measured (`components/marketing/ResultsSection.js`)**
   - Honest metrics table bound strictly to `repogpt-backend/eval/results/latest.json` (`99.5%` verified citations across `198` checked / `0.0%` fabricated, `80.0%` hit@1, `88.6%` hit@3, `0.838` MRR, `82.9%` faithfulness, `80.0%` correctness, `0.77 s` retrieval latency, `4.6 s` E2E p50 / `12.8 s` p95), with `measured locally` badges on timing measurements and a direct link to `docs/EVAL.md`.
5. **Built By Nitish (`components/marketing/BuiltBySection.js`)**
   - Founder note plus real milestone timeline extracted from `git log --merges origin/main` (`2026-12-20` to `2026-12-25`).
6. **Privacy Notice & FAQ (`components/marketing/Faq.js`)**
   - Amber `#FFFBEB` privacy callout linking to `/privacy` and `/terms`, followed by a 5-item keyboard-accessible `aria-expanded`/`aria-controls` accordion.
7. **Final CTA & Footer (`components/marketing/FinalCta.js` + `Footer.js`)**
   - Clean closing CTA (`"Start a notebook"` -> `/app`) and footer links to Privacy, Terms, and GitHub.

---

## 2. Files Changed, Added, and Deleted

- **Modified:**
  - `repogpt-ui/app/page.js` — wired `BrandShell`, skip link, all UI2 landing sections, and SEO metadata (`RepoGPT — Ask your code and documents anything`)
  - `repogpt-ui/app/globals.css` — removed obsolete Stitch marquee/orb/glass utilities while keeping Obsidian Command workspace tokens and `.brand` tokens intact; added `.brand-float-slow`
  - `repogpt-ui/components/brand/Button.js` — added `primary-dark` variant / `surface="dark"` mapping for white CTA contrast on `#0A0A0A`
  - `repogpt-ui/components/marketing/Navbar.js`, `Hero.js`, `Faq.js`, `FinalCta.js`, `Footer.js`, `Reveal.js`
  - `repogpt-ui/lib/marketingContent.js` — verified single source of numbers, banned buzzwords removed, real ship log dates, `LINKS.linkedin: null` placeholder with TODO
- **Created:**
  - `repogpt-ui/components/marketing/HeroVisual.js`, `MascotCanvas.js`, `MascotFallback.js`
  - `repogpt-ui/components/marketing/StoryChapters.js`, `ChapterVisuals.js`, `TiltCard.js`
  - `repogpt-ui/components/marketing/ResultsSection.js`, `BuiltBySection.js`
  - `repogpt-ui/test/landing.test.js`
  - `docs/prompts/Antigravity_Prompt_UI2_Landing.md` (moved from `docs/`)
  - `docs/reports/UI2_Report.md`
- **Deleted (obsolete Stitch landing components):**
  - `repogpt-ui/components/marketing/ChatMockup.js`
  - `repogpt-ui/components/marketing/Features.js`
  - `repogpt-ui/components/marketing/GlassButton.js`
  - `repogpt-ui/components/marketing/HowItWorks.js`
  - `repogpt-ui/components/marketing/LogoMarquee.js`
  - `repogpt-ui/components/marketing/StatsRow.js`
  - `repogpt-ui/components/marketing/Testimonials.js`

---

## 3. Verification Results & Bundle Sizes

- **Vitest (`npm test`):** `12 passed (12)` files, `69 passed (69)` tests (`1.22 s`), including `test/marketingContent.test.js` (parity with `repogpt-backend/eval/results/latest.json`) and `test/landing.test.js` (Stitch cleanup, banned-words guard, H1/stats/CTAs, 5 story chapters, `prefers-reduced-motion` + coarse pointer fallback, landmarks).
- **ESLint (`npm run lint`):** `0` errors (`1` pre-existing `@next/next/no-page-custom-font` warning in `app/layout.js`).
- **Next.js Production Build (`npm run build`):** Next.js `16.5.3` (Turbopack) compiled cleanly (`0` errors); `/` built as Static (`○`).
- **Emitted `.next` Bundle Inspection:**
  - Prerendered `/` HTML (`server/app/index.html`) loads `11` JS chunks = `628.8 KB` raw (`196.7 KB` gzip) + `2` CSS = `91.6 KB` raw (`libs=[]`).
  - Comparison: `/login` loads `869.7 KB` raw (`261.5 KB` gzip); `/app` loads `892.7 KB` raw (`267.2 KB` gzip).
  - `@xyflow/react` + `@dagrejs/dagre` (`1ziaxy5kfeq6w.js`: `585.4 KB` raw / `192.6 KB` gzip) is **never** imported or referenced in `/` initial scripts.
  - `three` (`3504j472-bp4y.js`: `518.8 KB` raw / `128.6 KB` gzip) is dynamically code-split via `next/dynamic(..., { ssr: false })` inside `HeroVisual.js` and is only requested on fine-pointer desktop sessions without `prefers-reduced-motion`.
- **Detached Production Probe:** `next start -p 3011` served `GET /` (`200`, exact `<title>` and `<h1>`) and `GET /login` (`200`), then exited cleanly with no processes or open ports left running.
- **Secrets Scan:** `0` secret matches across changed/untracked files; `0` non-example `.env` files tracked.

---

## 4. Accessibility, Hierarchy & Known Gaps

- **Half-Closed-Eyes Hierarchy Check:** On `#0A0A0A` hero, eye lands first on bright white `72px` headline + italic blue `"verify"`, then high-contrast white `"Get started"` pill, then `99.5%` / `88.6%` stats, while mascot stays secondary on the right with sample chips visibly dimmed at lower opacity. On `#F5F3EF` chapters, visual card + headline lead each row, blue stat anchors credibility, and 1 short sentence explains the benefit.
- **Accessibility & Motion:** One `<h1>`, skip-to-content link, semantic `<header>`/`<main>`/`<section>`/`<footer>` landmarks, `aria-expanded`/`aria-controls` on FAQ buttons, mobile focus-trap with `Esc` focus restore, keyboard-focusable chapter diagrams, CSS `prefers-reduced-motion` rules, `Reveal` `motion-reduce` fallback, and static SVG `<MascotFallback />`.
- **Screenshots:** Skipped cleanly — Playwright (`python` and `node`) is not installed in this environment.
- **Known Gap / Placeholder:** `LINKS.linkedin` in `repogpt-ui/lib/marketingContent.js` is intentionally set to `null` (with `TODO`) until you provide your LinkedIn profile URL.

---

## 5. Manual Checklist for Review

1. Run `repogpt-ui` at `1440px` desktop and `375px` mobile width; confirm zero horizontal overflow and mobile menu focus trap + `Esc` close.
2. Confirm desktop renders interactive WebGL mascot (responds lightly to cursor movement) and mobile / Chromium `"Emulate CSS media feature prefers-reduced-motion: reduce"` shows the static SVG mascot with crisp cards and visible chapters.
3. Click through all 5 chapter visuals (`Ask, then inspect the line`, mind map nodes, architecture boxes, and `"Save to notes"` button) and verify all CTAs (`/app`, `/login`, `/privacy`, `/terms`, GitHub).
4. Optional: provide your LinkedIn URL in `repogpt-ui/lib/marketingContent.js` (`LINKS.linkedin`).
