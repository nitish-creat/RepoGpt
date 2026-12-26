# UI3 Report — Dark Scroll Story ("Inspect") Overhaul

- **Branch:** `feat/ui-landing-v2` (branched from `feat/ui-landing`; not merged)
- **Concept:** `"Answers you can inspect."` — dark-only editorial surfaces (`#07080A` canvas, `#0E1013` surface-1, `#15181D` surface-2, `#1C2027` surface-3) with black, white, and disciplined blue (`#2563EB` / `#60A5FA`) reserved strictly for key metrics, links, focus, and the active inspected line or node.
- **Design brief update:** Added Section 10 (`UI3 v2 decisions`) to `docs/design/RepoGPT_Design_Brief.md`.

---

## 1. Sections Built & Routes Restyled

### Public Landing Page (`/`, `repogpt-ui/app/page.js`)
1. **Smooth Scroll & Custom Cursor (`SmoothScroll.js`, `InspectCursor.js`, `MagneticCta.js`)**
   - `lenis@1.3.30` synced cleanly to `gsap@3.15.1` (`ScrollTrigger.update` + `gsap.ticker`), top `#3B82F6` scroll progress hairline, smooth hash anchor jumps.
   - Fine-pointer custom cursor (`dot` + `lerp` ring showing `"Inspect"` / `"Open"` / `"GitHub"` or a blue reticle over the product mockup; pauses when hidden, disables over text inputs, disabled completely on touch and `prefers-reduced-motion: reduce`).
   - Magnetic pull (<= 6px) scoped strictly to solid white primary CTAs on fine pointers when motion is enabled.
2. **Floating Hide-on-Scroll Navbar (`components/marketing/Navbar.js`)**
   - Hides gently on downward scroll past `120px` and reappears on scroll up (`>= 44px` touch targets, mobile drawer focus trap + `Esc` focus return). Zero solid primary buttons competing with `"Get started"`.
3. **Hero (`components/marketing/Hero.js` + `HeroCodeField.js` + `lib/inspectSnippets.js`)**
   - Full `100dvh` (`#07080A`) asymmetric layout with `"Answers you can inspect."` (`inspect` in Instrument Serif `#60A5FA` italic), concise supporting copy, single white CTA (`"Get started"` -> `/app`) + `"Watch the story"` (`#story`), and right-edge mono marginalia (`99.5%` citations verified, `88.6%` right file in top 3).
   - Background displays 39 verified lines across `repogpt-backend/app/main.py:22-33`, `repogpt-backend/app/services/retrieval.py:199-212`, and `repogpt-backend/app/services/query_pipeline.py:258-270` inside a CSS custom-property spotlight (`--mx`, `--my`) highlighting the line under the cursor with its `path:line` badge. The gentle drift animation is the page's sole ambient loop and pauses automatically off-screen (`IntersectionObserver`), when `document.hidden`, and under reduced motion.
4. **Pinned Scroll Story (`components/marketing/PinnedStory.js` + `WorkspaceMockup.js`)**
   - `WorkspaceMockup` dynamically loaded via `next/dynamic(..., { ssr: true })`.
   - Desktop pins `#story` via GSAP `ScrollTrigger` across 5 scenes while keeping all 5 scene summaries in the DOM (`sr-only` list) and providing clickable step buttons (`01`..`05`).
   - 3-pane product mockup (`Sample` badge, mouse reticle + max 4deg tilt) highlights one focus element per scene: `01 Bring everything` (`7.8 MB in 4.8 s`), `02 Ask` (`88.6%`), `03 Verify` (`99.5%`, inspector drawer opens on verified lines `258-259`), `04 See a document's shape` (`6.5 s` custom SVG mind map), `05 See how a repo fits together` (`19 modules, 30 links in 8 s` custom SVG import graph). Degrades cleanly to vertically stacked scenes on mobile (`< 1024px`) and `prefers-reduced-motion: reduce`.
5. **"Measured, not claimed" (`components/marketing/MeasuredSection.js`)**
   - Asymmetric 4-metric grid with ScrollTrigger count-up (`99.5%`, `88.6%`, `0.77 s`, `4.6 s`), expandable `"Show every number"` table (including hit@1 `80.0%`, MRR `0.838`, faithfulness `82.9%`, correctness `80.0%`, E2E p95 `12.8 s`), and link to `docs/EVAL.md`.
6. **Built By & Shipped Log (`components/marketing/BuiltBySection.js`)**
   - Founder note (`Built by Nitish, B.Tech CSE student`), open-source GitHub link (`LINKS.linkedin` left `null` with TODO), and horizontal ScrollTrigger-scrubbed `"What shipped"` timeline built strictly from `git log --merges origin/main` (vertical grid on mobile / reduced motion).
7. **Privacy, FAQ, Final CTA & Footer (`Faq.js`, `FinalCta.js`, `Footer.js`)**
   - Gemini free-tier privacy notice linking `/privacy` & `/terms`, 5-item `aria-expanded`/`aria-controls` FAQ accordion (documenting real source/daily quotas and free-tier cold starts), `"Inspect your first repo."` closing CTA, and footer links.

### Consistent Dark Brand Pages (`/login`, `/privacy`, `/terms`, `not-found.js`, `error.js`, `global-error.js`)
- Rebuilt `components/login/LoginClient.js` in the dark system: calm left inspect panel highlighting `app/services/query_pipeline.py:258` on a slow hidden-pausing cycle + `99.5%` stat; right `#0E1013` card with solid white `"Continue with GitHub"`, auth notice, and Privacy/Terms links. Kept `startGitHubOAuth`, `sanitizeRedirectPath`, error banners, and loading states intact.
- Restyled `app/privacy/page.js`, `app/terms/page.js`, `app/not-found.js`, `app/error.js`, and `app/global-error.js` on `#07080A` / `#0E1013` with `<BrandShell>` (leaving `/app/*` workspace styling untouched).

### Concept Deviations
- `WorkspaceMockup` uses `next/dynamic(..., { ssr: true })` so SSR preserves the full HTML and prevents layout shift (`CLS = 0`) while keeping interactive scene code split cleanly.
- In `PinnedStory`, a visually hidden `sr-only` list keeps all 5 scene texts simultaneously present in DOM while the desktop Stage swaps visible scene slides.

---

## 2. Animation Libraries, Removed Dependencies & `npm ci` Fix

- **Pinned libraries (>= 2 weeks old):**
  - `gsap`: `3.15.1` (published `2026-11-04`, ~7 weeks old) — chosen for reliable ScrollTrigger pinning, scrubbed horizontal timeline, SVG/count triggers, and context cleanup across React strict mode.
  - `lenis`: `1.3.30` (published `2026-12-01`, 25 days old; skipped `1.3.31`/`1.3.32` because both were < 14 days old) — chosen for lightweight smooth wheel scrolling synchronized cleanly to `gsap.ticker` and `ScrollTrigger.update`.
- **Removed from landing & `package.json`:** Deleted `MascotCanvas.js`, `MascotFallback.js`, `HeroVisual.js`, `StoryChapters.js`, `ChapterVisuals.js`, `TiltCard.js`, `ResultsSection.js`, `Reveal.js` (plus old Stitch utilities from `globals.css`) and uninstalled `"three": "^0.185.1"`. Confirmed `0` landing imports of `three`, `@xyflow/react`, or `@dagrejs/dagre`.
- **`npm ci` Lockfile Root Cause & Fix:**
  - **Cause:** Regenerating `package-lock.json` while Windows `node_modules` remained on disk left stale `@emnapi/wasi-threads@1.2.1` and omitted top-level `wasm32` optional entries (`@emnapi/core@1.10.0`, `@emnapi/runtime@1.10.0`) requested by `@unrs/resolver-binding-wasm32-wasi@1.12.2` / `@tailwindcss/oxide-wasm32-wasi@4.3.2`, failing `npm ci --dry-run` on both Windows and `--os=linux --cpu=x64`.
  - **Fix & Verification:** Regenerated `repogpt-ui/package-lock.json` cleanly in an empty directory with `node_modules` absent (`unrs-resolver@1.13.0`, `@emnapi/runtime@1.11.3`), verified both `npm ci --dry-run` and `npm ci --dry-run --os=linux --cpu=x64`, and verified a full clean temporary copy of `repogpt-ui` running real `npm ci` (`418` packages in `203 s`) followed by `npm run build` (`24 s`, exit `0`).

---

## 3. Numbers Shown & Verified Sources

| Metric | Displayed Value | Verified Source | Label |
|---|---|---|---|
| Citations verified | `99.5%` (`198` checked, `0.0%` fabricated) | `repogpt-backend/eval/results/latest.json` (`99.49%`) | `eval set` |
| Retrieval hit@3 | `88.6%` (`n=35`, `100%` PDF docs) | `repogpt-backend/eval/results/latest.json` (`0.8857`) | `eval set n=35` |
| Retrieval hit@1 | `80.0%` (`n=35`) | `repogpt-backend/eval/results/latest.json` (`0.8`) | `eval set n=35` |
| Mean Reciprocal Rank (MRR) | `0.838` (`n=35`) | `repogpt-backend/eval/results/latest.json` (`0.8381`) | `eval set n=35` |
| Faithfulness / Correctness | `82.9%` / `80.0%` (`43` judged) | `repogpt-backend/eval/results/latest.json` | `eval set` |
| Retrieval latency p50 | `0.77 s` (`773.82 ms`) | `repogpt-backend/eval/results/latest.json` | `measured locally` |
| End-to-end latency p50 / p95 | `4.6 s` / `12.8 s` (`12.83 s`) | `repogpt-backend/eval/results/latest.json` | `measured locally` |
| Sparse repo clone | `970 MB -> 7.8 MB in 4.8 s` | `docs/reports/SparseClone_Report.md` | `measured locally` |
| Mind map generation | `6.5 s` (`3` sources, `6.55 s`) | `docs/reports/Day7_Report.md` | `measured locally` |
| Architecture analysis | `138 files -> 19 modules, 30 links in 8 s` | `docs/reports/Day8_Report.md` | `measured locally` |

---

## 4. Build, Bundle Sizes, Tests & Secrets Scan

- **`npm test`:** `12 passed (12)` files, `69 passed (69)` tests (`6.01 s`). Includes exact disk line-parity tests for `HERO_INSPECT_SNIPPETS` & `LOGIN_INSPECT_SNIPPET`, `REAL_NUMBERS` parity with `latest.json`, banned/fake-trust word guards, reduced-motion static scene test, Hero single-`<h1>`/single-CTA check, and login OAuth tests.
- **`npm run lint`:** `0` errors (`1` pre-existing font warning in `app/layout.js`).
- **`npm run build`:** Next.js `16.5.3` (Turbopack) compiled cleanly; `/`, `/login`, `/privacy`, and `/terms` prerendered static (`○`).
- **Initial HTML Client Bundles (from `.next` prerendered HTML scripts):**
  - `/`: `13` JS chunks = `794.2 KB` raw (`255.5 KB` gzip) + `2` CSS = `90.5 KB` raw (`gsap`, `lenis`; `0` `@xyflow/react`, `0` `@dagrejs/dagre`, `0` `three`).
  - `/login`: `12` JS chunks = `1000.9 KB` raw (`311.3 KB` gzip) + `2` CSS = `90.5 KB` raw (`gsap` + Supabase).
  - `/app`: `12` JS chunks = `899.1 KB` raw (`269.3 KB` gzip); `@xyflow/react` + `@dagrejs/dagre` (`585.4 KB` raw / `192.6 KB` gzip) remain strictly on workspace routes.
- **Secrets Scan:** `0` matches across changed/untracked files; `0` real `.env` files tracked.

---

## 5. Visual Verification & Half-Closed-Eyes Hierarchy Check

- **Playwright Capture Result:** `npx playwright install chromium` (`316.7 MiB` download) timed out at `20%`, so screenshots were captured cleanly via Playwright using the pre-installed Edge Chromium binary (`channel: "msedge"`, detached `next start` stopped cleanly afterwards) into `docs/images/ui3/`: `9` desktop (`1440x900`: hero, scenes `01`–`05`, numbers, final CTA, login) + `5` mobile (`390x844`).
- **Layout & Console Audit:** `0` console/page errors; `scrollWidth <= innerWidth` verified across `1440`, `1024`, `768`, and `390` viewports.
- **Half-Closed-Eyes Check per Section:**
  1. *Hero:* Eye hits crisp white `"Answers you can inspect."` + blue serif `inspect` #1, solid white `"Get started"` button #2, right mono marginalia `99.5%` / `88.6%` #3, and dim spotlighted source lines softly behind #4.
  2. *Pinned Story (`01`..`05`):* Counter + large white headline + blue stat anchor the left; right `#0E1013` mockup isolates a single blue highlight (`repo row` -> `citation chip` -> `verified lines 258-259` -> `Retrieval & Citations branch` -> `query_pipeline.py deps`).
  3. *Measured:* High-contrast white headline `"Measured, not claimed."` + blue active metric tile stand out immediately; remaining metrics remain balanced on `#07080A` tiles with expandable full table tucked cleanly below.
  4. *Built By / FAQ / Final CTA:* Compact founder column + blue-dated ship cards, amber-bordered privacy warning above FAQ accordion, and high-contrast `"Inspect your first repo."` closing white button.

---

## 6. Known Gaps & Manual Verification Checklist

- **Known gap:** `LINKS.linkedin` in `repogpt-ui/lib/marketingContent.js` stays `null` (`TODO`) until you supply your personal LinkedIn URL.
- **Checklist for Nitish:**
  1. Move cursor across the hero right code field (`1440px`) and verify spotlight lighting + `path:line` inspect tag tracks your line smoothly (and hides on text inputs).
  2. Scroll slowly and rapidly through `#story` (`01` -> `05`); verify smooth pinning, `03` opening the line inspector, and SVGs drawing in `04`/`05`.
  3. Hover the product mockup to verify subtle <= 4deg tilt + blue reticle cursor.
  4. Resize cleanly down to `390px` mobile and `768px` tablet; verify stacked cards, zero horizontal scrollbar, and mobile menu focus trap + `Esc`.
  5. Toggle `prefers-reduced-motion: reduce` in OS/DevTools; verify no Lenis/pinning/cursor/tilt motion and every section renders crisp and statically stacked.
  6. Tab across all links/buttons, open `"Show every number"` + FAQ items, visit `/login`, `/privacy`, `/terms`, `/404`, and test GitHub sign-in.


---

## 7. UI3b — Hero Right Side Upgrade ("live inspect" panel)

- **Prompt:** Saved at `docs/prompts/Antigravity_Prompt_UI3b_Hero_Right_Panel.md`.
- **What Changed:**
  - Replaced the loose right-edge hero marginalia with `<HeroInspectPanel />` (`components/marketing/HeroInspectPanel.js`), occupying ~53.4% (`6.1 / 11.4` grid tracks) of the desktop hero row vertically centered beside the unchanged left copy/headline column.
  - Designed `#0E1013` window chrome (`1px` `rgba(255,255,255,0.10)` border, `14px` radius, deep elevation, single subtle `#60A5FA` top-edge hairline), `nitish-creat/RepoGpt` status header + `"Sample"` chip grouped cleanly on the left so top-right space never collides, `55%` chat / `45%` source split on desktop, and compact vertical stack below `1024px`.
  - Moved the two `REAL_NUMBERS` metrics completely out of the code field into a clean 2-column stat row directly beneath the hero panel (`99.5%` `#60A5FA` primary, `88.6%` `#FFFFFF` secondary, labeled `"measured on our eval set"`).
  - Updated `HeroCodeField.js` with left and right directional scrims so background lines only peek softly through open margins without colliding with hero typography or stats.
- **How the 12-Second Auto-Play Loop Works:**
  - Runs at ~20fps via `requestAnimationFrame` (`typing` `0–2.4s` -> `answering` `2.4–5.8s` -> glowing citation chip `5.8–7.2s` -> verified source viewer + brightened top-right `"Citation verified"` satellite toast `7.2–11.1s` -> reset fade `11.1–12.0s`).
  - Pauses automatically on hover, `document.hidden`, or off-screen (`IntersectionObserver`).
  - All Q&A and code lines remain mounted in the DOM (with full-sentence `aria-label` attributes); SSR, `prefers-reduced-motion: reduce`, touch pointers, and `< 768px` mobile render the static `"verified"` final state cleanly.
  - Includes subtle <= 4deg 3D panel tilt, top-right satellite differential parallax, soft specular surface sheen, and blue reticle cursor on desktop fine pointers.
- **Data Verification:**
  - Stored real repo Q&A (`"Where are CORS origins configured in RepoGPT?"` -> `app/main.py:40-46`) in `repogpt-ui/lib/heroPanelData.js` (`startLine: 39`, lines `39–46` verbatim from `repogpt-backend/app/main.py`).
  - Added disk line-parity assertion + `HeroCodeField` zero-stats check + `Hero` single-CTA/verified-static tests in `repogpt-ui/test/landing.test.js`.
- **Verification Results:**
  - `npm test`: `12 passed (12)` files, `69 passed (69)` tests (`5.66 s`).
  - `npm run lint`: `0` errors (`1` pre-existing font warning in `app/layout.js`).
  - `npm run build`: clean exit `0` (`/` initial chunks `804.2 KB` raw / `258.1 KB` gzip; zero `three`/`@xyflow/react`).
  - **Screenshots (`channel: "msedge"` via Playwright):** Captured `ui3b_hero_1440_typing.png`, `ui3b_hero_1440_verified.png`, `ui3b_hero_390.png` (and refreshed `desktop_01_hero.png`, `mobile_01_hero.png`) in `docs/images/ui3/`. Verified `0` console errors, `h1PanelOverlap: false`, `statsBelowPanel: true`, and `noOverflow: true` across `1440`, `1280`, `1024`, `768`, and `390`.
- **Known Gap / Trade-off:**
  - *Scroll continuity (item #10):* Instead of reparenting `HeroInspectPanel` directly into `PinnedStory` scene 1 via DOM Flip (where Hero shows the CORS Q&A while Scene 1 shows adding repos/PDFs/DOCX), kept Hero and `WorkspaceMockup` as clean modular components with a subtle GSAP scroll scale/translate exit transition on `HeroInspectPanel` (`scale: 0.96, y: -18`) to avoid pin jitter across mismatched content.
