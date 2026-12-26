# UI Phase 1 Report — Brand Foundation & Login Page

- **Date:** 2026-12-26
- **Branch:** `feat/ui-brand-login` (branched from `main` at `e332c91`, pushed to `origin`, **not merged**)

---

## 1. What Was Built

1. **Scoped Brand Foundation (`repogpt-ui/app/globals.css` & `repogpt-ui/lib/brandFonts.js`):**
   - Added a `.brand`-scoped token system plus Tailwind v4 `@theme inline` `brand-*` mappings without modifying any existing Obsidian Command global tokens used by `/app/*`.
   - Loaded `Geist` (`--font-next-brand-sans`), `Geist_Mono` (`--font-next-brand-mono`), and italic `Instrument_Serif` (`--font-next-brand-serif`, `weight: "400"`, `style: "italic"`) via `next/font/google`, applied exclusively by `<BrandShell>` inside `.brand`.
   - Added fluid fixed-scale typography utilities (`.brand-type-72`, `.brand-type-48`, `.brand-type-32`, `.brand-type-20`, `.brand-type-16`, `.brand-type-13`), 3 text-level helpers (`.brand-text-primary`, `.brand-text-secondary`, `.brand-text-tertiary`), `.brand-serif-italic`, 8px grid spacing tokens, distinct small/medium/large radii, restrained shadow tokens, motion duration/easing tokens, and `prefers-reduced-motion` overrides.
2. **Brand Primitives (`repogpt-ui/components/brand/`):**
   - `BrandShell.js`, `Container.js`, `Button.js` (`primary` black `#0A0A0A`, `ghost`, `text-link`, light/dark surface support, blue `#2563EB` focus ring, hover/active/disabled/loading states, 44px min touch target), `Eyebrow.js`, `Stat.js` (`font-brand-mono tabular-nums` + optional `"measured locally"` label), `BrandLogo.js` (geometric monogram SVG, no sparkles), `index.js`.
3. **Single Source of Truth `REAL_NUMBERS` (`repogpt-ui/lib/marketingContent.js`):**
   - Added `REAL_NUMBERS` covering verified citations (`99.5%`), hit@1 (`80.0%`), hit@3 (`88.6%`), MRR (`0.838`), faithfulness (`82.9%`), correctness (`80.0%`), retrieval latency (`0.77 s`), e2e p50 (`4.6 s`), e2e p95 (`12.8 s`), sparse clone (`7.8 MB in 4.8 s`), architecture graph (`19 modules, 30 links in 8 s`), and mind map (`3 sources in 6.5 s`), each carrying a `source` file path and `measuredLocally: true` on timing entries. Reused `REAL_NUMBERS` inside `STATS`.
4. **Split Login Page (`repogpt-ui/components/login/LoginClient.js` & `repogpt-ui/app/login/page.js`):**
   - Rebuilt `/login` with a 12-column split layout:
     - **Left `#0A0A0A` black panel (compact header on `<1024px` mobile):** `BrandLogo`, `Back home` link, 3 plain benefit lines, and one real `<Stat>` (`99.5%` citations verified across 198 checked).
     - **Right `#F5F3EF` warm-white workspace & `#FFFFFF` card:** `GitHub OAuth` eyebrow, `"Sign in to RepoGPT"` headline, preserved `role="alert"` error states, `#1` black primary button `"Continue with GitHub"` with loading feedback, concise privacy reminder, and blue `#2563EB` links to `/privacy` and `/terms`.
   - Zero gradient blobs, zero glassmorphism, zero sparkle icons, zero glow/highlight competing with the primary `"Continue with GitHub"` button.
   - Kept ALL existing Supabase `getUser` auto-redirect, `sanitizeRedirectPath`, `/auth/callback?next=...`, `<Suspense>`, and `ERROR_MESSAGES` logic intact.
5. **Tests:**
   - Added `repogpt-ui/test/marketingContent.test.js` (asserting `REAL_NUMBERS` matches `../repogpt-backend/eval/results/latest.json` across `hit@1`, `hit@3`, `MRR`, and verified citation `%`).
   - Added `repogpt-ui/test/brandAndLogin.test.js` (covering `Button` variants/disabled/loading, `Stat`, `Eyebrow`/`Container`/`BrandShell`, `/login` rendering, error alert rendering, and mocked `signInWithOAuth` + redirect sanitization).

---

## 2. Mental "Half-Closed Eyes" Hierarchy Check

Squinting at `/login`:
- **Rank #1:** On the warm-white `#F5F3EF` / `#FFFFFF` right pane, the solid black `#0A0A0A` `"Continue with GitHub"` primary button and `"Sign in to RepoGPT"` headline immediately dominate the visual field, with zero competing glows or secondary fills.
- **Rank #2:** Left `#0A0A0A` panel anchors the brand mark, italic serif headline accent, concise 3-line value list, and the single tabular-nums `99.5%` citation figure in `#60A5FA` blue.
- **Rank #3:** Muted `#6B6B6B` privacy note and `#2563EB` text links (`Privacy`, `Terms`) recede calmly into supporting footer slots.

---

## 3. Token List (Names Only)

- **Tailwind `@theme inline` tokens:** `--color-brand-ink`, `--color-brand-bg`, `--color-brand-surface`, `--color-brand-accent`, `--color-brand-accent-hover`, `--color-brand-accent-dark`, `--color-brand-accent-dark-hi`, `--color-brand-blue-tint`, `--color-brand-blue-border`, `--color-brand-muted`, `--color-brand-border`, `--color-brand-success`, `--color-brand-warning`, `--color-brand-error`, `--spacing-brand-1`, `--spacing-brand-2`, `--spacing-brand-3`, `--spacing-brand-4`, `--spacing-brand-6`, `--spacing-brand-8`, `--spacing-brand-12`, `--spacing-brand-16`, `--font-brand-sans`, `--font-brand-mono`, `--font-brand-serif`, `--radius-brand-sm`, `--radius-brand-md`, `--radius-brand-lg`, `--shadow-brand-xs`, `--shadow-brand-sm`, `--shadow-brand-md`.
- **`.brand` CSS variables & utilities:** `--brand-ink`, `--brand-bg`, `--brand-surface`, `--brand-accent`, `--brand-accent-hover`, `--brand-accent-dark`, `--brand-accent-dark-hi`, `--brand-blue-tint`, `--brand-blue-border`, `--brand-muted`, `--brand-border`, `--brand-dark-surface`, `--brand-dark-border`, `--brand-dark-muted`, `--brand-success`, `--brand-warning`, `--brand-error`, `--brand-error-bg`, `--brand-error-border`, `--brand-layer-blue`, `--brand-layer-teal`, `--brand-layer-violet`, `--brand-layer-amber`, `--brand-layer-rose`, `--brand-layer-gray`, `--brand-radius-sm`, `--brand-radius-md`, `--brand-radius-lg`, `--brand-shadow-xs`, `--brand-shadow-sm`, `--brand-shadow-md`, `--brand-duration-fast`, `--brand-duration-base`, `--brand-duration-slow`, `--brand-ease`; classes `.brand-type-72`, `.brand-type-48`, `.brand-type-32`, `.brand-type-20`, `.brand-type-16`, `.brand-type-13`, `.brand-serif-italic`, `.brand-text-primary`, `.brand-text-secondary`, `.brand-text-tertiary`.

---

## 4. Files Changed

- `docs/design/RepoGPT_Design_Brief.md` (saved from prompt attachment)
- `docs/prompts/Antigravity_Prompt_UI1_Brand_Login.md` (moved prompt into `docs/prompts/`)
- `docs/reports/UI1_Report.md` (new report)
- `repogpt-ui/AGENTS.md` (updated Next.js 16.5.3 CLI notice kept cleanly in git)
- `repogpt-ui/app/globals.css` (appended `.brand` tokens + type scale without touching existing dark tokens)
- `repogpt-ui/lib/brandFonts.js` (new Next `next/font/google` Geist / Geist Mono / Instrument Serif setup)
- `repogpt-ui/lib/marketingContent.js` (added `REAL_NUMBERS` with sources and `measuredLocally` flags)
- `repogpt-ui/components/brand/{BrandLogo,BrandShell,Button,Container,Eyebrow,Stat,index}.js` (new primitives)
- `repogpt-ui/components/login/LoginClient.js` (new split login client component)
- `repogpt-ui/app/login/page.js` (Server Component wrapping `BrandShell` + `LoginClient`)
- `repogpt-ui/test/marketingContent.test.js` & `repogpt-ui/test/brandAndLogin.test.js` (new tests)

---

## 5. Verification & Screenshots

- `npm test` (`vitest`): **11 test files passed (11), 63 tests passed (63)** (`marketingContent.test.js` verified against live `latest.json`: `2 passed`, `brandAndLogin.test.js`: `7 passed`).
- `.\node_modules\.bin\eslint.cmd .`: **0 errors, 1 pre-existing warning** (`app/layout.js#L37` custom font warning; zero new warnings).
- `npm run build`: **Compiled cleanly** (`Next.js 16.5.3` Turbopack, 13 routes including `/login`).
- **Visual screenshot check:** **Skipped** — Playwright is not installed (`playwright.cmd` unavailable) and headless Edge did not emit PNG output; a temporary `next start -p 3199` server was started, verified `HTTP 200` on `/login`, and killed cleanly with `0` processes/listeners left on port `3199`.
- **Secrets scan:** **PASS** — `0` real keys or tracked `.env` files in branch diff or working tree.

---

## 6. Intentionally NOT Changed

- `/app/*` (`NotebooksView`, `NotebookWorkspace`, `SourcesPane`, `ChatPane`, `StudioPane`, `Sidebar`, `UserMenu`) and existing Obsidian Command tokens in `app/globals.css` — product routes remain on their dark theme until dedicated migration phases.
- Root `app/layout.js` fonts — kept untouched so `/app/*` keeps its existing typography.
- Intro page `/` (`app/page.js` + `components/marketing/*`) visual redesign — deferred to UI Phase 2.
- Supabase auth logic, `lib/authRedirect.js`, `/auth/callback/route.js`, `proxy.js`, and backend routes.
