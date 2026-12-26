STANDING RULE: Never start dev servers (npm run dev, next dev, uvicorn) in the foreground or wait on them. If a live check needs the backend, use standalone Python scripts with timeouts, or start the process detached in the background, verify with one quick request, then kill it. Every command that could hang must have a timeout (120s max). Never leave a process running when you finish. For merges and docs tasks, do not start any server at all.

# UI PHASE 1: Brand foundation + Login page

Branch from latest `main`: `git checkout main && git pull && git checkout -b feat/ui-brand-login`. Never force-push, never rewrite history, do NOT merge. Push the branch only.

Read first: `docs/design/RepoGPT_Design_Brief.md` (copy `RepoGPT_Design_Brief.md` from the attachment into `docs/design/` if missing). It is the source of truth for palette, type scale, hierarchy rules and the "avoid AI tells" list. Also read `repogpt-ui/AGENTS.md` and the relevant guides in `repogpt-ui/node_modules/next/dist/docs/` before writing code (this Next.js version has breaking changes).

## Security (unchanged)
No secrets in code or logs. Keep `next` at ^16.x. No `npm audit fix --force`. Secrets scan before the final commit, print `file:line` only.

## Scope (IMPORTANT)
Only the brand foundation and `/login`. Do NOT restyle `/app/*` yet: the app keeps its current dark theme for now. Therefore do NOT overwrite the existing global tokens in `app/globals.css`. Add a NEW namespaced brand token set (e.g. CSS variables `--brand-*` plus Tailwind v4 `@theme` entries with a `brand-` prefix) and apply it through a wrapper class (e.g. `.brand`) used by the marketing and login pages only. Later we migrate the app to these tokens.

## Tasks
1. Brand tokens (from the brief): colors (ink, background, surface, accent, accent-hover, accent-on-dark, blue tints, muted, border, semantic), spacing on an 8px grid, radius scale (small, medium, large; not one radius for everything), a restrained shadow scale, motion tokens (durations 150/250/600 ms, one easing). No named `max-w-sm/md/lg/xl` utilities (use arbitrary values).
2. Fonts via `next/font/google`: Geist (sans), Geist Mono, Instrument Serif (accent, italic only). Expose as CSS variables scoped to `.brand`; do not change the app's current fonts.
3. Type scale utilities: 72 / 48 / 32 / 20 / 16 / 13 with fluid `clamp()` on mobile, tight tracking for display sizes, three text color levels. Provide small primitives: `Container`, `Button` (variants: primary black, ghost, text-link; focus ring blue; hover/active/disabled/loading states; 44px min touch target), `Eyebrow` label, `Stat` (tabular numerals in Geist Mono + tiny caption). Put them in `repogpt-ui/components/brand/`. Keep them small and accessible.
4. Rebuild `/login` (`app/login/page.js`, plus any component) per brief section 8: split layout, left black panel (logo, 3 plain benefit lines, one real number from `lib/marketingContent.js`), right warm-white card with "Continue with GitHub" (black primary button), short one-line note, Privacy and Terms links. Keep ALL existing auth logic, redirect handling (`authRedirect.js`), error states and Supabase calls unchanged. Add proper loading and error states, visible focus, mobile layout (stacked, black panel becomes a compact header).
5. Hierarchy: on login the #1 element is the "Continue with GitHub" button and headline; apply glow/highlight to nothing else. No gradients blobs, no glassmorphism, no sparkle icons.
6. `lib/marketingContent.js`: if it does not yet contain the single numbers object from brief section 9, add `REAL_NUMBERS` with a `source` field per number (file path) and `measuredLocally: true` for time-based ones. Add a vitest that reads `../repogpt-backend/eval/results/latest.json` (and falls back to skipping if absent) and asserts the numbers used in `REAL_NUMBERS` match it (hit@1, hit@3, MRR, citation verified %). Do not invent numbers.
7. Tests: vitest for Button variants/disabled/loading, Stat rendering, login page renders the GitHub button and calls the existing auth handler (mock Supabase). Existing tests must still pass.

## Verification
`npm test`, `npm run lint` (no new warnings), `npm run build` clean. Optional visual check: start `next start` DETACHED on a free port, take 1 screenshot of `/login` (desktop 1440 and mobile 390) with Playwright (timeout 60s), then kill the process; skip if flaky and say so. Run the "half-closed eyes" check mentally and describe the hierarchy in the report.

## Report
`docs/reports/UI1_Report.md`: what was built, token list (names only), files changed, test counts, screenshots taken or skipped, and what is intentionally NOT changed (the app theme). Copy this prompt to `docs/prompts/Antigravity_Prompt_UI1_Brand_Login.md`. Commit in logical commits, push `feat/ui-brand-login`, reply with branch, commit hash and a 5-line summary. Do not merge.
