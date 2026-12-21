# Day 4 Report — RepoGPT (Notebook Workspace UI + Legacy Cleanup)

**Branch:** `feat/notebook-workspace-ui` (off `main` @ `8497f9a`)  
**Date:** 2026-12-21  

---

## 1. Summary
**Status:** **READY** for user manual E2E verification and merge into `main`.  
The 3-pane Notebook Workspace UI (`/app/notebooks/[id]`) is wired to live `/api/v1/*` backend endpoints with GitHub URL & document ingestion, live source status polling (`useSourcePolling`), grounded chat Q&A (`ChatPane`), source/page viewer (`CitationDrawer`), and Studio notes. All legacy UI routes (`/legacy`, `/chat`, `/processing`, `/explorer`, `/architecture`, `/pr-review`), `localStorage` chat history, and backend ChromaDB/`vector_store`/`file_reader`/old routers have been removed in clean, separate commits, with docs updated and **0** secret leaks.

---

## 2. Commits & Files Changed (`main..HEAD`)

### Commits on `feat/notebook-workspace-ui`
1. `704d9f0` — `feat(ui): add workspace Sources ingest, polling, Chat Q&A, and CitationDrawer`
2. `11f947c` — `chore(ui): remove legacy routes, update Sidebar notebooks list, proxy, and copy`
3. `8c74560` — `fix(ui): resolve react-hooks ESLint errors`
4. `5ee1291` — `refactor(backend): remove legacy Chroma routers, vector_store, file_reader, and tests`
5. `93e089f` — `docs: refresh README, handoff, and architecture as-is for Day 4`
6. *(This commit)* — `docs: add Day4_Report`

### Frontend (`repogpt-ui`)
- **Created:**
  - `repogpt-ui/lib/sourceValidation.js` — GitHub URL, file extension/size validation, friendly 409/429/503 error mappers
  - `repogpt-ui/lib/useSourcePolling.js` — Poller hook (`createSourcePoller` + `useSourcePolling`) with 2s → 5s backoff after 60s and `document.hidden` pause
  - `repogpt-ui/components/notebooks/SourceStatusChip.js` — Accessible `pending` / `processing` / `ready` / `failed` chip
  - `repogpt-ui/components/notebooks/SourcesPane.js` — Repo URL + drag/drop document upload, active toggle (only when `ready`), inline delete confirm, error retry
  - `repogpt-ui/components/notebooks/ChatPane.js` — Prompt chips, optimistic turns, `MessageContent`, `Verified` badge, clickable citations, error recovery
  - `repogpt-ui/components/notebooks/CitationDrawer.js` — Right drawer / mobile sheet fetching `getSourceFile`, highlighted line ranges, document page extraction, large-file windowing, focus trap + Esc close
  - `repogpt-ui/test/sourceValidation.test.js`, `useSourcePolling.test.js`, `workspaceUi.test.js` — 17 new frontend unit/component tests
- **Modified:**
  - `repogpt-ui/lib/api.js` — Added `ingestRepoSource`, `ingestDocumentSource`, `getSourceStatus`, `getSourceFile`, `chatNotebook`; removed legacy `ingestRepo`, `queryRepo`, `getFileContent`, `deleteRepo`, `uploadDocument`
  - `repogpt-ui/components/notebooks/NotebookWorkspace.js` — Wired 3-pane workspace + mobile tabs (`<1024px`) + live polling + drawer
  - `repogpt-ui/components/notebooks/NotebooksView.js` & `repogpt-ui/app/app/page.js` — Removed temporary legacy chat link, integrated `Sidebar` (`lg:pl-[240px]`), wired `?create=1` via `<Suspense>`
  - `repogpt-ui/components/Sidebar.js` — Switched from `localStorage` chat history to API `listNotebooks()`, `"New notebook"` → `/app?create=1` / `onNewNotebook`, portal delete menu, `UserMenu`
  - `repogpt-ui/proxy.js` — Narrowed `PROTECTED_PREFIXES = ["/app"]`
  - `repogpt-ui/lib/marketingContent.js` — Updated copy from legacy explorer/chat references to notebook workspace
  - `repogpt-ui/app/login/page.js`, `components/UserMenu.js`, `components/marketing/Reveal.js`, `components/marketing/StatsRow.js` — Fixed `react-hooks/set-state-in-effect` ESLint errors
  - `repogpt-ui/test/notebooksView.test.js` — Updated dashboard assertions
- **Deleted:**
  - Routes: `repogpt-ui/app/{legacy,chat,processing,explorer,architecture,pr-review}/page.js`
  - Helpers/Components: `repogpt-ui/lib/{chatHistory,useThreeScene}.js`, `repogpt-ui/components/{ParticleBackground,ShaderBackground,KnowledgeGraphBackground,PreviewBadge,TopNav}.js`

### Backend Legacy Cleanup (`repogpt-backend`)
- **Deleted:**
  - `repogpt-backend/app/routers/{ingest,query,documents,files}.py`
  - `repogpt-backend/app/services/{vector_store,file_reader}.py`
  - `repogpt-backend/tests/{test_vector_store,test_file_reader}.py`
- **Modified:**
  - `repogpt-backend/app/services/retrieval.py` — Inlined `_NUMBER_PATTERN`, `_NUMBER_MATCH_BOOST`, `RAW_BLOCK_PENALTY`, `_wants_code`, `_wants_overview`; removed `vector_store` import/comment
  - `repogpt-backend/app/services/query_pipeline.py` — Removed legacy `answer_question` & `vector_store` import (kept `answer_from_matches`)
  - `repogpt-backend/app/core/config.py`, `repogpt-backend/.env.example` — Removed `chroma_db_path`, `chroma_persist_directory`, `legacy_routes_enabled`
  - `repogpt-backend/app/main.py` — Simplified `create_app()` to register only `llm_status.router`, `v1_router`, `/health`, `/ready`
  - `repogpt-backend/app/services/chunker.py` — Updated stale ChromaDB/`vector_store.py` comments
  - `repogpt-backend/requirements.txt` — Removed `chromadb`
  - `repogpt-backend/tests/{conftest,test_documents,test_llm,test_query_pipeline,test_routers,test_v1_retrieval_chat}.py` — Updated suite for legacy removal & added 404 verification in `test_routers.py`

### Documentation Updated
- `README.md`, `RepoGPT_Project_Handoff.md`, `docs/ARCHITECTURE.md` (`## 1. Current state`), `repogpt-backend/README.md`, `repogpt-ui/README.md`
- `docs/reports/Day4_Report.md` (this report)

---

## 3. Route Map After Change

### Frontend Routes (verified via `next build`)
| Route | Type | Expected Behavior |
|---|---|---|
| `/` | Static (`○`) | Marketing landing page (`components/marketing/*`) |
| `/_not-found` | Static (`○`) | Next.js 404 page |
| `/login` | Static (`○`) | GitHub OAuth sign-in |
| `/auth/callback` | Dynamic (`ƒ`) | Exchanges OAuth code for Supabase session cookies |
| `/app` | Static (`○`, Middleware-protected) | Unauth redirects to `/login`; auth renders Notebooks dashboard |
| `/app/notebooks/[id]` | Dynamic (`ƒ`, Middleware-protected) | Unauth redirects to `/login`; auth renders 3-pane Notebook Workspace |
| `/legacy`, `/chat`, `/processing`, `/explorer`, `/architecture`, `/pr-review` | Removed | Return `404` |

### Backend Routes (`app/main.py` + `tests/test_routers.py` / `tests/test_v1_api.py`)
- Active public routes: `GET /health`, `GET /ready`, `GET /api/llm/status`
- Active authenticated routes (`/api/v1/*`): `/me`, `/notebooks*`, `/notebooks/{id}/sources/{repo,document}`, `/sources/{id}/{status,file}`, `/sources/{id}`, `/notebooks/{id}/{messages,chat}`, `/notebooks/{id}/notes`, `/notes/{note_id}`
- Removed legacy routes (verified `404` in `test_routers.py::test_legacy_routes_are_removed_and_return_404`): `/api/ingest/repo`, `/api/query`, `/api/documents/upload`, `/api/repo/{id}/file`, `/api/repo/{id}`

---

## 4. Verification, Tests, Lint & Build Results

| Check | Result | Output Summary |
|---|---|---|
| `.\venv\Scripts\python.exe -m pytest -q --cov=app --cov-report=term-missing` | **PASS** | `118 passed, 2 skipped, 2 warnings` in `19.00s`; **92%** coverage (`1999` stmts, `156` miss) |
| `npm --prefix repogpt-ui test` | **PASS** | `6 passed (6)` test files, `28 passed (28)` tests in `662ms` |
| `npm --prefix repogpt-ui run lint` | **PASS** | `0 errors, 1 warning` (pre-existing `@next/next/no-page-custom-font` in `app/layout.js:14`) |
| `npm --prefix repogpt-ui run build` | **PASS** | Compiled cleanly in `3.4s`; static/dynamic route tree & `Proxy (Middleware)` built with `0` errors |
| Secret & tracked env scan (`scan_secrets.py`) | **PASS** | `TRACKED_REAL_ENV: []`, `SECRET_HITS: 0` across `main..HEAD` |

*(Note: The 2 skipped backend tests are the `@pytest.mark.skipif` live-Postgres integration tests in `test_v1_api.py` and `test_v1_retrieval_chat.py`, which require `RUN_DB_INTEGRATION=1`.)*

---

## 5. Exact Steps for User Manual Testing

*(Live HTTP route probing was skipped per user instruction; please run and verify these routes and flows locally.)*

### Step 1: Start Backend (`repogpt-backend`)
```powershell
cd D:\PROJECTS\RepoGPT\repogpt-backend
.\venv\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --port 8000
```

### Step 2: Start Frontend (`repogpt-ui`, new terminal)
```powershell
cd D:\PROJECTS\RepoGPT\repogpt-ui
npm run dev
```

### Step 3: Route Verification Checklist
1. Signed-out browser checks (`http://localhost:3000`):
   - `GET /` → loads marketing landing page (`200`)
   - `GET /login` → loads GitHub OAuth sign-in screen (`200`)
   - `GET /app` and `GET /app/notebooks/test-id` → redirect to `/login`
   - Removed UI routes (`/legacy`, `/chat`, `/processing`, `/explorer`, `/architecture`, `/pr-review`) → `404`
2. Backend direct checks (`http://localhost:8000`):
   - `GET /health` → `200 {"status": "ok"}`
   - `GET /ready` → `200 {"status": "ready", "database": "connected"}`
   - `GET /api/llm/status` → `200` showing active provider (`gemini`/`ollama`/`groq`) and `configured: true`
   - Removed API routes (`POST /api/ingest/repo`, `POST /api/query`) → `404`

### Step 4: End-to-End Workspace Flow
1. Open `http://localhost:3000/login` and click **Continue with GitHub**. Confirm redirect to `/app`.
2. Create a notebook on `/app` (or via **New notebook** in the sidebar), then open `/app/notebooks/<id>`.
3. In the **Sources** pane:
   - Paste a public GitHub repo URL (e.g., `https://github.com/psf/requests`) and submit → watch status chip transition `pending` → `processing` → `ready`.
   - Upload a small `.pdf` / `.md` / `.txt` document (`<= 10 MB`) → watch it reach `ready`.
4. In the **Chat** pane:
   - Ask a question (or click a suggested prompt), verify `Verified` badge appears and inline `[source: ...]` citations are clickable.
   - Click a citation chip → confirm **CitationDrawer** opens with line-numbered code (or extracted document page text) and highlights the target line range; test `Esc` to close.
   - Toggle a source off in **Sources** and ask again → verify retrieval ignores the disabled source; reload the page and confirm chat history + sources persist.
5. In the **Studio** pane (desktop) / **Studio** tab (`<1024px` mobile view): save a quick note and confirm it persists across reload.

---

## 6. Risks & Open Notes
- **Untracked prompt file:** `docs/Antigravity_Prompt_Day4_Workspace_UI.md` remains untracked in the working tree (ready to be moved to `docs/prompts/` before merging into `main`, matching Days 1–3).
- **Unused UI package:** `repogpt-ui/package.json` still lists `"three": "^0.185.1"` even though all Three.js components were removed in Day 4; left untouched to avoid unrequested `package-lock.json` churn (safe to run `npm uninstall three` later).
- **Pre-existing Tailwind tokens in error boundaries:** `repogpt-ui/app/error.js` and `repogpt-ui/app/global-error.js` retain pre-existing `max-w-md` classes.
- **DB integration tests:** Run `RUN_DB_INTEGRATION=1 .\venv\Scripts\python.exe -m pytest -q -k pgvector` against a test database if you want end-to-end Postgres/`pgvector` CI coverage before release.
