STANDING RULE: Never start dev servers (npm run dev, next dev, uvicorn) in the foreground or wait on them. If a live check needs the backend, use standalone Python scripts with timeouts, or start the process detached in the background, verify with one quick request, then kill it. Every command that could hang must have a timeout (120s max). Never leave a process running when you finish. For merges and docs tasks, do not start any server at all.

# UI PHASE 4: Notebooks dashboard (`/app`) + app shell, dark brand, animation-first

Branch: `git fetch origin && git checkout feat/ui-landing-v2 && git pull && git checkout -b feat/ui-notebooks-dashboard`. (The landing/login branch is not merged yet; this branch builds on it for the dark brand tokens and GSAP.) Never force-push, never rewrite history, do NOT merge. Push the branch only.

Read first: `docs/design/RepoGPT_Design_Brief.md` (principles, v2 decisions), `docs/prompts/Antigravity_Prompt_UI3_Dark_Scroll_Story.md` (animation language), `repogpt-ui/AGENTS.md` and the relevant guides in `repogpt-ui/node_modules/next/dist/docs/` (this Next version has breaking changes).

## Security (unchanged)
No secrets in code or logs. Keep `next` at ^16.x. No `npm audit fix --force`. All API access stays user-scoped (wrong owner -> 404). Secrets scan before the final commit, print `file:line` only.

## Goal
Turn the current notebooks page (a plain grid of identical cards, a purple "New notebook" button, a big "Account & Data Rights" block at the bottom) into a distinctive, fast, keyboard-friendly dashboard that matches the new dark landing page. It should feel like a premium tool: informative cards backed by REAL data, smooth purposeful animation, a command palette, a one-step "start from a source" flow, and a clean shell. No fake data anywhere.

## Non-negotiables
1. Dark brand: black, blue, white only. REMOVE the purple/cyan "Obsidian Command" look from the app shell. Same layered surfaces and visible borders as the landing (no low-contrast black-on-black): bg `#07080A`, surfaces `#0E1013` / `#15181D` / `#1C2027`, borders `rgba(255,255,255,0.10)` (0.18 on hover), text `#F4F4F5` / `#A1A1AA` / `#71717A`, blue `#2563EB` core, `#60A5FA` text/glow, tint `rgba(37,99,235,0.14)`. Fonts: Geist / Geist Mono (Instrument Serif italic only for an occasional accent word).
2. Real only: numbers, counts, snippets and thumbnails come from the user's actual data. Empty states show no sample notebooks.
3. Hierarchy: one #1 element, one solid white primary button per screen ("New notebook"), glow/highlight on exactly ONE element per viewport (the hovered card, or the indexing card's progress ring, or the focused palette item).
4. Not AI-looking: no gradient blobs, no glassmorphism everywhere, no sparkle icons, no buzzword copy, no identical card walls with a generic icon on top. Avoid emoji icons.
5. Animation is purposeful and restrained: easing `cubic-bezier(0.16, 1, 0.3, 1)`, 0.25 to 0.8 s, no bounce. Reuse `gsap` (already installed for the landing); do not add a second animation stack. Do NOT use Lenis or the custom cursor inside the app (productivity UI keeps the native cursor and native scroll). Honor `prefers-reduced-motion` (no entrance/hover motion, instant state changes).

## A. App-wide token migration (colors only, no layout change elsewhere)
Remap the existing Obsidian Command tokens in `app/globals.css` (the ones `/app/*` uses: background, surface-container-*, on-surface*, outline*, primary*, secondary*, tertiary*) to the dark brand values above so the WHOLE app becomes black/blue/white consistently, including the workspace page `/app/notebooks/[id]`, mind map and architecture views. Purple and cyan disappear; `primary` becomes blue, `on-primary` white or ink as appropriate. Do NOT restructure the workspace layout or components in this phase. After remapping, check the workspace screens still read well (contrast AA, selected/active states, citation chips, status badges, React Flow canvases) and fix any token-level contrast problems. List remaining workspace polish items in the report for a later phase. Keep the `.brand` scoped tokens from the landing working.

## B. Backend: richer, efficient notebook list (needed for real card data)
Extend `GET /api/v1/notebooks` (backward compatible: keep existing fields; add `stats`):
`stats: {source_count, repo_count, document_count, chunk_count, active_jobs, failed_sources, last_activity_at, overview_status: none|ready|stale, overview_snippet (first ~140 chars of the cached overview, plain text, or null), mindmap_preview (depth <= 2, max 12 nodes {id,label,parent} from the cached mind map, or null)}`.
- `last_activity_at` = latest of notebook updated_at, latest message, latest source/note. No new columns or migrations unless truly unavoidable (justify).
- Must be efficient: a few aggregate queries for ALL the user's notebooks (no N+1). Add a test that asserts the query count does not grow with the number of notebooks.
- User-scoped and isolation-tested (another user's data never leaks). Truncate/sanitize snippets (no HTML).
- Pytest for shape, isolation, empty notebook, notebook with failed source, stale overview, performance (query count).

## C. Dashboard page (`/app`) design
Layout (desktop): sidebar (A: shell below) + top bar + content, content max width about 1180px, generous whitespace, an 8px grid.

1. Header row: large title "Your notebooks" (display scale), one supporting line, and on the right a real usage strip from `/api/v1/me`: notebooks `5 / 10`, queries today `x / 50`, as slim animated meters (count-up on mount, tabular numerals, blue only on the meter closest to its limit). No decorative numbers.
2. Toolbar: search input (instant filter, `/` focuses it), sort (Recent activity, Name, Most sources), view toggle (grid/list). Persist sort/view in `localStorage` inside try/catch (render correctly without it).
3. "Continue" feature card: the most recently active notebook shown larger (spans 2 columns on desktop): title, overview snippet, source chips, last activity, a clear "Open" action, blue edge light along the top border. This sets the hierarchy (it is rank #1 in the content area).
4. Notebook cards (the rest), each informative and distinctive:
   - Title, optional description (or the overview snippet if no description; never the literal text "No description").
   - Real thumbnail: if `mindmap_preview` exists, draw that tiny tree as an SVG (nodes and edges, lines draw in on first reveal); otherwise a neat row of source-type glyphs (repo / PDF / DOCX / MD) with counts. No fake art.
   - Meta: `1 repo, 2 docs, 1,195 chunks` in mono, status chips (Overview ready / Overview stale), last activity as relative time with the exact date in a tooltip.
   - Live state: if `active_jobs > 0` show a progress ring that reuses the existing polling for ingest status (this is the one glow on that card); if `failed_sources > 0` a calm warning chip that links into the notebook.
   - Hover: cursor-following spotlight on the card border and surface (radial gradient driven by `--mx/--my`, the same signature as the landing's inspect spotlight), slight lift (translateY -2px), an arrow that slides in. Only the hovered card reacts. Keyboard focus shows the same state plus a blue focus ring.
   - Overflow menu (rename inline, edit description, delete with a confirm dialog that requires typing the notebook name). Keep all existing behaviors working.
5. Entrance and change animations: cards rise and fade with a 40 ms stagger on first load; filtering/sorting/view-toggle animate layout changes (GSAP Flip or equivalent) instead of snapping; deleting a card collapses it smoothly; new notebook appears with a short highlight.
6. Ambient background: a very low-contrast dot grid behind the content with a soft cursor spotlight (same effect as the landing hero, desktop pointer only). It must never reduce text legibility.
7. Empty state (no notebooks): a designed state with an SVG that draws itself (line-draw animation) and three clear starter actions: "Paste a GitHub repo", "Drop a document", "Start an empty notebook". No sample data.
8. Skeleton loaders that match the final layout (subtle, not flashy), friendly error state with Retry, and keep the existing backend wake-up banner behavior.
9. Demote "Account & Data Rights": remove the big bottom block. Put "Data & privacy" in the user menu opening a dialog that explains what is stored and offers "Delete my data" with a typed confirmation (keep the existing `DELETE /api/v1/me/data` behavior and tests). Footer becomes a slim one-line row (Privacy, Terms, GitHub).

## D. "Start from a source" flow (the amazing part)
Replace the bare "New notebook" with a fast dialog:
- Step 1: one smart input. Paste a GitHub URL (validated `https://github.com/owner/repo` only), or drop/choose a PDF/DOCX/TXT/MD file (reuse the existing validation, type and size limits), or choose "Empty notebook". The title is auto-suggested (repo name or file name) and editable inline.
- Step 2: on submit create the notebook, start ingestion using the existing source endpoints, then navigate to the notebook while it indexes (the workspace already shows queued/stage progress). Show a smooth in-dialog progress moment (stages: creating, queued, cloning/parsing) before routing; handle errors (limits, invalid URL, quota) with clear messages and no half-created state (if source creation fails, keep the notebook but tell the user, or roll back; choose the cleaner behavior and document it).
- Drag-and-drop anywhere on the dashboard opens this dialog prefilled with the dropped file (overlay with a clear dashed drop target; reduced-motion safe).
- Keyboard: `N` opens the dialog, `Esc` closes, focus trap, labeled inputs, accessible errors.

## E. Command palette (`Ctrl/Cmd + K`)
Accessible combobox dialog: search notebooks (opens the notebook), actions (New notebook, Toggle list/grid, Data & privacy, Sign out), and recent notebooks first. Fuzzy match, arrow keys, Enter, Esc, focus trap, shortcut hints. Use a small well-maintained library such as `cmdk` (pin the exact version, at least 2 weeks old) or a compact custom implementation; justify in the report. Add the visible "Search... Ctrl K" trigger in the top bar.

## F. App shell (sidebar and top bar, shared with the workspace)
- Sidebar: dark brand, collapsible to icon-only (persisted, try/catch), sliding active-item indicator (animated pill), "Recent notebooks" with tiny status dots (indexing / ready / failed), a compact quota meter and the user block at the bottom (avatar, name, sign out). Mobile: becomes a drawer with focus trap.
- Top bar: breadcrumb ("Notebooks"), command palette trigger, one solid white "New notebook" button, user menu (Data & privacy, Sign out). Remove the duplicate "New notebook" in the sidebar so there is exactly one primary button on screen.
- Keep all existing auth/session logic, redirects and the sign-out flow untouched.

## G. Quality gates
- Accessibility: AA contrast everywhere, visible focus, full keyboard path (palette, dialog, cards, menus), landmarks, `aria-live` for status changes, dialogs with focus trap and Esc, hover effects also on focus, no information only in animation.
- Responsive at 390, 768, 1024, 1440: single column cards on mobile, drawer sidebar, bottom-friendly dialogs, no horizontal scroll, 44px touch targets.
- Performance: no layout shift; animate transform/opacity only; stop ambient effects when the tab is hidden; report the `/app` first-load JS (raw and gzip) before vs after.
- Tests: backend (B above). Frontend vitest: list filter/sort helpers; relative-time helper; card renders real stats and never shows "No description"; empty state; Continue card picks the most recent activity; command palette opens with Ctrl/Cmd+K, filters, Enter opens, Esc closes; new-notebook dialog validates GitHub URL, file type/size, calls the existing API helpers in order (mock fetch); drag-drop opens the dialog; reduced-motion disables entrance animation; delete requires typed name; existing tests still pass.
- `pytest -q --cov=app` all pass (rerun once only for the known flaky Windows SQLite test), `npm test`, `npm run lint` (no new warnings), `npm run build` clean.
- Visual check: try Playwright Chromium; if it works, start `next start` DETACHED on a free port with mocked or no auth as available and take screenshots of the dashboard states you can reach (populated, empty via a test route or mocked data, palette open, dialog open) at 1440 and 390 into `docs/images/ui4/`, then kill the process; skip and say so if it cannot run. Describe the half-closed-eyes hierarchy result in the report.

## Report
`docs/reports/UI4_Report.md`: what was built per section (A to G), token mapping summary, backend changes (endpoint shape, query count proof), libraries and why, bundle size before/after, a11y and reduced-motion handling, workspace polish items left for the next phase, screenshots (or skipped), known gaps, and a manual checklist for Nitish (hover cards, search, sort, grid/list toggle, Ctrl+K, N for new notebook, paste a GitHub URL in the dialog, drop a PDF onto the page, delete with typed name, collapse the sidebar, resize to mobile, reduced motion on). Copy this prompt to `docs/prompts/Antigravity_Prompt_UI4_Notebooks_Dashboard.md`. Commit in logical commits, push `feat/ui-notebooks-dashboard`, reply with branch, commit hash and a 6-line summary. Do not merge.
