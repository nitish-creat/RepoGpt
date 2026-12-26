STANDING RULE: Never start dev servers (npm run dev, next dev, uvicorn) in the foreground or wait on them. If a live check needs the backend, use standalone Python scripts with timeouts, or start the process detached in the background, verify with one quick request, then kill it. Every command that could hang must have a timeout (120s max). Never leave a process running when you finish. For merges and docs tasks, do not start any server at all.

# UI PHASE 3: Dark, animation-first intro page + login ("Inspect" concept)

Branch: `git fetch origin && git checkout feat/ui-landing && git pull && git checkout -b feat/ui-landing-v2`. (UI1 + UI2 are not merged yet; this branch supersedes the UI2 landing.) Never force-push, never rewrite history, do NOT merge. Push the branch only.

Read first: `docs/design/RepoGPT_Design_Brief.md` (principles, hierarchy rules, "avoid AI tells", real-numbers rules stay valid), `repogpt-ui/AGENTS.md` and the relevant guides in `repogpt-ui/node_modules/next/dist/docs/` (this Next version has breaking changes).

## Security (unchanged)
No secrets in code or logs. Keep `next` at ^16.x. No `npm audit fix --force`. Secrets scan before the final commit, print `file:line` only.

## What changed in direction (owner feedback on UI2)
- UI2 looked average and "like every site": template hero (headline + subline + 3 cards), a weak mascot (dark box on black, overlapping cards), light chapters section, and low contrast. REMOVE all of that.
- The whole site is now DARK. Palette: black, blue, white only. No light/white sections.
- Animation is the point: scroll-driven storytelling, cursor effects, text reveals, smooth scroll. But everything stays clean and restrained.
- Mascot is dropped. The hero visual is a REAL product mockup built as React components.
- The page must feel distinctive and designed, not templated. You may improve on the concept below where the result is clearly better, as long as every constraint in this prompt holds. Document deviations in the report.

## Non-negotiables (carry-over)
1. REAL ONLY: no fake testimonials, users, logos, star counts, invented stats. All numbers come from `REAL_NUMBERS` in `lib/marketingContent.js` (must keep matching `repogpt-backend/eval/results/latest.json`). Time numbers say "measured locally". Mockups are labeled "Sample".
2. Not AI-looking: no gradient blobs/orbs, no glassmorphism everywhere, no sparkle icons, no icon-on-top 3-card grids, no buzzword copy ("seamless", "unlock", "revolutionize", "supercharge", "empower", "next-gen"), not everything centered, not one radius/shadow for everything.
3. Hierarchy: one #1 element per viewport; glow/highlight on exactly ONE element per viewport (the thing that matters in that moment); one solid button per screen; fixed type scale.
4. Contrast must be clearly visible (the owner complained "kuch dikh nahi raha in dark"): layered surfaces, visible hairlines, AA contrast. Rules below.

## Dark design system (update the scoped `.brand` tokens; do NOT touch `/app/*` tokens)
- Background `#07080A`; surface-1 `#0E1013`; surface-2 `#15181D`; surface-3 `#1C2027`. Each step clearly distinguishable.
- Borders: `rgba(255,255,255,0.10)` default, `0.18` on hover/active. Text: primary `#FFFFFF`/`#F4F4F5`, secondary `#A1A1AA` (min 4.5:1), tertiary `#71717A` only for non-essential meta.
- Blue: core `#2563EB`, text/glow on dark `#60A5FA`, strong `#3B82F6`, tint `rgba(37,99,235,0.14)`, focus ring `#60A5FA`. Blue is used ONLY for: the key number, the one active/highlighted element, links, focus.
- Semantic (rare): success `#22C55E`, warning `#F59E0B`, error `#F87171`.
- Fonts stay: Geist, Geist Mono (numbers use tabular-nums, with proportional decimal point so "99.5%" is not spaced), Instrument Serif italic for at most one accent word per heading.
- Fixed type scale 72/48/32/20/16/13 with fluid clamp; display headlines tight. Keep the 8px grid.
- Add a short "v2 decisions" section to `docs/design/RepoGPT_Design_Brief.md` summarizing this (dark only, concept, animation rules).

## Animation system
- Libraries (pin exact versions, at least 2 weeks old, justify in the report): `lenis` (smooth scroll) + `gsap` with `ScrollTrigger` (pinned scenes, scrubbed timelines, text reveals). If you judge `motion` (Framer Motion) clearly better for part of it, you may use it, but do not ship two animation stacks for the same job.
- Motion language: easing `cubic-bezier(0.16, 1, 0.3, 1)`, durations 0.6 to 1.2 s, small staggers, no bounce, no spin, no parallax overload. Only ONE ambient looping motion on the whole page; everything else is driven by scroll or cursor.
- Text reveals: headline lines rise from a mask (clip) with stagger; split text with your own small utility (keep `aria-label` on the original text, mark spans `aria-hidden`).
- Scroll: Lenis smooth scroll wired to ScrollTrigger; scroll progress indicator (thin blue line) and a minimal section counter. Cleanup all triggers/listeners on unmount (no leaks, safe with React strict mode and route changes).
- Cursor (fine pointers only): a small white dot + soft ring following with lerp. States: default; over links/buttons the ring grows with a short label ("Open", "Inspect"); over the product mockup the ring becomes a blue reticle. Do not hide the native cursor on text inputs; keep visible keyboard focus rings; disable on touch.
- Magnetic effect only on the primary CTA buttons (small pull toward cursor).
- Reduced motion (`prefers-reduced-motion`): no Lenis, no pinning, no cursor effects, no reveals; all content visible and statically stacked, still beautiful. Mobile/touch: no custom cursor; pinned story becomes a normal vertical sequence with simple reveal-on-scroll.

## Page concept: "Answers you can inspect"
Core idea: the product's superpower is that every answer can be inspected down to the line. The whole page is built around that: a cursor that inspects, and a story that follows one question from sources to verified line.

### Nav
Minimal floating bar, hides on scroll down and shows on scroll up. Logo, "Features", "Results", GitHub link, "Sign in" (ghost), "Get started" (the one solid white button). Mobile menu with focus trap and Esc.

### 1. Hero (100vh, NOT a template)
- Background: a dim field of REAL source code from the RepoGpt repo (monospace, large, low opacity, slowly drifting very slightly). A soft circular spotlight follows the cursor (CSS mask using `--mx/--my` custom properties; cheap, no WebGL). Lines under the spotlight brighten, and the line under the cursor shows a tiny mono tag like `app/main.py:42` (this is the cursor "inspect" effect and the page's one ambient interaction). When no pointer (touch/reduced motion), show the field statically with one highlighted line.
- Text: huge left-aligned headline "Answers you can inspect." (accent word "inspect" in blue Instrument Serif italic), one short supporting sentence: "RepoGPT turns GitHub repos and documents into a notebook you can chat with. Every answer cites the exact file, line or page." and a small line "For developers, students and teams reading unfamiliar code and long documents." One solid white "Get started" button + a text link "Watch the story" that scrolls to the pinned section.
- The two key numbers appear as small mono marginalia on the right edge, like annotations (99.5% citations verified, 88.6% right file in top 3, "measured on our eval set"). Not cards.
- Hierarchy: headline #1, spotlight/code field #2 (the only glow), button #3, marginalia #4. Reveal sequence on load: headline lines rise, then sentence, button, marginalia.
- Code snippets must be REAL: pick 25 to 40 lines from files in this repo, store them in `lib/inspectSnippets.js` with `{path, startLine, lines[]}`, and add a vitest that reads the actual files and asserts each snippet's text sits at the stated line numbers (so the `path:line` tags are never wrong).

### 2. Pinned scroll story (the centerpiece, ~5 scenes, one pinned container)
Left column: scene counter `01 / 05`, plain headline, one benefit line (max 25 words), one real number (blue). Right: a large REAL-looking product mockup (React/SVG components that reproduce the actual 3-pane workspace UI in this dark style, sample data, small "Sample" caption) that transforms between scenes while scroll scrubs the timeline. Exactly one highlighted element per scene.
1. Bring everything: type a repo URL, drop a PDF and a DOCX; source rows animate into "ready" with chunk counts. Number: a 970 MB repo cloned as 7.8 MB in 4.8 s. Highlight: the repo row.
2. Ask: a question types in; the answer streams with citation chips. Number: right file in top 3 for 88.6% of 35 test questions. Highlight: one citation chip.
3. Verify: the chip is clicked; the source pane slides in with the exact lines highlighted (this is the hero moment, the biggest visual change). Number: 99.5% of 198 citations verified, 0 fabricated. Highlight: the highlighted lines.
4. See a document's shape: the mind map draws itself (SVG stroke animation, nodes pop in by depth), hover/scroll focuses a branch and dims the rest. Number: mind map in 6.5 s (measured locally). Highlight: the focused branch.
5. See how a repo fits together: architecture nodes appear by layer, edges draw, then one module is focused and its dependencies light up. Number: 138 files to 19 modules and 30 links in 8 s. Highlight: the focused module.
Mockup interactions: while pinned, mouse hover on the mockup gives the blue reticle cursor and a subtle 3D tilt (max 4 degrees). Do NOT import `@xyflow/react`, `dagre` or `three` on this page (hand-built SVG only). Remove `three` and mascot code from the landing; if `three` becomes unused anywhere, remove the dependency.

### 3. "Measured, not claimed"
Asymmetric layout: four big numbers count up on enter (tabular, blue only on the single focused number as it counts), each with a one-line plain meaning and a "measured locally"/"eval set n=35" tag. Below, a "Show every number" disclosure that unfolds the full honest table from `REAL_NUMBERS` including weaker ones (hit@1 80.0%, faithful 82.9%, correct 80.0%) and a link to `docs/EVAL.md` on GitHub.

### 4. Built by
Short founder note ("Built by Nitish, B.Tech CSE student"), GitHub link, open source. LinkedIn stays `LINKS.linkedin: null` with TODO. "What shipped": a horizontal timeline of real merge commits (`git log --merges`) that scrubs with scroll (or a simple vertical list on mobile/reduced motion). Do not invent entries.

### 5. Privacy + FAQ + final CTA
One honest privacy line (Gemini free tier may use prompts to improve Google products; do not upload confidential data), links to /privacy and /terms, a compact 5-item FAQ (include real limits: 15 sources per notebook, daily quota, cold starts on free hosting), then a giant closing line "Inspect your first repo." with the magnetic primary button, and a footer (Privacy, Terms, GitHub).

## Login (`/login`) at the same level
Same dark system. Split layout: left, a calm animated "inspect" scene (a few real code lines, the cursor-spotlight effect reused, one citation tag highlighting in a slow loop; one real number); right, a surface-1 card with "Continue with GitHub" as the single solid white button, the existing note and Privacy/Terms links. Keep ALL existing auth logic, redirects (`authRedirect.js`), errors, loading states. Magnetic effect on the button is fine; reduced-motion and touch fall back to static. Also restyle `/privacy`, `/terms`, `not-found`, and `error` pages with the dark brand shell (simple readable prose layout) so the site is consistent.

## Housekeeping
- Delete the UI2 landing pieces that no longer apply (mascot, light chapters, light results, old hero visuals) and any unused code/CSS/dependencies.
- Fix `npm ci`: it currently fails because `package-lock.json` is out of sync on Linux (missing `@emnapi/runtime` / `@emnapi/core`), which will break GitHub Actions. Regenerate the lockfile properly so `npm ci` succeeds on Linux and Windows, and verify in a clean temp copy of `repogpt-ui` (`npm ci` then `npm run build`, timeout 280s each). Do not commit `node_modules`.
- Keep SEO metadata/OG image working; update title/description to the new headline.

## Quality gates
- Accessibility: AA contrast, visible focus, keyboard path through the whole page, single `<h1>`, landmarks, no information only in animation (every scene's text is in the DOM), `prefers-reduced-motion` honored.
- Responsive: verify layouts at 390, 768, 1024, 1440; no horizontal scroll; 44px touch targets; mobile pinned story degrades gracefully.
- Performance: report first-load JS (raw and gzip) for `/` and `/login` from the build; the landing should stay lean (GSAP + Lenis only, no three/xyflow). Lazy-load below-the-fold scenes. No layout shift. Pause ambient motion when the tab is hidden or the section is off-screen.
- Tests (vitest): `REAL_NUMBERS` parity with `eval/results/latest.json`; `inspectSnippets` line parity with real files; banned buzzwords and fake-trust terms ("testimonial", "trusted by", "users", "customers") absent from marketing content; reduced-motion renders all 5 scenes statically stacked; hero has one `<h1>` and exactly one primary button; login still calls the existing auth handler (mock Supabase); old removed components are gone. Existing tests must pass.
- `npm test`, `npm run lint` (no new warnings), `npm run build` clean.
- Visual check: try to install Playwright's Chromium (`npx playwright install chromium`, timeout 280s); if it works, start `next start` DETACHED on a free port, take screenshots of `/` (hero, each pinned scene by scrolling, numbers, final CTA) and `/login` at 1440 and 390 into `docs/images/ui3/`, then kill the process. If installation fails, skip and say so. Describe the half-closed-eyes hierarchy check per section in the report.

## Report
`docs/reports/UI3_Report.md`: what was built per section, the concept deviations (if any), libraries and why, bundle sizes, numbers shown and their sources, accessibility and reduced-motion handling, `npm ci` fix result, screenshots (or skipped), known gaps, and a manual checklist for Nitish (move the mouse over the hero code field; scroll the pinned story slowly and fast; hover the mockup; resize to mobile; tab through the page; turn on reduced motion in the OS; click all links; try login). Copy this prompt to `docs/prompts/Antigravity_Prompt_UI3_Dark_Scroll_Story.md`. Commit in logical commits, push `feat/ui-landing-v2`, reply with branch, commit hash and a 6-line summary. Do not merge.
