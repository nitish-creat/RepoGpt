# Source Limits, Quotas & Similarity Floor Report — RepoGPT

Date: 2026-12-23
Branch: `feat/parallel-fast-ingest`
Hardware/Model: `NVIDIA GeForce RTX 2050` (`cuda`), `all-mpnet-base-v2`, Supabase Postgres + `pgvector`

## 1. Summary

Raised the per-notebook source limit from `5` to `15`, raised the per-user active ingestion job limit from `5` to `8` (keeping `INGEST_MAX_CONCURRENCY=2` so extra jobs queue cleanly), added per-user storage quotas (`MAX_SOURCES_PER_USER=60`, `MAX_CHUNKS_PER_USER=30000`), exposed real usage and limits on `GET /api/v1/me` and in the `SourcesPane` UI, batched missing-source retrieval into one SQL query for 15-source scaling, and added an empirically tuned `MIN_SOURCE_SIMILARITY=0.28` floor so irrelevant sources stop reserving context slots on unrelated questions.

## 2. Config Defaults Updated / Added

- `MAX_SOURCES_PER_NOTEBOOK=15` (was `5`) — enforced in `app/api/v1/sources.py:_check_ingest_quotas` (`409`).
- `MAX_ACTIVE_JOBS_PER_USER=8` (was `5`) — enforced in `_check_ingest_quotas` (`429`); `INGEST_MAX_CONCURRENCY` remains `2`.
- `MAX_SOURCES_PER_USER=60` (new) — enforced at source creation in `_check_ingest_quotas` (`409`).
- `MAX_CHUNKS_PER_USER=30000` (new) — enforced at source creation (`409`) AND inside `notebook_ingest.py:_embed_and_store_chunks` (excludes `source_id` on retry so retries never double-count; fails cleanly with a user-safe message, leaves prior rows intact, and deletes temp dirs in `finally`).
- `MIN_SOURCE_SIMILARITY=0.28` (new) — similarity floor for `min_per_source` slot reservation in `app/services/retrieval.py:_apply_per_source_cap`.

## 3. Empirical `MIN_SOURCE_SIMILARITY` Calibration (`all-mpnet-base-v2`)

Measured cosine similarities between `itemInvoiceDownload.pdf` (2 pages) and sample `nitish-creat/RepoGpt` chunks:
- `"How does retrieval search work in Python? Show the code."` — invoice max: `0.136`, repo max: `0.464`
- `"How does smart sparse clone handle Windows paths?"` — invoice max: `-0.004`, repo max: `0.364`
- `"Show me the embedding batch code."` — invoice max: `0.222`, repo max: `0.529`
- `"How much is the total amount due?"` — repo max: `0.043`, invoice max: `0.365`
- `"What are the payment terms?"` — repo max: `0.002`, invoice max: `0.484`
- `"Explain vector database hosting and GPU compute costs."` — invoice max: `0.615`, repo max: `0.184`

Max irrelevant score observed: `0.222`. Min relevant score observed: `0.364`. Setting `MIN_SOURCE_SIMILARITY=0.28` sits cleanly in the middle with margin on both sides.

## 4. Retrieval Scaling & UI Updates

- **Batched missing-source fetch (`app/services/retrieval.py:_fetch_missing_source_chunks`)**: replaced the per-source N-query loop with a single round-trip query (`ROW_NUMBER() OVER (PARTITION BY source_id ORDER BY distance ASC)` on Postgres; single grouped scan on SQLite) so 15-source notebooks stay fast.
- **`/api/v1/me` usage & limits (`app/api/v1/me.py`, `schemas.py`)**: returns `usage: {sources, chunks}` and `limits: {max_sources_per_notebook, max_sources_per_user, max_chunks_per_user, max_active_jobs_per_user}` scoped strictly to `current_user.id`.
- **Frontend (`SourcesPane.js`, `NotebookWorkspace.js`, `sourceValidation.js`)**: fetches `getMe()` on mount and refreshes after add/delete/ready; shows `{sources.length} / {maxSources}` (highlights amber at limit) and a subtle account usage note (`Account: X/60 sources · Y/30,000 chunks`); removed hardcoded `"max 5 sources"` from `formatIngestError`; added `max-h-[520px] lg:max-h-none` alongside `overflow-y-auto` so 15 source cards scroll cleanly on mobile (375/768) and desktop (1440).

## 5. Files Changed

- `repogpt-backend/app/core/config.py` — updated defaults and added `max_sources_per_user`, `max_chunks_per_user`, `min_source_similarity`.
- `repogpt-backend/.env.example` — updated and documented the 5 limit/threshold vars.
- `repogpt-backend/app/db/repositories/sources.py`, `__init__.py` — added `count_sources_for_user` and `count_chunks_for_user`.
- `repogpt-backend/app/api/v1/schemas.py`, `me.py` — added `UserUsage` & `UserLimits` on `GET /api/v1/me`.
- `repogpt-backend/app/api/v1/sources.py` — enforced `max_sources_per_user` and `max_chunks_per_user` alongside notebook/job limits.
- `repogpt-backend/app/services/notebook_ingest.py` — enforced `max_chunks_per_user` before committing new chunks (excludes current `source_id` for retries).
- `repogpt-backend/app/services/retrieval.py` — added `MIN_SOURCE_SIMILARITY` floor in `_apply_per_source_cap` and batched single-query `_fetch_missing_source_chunks`.
- `repogpt-ui/lib/sourceValidation.js` — removed hardcoded `"max 5 sources"` fallback.
- `repogpt-ui/components/notebooks/SourcesPane.js` — dynamic `{sources.length} / {maxSources}`, account usage note, mobile scroll cap.
- `repogpt-ui/components/notebooks/NotebookWorkspace.js` — loads/refreshes `getMe()` and passes `maxSources`/`usage` to `SourcesPane`.
- `docs/ARCHITECTURE.md`, `README.md` — updated limit values and env var names.
- `repogpt-backend/tests/test_v1_api.py`, `test_v1_ingest.py`, `test_v1_retrieval_chat.py` — added boundary, quota, `/api/v1/me`, isolation, similarity floor (below & above), and 15-source scaling tests.
- `repogpt-ui/test/sourceValidation.test.js`, `workspaceUi.test.js` — added dynamic limit message, counter, usage note, and 15-source scroll tests.

## 6. Test, Lint & Build Results

- Backend pytest: **143 passed, 2 skipped, 2 warnings in 24.13s**
- Backend coverage: **91%** (`2999` stmts, `273` miss; `me.py`: `100%`, `sources.py`: `96%`, `schemas.py`: `96%`, `config.py`: `96%`, `repositories/sources.py`: `95%`, `notebook_ingest.py`: `89%`, `query_pipeline.py`: `91%`, `retrieval.py`: `85%`).
- Frontend vitest: **6 test files passed, 33 tests passed**.
- Frontend eslint: **0 errors, 1 pre-existing warning** (`app/layout.js` custom font).
- Frontend build: **next build succeeded cleanly**.
- Secrets scan: **PASS** (`TRACKED_REAL_ENV: []`, `SECRET_HITS: 0`).

## 7. Live 15-Source Supabase Check

Seeded 15 enabled sources (14 repo sources x 5 chunks + `itemInvoiceDownload.pdf` x 2 chunks = 72 chunks) in a throwaway notebook on Supabase Postgres + `pgvector`:
- `USAGE_CHECK`: `sources=15`, `chunks=72`, `MIN_SOURCE_SIMILARITY=0.28`
- `"How does retrieval search work in Python? Show the code."`: **`441.8 ms`**, `mode=vector`, `count=8`, **`has_pdf=False`** (irrelevant PDF excluded cleanly; 8 distinct repos `0.413–0.422`)
- `"Explain vector database hosting and GPU compute costs."`: **`209.4 ms`**, `mode=vector`, `count=8`, **`has_pdf=True`** (`itemInvoiceDownload.pdf` #1 at `0.617`)
- `"tell me about the document iteminvoice, how much the total is?"`: **`158.5 ms`**, `mode=targeted` (`restricted`), `count=2`, `has_pdf=True` (`0.582`, `0.380`)
- Cleanup verified: `CLEANUP_LEFT: sources=0 chunks=0 jobs=0`.

## 8. Notes & Risks

- **Responsive manual check**: `SourcesPane` scroll classes (`overflow-y-auto max-h-[520px] lg:max-h-none`) were verified via Vitest SSR markup and `next build`; live visual spot-check at 375/768/1440px in a logged-in browser is recommended on deploy.
- **Chunk quota on concurrent uploads**: two concurrent uploads could both pass the pre-creation `count_chunks_for_user < max` check, so the finishing-time check inside `_embed_and_store_chunks` acts as the authoritative guard.
- **Overview mode with 15 sources**: `_overview_search` divides `effective_max_context_chars` (`24000` on Gemini, `6000` on Ollama) evenly across enabled sources with documents prioritized first; on Ollama with 15 sources, repo READMEs may be tightly truncated.
