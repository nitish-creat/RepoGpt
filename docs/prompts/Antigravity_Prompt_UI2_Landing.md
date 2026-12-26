STANDING RULE: Never start dev servers (npm run dev, next dev, uvicorn) in the foreground or wait on them. If a live check needs the backend, use standalone Python scripts with timeouts, or start the process detached in the background, verify with one quick request, then kill it. Every command that could hang must have a timeout (120s max). Never leave a process running when you finish. For merges and docs tasks, do not start any server at all.

# UI PHASE 2: Intro page (landing) redesign

Prerequisite: UI Phase 1 (`feat/ui-brand-login`) is merged into `main`. Branch from latest `main`: `git checkout main && git pull && git checkout -b feat/ui-landing`. Never force-push, never rewrite history, do NOT merge. Push the branch only.

Read first: `docs/design/RepoGPT_Design_Brief.md` (source of truth, sections 1 to 9), `repogpt-ui/AGENTS.md`, and the relevant guides in `repogpt-ui/node_modules/next/dist/docs/`. Reuse the brand tokens and primitives from Phase 1 (`components/brand/*`, `.brand` wrapper). Do not restyle `/app/*`.

## Security (unchanged)
No secrets in code or logs. Keep `next` at ^16.x. No `npm audit fix --force`. Secrets scan before the final commit, print `file:line` only.

## Non-negotiables
1. REAL ONLY: no fake testimonials, user counts, logo marquees, star counts, avatars or invented stats. Every number comes from `REAL_NUMBERS` in `lib/marketingContent.js` (which mirrors `docs/EVAL.md`). Time numbers show "measured locally".
2. The page must NOT look AI-generated: follow the "Avoid" list in the brief (no gradient blobs, no glassmorphism everywhere, no sparkle icons, no icon-on-top 3-card grids, no buzzword copy, not everything centered and symmetric).
3. Hierarchy: one #1 element per section; glow/highlight on exactly ONE element per viewport; one solid button per screen; fixed type scale from Phase 1.
4. Visual samples (chat, mind map, architecture diagram) are built as React/SVG components with sample data (not images), each with a small "Sample" caption. They can later be replaced by real screenshots.

## Delete / replace
Remove the old marketing sections that conflict (`Testimonials`, `LogoMarquee`, `StatsRow` card grid, 3-card `Features` grid, `HowItWorks` grid, glass-heavy `GlassButton` usage) and the old Three.js background if it no longer fits. Delete files that become unused. Keep Navbar/Footer/Faq/FinalCta/Reveal if reusable, restyled to the brand.

## Build (per brief section 7)
1. Navbar: logo, Features, Results, GitHub, "Sign in" ghost, "Get started" primary. Sticky, hairline border on scroll, mobile menu with focus trap and Esc.
2. Hero (black `#0A0A0A`): copy exactly as in the brief (headline with accent word "verify" in blue or Instrument Serif italic, subline, "who it is for" line, "Get started" primary, "See how it works" text link that scrolls to chapter 1). Under the buttons: two `Stat`s (99.5% citations verified, 88.6% right file in top 3) with "measured on our eval set". Right side:
   - Mascot: a custom friendly notebook-bot built with plain `three` primitives (rounded body like a notebook, simple eyes, small antenna). NO downloaded 3D model. One restrained blue glow behind it (the ONLY glow in the hero), slow float 6 to 8 s, gentle eye blink, subtle mouse-follow rotation.
   - Three floating glass cards around it, dimmer than the mascot: (a) cited answer with a `app/main.py:42` mono chip, (b) PDF citation `invoice.pdf  p.2`, (c) mini mind map. Subtle mouse parallax (different depth per card).
   - Performance and accessibility: dynamic import the canvas with `ssr:false`; cap DPR at 2; pause rendering when off-screen (IntersectionObserver) and when the tab is hidden; on touch devices or `prefers-reduced-motion` render a static SVG/CSS version of the mascot with no float or parallax; provide `aria-hidden` on decoration; no layout shift (reserve space).
3. Five story chapters exactly as in brief section 7.3, alternating left/right, scroll reveal (once, subtle), each visual with slow float and a slight 3D tilt + soft glare on hover (disabled on touch/reduced motion). Per visual exactly one highlight: chapter 2 the hovered citation chip (popover shows exact lines/page), chapter 3 the hovered mind-map node with its branches (others dim), chapter 4 the hovered module with its dependencies (others dim), chapter 1 cards fan out on hover, chapter 5 chips lift and "Save to notes" shows a tick animation. Each chapter: eyebrow label, plain headline, one benefit line (max 25 words), and one `Stat` from `REAL_NUMBERS`. Ranking: visual 1, headline 2, number 3 (blue), benefit 4.
   - Chapter 3 and 4 visuals: lightweight SVG/React Flow-free components with hard-coded sample graphs (keep bundle small; do NOT import `@xyflow/react` on the landing page).
4. "How we measured" section: honest table from `REAL_NUMBERS` including the weaker numbers (hit@1 80.0%, faithful 82.9%, correct 80.0%), n=35 and 43 judged, short plain-English meaning for each metric, and a link to `docs/EVAL.md` on GitHub (https://github.com/nitish-creat/RepoGpt/blob/main/docs/EVAL.md).
5. "Built by" section: short founder note ("Built by Nitish, B.Tech CSE student"), GitHub link (https://github.com/nitish-creat/RepoGpt), "Open source". Put the LinkedIn URL behind a constant in `marketingContent.js` with a TODO comment so the owner can confirm before launch (do not hardcode if unsure). Add a compact "What shipped" timeline derived from real merge commits on `main` (run `git log --merges --format='%ad %s' --date=short` once and write the entries as static data; do not invent entries).
6. Privacy line (Gemini free tier may use prompts to improve Google products; do not upload confidential data) + short FAQ (5 questions max, honest answers incl. limits: 15 sources per notebook, daily quota, cold start on free hosting).
7. Final CTA + Footer (Privacy, Terms, GitHub). One primary button only.
8. SEO: keep existing metadata, Open Graph image and sitemap working; update title/description to match the new headline.
9. Copy rules: specific, plain, no buzzwords ("seamless", "unlock", "revolutionize", "supercharge" are banned). Microcopy with a little personality is fine.

## Quality gates
- Accessibility: AA contrast, visible focus rings, keyboard navigable, headings in order, `prefers-reduced-motion` honored, alt/aria on visuals, hover effects also reachable via focus.
- Responsive: 390, 768, 1024, 1440 widths; no horizontal scroll; chapters stack on mobile (visual first); 44px touch targets.
- Performance: report the first-load JS size per route from `next build`; the landing page must not import app-only heavy libraries.
- Tests (vitest): `REAL_NUMBERS` matches `eval/results/latest.json`; hero renders headline + two stats + one primary button; chapters render their `Stat`s from `REAL_NUMBERS`; no banned words in `marketingContent.js`; reduced-motion renders the static mascot fallback (mock matchMedia); old removed components are gone. Existing tests must pass.
- `npm test`, `npm run lint` (no new warnings), `npm run build` clean.
- Optional visual check: `next start` DETACHED on a free port, Playwright screenshots of `/` at 1440 and 390 (timeout 90s), then kill the process; save to `docs/images/` and mention in the report; skip if flaky and say so. Describe the hierarchy result of the "half-closed eyes" check in the report.

## Report
`docs/reports/UI2_Report.md`: sections built, deleted files, bundle sizes, the numbers shown and their sources, a11y and reduced-motion handling, screenshots (or skipped), known gaps, and a manual checklist for Nitish (hover each chapter visual, resize to mobile, tab through the page, toggle reduced motion in OS, click every nav link, check Privacy/Terms links). Copy this prompt to `docs/prompts/Antigravity_Prompt_UI2_Landing.md`. Commit in logical commits, push `feat/ui-landing`, reply with branch, commit hash and a 6-line summary. Do not merge.
