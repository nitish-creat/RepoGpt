# UI Phase 4 Report — Notebooks Dashboard & App-Wide Dark Brand Polish

Branch: `feat/ui-notebooks-dashboard` (branched from `feat/ui-landing-v2`; unmerged)  
Date: 2026-12-26

---

## Summary of Changes

### 1. Backend (`/api/v1/notebooks` stats & `/api/v1/me` quotas)
- **`repogpt-backend/app/api/v1/schemas.py`**: Added `notebooks` and `queries_today` to `UserUsage`, `max_notebooks_per_user` and `max_queries_per_day` to `UserLimits`, plus `MindMapPreviewNode`, `NotebookStats`, and `stats: NotebookStats` to `NotebookResponse`.
- **`repogpt-backend/app/db/repositories/notebooks.py`**: Added `list_notebooks_with_stats` using a constant set of batched SQL queries (notebooks, user sources metadata, `ChunkRecord` group-by counts, active `("pending", "processing")` job counts, max message `created_at`, max note `updated_at`, and latest overview/mindmap `Artifact` records) — zero N+1 queries. Computes UTC-normalized `last_activity_at`, source hash staleness (`overview_status`: `none | ready | stale`), sanitized `<=140`-char `overview_snippet`, and depth `<=2` / max-12 `mindmap_preview` nodes.
- **`repogpt-backend/app/api/v1/notebooks.py`** & **`repogpt-backend/app/db/repositories/__init__.py`**: Wired `list_notebooks_with_stats` into `GET /api/v1/notebooks`.
- **`repogpt-backend/app/api/v1/me.py`**: Populated `notebooks`, `queries_today`, `max_notebooks_per_user=10`, and `max_queries_per_day=settings.daily_query_limit`.
- **`repogpt-backend/tests/test_v1_api.py`** & **`repogpt-backend/tests/test_v1_ingest.py`**: Updated `/api/v1/me` assertions and added `test_list_notebooks_stats_shape_staleness_mindmap_and_isolation` and `test_list_notebooks_constant_query_count_no_n_plus_1`.

### 2. App-Wide Token Remap & Workspace Contrast Polish
- **`repogpt-ui/app/globals.css`**: Remapped app `@theme` tokens and utility classes (`.glass-*`, `.btn-primary-gradient`, `.chip-glow`, `.glow-node`, `.line-glow*`, `.progress-gradient`, `.file-tree-item.active`) from Obsidian purple/cyan to the dark `#07080A` / `#0E1013` / `#15181D` / `#1C2027` palette with `#2563EB` / `#60A5FA` blue accents and AA contrast neutrals (`#F4F4F5`, `#A1A1AA`, `#71717A`). Added `.app-dot-grid`, `.dashboard-card::before` cursor spotlight, and `prefers-reduced-motion` rules. Preserved `.brand` landing tokens untouched.
- **Workspace & Shared UI Components**: Replaced hardcoded Obsidian hex/rgba values in `ArchitectureGraph.js`, `ChatPane.js`, `CitationDrawer.js`, `MindMap.js`, `NotebookWorkspace.js`, `SourcesPane.js`, `SourceStatusChip.js`, `StudioPane.js`, `BackendWakeBanner.js`, and `MessageContent.js` while keeping the `/app/notebooks/[id]` workspace layout intact.

### 3. `/app` Notebooks Dashboard & Command Flows
- **`repogpt-ui/lib/dashboardUtils.js`**: Pure helpers for UTC relative/exact timestamps, `selectContinueNotebook`, `filterAndSortNotebooks`, `getCardSubtitle` (never returns `"No description"`), `formatSourceSummary`, `pickClosestMeterKey`, `suggestTitleFromInput`, and `try/catch`-guarded `localStorage` persistence for sort/view preferences and sidebar collapse state.
- **`repogpt-ui/components/Sidebar.js`**: Sticky collapsible desktop sidebar (`240px` ↔ `68px`), mobile focus-trapped drawer (`Escape` + `Tab` wrap), compact quota card, recent notebooks list with live status dots, removed duplicate solid primary button, and integrated bottom `UserMenu`.
- **`repogpt-ui/components/notebooks/NotebooksView.js`**:
  - Top bar with responsive drawer trigger (`lg:hidden`), breadcrumb, command-palette search button (`Ctrl K`), single solid white `"New notebook"` action button, and `UserMenu`.
  - Real `/api/v1/me` quota strip highlighting only the meter closest to its limit in `#2563EB`.
  - Toolbar with `/` search filter, sort selector (`recent`, `name`, `sources`), and Grid/List segmented toggle with `gsap` first-load stagger and `gsap/Flip` view transition (disabled under `prefers-reduced-motion`).
  - Featured `Continue` card, 4s active-job polling when tabs are visible, full-page file drag-and-drop overlay launching document ingestion, global keyboard shortcuts (`Ctrl/Cmd+K`, `/`, `N`, `Escape`), loading skeletons, error + retry with `BackendWakeBanner`, and slim 1-line footer.
- **`repogpt-ui/components/notebooks/NotebookCard.js`**, **`MindMapPreviewSvg.js`**, **`EmptyDashboardState.js`**: Continue & standard grid/list cards with cursor spotlight (`--mx`/`--my`), live indexing spinner ring / failed chip, SVG mind-map preview or real source-type counts, and self-drawing blueprint SVG empty state.
- **`repogpt-ui/components/notebooks/CreateFromSourceDialog.js`**, **`NotebookDialogs.js`**, **`CommandPalette.js`**, **`DataPrivacyDialog.js`**, **`UserMenu.js`**:
  - Create dialog supporting GitHub repo URL, document upload, and empty workspace creation, with ordered `createNotebook` -> ingest -> automatic `deleteNotebook` rollback on ingest failure.
  - Typed-name confirmation in `DeleteNotebookDialog` and typed `DELETE` confirmation in `DataPrivacyDialog` (`deleteMyData`).
  - Zero-dependency ARIA combobox `CommandPalette` (`Ctrl/Cmd+K`) for instant notebook jump, view switching, privacy dialog, and sign-out.
- **Frontend Tests**: Updated `repogpt-ui/test/notebooksView.test.js` (4 tests) and added `repogpt-ui/test/ui4Dashboard.test.js` (10 tests).

---

## Verification Results

### Backend (`pytest`)
- Command: `.\venv\Scripts\python.exe -m pytest -q --cov=app`
- Result: **`180 passed, 2 skipped, 1 warning`** in `126.81s` (`91%` total coverage across `4901` statements; modified modules: `me.py` `100%`, `notebooks.py` api `100%`, `notebooks.py` repo `95%`, `schemas.py` `97%`).

### Frontend (`vitest`, `eslint`, `next build`)
- **`npm test`**: **`13` test files passed (`79 passed` total)** including `test/notebooksView.test.js` (`4`) and `test/ui4Dashboard.test.js` (`10`).
- **`npm run lint`**: **`0 errors, 1 warning`** (only the pre-existing `@next/next/no-page-custom-font` warning in `app/layout.js`; `0` new warnings).
- **`npm run build`**: Succeeded cleanly (`Compiled successfully in 3.8s`; all `13` routes generated).

### `/app` Production Bundle Delta
- **Before UI4 (UI3b baseline):** `12` JS chunks = `899.1 KB` raw (`269.3 KB` gzip); `2` CSS = `92.4 KB` raw.
- **After UI4:** `13` JS chunks = `954.6 KB` raw (`282.8 KB` gzip); `2` CSS = `87.9 KB` raw (`15.2 KB` gzip).
- **Delta:** `+13.5 KB` gzip (`+55.5 KB` raw JS; `-4.5 KB` raw CSS); no new external runtime npm packages added.
- **Verified CSS classes present in built CSS:** `.app-dot-grid`, `.dashboard-card`, `.pulse-dot`.

### Production Server Probe & Auth Check
- Started `next start -p 3099 -H 127.0.0.1` cleanly in a single probe script and terminated immediately in `finally` (`Port 3099 open count: 0` verified afterwards):
  - `GET /` -> `200`
  - `GET /login` -> `200`
  - `GET /app` -> `307` (redirects unauthenticated requests to `/login?next=%2Fapp` via `repogpt-ui/proxy.js`).
- **Screenshots:** Live unauthenticated screenshots of `/app` cannot be captured without bypassing `supabase.auth.getUser()` inside Next.js server middleware (`repogpt-ui/proxy.js`), so no auth bypass was introduced and authenticated `/app` screenshots were omitted.

### Secrets Scan
- Checked `git ls-files` for `.env` / `.pem` / `.key`: `0` tracked real secret files.
- Regex scan (`AIza`, `gsk_`, `ghp_`, `sk-`, `sbp_`, `sb_secret_`, Postgres URI credentials) across all `32` changed/untracked files: **`PASS: 0 secret pattern matches`**.

---

## Manual Verification Steps
1. Sign in via GitHub at `/login` and confirm redirect to `/app`.
2. Verify desktop (`1440px`), tablet (`768px`), and mobile (`375px`) layouts: collapse/expand sidebar at `1440px`, open mobile drawer via top-left button on `<1024px`.
3. Press `Ctrl/Cmd+K` to open Command Palette, `/` to focus filter, and `N` to open `"Start a notebook"`; test Grid/List toggle and Sort persistence across reloads.
4. Drag-and-drop a `.pdf` or `.md` onto `/app` to launch document ingestion; verify `Continue` card spotlight, hover card glow, `"Data & privacy"` dialog (`DELETE` flow if using a test account), and `"New notebook"` with rollback on invalid/unreachable repo URL.
