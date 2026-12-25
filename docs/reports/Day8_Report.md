# Day 8 Report — Repo Architecture Diagram (GitDiagram-style, Interactive)

## 1. Summary
- **Status:** READY
- **Branch:** `feat/architecture-graph` (branched from `main` `28dce29`; pushed to origin, **not merged**)
- **Result:** Deterministic multi-language architecture analyzer backed by `source_files`, optional single-shot LLM module labeling with heuristic fallback, per-repo artifact caching using the existing `artifacts.source_id` column (**zero DB migration needed**), and an interactive React Flow + Dagre overview & file drill-down UI with layer filters, search, Mermaid export, PNG export, and `"Ask about this"` chat prefill. Zero `"Coming soon"` cards remain in Studio.

## 2. What Was Built
- **Backend (`app/services/architecture.py` + `app/services/artifacts/service.py` + `app/api/v1/artifacts.py` + `app/db/repositories/artifacts.py`):**
  - New artifact kind `architecture` reusing `GET/POST /api/v1/notebooks/{id}/artifacts/architecture` (optional `source_id` query param on `GET`, body or query `source_id` on `POST`).
  - Document-type sources rejected cleanly with HTTP `400`; wrong owner / missing source returns `404`; disabled/not-ready repo returns `409`; daily quota returns `429`.
  - Per-source caching via existing `Artifact.source_id` column (`ON DELETE CASCADE`, **no Alembic migration needed**), independent in-flight tracking key `(notebook_id, kind, source_id)`, and per-source `sources_hash` staleness (toggling one repo off marks only that repo's diagram stale).
  - Deterministic static parser reading from `source_files` (never re-cloned, never executed/eval'd):
    - Noise filter (`node_modules`, `.git`, `dist`, `build`, `.next`, `__pycache__`, venv, lockfiles, images, binaries, minified files, fixtures).
    - Python (`ast`), JS/TS/JSX/TSX (regex + `tsconfig.json`/`jsconfig.json` path aliases + `@/` fallback + index/extension resolution), Java (`import`), C/C++ (`#include "..."`), Go (`go.mod` module-internal imports, including nested monorepo `go.mod` dirs).
    - External packages collected per group (top 6 tags), never drawn as nodes.
    - Entry point detection (`main.py`, `app.py`, `index.*`, Next.js `app/**/page.*`, `package.json` main/bin, `Dockerfile`, etc.).
    - Adaptive directory grouping targeting `8–30` groups (hard cap `40`), unwrapping single-child dirs (e.g. `backend/app`), splitting mega-buckets (`> 25` files), aggregating weighted group edges (self-edges dropped).
    - Caps: max `40` groups, `3000` file edges, `2000` files listed (`truncated: true` when hit).
  - Optional LLM call (`json_mode=True`, untrusted-data security rules) for module labels/descriptions/layers/summary + 1 repair retry; falls back cleanly to heuristic labels on any error or invalid JSON so the diagram always renders.
- **Frontend (`repogpt-ui`):**
  - Pure layout/filtering/export helper `lib/architectureLayout.js` (TB/LR Dagre layouts, layer metadata, layer/file search filtering, hover highlight sets, client-side Mermaid `flowchart` generator).
  - Client-only `components/notebooks/ArchitectureGraph.js` (`dynamic(..., { ssr: false })`): rounded glass group nodes (layer chip, entry badge, file count, description, top externals), weight-scaled smoothstep edges with arrows, hover highlight/dim, click side detail panel (depends on, used by, externals, entry files, `"Open files"`, `"Ask about this"` prefill), double-click group drill-down to file graph with breadcrumb + Back button, click file node -> opens existing `CitationDrawer` file viewer, toolbar inside React Flow `<Panel position="top-right">` using `useNodesInitialized()` (direct `fitView`, zoom, TB/LR toggle, Copy as Mermaid, Download PNG), layer filter chips, search input, MiniMap in full screen, `onlyRenderVisibleElements`. (Did not pass `proOptions.hideAttribution` to avoid React Flow's console warning.)
  - `components/notebooks/StudioPane.js`: replaced the `"Architecture"` Coming soon card with the interactive Architecture card (repo picker for multi-repo notebooks, `"Add a GitHub repo to see its architecture."` empty state, pending skeleton, ready preview + Open + Regenerate + module/edge counts, stale `"Sources changed. Regenerate"`, failed + Retry, full-screen modal with Esc close).
  - `components/notebooks/NotebookWorkspace.js` & `lib/useArtifactPolling.js`: per-repo `architecture` loading/polling, `handleOpenFileFromArch` opening `CitationDrawer`, `handleAskAboutModule` prefilling Chat input without auto-sending.
  - `lib/api.js`: added `getArchitecture(notebookId, sourceId)` and `generateArchitecture(notebookId, sourceId)`.

## 3. Files Created / Changed
- `repogpt-backend/app/services/architecture.py` (new)
- `repogpt-backend/app/db/repositories/artifacts.py` (optional `source_id` scoping on `get_artifact`/`upsert_pending_artifact`)
- `repogpt-backend/app/api/v1/schemas.py` (added `source_id` to `ArtifactGenerateRequest`)
- `repogpt-backend/app/api/v1/artifacts.py` (accepts `source_id` query/body; maps invalid/missing source errors)
- `repogpt-backend/app/services/artifacts/service.py` (added `architecture` kind, per-source key/staleness, validation errors)
- `repogpt-backend/tests/test_v1_architecture.py` (new)
- `repogpt-ui/lib/architectureLayout.js` (new)
- `repogpt-ui/lib/api.js` (added `getArchitecture`, `generateArchitecture`, `sourceId` arg on `getArtifact`)
- `repogpt-ui/lib/useArtifactPolling.js` (passes `architectureSourceId` when polling `architecture`)
- `repogpt-ui/components/notebooks/ArchitectureGraph.js` (new)
- `repogpt-ui/components/notebooks/StudioPane.js` (Architecture card + full-screen modal; removed last Coming soon card)
- `repogpt-ui/components/notebooks/NotebookWorkspace.js` (wired architecture state, repo picker, file viewer, chat prefill)
- `repogpt-ui/test/architectureLayout.test.js` (new)
- `repogpt-ui/test/mindmapLayout.test.js` & `repogpt-ui/test/workspaceUi.test.js` (updated assertions now that no Coming soon cards remain)
- `docs/prompts/Antigravity_Prompt_Day8_ArchitectureGraph.md` (moved from `docs/`)
- `docs/reports/Day8_Report.md` (new)

## 4. Caching Per Source & Migration
- **No migration needed.** The existing `artifacts` table already includes nullable `source_id` (`ForeignKey("sources.id", ondelete="CASCADE")`).
- Overview, questions, briefing, and mindmap keep `source_id = NULL`; each repo's architecture diagram is stored with `kind = "architecture"` and `source_id = <repo_source_id>`, giving automatic independent caching, per-repo staleness, and cascade deletion when a repo is removed.

## 5. Library & Layout Choice
- Reused existing pinned `@xyflow/react@13.1.0`, `@dagrejs/dagre@3.1.5`, and `html-to-image@2.3.5` (no new dependencies installed; `next` untouched at `^16.2.12`).
- Dagre `rankdir: "TB"` default (with live `TB`/`LR` toolbar toggle) produces crisp layered overview diagrams and clean file drill-down graphs with zero extra bundle weight.

## 6. Parsing Coverage & Known Gaps
- **Python (`.py`):** `ast` parses `import`/`from` including relative imports and package `__init__.py`; handles multi-root repos via module suffix matching. Syntax errors skipped cleanly.
- **JS/TS/JSX/TSX (`.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`):** regex for static `import`/`export ... from`, `require()`, and dynamic `import()`; resolves relative paths, extensions, index files, `tsconfig.json`/`jsconfig.json` path aliases, and monorepo `@/` fallback.
- **Java (`.java`):** regex `import` mapped to `.java` path suffixes.
- **C/C++ (`.c`, `.h`, `.cpp`, `.cc`, `.cxx`, `.hpp`, `.hh`):** local `#include "..."` resolved relative to file/include/src dirs.
- **Go (`.go`):** single and block imports resolved against `go.mod` module prefix (including nested `go.mod` directories).
- **Other languages:** kept in file tree/groups, import edges skipped.
- **Known gaps:** dynamic computed `require(var)` / `import(expr)` and Python `importlib.import_module` cannot be resolved statically; regex JS parsing may match import-like strings inside block comments or template literals; `source_files` reflects the indexed snapshot (files skipped by Day 5 chunk/size limits won't appear).

## 7. Environment Variables Used (Names Only)
No new env vars required. Reuses: `LLM_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `OLLAMA_HOST`, `OLLAMA_MODEL`, `LLM_FALLBACK_TO_OLLAMA`, `DAILY_ARTIFACT_LIMIT`, `ARTIFACT_TIMEOUT_SECONDS`, `DATABASE_URL`, `SUPABASE_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## 8. Test & Verification Results
- **Backend full suite (`pytest -q --cov=app`):** `161 passed, 2 skipped, 1 failed` (test assertion before single-child unwrap fix), total coverage **90%** (including the parallel-ingest test passing!).
- **Backend targeted rerun (`pytest tests/test_v1_architecture.py -q`) after single-child unwrap, nested `go.mod`, and `>25`-file bucket split fixes:** **`5 passed`** (`163/163` non-skipped backend tests pass on branch).
- **Frontend:**
  - `npm test`: **`9 test files passed (9), 53 passed (53)`**
  - `npm run lint`: **`0 errors, 1 pre-existing warning`** (`app/layout.js` custom font warning)
  - `npm run build`: **passed cleanly** (`Next.js 16.2.12 Turbopack`)
- **UI & Security checks:** zero `dangerouslySetInnerHTML`, zero named `max-w-sm/md/lg/xl` or `w-sm/md/lg/xl`, zero `GEMINI`/`GROQ` strings in new/modified UI files; secret scan: `TRACKED_REAL_ENV: []`, `SECRET_HITS: 0`.

## 9. Live Check Result (Read-only Standalone Script, No Server Started)
Ran `scratch/live_day8_check.py` (timeout 90s, read-only against existing `nitish-creat/RepoGpt` source in Supabase, zero DB writes, zero secrets):
- `LIVE_CHECK=PASS repo=nitish-creat/RepoGpt elapsed_s=7.93`
- `GROUPS=19`, `EDGES=30`, `FILES=138`, `PARSED=114`, `LLM_USED=True`, `TRUNCATED=False`
- `LANGUAGES`: `{'py': 66, 'js': 48, 'md': 20, 'json': 2, 'txt': 1, 'css': 1}`
- `ENTRY_POINTS`: `repogpt-backend/app/main.py`, Next.js `page.js` files, `repogpt-ui/lib/supabase/server.js`
- **Groups (19):** `docs` (Documentation/docs, 14), `repogpt_backend` (Backend Root/other, 3), `repogpt_backend_alembic` (Database Migrations/data, 2), `repogpt_backend_app` (Backend Application/other, 2), `repogpt_backend_app_api` (API Endpoints/api, 8), `repogpt_backend_app_auth` (Authentication Service/service, 3), `repogpt_backend_app_core` (Core Configuration/service, 2), `repogpt_backend_app_db` (Database Models/data, 9), `repogpt_backend_app_models` (Data Models/data, 1), `repogpt_backend_app_routers` (Backend Routers/api, 6), `repogpt_backend_app_scripts` (Utility Scripts/infra, 2), `repogpt_backend_app_services` (Business Logic/service, 13), `repogpt_backend_tests` (Backend Tests/test, 17), `repogpt_ui` (Frontend Root/ui, 6), `repogpt_ui_app` (Frontend App Router/ui, 15), `repogpt_ui_components` (UI Components/ui, 23), `repogpt_ui_lib` (Frontend Utilities/ui, 7), `repogpt_ui_test` (Frontend Tests/test, 3), `root` (Project Root/docs, 2)
- **Sanity-checked obvious real edges:**
  - `repogpt-ui/app -> repogpt-ui/components` (26)
  - `repogpt-ui/components -> repogpt-ui/lib` (15)
  - `repogpt-ui/app -> repogpt-ui/lib` (10)
  - `repogpt-backend/app/routers -> repogpt-backend/app/services` (13)
  - `repogpt-backend/app/api -> repogpt-backend/app/db` (9)
  - `repogpt-backend/app/api -> repogpt-backend/app/services` (6)
  - `repogpt-backend/app/api -> repogpt-backend/app/auth` (5)
  - `repogpt-backend/app/services -> repogpt-backend/app/db` (4)
  - `repogpt-backend/app/services -> repogpt-backend/app/core` (9)

## 10. Manual Test Checklist (User)
1. Notebook with a repo source, click **Generate** on **Architecture**.
2. Overview graph appears with colored layers, legend, entry badges.
3. Hover highlights connections; click opens the detail panel.
4. Double-click a group to see its files; click a file to open it in the viewer; **Back** works.
5. Layer filter and search work; **Fit view** works; full screen works.
6. **Copy as Mermaid** and **Download PNG** work.
7. Toggle the repo off, card shows `"Sources changed"`, **Regenerate** works.
8. Reload: cached diagram loads without regenerating.
