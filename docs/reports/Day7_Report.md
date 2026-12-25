# Day 7 Report — Document Mind Map (NotebookLM-style)

## 1. Summary
- **Status:** READY
- **Branch:** `feat/mindmap` (branched from `main` `c8cb385`; pushed to origin, **not merged**)
- **Result:** Interactive horizontal mind map artifact (`mindmap`) added end to end across backend generation/validation/caching/quotas and frontend React Flow + Dagre rendering with collapse/expand, node summaries, source chip highlighting, full-screen modal, and PNG export. No DB migration required (reuses `artifacts` table `kind` + `content jsonb`).

## 2. What Was Built
- **Backend (`app/services/mindmap.py` + `app/services/artifacts/service.py`):**
  - Added artifact kind `mindmap` to `VALID_ARTIFACT_KINDS` (`GET` and `POST /api/v1/notebooks/{id}/artifacts/mindmap`, user-triggered, cached in `artifacts`, `sources_hash` staleness, `DAILY_ARTIFACT_LIMIT`, `ARTIFACT_TIMEOUT_SECONDS`, in-flight dedupe, LLM error mapping 429/503).
  - Fair per-source chunk sampling (`gather_mindmap_context`): first chunks + evenly spaced samples per enabled+ready source, capped at `24,000` chars total.
  - Strict JSON prompt wrapped with untrusted-data security rules via `app.services.llm.generate(json_mode=True)`.
  - Robust JSON extraction (`extract_json_object` strips markdown code fences and decodes the first balanced object via `json.JSONDecoder.raw_decode`).
  - Pydantic schema validation + tree integrity normalizer (`validate_and_normalize_mindmap`): unique IDs, self-cycle rejection (`parent == id` triggers repair retry), single root (extra roots re-parented), orphans re-parented to root, BFS cycle elimination, depth cap `4` (root = `0`), node cap `45` (deepest trimmed first), `<= 6`-word labels, `<= 140`-char summaries, unknown `source_id` dropped (`None`).
  - One repair retry on invalid output; raises `MindMapGenerationError` (friendly error message, no stack trace) if still invalid.
- **Frontend (`repogpt-ui`):**
  - Pure helper module `lib/mindmapLayout.js`: depth map, default depth-2 collapse set, visible BFS filtering, expand/collapse all helpers, source lookup map, and `@dagrejs/dagre` left-to-right layout (`rankdir: "LR"`).
  - `components/notebooks/MindMap.js`: client-only React Flow canvas (`dynamic(..., { ssr: false })`) with dark glass depth-accented nodes, larger root node, chevron collapse/expand (`aria-expanded` + hidden descendant count), zoom/pan/fit-view toolbar, Expand all / Collapse all, MiniMap (full screen), PNG export via `html-to-image`, hover/click summary card with clickable source chip (`onSelectSource`).
  - `components/notebooks/StudioPane.js`: replaced static `"Mind map"` Coming soon placeholder with interactive Mind map card (empty Generate, pending skeleton + `"Generating mind map…"`, ready preview + Open + Regenerate + node count + relative age, stale `"Sources changed. Regenerate"`, failed friendly error + Retry / quota message) plus full-screen modal (`role="dialog"`, Esc to close). Only `"Architecture"` remains `"Coming soon"`.
  - `components/notebooks/NotebookWorkspace.js` & `SourcesPane.js`: loads/polls `mindmap` alongside existing artifacts and highlights the selected source card when clicking a node's source chip.
  - `lib/api.js`: added `getMindMap` and `generateMindMap` helpers.

## 3. Files Created / Changed
- `repogpt-backend/app/services/mindmap.py` (new)
- `repogpt-backend/app/services/artifacts/service.py` (registered `mindmap` kind, stale check, precondition, error passthrough, dispatch)
- `repogpt-backend/tests/test_v1_mindmap.py` (new)
- `repogpt-ui/package.json` & `repogpt-ui/package-lock.json` (pinned `@xyflow/react`, `@dagrejs/dagre`, `html-to-image`)
- `repogpt-ui/lib/mindmapLayout.js` (new)
- `repogpt-ui/lib/api.js` (added `getMindMap`, `generateMindMap`)
- `repogpt-ui/components/notebooks/MindMap.js` (new)
- `repogpt-ui/components/notebooks/StudioPane.js` (Mind map card + full-screen modal; removed Mind map from Coming soon)
- `repogpt-ui/components/notebooks/SourcesPane.js` (added `highlightedSourceId` visual highlight)
- `repogpt-ui/components/notebooks/NotebookWorkspace.js` (wired `mindmap` artifact load/poll + source highlight handler)
- `repogpt-ui/test/mindmapLayout.test.js` (new)
- `repogpt-ui/test/workspaceUi.test.js` (updated StudioPane empty-state title for Architecture Coming soon)
- `docs/prompts/Antigravity_Prompt_Day7_MindMap.md` (moved from `docs/`)
- `docs/reports/Day7_Report.md` (new)

## 4. Library Choice & Versions
Exact versions pinned in `repogpt-ui/package.json`:
- `@xyflow/react`: `13.1.0` — chosen for interactive pan/zoom/minimap, accessible custom dark-glass React nodes, hover/click node details, and clean reuse potential for Day 8's Architecture Graph.
- `@dagrejs/dagre`: `3.1.5` — standard deterministic left-to-right hierarchical tree layout with zero React runtime coupling (pure helper tested in Vitest).
- `html-to-image`: `2.3.5` — lightweight client-side PNG export for the mind map viewport.
- `next` remains `^16.2.12` (untouched).

## 5. Environment Variables Used (Names Only)
Reuses existing artifact/LLM env vars (no new env vars required):
- `LLM_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `OLLAMA_HOST`, `OLLAMA_MODEL`, `LLM_FALLBACK_TO_OLLAMA`
- `DAILY_ARTIFACT_LIMIT`, `ARTIFACT_TIMEOUT_SECONDS`
- `DATABASE_URL`, `SUPABASE_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

## 6. Test & Verification Results
- **Backend (`pytest -q --cov=app`):**
  - Full run: `156 passed, 2 skipped, 2 failed`, coverage **91%** (`app/services/artifacts/service.py` 90%, `app/services/mindmap.py` 87%)
  - `test_v1_mindmap.py` after fixing self-cycle check (`parent == id` now triggers repair retry): **`4 passed`** (so `157/158` non-skipped tests pass on the branch)
  - Known flaky test on rerun: `test_parallel_ingest_worker_pool_queues_excess_and_interleaves_embeddings` in `tests/test_v1_ingest.py` (`sqlite3.IntegrityError: FOREIGN KEY constraint failed` across threads sharing in-memory SQLite `StaticPool` on Windows; untouched by Day 7)
- **Frontend:**
  - `npm test`: **`8 test files passed (8), 47 passed (47)`**
  - `npm run lint`: **`0 errors, 1 pre-existing warning`** (`app/layout.js` custom font warning; zero new warnings)
  - `npm run build`: **passed cleanly** (`Next.js 16.2.12 Turbopack`)
- **UI & Security checks:**
  - Zero `dangerouslySetInnerHTML`, zero named `max-w-sm/md/lg/xl` or `w-sm/md/lg/xl`, zero `GEMINI`/`GROQ` strings in modified/new UI files.
  - Secret scan: `TRACKED_REAL_ENV: []`, `SECRET_HITS: 0`.

## 7. Live Check Result (Standalone Script, No Server Started)
Executed `scratch/live_day7_check.py` (timeout 90s, read-only against existing dev DB notebook with enabled ready document + repo sources, zero DB mutations, zero secrets printed):
- `LIVE_CHECK=PASS` (`provider=gemini`, `elapsed_s=6.55`)
- `SOURCE_COUNT=3`, `SOURCE_TYPES=['document', 'repo']`
- `TITLE='Nitish Rana Portfolio and Data'`
- `NODE_COUNT=8`, `MAX_DEPTH=2`, `REPAIRED=False`
- `VALIDATION`: `root_count=1`, `unique_ids=True`, `all_parents_valid=True`, `all_sources_valid=True`
- `SAMPLE_LABELS`: `['Nitish Rana Portfolio', 'Professional Profile', 'Technical Projects', 'Data Science Portfolio', 'Transaction Records', 'RepoGPT Architecture', 'Machine Learning Projects', 'Visualization Modules']`

## 8. Known Limitations
- **Async 202 failure path:** Consistent with `overview`/`questions`/`briefing`, `POST /api/v1/notebooks/{id}/artifacts/mindmap` returns `202` and runs asynchronously; if generation fails after the repair retry, the friendly error message is surfaced via `GET` (`status: "failed"`, `error`) rather than a synchronous HTTP `502`.
- **PNG export fidelity:** `html-to-image` exports the `.react-flow__viewport` DOM snapshot; browser font/CORS restrictions can occasionally degrade SVG/text capture, in which case an inline error notice is shown.
- **Pre-existing flake:** `test_parallel_ingest_worker_pool_queues_excess_and_interleaves_embeddings` remains flaky under Windows SQLite `StaticPool` threading (unrelated to Day 7).

## 9. Manual Test Checklist (User)
1. Open a notebook with a document, click **Generate** on **Mind map**.
2. Map appears with root + branches; collapse/expand works; zoom/fit works.
3. Click a node, see its summary.
4. Toggle a source off, card shows `"Sources changed"`, **Regenerate** works.
5. Full screen opens and closes.
6. Reload the page, the cached map loads without regenerating.
